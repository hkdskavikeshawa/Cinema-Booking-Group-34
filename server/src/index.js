import express from 'express';
import http from 'node:http';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server } from 'socket.io';

const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const app = express();
app.use(cors({ origin }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, db: mongoose.connection.readyState === 1 });
});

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