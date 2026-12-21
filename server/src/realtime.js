import { Server } from 'socket.io';

// Every screening has one room. Clients join it, and the server sends seat changes to it.
export const screeningRoom = (screeningId) => `screening:${screeningId}`;

// Creates the Socket.IO server on top of the HTTP server.
export function attachRealtime(httpServer, origin) {
  const io = new Server(httpServer, { cors: { origin } });

  io.on('connection', (socket) => {
    socket.emit('hello', { message: 'socket connected' });

    // The acknowledgement tells the client the join has happened.
    socket.on('join-screening', ({ screeningId } = {}, ack) => {
      const ok = Boolean(screeningId);
      if (ok) socket.join(screeningRoom(screeningId));
      if (typeof ack === 'function') ack({ ok });
    });
  });

  return io;
}

// Tells everyone watching a screening that some seats changed.
// Only seat labels are sent. An event never says who holds a seat.
export function broadcastSeats(io, screeningId, event, seats) {
  if (!io) return;
  io.to(screeningRoom(screeningId)).emit(event, { screeningId, seats });
}
