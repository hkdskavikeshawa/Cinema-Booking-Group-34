import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Booking from '../../src/models/Booking.js';
import SeatHold from '../../src/models/SeatHold.js';
import { buildServer } from '../../src/server.js';
import {
  holdSeats,
  confirmBooking,
  staffChangeSeats,
  staffDeleteBooking,
} from '../../src/services/seats.js';
import {
  chargeSandboxCard,
  sandboxChargeRefunded,
} from '../../src/services/paymentSandbox.js';
import {
  connectTestDb,
  disconnectTestDb,
  clearDb,
  makeScreening,
  tokenFor,
} from '../helpers/db.js';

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

beforeEach(clearDb);

// An expiry date two years from now, in MM/YY.
function futureExpiry() {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 2);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
}

const approvedCard = () => ({ number: '4242 4242 4242 4242', expiry: futureExpiry(), cvc: '123' });
const declinedCard = () => ({ number: '4000 0000 0000 0002', expiry: futureExpiry(), cvc: '123' });

// Test 1: A paid booking keeps a record of the payment, but not the card.
test('a booking paid by sandbox card stores the payment record and no card number', async () => {
  const { screeningId, customers } = await makeScreening({ customers: 1 });
  const customerId = String(customers[0]._id);
  await holdSeats({ screeningId, customerId, seats: ['A1'] });

  const payment = await chargeSandboxCard({ card: approvedCard(), amount: 10 });
  const booking = await confirmBooking({
    screeningId,
    customerId,
    seats: ['A1'],
    payment,
  });

  assert.equal(booking.status, 'confirmed');
  assert.equal(booking.payment.provider, 'sandbox');
  assert.equal(booking.payment.last4, '4242');
  assert.equal(booking.payment.amount, 10);
  assert.equal(booking.payment.chargeId, payment.chargeId);

  const stored = await Booking.findById(booking._id).lean();
  assert.ok(!JSON.stringify(stored).includes('4242424242424242'));
  assert.equal(stored.payment.cvc, undefined);
  assert.equal(stored.payment.number, undefined);
});

// Test 2: A payment for the wrong amount is refused, and the seats stay held for a retry.
test('a payment that does not match the total is refused and the seat stays held', async () => {
  const { screeningId, customers } = await makeScreening({ customers: 1 });
  const customerId = String(customers[0]._id);
  await holdSeats({ screeningId, customerId, seats: ['A2'] });

  const payment = await chargeSandboxCard({ card: approvedCard(), amount: 9.99 });

  await assert.rejects(
    confirmBooking({ screeningId, customerId, seats: ['A2'], payment }),
    { status: 409, message: /price changed/i }
  );

  assert.equal(await Booking.countDocuments({ screening: screeningId }), 0);
  assert.equal(
    await SeatHold.countDocuments({ screening: screeningId, seat: 'A2' }),
    1
  );
});

// Test 3: A booking cannot be confirmed without a payment.
test('a booking without a payment is refused', async () => {
  const { screeningId, customers } = await makeScreening({ customers: 1 });
  const customerId = String(customers[0]._id);
  await holdSeats({ screeningId, customerId, seats: ['A3'] });

  await assert.rejects(
    confirmBooking({ screeningId, customerId, seats: ['A3'] }),
    { status: 400, message: /payment is needed/i }
  );

  assert.equal(await Booking.countDocuments({ screening: screeningId }), 0);
});

// Test 4: A paid booking keeps its total, so seats cannot be added or removed.
test('staff cannot change the number of seats on a paid booking, but can swap one seat', async () => {
  const { screeningId, customers } = await makeScreening({ customers: 1 });
  const customerId = String(customers[0]._id);
  await holdSeats({ screeningId, customerId, seats: ['B1'] });

  const payment = await chargeSandboxCard({ card: approvedCard(), amount: 10 });
  const booking = await confirmBooking({
    screeningId,
    customerId,
    seats: ['B1'],
    payment,
  });

  await assert.rejects(
    staffChangeSeats({
      bookingId: booking._id,
      seats: ['B1', 'B2'],
      holderId: customerId,
    }),
    { status: 409, message: /paid online/i }
  );

  // Swapping B1 for B2 keeps the total at 10, so it is allowed.
  const changed = await staffChangeSeats({
    bookingId: booking._id,
    seats: ['B2'],
    holderId: customerId,
  });
  assert.deepEqual(changed.booking.seats, ['B2']);
  assert.equal(changed.booking.total, 10);
});

