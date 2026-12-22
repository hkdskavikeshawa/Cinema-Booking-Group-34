import {
  test,
  before,
  after,
  beforeEach,
} from 'node:test';

import assert from 'node:assert/strict';

import Snack from '../../src/models/Snack.js';
import Promotion from '../../src/models/Promotion.js';
import Booking from '../../src/models/Booking.js';
import SeatHold from '../../src/models/SeatHold.js';

import {
  holdSeats,
  confirmBooking,
  staffDeleteBooking,
} from '../../src/services/seats.js';

import {
  connectTestDb,
  disconnectTestDb,
  clearDb,
  makeScreening,
} from '../helpers/db.js';

// Desk payment, so these tests check stock and promotions without a card.
const COUNTER = { provider: 'counter' };

// Setup and clean the test database.
before(connectTestDb);
after(disconnectTestDb);
beforeEach(clearDb);

// TEST 1: Two customers try to buy the last snack.
test('two customers buy the last popcorn: only one succeeds', async () => {
  for (let round = 1; round <= 10; round++) {
    const popcorn = await Snack.create({
      name: `Popcorn ${round}`,
      price: 4.5,
      stock: 1,
    });

    const promo = await Promotion.create({
      code: `RACE${round}`,
      percentOff: 10,
      maxUses: 5,
    });

    const { screeningId, customers } =
      await makeScreening({ customers: 2 });

    const seatFor = (i) => `A${i + 1}`;

    for (let i = 0; i < customers.length; i++) {
      await holdSeats({
        screeningId,
        customerId: String(customers[i]._id),
        seats: [seatFor(i)],
      });
    }

    const results = await Promise.allSettled(
      customers.map((customer, i) =>
        confirmBooking({
          screeningId,
          customerId: String(customer._id),
          seats: [seatFor(i)],
          payment: COUNTER,
          snacks: [
            {
              snackId: String(popcorn._id),
              quantity: 1,
            },
          ],
          promoCode: promo.code,
        })
      )
    );

    const won = results.filter(
      (r) => r.status === 'fulfilled'
    );

    const lost = results.filter(
      (r) => r.status === 'rejected'
    );

    assert.equal(won.length, 1);
    assert.equal(lost.length, 1);
    assert.equal(lost[0].reason.status, 409);

    // Only one snack was sold.
    const updatedSnack =
      await Snack.findById(popcorn._id);

    assert.equal(updatedSnack.stock, 0);

    // Only one promotion use was counted.
    const updatedPromo =
      await Promotion.findById(promo._id);

    assert.equal(updatedPromo.uses, 1);

    // Only one booking was created.
    assert.equal(
      await Booking.countDocuments({
        screening: screeningId,
      }),
      1
    );

    // The unsuccessful customer keeps their seat hold.
    const winnerId = String(won[0].value.customer);

    const loserIndex = customers.findIndex(
      (c) => String(c._id) !== winnerId
    );

    assert.equal(
      await SeatHold.countDocuments({
        screening: screeningId,
        seat: seatFor(loserIndex),
      }),
      1
    );
  }
});

