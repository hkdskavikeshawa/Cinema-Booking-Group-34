import http from 'node:http';
import { createApp, origin } from './app.js';
import { attachRealtime } from './realtime.js';

// Builds the HTTP server and the socket server together.
// index.js starts it, and the integration tests build it the same way.
export function buildServer() {
  const app = createApp();
  const server = http.createServer(app);
  const io = attachRealtime(server, origin);
  // Routes read the socket server with req.app.get('io') to broadcast seat changes.
  app.set('io', io);
  return { app, server, io };
}
