import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { buildServer } from '../../src/server.js';
import { connectTestDb, disconnectTestDb, makeScreening, tokenFor } from '../helpers/db.js';

let server;
let io;
let base;

before(async () => {
  await connectTestDb();
  ({ server, io } = buildServer());
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
});

after(async () => {
  io.close(); // closes the socket server and the HTTP server under it
  await disconnectTestDb();
});

// Resolves with the next payload for an event, or fails after a few seconds.
function nextEvent(socket, name, ms = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${name}`)), ms);
    socket.once(name, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

test('a hold made by one customer reaches every client in the room', async () => {
  const { screeningId, customers } = await makeScreening();
  const [holder] = customers;

  const viewerA = connect(base, { transports: ['websocket'], forceNew: true });
  const viewerB = connect(base, { transports: ['websocket'], forceNew: true });
  try {
    await Promise.all([nextEvent(viewerA, 'connect'), nextEvent(viewerB, 'connect')]);

    // Each join is acknowledged, so the server is in the room before the hold is made.
    await viewerA.timeout(2000).emitWithAck('join-screening', { screeningId });
    await viewerB.timeout(2000).emitWithAck('join-screening', { screeningId });

    const heardByA = nextEvent(viewerA, 'seat-held');
    const heardByB = nextEvent(viewerB, 'seat-held');

    const res = await fetch(`${base}/api/holds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenFor(holder)}`,
      },
      body: JSON.stringify({ screeningId, seats: ['A3'] }),
    });
    assert.equal(res.status, 201);

    assert.deepEqual((await heardByA).seats, ['A3']);
    assert.deepEqual((await heardByB).seats, ['A3']);
  } finally {
    viewerA.close();
    viewerB.close();
  }
});
