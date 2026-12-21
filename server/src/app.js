import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import filmRoutes from './routes/films.js';
import screenRoutes from './routes/screens.js';
import screeningRoutes from './routes/screenings.js';
import snackRoutes from './routes/snacks.js';
import promotionRoutes from './routes/promotions.js';
import holdRoutes from './routes/holds.js';
import bookingRoutes from './routes/bookings.js';
import checkoutRoutes from './routes/checkout.js';

export const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// Builds the Express app. Nothing here listens on a port, so tests can use it too.
export function createApp() {
  const app = express();
  app.use(cors({ origin }));
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, db: mongoose.connection.readyState === 1 });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/films', filmRoutes);
  app.use('/api/screens', screenRoutes);
  app.use('/api/screenings', screeningRoutes);
  app.use('/api/snacks', snackRoutes);
  app.use('/api/promotions', promotionRoutes);
  app.use('/api/holds', holdRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/checkout', checkoutRoutes);

  return app;
}
