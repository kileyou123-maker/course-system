import { AsyncLocalStorage } from 'node:async_hooks';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { db as sqlite, initDatabase, hashPassword } from './db.js';

const postgres = !!process.env.DATABASE_URL;
const pool = postgres ? new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  connectionTimeoutMillis: 12000,
  idleTimeoutMillis: 30000,
  statement_timeout: 30000
}) : null;
pool?.on('error', () => console.warn('Idle database connection closed; next request will reconnect.'));
const scope = new AsyncLocalStorage();
let localQueue = Promise.resolve();

// SQL is authored by the application; parameters are never interpolated.
export function postgresSql(sql, insertId = false) {
  let n = 0;
  const ignore = /^\s*INSERT OR IGNORE INTO\b/i.test(sql);
  let converted = sql.replace(/\?/g, () => '$' + (++n));
  if (ignore) converted = converted.replace(/INSERT OR IGNORE INTO/i, 'INSERT INTO') + ' ON CONFLICT DO NOTHING';
  if (insertId) converted += ' RETURNING id';
  return converted;
}
async function query(sql, params, method) {
  if (!postgres) {
    // While a local transaction is running, unrelated operations must wait.
    if (!scope.getStore()) await localQueue;
    return sqlite.prepare(sql)[method](...params);
  }
  const insertId = method === 'run' && /^\s*INSERT INTO (users|courses)\s*\(/i.test(sql);
  const result = await (scope.getStore() || pool).query(postgresSql(sql, insertId), params);
  if (method === 'get') return result.rows[0];
  if (method === 'all') return result.rows;
  return { changes: result.rowCount, lastInsertRowid: result.rows[0]?.id };
}
export const storage = {
  prepare(sql) {
    return { get: (...params) => query(sql, params, 'get'), all: (...params) => query(sql, params, 'all'), run: (...params) => query(sql, params, 'run') };
  }
};

export async function transaction(fn) {
  if (scope.getStore()) return fn();
  if (postgres) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await scope.run(client, fn);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }
  const previous = localQueue;
  let release;
  localQueue = new Promise(resolve => { release = resolve; });
  await previous;
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const result = await scope.run(true, fn);
    sqlite.exec('COMMIT');
    return result;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  } finally { release(); }
}
// Lock the account for read/modify/write operations in concurrent requests,
// including multiple browser tabs. The SQLite transaction already serializes.
export async function lockUser(id) {
  if (postgres) await scope.getStore().query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [id]);
}
export const isUniqueViolation = error => error?.code === '23505' || String(error?.message || '').includes('UNIQUE constraint failed');

async function seedRows(client, table, rows) {
  if (!rows.length) return;
  // Table and columns come exclusively from the trusted seed schema.
  const columns = Object.keys(rows[0]);
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const values = chunk.flatMap(row => columns.map(column => row[column]));
    let j = 0;
    const placeholders = chunk.map(() => '(' + columns.map(() => '$' + (++j)).join(',') + ')').join(',');
    await client.query('INSERT INTO ' + table + ' (' + columns.join(',') + ') VALUES ' + placeholders + ' ON CONFLICT DO NOTHING', values);
  }
  if (columns.includes('id')) await client.query("SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM " + table + "), 1), true)", [table]);
}
// A deployment owner can rotate only the reserved demo administrator's password.
// Each explicit reset ID is consumed once in the same database transaction.
// No student, course, schedule, or other account is updated.
async function applyDemoAdminReset(client) {
  const resetId = process.env.DEMO_ADMIN_RESET_ID;
  if (!resetId) return;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(resetId)) throw new Error('Invalid administrator reset ID');
  const key = 'demo-admin-reset:' + resetId;
  const prior = await client.query('SELECT 1 FROM planner_seed_state WHERE key = $1', [key]);
  if (prior.rowCount) return;
  const password = process.env.DEMO_ADMIN_PASSWORD;
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error('Administrator reset requires a server-only password of 12–128 characters');
  }
  const account = await client.query("SELECT id FROM users WHERE username = $1 AND role = $2 FOR UPDATE", ['admin01', 'admin']);
  if (account.rowCount !== 1) throw new Error('Reserved administrator account is missing');
  await client.query('UPDATE users SET password_hash = $1 WHERE id = $2 AND role = $3',
    [hashPassword(password), account.rows[0].id, 'admin']);
  await client.query('INSERT INTO planner_seed_state (key) VALUES ($1)', [key]);
}
export async function initializeStorage() {
  if (!postgres) { initDatabase(); return; }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('Persistent mode requires a server-only JWT secret of at least 32 characters');
  await transaction(async () => {
    const client = scope.getStore();
    await client.query('SELECT pg_advisory_xact_lock(124182619)');
    await client.query(await readFile(new URL('./postgres-schema.sql', import.meta.url), 'utf8'));
    await client.query('CREATE TABLE IF NOT EXISTS planner_seed_state (key TEXT PRIMARY KEY)');
    const exists = await client.query("SELECT EXISTS(SELECT 1 FROM planner_seed_state WHERE key = 'catalog-v1') AS seeded");
    if (!exists.rows[0].seeded) {
      // Only the repository's public course seed and explicitly configured
      // demo accounts are copied. Existing PostgreSQL records are never reset.
      initDatabase();
      for (const table of ['teachers', 'programs', 'courses', 'course_programs']) {
        await seedRows(client, table, sqlite.prepare('SELECT * FROM ' + table).all());
      }
      const users = sqlite.prepare('SELECT * FROM users').all().filter(row =>
        row.role === 'admin' ? !!process.env.DEMO_ADMIN_PASSWORD : !!process.env.DEMO_STUDENT_PASSWORD
      );
      await seedRows(client, 'users', users);
      const userIds = new Set(users.map(row => row.id));
      await seedRows(client, 'user_schedules', sqlite.prepare('SELECT * FROM user_schedules').all().filter(row => userIds.has(row.user_id)));
      await client.query("INSERT INTO planner_seed_state (key) VALUES ('catalog-v1')");
    }
    await applyDemoAdminReset(client);
  });
}
export async function storageHealth() {
  if (postgres) await pool.query('SELECT 1');
  else sqlite.prepare('SELECT 1').get();
  return postgres ? 'postgres' : 'sqlite';
}
export function asyncRoute(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
