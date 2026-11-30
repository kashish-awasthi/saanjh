import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { config } from './config.js';
import { Image } from './models/Misc.js';
import { expireUnpaidOrders } from './services/orders.js';
import { User } from './models/User.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import cartRoutes from './routes/cart.js';
import orderRoutes from './routes/orders.js';
import adminRoutes from './routes/admin.js';
import webhookRoutes from './routes/webhooks.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';

export function createApp() {
  const app = express();
  // Behind Nginx (one proxy) use X-Forwarded-For for the client IP. On Vercel the request passes
  // through the Next.js proxy and Vercel's edge, so trust the whole forwarded chain.
  app.set('trust proxy', process.env.VERCEL ? true : 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: config.clientUrl, credentials: true }));

  // Webhooks first: they read the raw body to verify signatures.
  app.use('/api/webhooks', webhookRoutes);

  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use('/api', rateLimit({ windowMs: 60_000, limit: config.isProd ? 300 : 10_000, standardHeaders: true, legacyHeaders: false }));

  // Product photos are stored in MongoDB (see Image model). Ids never change, so cache for a long time.
  app.get('/uploads/:id', async (req, res) => {
    const img = mongoose.isValidObjectId(req.params.id) ? await Image.findById(req.params.id).lean() : null;
    if (!img) return res.status(404).end();
    res.set({ 'Content-Type': img.contentType, 'Cache-Control': 'public, max-age=31536000, immutable' });
    res.send(img.data.buffer ? Buffer.from(img.data.buffer) : img.data);
  });

  // Serverless hosting has no always-on process for node-cron, so Vercel Cron calls this instead.
  // Vercel sends "Authorization: Bearer <CRON_SECRET>".
  app.get('/api/cron/expire-orders', async (req, res) => {
    if (!process.env.CRON_SECRET || req.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).end();
    res.json({ cancelled: await expireUnpaidOrders() });
  });

  // One-time demo setup for a fresh hosted database (where `npm run seed` can't be run).
  // Only works while the database has no users at all, so it can never wipe a real store.
  app.post('/api/setup/demo', async (_req, res) => {
    if (await User.estimatedDocumentCount()) return res.status(409).json({ error: 'Database already has data' });
    const { seed } = await import('./seed.js');
    await seed();
    res.status(201).json({ ok: true });
  });

  app.get('/api/health', (_req, res) =>
    res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'up' : 'down', uptime: Math.round(process.uptime()) }),
  );
  app.use('/api/auth', authRoutes);
  app.use('/api', catalogRoutes);
  app.use('/api', cartRoutes);
  app.use('/api', orderRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
