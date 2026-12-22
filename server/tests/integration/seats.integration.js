import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import SeatHold from '../../src/models/SeatHold.js';
import {
  holdSeats,
  confirmBooking,
  staffCreateBooking,
  staffChangeSeats,
  staffDeleteBooking,
} from '../../src/services/seats.js';
import { connectTestDb, disconnectTestDb, clearDb, makeScreening } from '../helpers/db.js';

before(connectTestDb);
after(disconnectTestDb);
beforeEach(clearDb);

test('two simultaneous holds on one seat: exactly one succeeds', async () => {
  // Repeat the race. One round can pass by luck if one request finishes before the other starts.
  for (let round = 1; round <= 20; round++) {
    const { screeningId, customers } = await makeScreening();
    const results = await Promise.allSettled(
      customers.map((c) => holdSeats({ screeningId, customerId: String(c._id), seats: ['A1'] }))
    );
    const won = results.filter((r) => r.status === 'fulfilled');
    const lost = results.filter((r) => r.status === 'rejected');
    assert.equal(won.length, 1, `round ${round}: expected one winner`);
    assert.equal(lost.length, 1, `round ${round}: expected one loser`);
    assert.equal(lost[0].reason.status, 409, `round ${round}: the loser should get 409`);
    assert.equal(await SeatHold.countDocuments({ screening: screeningId, seat: 'A1' }), 1);
  }
});

test('an expired hold does not block a new hold', async () => {
  const { screeningId, customers } = await makeScreening();
  await SeatHold.create({
    screening: screeningId,
    seat: 'B1',
    customer: customers[0]._id,
    expiresAt: new Date(Date.now() - 60_000),
  });
  const result = await holdSeats({
    screeningId,
    customerId: String(customers[1]._id),
    seats: ['B1'],
  });
  assert.deepEqual(result.seats, ['B1']);
});

test('an expired hold cannot be confirmed', async () => {
  const { screeningId, customers } = await makeScreening();
  const [customer] = customers;
  await SeatHold.create({
    screening: screeningId,
    seat: 'C1',
    customer: customer._id,
    expiresAt: new Date(Date.now() - 60_000),
  });
  await assert.rejects(
    confirmBooking({
      screeningId,
      customerId: String(customer._id),
      seats: ['C1'],
      payment: { provider: 'counter' },
    }),
    { status: 409 }
  );
});

test('a confirmed seat cannot be held again', async () => {
  const { screeningId, customers } = await makeScreening();
  const [first, second] = customers;
  await holdSeats({ screeningId, customerId: String(first._id), seats: ['A2'] });
  const booking = await confirmBooking({
    screeningId,
    customerId: String(first._id),
    seats: ['A2'],
    payment: { provider: 'counter' },
  });
  assert.equal(booking.status, 'confirmed');
  assert.equal(booking.total, 10);
  await assert.rejects(
    holdSeats({ screeningId, customerId: String(second._id), seats: ['A2'] }),
    { status: 409 }
  );
});

test('staff can add, change and delete a booking, and the seats are freed', async () => {
  const { screeningId, customers } = await makeScreening();
  const [customer, other] = customers;

  const booking = await staffCreateBooking({
    screeningId,
    customerId: String(customer._id),
    seats: ['D1', 'D2'],
  });
  assert.equal(booking.total, 20);

  const changed = await staffChangeSeats({
    bookingId: String(booking._id),
    seats: ['D2', 'D3'],
  });
  assert.deepEqual(changed.added, ['D3']);
  assert.deepEqual(changed.released, ['D1']);
  assert.equal(changed.booking.total, 20);

  await staffDeleteBooking({ bookingId: String(booking._id) });

  // All three seats are free again, so another customer can hold them.
  const result = await holdSeats({
    screeningId,
    customerId: String(other._id),
    seats: ['D1', 'D2', 'D3'],
  });
  assert.deepEqual(result.seats, ['D1', 'D2', 'D3']);
});

test('staff cannot book a seat that a customer is holding', async () => {
  const { screeningId, customers } = await makeScreening();
  const [holder, buyer] = customers;
  await holdSeats({ screeningId, customerId: String(holder._id), seats: ['E1'] });
  await assert.rejects(
    staffCreateBooking({ screeningId, customerId: String(buyer._id), seats: ['E1'] }),
    { status: 409 }
  );
});

test('staff can book, change and delete a walk-in with no account', async () => {
  const { screeningId, customers } = await makeScreening();
  // The first person acts as the staff member. The second is an online customer.
  const [staff, customer] = customers;
  const booking = await staffCreateBooking({
    screeningId,
    guest: { name: 'Walk In', email: 'Walk.In@Test.com' },
    holderId: String(staff._id),
    seats: ['C2', 'C3'],
  });
  assert.equal(booking.customer, undefined);
  assert.equal(booking.guest.name, 'Walk In');
  assert.equal(booking.guest.email, 'walk.in@test.com');
  assert.equal(booking.total, 20);
  // The staff member's holds were turned into the booking, so none are left.
  assert.equal(await SeatHold.countDocuments({ screening: screeningId }), 0);

  const changed = await staffChangeSeats({
    bookingId: String(booking._id),
    seats: ['C3', 'C4'],
    holderId: String(staff._id),
  });
  assert.deepEqual(changed.added, ['C4']);
  assert.deepEqual(changed.released, ['C2']);

  // C4 now belongs to the walk-in, so an online customer cannot hold it.
  await assert.rejects(
    holdSeats({ screeningId, customerId: String(customer._id), seats: ['C4'] }),
    { status: 409 }
  );

  await staffDeleteBooking({ bookingId: String(booking._id) });
  const result = await holdSeats({
    screeningId,
    customerId: String(customer._id),
    seats: ['C2', 'C3', 'C4'],
  });
  assert.deepEqual(result.seats, ['C2', 'C3', 'C4']);
});

test('seats that staff hold while choosing can be booked for a customer', async () => {
  const { screeningId, customers } = await makeScreening({ customers: 3 });
  const [staff, customer, other] = customers;
  // Staff click D4 and D5 in the form: they are held, so nobody else can take them.
  await holdSeats({ screeningId, customerId: String(staff._id), seats: ['D4', 'D5'] });
  await assert.rejects(
    holdSeats({ screeningId, customerId: String(other._id), seats: ['D4'] }),
    { status: 409 }
  );
  // The booking takes over the staff member's holds.
  const booking = await staffCreateBooking({
    screeningId,
    customerId: String(customer._id),
    holderId: String(staff._id),
    seats: ['D4', 'D5'],
  });
  assert.equal(String(booking.customer), String(customer._id));
  assert.deepEqual(booking.seats, ['D4', 'D5']);
  assert.equal(await SeatHold.countDocuments({ screening: screeningId }), 0);
});