// Test 5: Deleting a paid booking gives the payment back.
test('deleting a paid booking gives back its sandbox payment', async () => {
  const { screeningId, customers } = await makeScreening({ customers: 1 });
  const customerId = String(customers[0]._id);
  await holdSeats({ screeningId, customerId, seats: ['C1'] });

  const payment = await chargeSandboxCard({ card: approvedCard(), amount: 10 });
  const booking = await confirmBooking({
    screeningId,
    customerId,
    seats: ['C1'],
    payment,
  });

  assert.equal(sandboxChargeRefunded(payment.chargeId), false);
  await staffDeleteBooking({ bookingId: booking._id });
  assert.equal(sandboxChargeRefunded(payment.chargeId), true);
});

// Test 6: The customer route. A declined card books nothing.
test('POST /api/bookings: a declined card returns 402 and books nothing', async () => {
  const { screeningId, customers } = await makeScreening({ customers: 1 });
  const customer = customers[0];
  await holdSeats({ screeningId, customerId: String(customer._id), seats: ['D1'] });

  const res = await fetch(`${base}/api/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenFor(customer)}`,
    },
    body: JSON.stringify({
      screeningId,
      seats: ['D1'],
      termsAccepted: true,
      card: declinedCard(),
    }),
  });

  assert.equal(res.status, 402);
  assert.match((await res.json()).error, /declined/i);
  assert.equal(await Booking.countDocuments({ screening: screeningId }), 0);

  // The seat is still held, so the customer can try another card.
  assert.equal(
    await SeatHold.countDocuments({ screening: screeningId, seat: 'D1' }),
    1
  );
});

// Test 7: The customer route. An approved card books the seats, and the hold is used up.
test('POST /api/bookings: an approved card books the seats with the server price', async () => {
  const { screeningId, customers } = await makeScreening({ customers: 1 });
  const customer = customers[0];
  const token = tokenFor(customer);
  await holdSeats({ screeningId, customerId: String(customer._id), seats: ['E1'] });

  const res = await fetch(`${base}/api/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      screeningId,
      seats: ['E1'],
      termsAccepted: true,
      card: approvedCard(),
    }),
  });

  assert.equal(res.status, 201);
  const booking = await res.json();
  assert.equal(booking.status, 'confirmed');
  assert.equal(booking.total, 10);
  assert.equal(booking.payment.provider, 'sandbox');
  assert.equal(booking.payment.last4, '4242');
  assert.equal(await Booking.countDocuments({ screening: screeningId }), 1);
  assert.equal(await SeatHold.countDocuments({ screening: screeningId }), 0);

  // Asking again for a seat that is already booked is refused before any charge.
  const again = await fetch(`${base}/api/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      screeningId,
      seats: ['E1'],
      termsAccepted: true,
      card: approvedCard(),
    }),
  });

  assert.equal(again.status, 409);
  assert.equal(await Booking.countDocuments({ screening: screeningId }), 1);
});

// Test 8: The terms must be accepted before anything else happens.
test('POST /api/bookings: without accepted terms nothing is charged or booked', async () => {
  const { screeningId, customers } = await makeScreening({ customers: 1 });
  const customer = customers[0];
  await holdSeats({ screeningId, customerId: String(customer._id), seats: ['A4'] });

  const res = await fetch(`${base}/api/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenFor(customer)}`,
    },
    body: JSON.stringify({
      screeningId,
      seats: ['A4'],
      termsAccepted: false,
      card: approvedCard(),
    }),
  });

  assert.equal(res.status, 400);
  assert.equal(await Booking.countDocuments({ screening: screeningId }), 0);
});