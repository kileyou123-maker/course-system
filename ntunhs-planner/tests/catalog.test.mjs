import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildPublicCatalog, isPublicCatalog, queryPublicCatalog, buildCourseQuery, validateCoursePage, validateMeta, visibleCoursePage, createPublicCache } from "../client/src/catalog.js";
import { apiRequest, ApiError } from "../client/src/api.js";

const seed = JSON.parse(await readFile(new URL("../server/seed_history.json", import.meta.url), "utf8"));
const catalog = buildPublicCatalog(seed);
const filters = { semester: "1151", department: "ALL", category: "ALL", keyword: "", page: 1, grade: "3", tag: "跨域課程", program: "AI_APP", weekday: "2", periods: [5, 6], matchMode: "strict", hideConflicts: true };

test("build snapshot from only public fields; no database or user state", () => {
  assert.ok(isPublicCatalog(catalog));
  assert.equal(catalog.courses.length, new Set(seed.courses.map(x => x.code)).size);
  assert.equal(catalog.meta.semesters.length, 5);
  assert.equal(catalog.courses.filter(x => x.semester === "1151").length, 542);
  const sample = buildPublicCatalog({ courses: [{ ...seed.courses[0], id: 123, user_id: 123, password_hash: "secret", enrolled: 20, eligibility: { eligible: true }, user_schedules: [1] }] }).courses[0];
  assert.ok(sample.previewOnly);
  assert.match(sample.id, /^preview:/);
  assert.equal(sample.password_hash, undefined);
  assert.equal(sample.user_id, undefined);
  assert.equal(sample.eligibility, undefined);
  assert.equal(sample.enrolled, undefined);
  assert.equal(sample.user_schedules, undefined);
});

test("local catalog matches public filters, keywords and pagination", () => {
  const first = queryPublicCatalog(catalog, filters);
  assert.equal(first.total, 542);
  assert.equal(first.items.length, 10);
  assert.ok(first.items.every(x => x.semester === "1151"));
  const dept = queryPublicCatalog(catalog, { ...filters, department: "資訊管理系 (22140)" });
  assert.equal(dept.total, 51);
  assert.ok(dept.items.every(x => x.department === "資訊管理系 (22140)"));
  const searched = queryPublicCatalog(catalog, { ...filters, keyword: "SAS BASE DATA PROCESSING" });
  assert.ok(searched.items.length > 0);
  const category = queryPublicCatalog(catalog, { ...filters, category: "專業必修(系所)" });
  assert.ok(category.items.every(c => c.category === "專業必修(系所)"));
  const second = queryPublicCatalog(catalog, { ...filters, page: 2 });
  assert.notEqual(first.items[0].id, second.items[0].id);
  const last = queryPublicCatalog(catalog, { ...filters, page: 999 });
  assert.equal(last.page, last.totalPages);
  assert.equal(last.items.length, 2);
  assert.equal(queryPublicCatalog(catalog, { ...filters, keyword: "NO-SUCH-COURSE-123" }).total, 0);
  assert.equal(queryPublicCatalog(null, filters), null);
});

test("guest queries never submit protected advanced parameters", () => {
  const guest = new URLSearchParams(buildCourseQuery(filters, false));
  assert.equal(guest.get("semester"), "1151");
  for (const k of ["grade", "tag", "program", "weekday", "periods", "matchMode", "hideConflicts"]) assert.equal(guest.has(k), false);
  const signedIn = new URLSearchParams(buildCourseQuery(filters, true));
  assert.equal(signedIn.get("program"), "AI_APP");
  assert.equal(signedIn.get("periods"), "5,6");
  assert.equal(signedIn.get("hideConflicts"), "true");
});

test("a current authoritative response replaces preview; authenticated sessions never use it", () => {
  const preview = queryPublicCatalog(catalog, filters);
  const live = { items: [{ id: 12 }], total: 1, totalPages: 1, page: 1 };
  const base = { key: "guest?q", preview, cached: live, authenticated: false };
  assert.equal(visibleCoursePage({ ...base, cached: null }).source, "snapshot");
  assert.equal(visibleCoursePage(base).source, "cache");
  assert.equal(visibleCoursePage({ ...base, request: { key: "guest?q", status: "ready", data: live } }).source, "live");
  assert.equal(visibleCoursePage({ ...base, request: { key: "guest?old", status: "ready", data: live } }).source, "cache");
  const auth = { ...base, authenticated: true, key: "account:1?q" };
  assert.equal(visibleCoursePage(auth).source, "none");
  assert.equal(visibleCoursePage({ ...auth, request: { key: "guest?q", status: "ready", data: live } }).source, "none");
  assert.equal(visibleCoursePage({ ...auth, request: { key: "account:2?q", status: "ready", data: live } }).source, "none");
  assert.equal(visibleCoursePage({ ...auth, request: { key: "account:1?q", status: "ready", data: live } }).source, "live");
});

test("anonymous cache has expiration and bounded memory", () => {
  let now = 0;
  const cache = createPublicCache(2, 100, () => now);
  cache.set("a", 1);
  cache.set("b", 2);
  assert.equal(cache.get("a"), 1);
  cache.set("c", 3);
  assert.equal(cache.get("a"), null);
  now = 100;
  assert.equal(cache.get("b"), null);
  cache.clear();
  assert.equal(cache.get("c"), null);
});
test("malformed upstream responses are rejected instead of rendering an empty list", () => {
  assert.throws(() => validateCoursePage({}), /Invalid course response/);
  assert.throws(() => validateCoursePage({ items: [], total: 0, totalPages: 0, page: 1 }), /Invalid course response/);
  assert.throws(() => validateMeta({ semesters: [] }), /Invalid course response/);
  assert.equal(validateMeta(catalog.meta), catalog.meta);
});

test("public GET omits Authorization, cookies and unnecessary preflight headers", async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => "private-token" } });
  t.after(() => previous ? Object.defineProperty(globalThis, "localStorage", previous) : delete globalThis.localStorage);
  const mock = t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(options.credentials, "omit");
    assert.equal(options.headers.has("Authorization"), false);
    assert.equal(options.headers.has("Content-Type"), false);
    return Response.json({ ok: true });
  });
  assert.deepEqual(await apiRequest("/api/courses", { anonymous: true, headers: { Authorization: "do-not-send" } }), { ok: true });
  assert.equal(mock.mock.callCount(), 1);
});

test("auth requests retain authorization and expose HTTP error status", async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => "session-token" } });
  t.after(() => previous ? Object.defineProperty(globalThis, "localStorage", previous) : delete globalThis.localStorage);
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(options.headers.get("Authorization"), "Bearer session-token");
    return Response.json({ error: "Sign in required" }, { status: 401 });
  });
  await assert.rejects(apiRequest("/api/auth/me"), err => err instanceof ApiError && err.status === 401);
});

test("timeout and superseded read abort; mutations are not retried", async t => {
  const mock = t.mock.method(globalThis, "fetch", async (_url, options) => new Promise((_, reject) => {
    if (options.signal.aborted) reject(options.signal.reason);
    else options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
  }));
  await assert.rejects(apiRequest("/api/courses", { anonymous: true, timeoutMs: 5 }), /Request timed out/);
  const controller = new AbortController();
  const read = apiRequest("/api/courses", { anonymous: true, signal: controller.signal, timeoutMs: 1000 });
  controller.abort();
  await assert.rejects(read, err => err.name === "AbortError");
  await assert.rejects(apiRequest("/api/schedule", { method: "POST", body: "{}", timeoutMs: 5 }), /verify its result before retrying/);
  assert.equal(mock.mock.callCount(), 3);
});