// TEST 2: Two customers try to use the final promotion.
test('a promo code with one use left: only one customer can use it', async () => {
  for (let round = 1; round <= 10; round++) {
    const promo = await Promotion.create({
      code: `LAST${round}`,
      percentOff: 20,
      maxUses: 1,
    });

    const snack = await Snack.create({
      name: `Promo Snack ${round}`,
      price: 4.5,
      stock: 2,
    });

    const { screeningId, customers } =
      await makeScreening({ customers: 2 });

    const seatFor = (i) => `B${i + 1}`;

    for (let i = 0; i < customers.length; i++) {
      await holdSeats({
        screeningId,
        customerId: String(customers[i]._id),
        seats: [seatFor(i)],
      });
    }

    const results = await Promise.allSettled(
      customers.map((customer, i) =>
        confirmBooking({
          screeningId,
          customerId: String(customer._id),
          seats: [seatFor(i)],
          payment: COUNTER,
          snacks: [
            {
              snackId: String(snack._id),
              quantity: 1,
            },
          ],
          promoCode: promo.code,
        })
      )
    );

    const won = results.filter(
      (r) => r.status === 'fulfilled'
    );

    const lost = results.filter(
      (r) => r.status === 'rejected'
    );

    assert.equal(won.length, 1);
    assert.equal(lost.length, 1);

    // The promo can be rejected before or during
    // the transaction, depending on request timing.
    assert.ok(
      [400, 409].includes(lost[0].reason.status)
    );

    assert.match(
      lost[0].reason.message,
      /promo code.*run out/i
    );

    const updatedPromo =
      await Promotion.findById(promo._id);

    assert.equal(updatedPromo.uses, 1);

    // Only the successful booking consumes snack stock.
    assert.equal(
      (await Snack.findById(snack._id)).stock,
      1
    );

    assert.equal(
      await Booking.countDocuments({
        screening: screeningId,
      }),
      1
    );

    const winnerId = String(won[0].value.customer);

    const loserIndex = customers.findIndex(
      (c) => String(c._id) !== winnerId
    );

    assert.equal(
      await SeatHold.countDocuments({
        screening: screeningId,
        seat: seatFor(loserIndex),
      }),
      1
    );
  }
});

// TEST 3: The server ignores prices sent by the browser.
test('the server calculates the correct total and ignores client prices', async () => {
  const popcorn = await Snack.create({
    name: 'Popcorn',
    price: 4.5,
    stock: 5,
  });

  await Promotion.create({
    code: 'SAVE20',
    percentOff: 20,
    maxUses: 2,
  });

  const { screeningId, customers } =
    await makeScreening({ customers: 1 });

  const customerId = String(customers[0]._id);

  await holdSeats({
    screeningId,
    customerId,
    seats: ['C1', 'C2'],
  });

  const booking = await confirmBooking({
    screeningId,
    customerId,
    seats: ['C1', 'C2'],
    payment: COUNTER,
    snacks: [
      {
        snackId: String(popcorn._id),
        quantity: 2,

        // This fake price must be ignored.
        price: 0.01,
      },
    ],
    promoCode: 'save20',
  });

  assert.equal(booking.seatsTotal, 20);
  assert.equal(booking.snacksTotal, 9);
  assert.equal(booking.discount, 5.8);
  assert.equal(booking.total, 23.2);
  assert.equal(booking.promoCode, 'SAVE20');

  assert.equal(booking.snacks[0].name, 'Popcorn');
  assert.equal(booking.snacks[0].price, 4.5);

  const updatedSnack =
    await Snack.findById(popcorn._id);

  assert.equal(updatedSnack.stock, 3);

  assert.equal(
    await SeatHold.countDocuments({
      screening: screeningId,
    }),
    0
  );
});

// TEST 4: Staff delete a booking and restore snacks.
test('staff deleting a booking restores snack stock', async () => {
  const popcorn = await Snack.create({
    name: 'Popcorn',
    price: 4.5,
    stock: 5,
  });

  const { screeningId, customers } =
    await makeScreening({ customers: 1 });

  const customerId = String(customers[0]._id);

  await holdSeats({
    screeningId,
    customerId,
    seats: ['D1'],
  });

  const booking = await confirmBooking({
    screeningId,
    customerId,
    seats: ['D1'],
    payment: COUNTER,
    snacks: [
      {
        snackId: String(popcorn._id),
        quantity: 3,
      },
    ],
  });

  // Stock decreases from 5 to 2.
  assert.equal(
    (await Snack.findById(popcorn._id)).stock,
    2
  );

  await staffDeleteBooking({
    bookingId: booking._id,
  });

  // Stock returns from 2 to 5.
  assert.equal(
    (await Snack.findById(popcorn._id)).stock,
    5
  );

  assert.equal(
    await Booking.countDocuments({}),
    0
  );
});