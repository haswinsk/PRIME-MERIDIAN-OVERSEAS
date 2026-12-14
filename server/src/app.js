import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { isAllowedOrigin, loadConfig } from './config/env.js';
import { errorHandler, HttpError, limiter, rejectUntrustedOrigin } from './middleware/http.js';
import { publicRoutes } from './routes/public.js';
import { authRoutes } from './routes/auth.js';
import { portalRoutes } from './routes/portal.js';
import { adminRoutes } from './routes/admin.js';
import { createStorage } from './services/storage.js';
import { createMail } from './services/mail.js';

export async function createApp({ config = loadConfig(), storage = createStorage(config), mail = createMail(config), databaseReady = () => mongoose.connection.readyState === 1 } = {}) {
  const app = express();
  const dummyHash = await bcrypt.hash(randomBytes(24).toString('hex'), config.passwordCost);
  app.disable('x-powered-by');
  if (config.proxyHops) app.set('trust proxy', config.proxyHops);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' }, referrerPolicy: { policy: 'no-referrer' }, hsts: config.production ? undefined : false }));
  app.use(cors({
    origin: (origin, callback) => callback(null, !origin || isAllowedOrigin(config, origin)),
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 600,
    optionsSuccessStatus: 204,
  }));
  app.use('/api', (_req, res, next) => { res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }); next(); });
  app.get('/api/health', (_req, res) => { const ok = databaseReady(); res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'starting' }); });
  app.use('/api', limiter(180, 15 * 60_000), rejectUntrustedOrigin(config), express.json({ limit: '96kb' }), cookieParser(), (_req, _res, next) => {
    if (!databaseReady()) return next(new HttpError(503, 'The consultancy service is temporarily unavailable. Please try again later.'));
    next();
  });
  app.use('/api/public', publicRoutes(config, mail));
  app.use('/api/auth', authRoutes(config, mail, dummyHash));
  app.use('/api/portal', portalRoutes(config, storage));
  app.use('/api/admin', adminRoutes(config, storage, mail));
  app.use((_req, _res, next) => next(new HttpError(404, 'This endpoint was not found.')));
  app.use(errorHandler);
  return app;
}