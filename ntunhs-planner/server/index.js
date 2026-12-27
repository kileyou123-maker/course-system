import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import { initDatabase } from './db.js';
import { apiLimiter, authLimiter } from './middleware/rateLimit.js';
import authRoutes from './routes/auth.js';
import courseRoutes from './routes/courses.js';
import scheduleRoutes from './routes/schedule.js';

dotenv.config();

initDatabase();

const app = express();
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
app.use(
  cors({
    origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

app.use(express.json({ limit: '1mb' }));

// courses/schedule routers apply apiLimiter themselves so each handler chain is visibly rate-limited.
app.use('/api/auth', apiLimiter, authLimiter, authRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/schedule', scheduleRoutes);

app.get('/api/health', apiLimiter, (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Serve built React frontend if available
const distDir = path.resolve(process.cwd(), 'client', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', apiLimiter, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(port, host, () => {
  console.log(`NTUNHS Course System server running on http://localhost:${port}`);
});
