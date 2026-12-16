import express from 'express';
import http from 'node:http';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import authRoutes from './routes/auth.js';
import filmRoutes from './routes/films.js';
import screenRoutes from './routes/screens.js';
import screeningRoutes from './routes/screenings.js';
import snackRoutes from './routes/snacks.js';
import promotionRoutes from './routes/promotions.js';
// These models have no routes until Stage 5. Importing them makes MongoDB build their indexes.
import './models/Booking.js';
import './models/SeatHold.js';

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is not set. Add it to server/.env');
}

const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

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

const server = http.createServer(app);
const io = new Server(server, { cors: { origin } });

io.on('connection', (socket) => {
  socket.emit('hello', { message: 'socket connected' });
  socket.on('join-screening', ({ screeningId }) => {
    socket.join(`screening:${screeningId}`);
  });
});

await mongoose.connect(process.env.MONGO_URL);
server.listen(4000, () => console.log('API listening on port 4000'));