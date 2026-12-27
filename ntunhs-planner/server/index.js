import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import { initializeStorage, storageHealth, asyncRoute } from './storage.js';
import { apiLimiter, authLimiter } from './middleware/rateLimit.js';
import authRoutes from './routes/auth.js';
import courseRoutes from './routes/courses.js';
import scheduleRoutes from './routes/schedule.js';

dotenv.config();

await initializeStorage();

const app = express();
app.disable('x-powered-by');
// Render is the only reverse proxy; do not trust arbitrary forwarded chains.
if (process.env.RENDER === 'true' || process.env.RENDER_EXTERNAL_URL) app.set('trust proxy', 1);
const cliValue = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const port = Number.parseInt(cliValue('--port') || process.env.PORT, 10) || 3001;
const host = cliValue('--host') || process.env.HOST || '0.0.0.0';

// Security headers (helps pass DAST / OWASP ZAP checks)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null
      }
    }
  })
);

const allowedOrigins = (process.env.CLIENT_ORIGIN || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173'))
  .split(',').map(value => value.trim()).filter(Boolean);
if (process.env.RENDER_EXTERNAL_URL) allowedOrigins.push(process.env.RENDER_EXTERNAL_URL, 'https://kileyou123-maker.github.io');
app.use(
  cors({
    origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

app.use(express.json({ limit: '1mb' }));

// courses/schedule routers apply apiLimiter themselves so each handler chain is visibly rate-limited.
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth', apiLimiter, authRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/schedule', scheduleRoutes);

app.get('/api/health', apiLimiter, asyncRoute(async (_req, res) => {
  res.json({ status: 'ok', database: await storageHealth(), timestamp: new Date().toISOString() });
}));
app.get('/healthz', asyncRoute(async (_req, res) => { await storageHealth(); res.json({ ok: true }); }));
app.use('/api', apiLimiter, (_req, res) => res.status(404).json({ error: '找不到 API / API not found' }));

// Serve built React frontend if available
const distDir = path.resolve(process.cwd(), 'client', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', apiLimiter, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: '無效的 JSON / Invalid JSON' });
  if (error?.type === 'entity.too.large') return res.status(413).json({ error: '資料過大 / Request too large' });
  console.error('API request failed:', error?.code || error?.name || 'unknown');
  return res.status(503).json({ error: '服務暫時無法使用，請稍後重試。' });
});

app.listen(port, host, () => {
  console.log(`NTUNHS Course System server running on http://localhost:${port}`);
});
