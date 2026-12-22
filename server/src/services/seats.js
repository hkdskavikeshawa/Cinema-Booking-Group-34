import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Screening from '../models/Screening.js';
import SeatHold from '../models/SeatHold.js';
import Booking from '../models/Booking.js';
import Snack from '../models/Snack.js';
import Promotion from '../models/Promotion.js';
import { HttpError } from '../routes/crud.js';

import {
  buildSnackLines,
  findPromo,
  calculateTotals,
  roundMoney,
} from './pricing.js';

import { refundSandboxCharge } from './paymentSandbox.js';

// How long a hold lasts before the seat is free again.
export const HOLD_MINUTES = 5;
const MAX_SEATS_PER_REQUEST = 10;

// Turns a screen layout into seat labels.
export function seatLabels(screen) {
  return screen.layout.flatMap(({ row, seats }) =>
    Array.from(
      { length: seats },
      (_, i) => `${row}${i + 1}`
    )
  );
}

// Validate selected seats.
function checkSeatList(seats) {
  if (!Array.isArray(seats) || seats.length === 0) {
    throw new HttpError(400, 'Choose at least one seat');
  }

  if (seats.length > MAX_SEATS_PER_REQUEST) {
    throw new HttpError(
      400,
      `You can choose up to ${MAX_SEATS_PER_REQUEST} seats at once`
    );
  }

  if (new Set(seats).size !== seats.length) {
    throw new HttpError(
      400,
      'The same seat was listed twice'
    );
  }
}

// Load a screening that has not started.
async function loadOpenScreening(screeningId) {
  const screening = await Screening.findById(
    screeningId
  ).populate('screen');

  if (!screening) {
    throw new HttpError(404, 'Screening not found');
  }

  if (screening.startsAt <= new Date()) {
    throw new HttpError(
      409,
      'This screening has already started'
    );
  }

  return screening;
}

// Check that selected seats exist in the screen.
function checkSeatsExist(screening, seats) {
  const valid = new Set(
    seatLabels(screening.screen)
  );

  const unknown = seats.find(
    (seat) => !valid.has(seat)
  );

  if (unknown) {
    throw new HttpError(
      400,
      `Seat ${unknown} does not exist in this screen`
    );
  }
}

// Checks the seats, showtime and holds before a customer is charged. Saves nothing.
// confirmBooking checks again inside its transaction, because a seat can be taken in the meantime.
export async function assertReadyToBuy({
  screeningId,
  customerId,
  seats,
}) {
  checkSeatList(seats);

  const screening = await loadOpenScreening(
    screeningId
  );

  checkSeatsExist(screening, seats);

  const heldByMe = await SeatHold.countDocuments({
    screening: screeningId,
    customer: customerId,
    seat: { $in: seats },
    expiresAt: { $gt: new Date() },
  });

  if (heldByMe !== seats.length) {
    throw new HttpError(
      409,
      'Some seats are no longer held by you. Choose them again.'
    );
  }

  const taken = await Booking.exists({
    screening: screeningId,
    status: 'confirmed',
    seats: { $in: seats },
  });

  if (taken) {
    throw new HttpError(409, 'seat taken');
  }
}

// Hold seats for one customer.
export async function holdSeats({
  screeningId,
  customerId,
  seats,
}) {
  checkSeatList(seats);

  const screening = await loadOpenScreening(
    screeningId
  );

  checkSeatsExist(screening, seats);

  const now = new Date();

  const expiresAt = new Date(
    now.getTime() + HOLD_MINUTES * 60_000
  );

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      // Remove expired holds.
      await SeatHold.deleteMany(
        {
          screening: screeningId,
          seat: { $in: seats },
          expiresAt: { $lte: now },
        },
        { session }
      );

      // Confirmed bookings also block seats.
      const booked = await Booking.exists({
        screening: screeningId,
        status: 'confirmed',
        seats: { $in: seats },
      }).session(session);

      if (booked) {
        throw new HttpError(409, 'seat taken');
      }

      // Unique index prevents duplicate seat holds.
      await SeatHold.insertMany(
        seats.map((seat) => ({
          screening: screeningId,
          seat,
          customer: customerId,
          expiresAt,
        })),
        { session }
      );
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new HttpError(409, 'seat taken');
    }

    throw err;
  } finally {
    await session.endSession();
  }

  return {
    screeningId,
    seats,
    expiresAt,
  };
}

// Release only seats held by this customer.
export async function releaseSeats({
  screeningId,
  customerId,
  seats,
}) {
  checkSeatList(seats);

  const mine = await SeatHold.find({
    screening: screeningId,
    customer: customerId,
    seat: { $in: seats },
  }).lean();

  if (mine.length === 0) {
    return [];
  }

  await SeatHold.deleteMany({
    _id: {
      $in: mine.map((h) => h._id),
    },
  });

  return mine.map((h) => h.seat);
}

// Get the live seat map for a screening.
export async function seatMap({
  screeningId,
  customerId,
}) {
  const screening = await Screening.findById(
    screeningId
  ).populate('screen');

  if (!screening) {
    throw new HttpError(404, 'Screening not found');
  }

  const now = new Date();

  const [holds, bookings] = await Promise.all([
    SeatHold.find({
      screening: screeningId,
      expiresAt: { $gt: now },
    }).lean(),

    Booking.find({
      screening: screeningId,
      status: 'confirmed',
    }).lean(),
  ]);

  const booked = new Set();
  const yours = new Set();

  for (const b of bookings) {
    const set =
      String(b.customer) === String(customerId)
        ? yours
        : booked;

    for (const seat of b.seats) {
      set.add(seat);
    }
  }

  const holdBySeat = new Map(
    holds.map((h) => [h.seat, h])
  );

  const mine = holds.filter(
    (h) => String(h.customer) === String(customerId)
  );

  const seats = seatLabels(screening.screen).map(
    (seat) => {
      if (yours.has(seat)) {
        return { seat, state: 'yours' };
      }

      if (booked.has(seat)) {
        return { seat, state: 'booked' };
      }

      const hold = holdBySeat.get(seat);

      if (!hold) {
        return { seat, state: 'free' };
      }

      return {
        seat,
        state:
          String(hold.customer) === String(customerId)
            ? 'mine'
            : 'held',
      };
    }
  );

  return {
    screeningId,
    holdMinutes: HOLD_MINUTES,

    myExpiresAt: mine.length
      ? new Date(
          Math.min(...mine.map((h) => h.expiresAt))
        )
      : null,

    seats,
  };
}

// ==================================================
// STAGE 6: Confirm booking with snacks and promo codes
// ==================================================

export async function confirmBooking({
  screeningId,
  customerId,
  seats,
  guest,
  holderId,
  snacks = [],
  promoCode = '',
  payment,
}) {
  checkSeatList(seats);

  // Every booking needs a payment: a sandbox charge from checkout, or 'counter' for a desk payment by staff.
  if (!['sandbox', 'counter'].includes(payment?.provider)) {
    throw new HttpError(400, 'A payment is needed to confirm a booking');
  }

  const screening = await loadOpenScreening(
    screeningId
  );

  checkSeatsExist(screening, seats);

  // Supports registered customers and walk-in guests.
  const holder = holderId ?? customerId;

  const reference =
    `BK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  // Get actual snack prices and promotion from DB.
  const snackLines = await buildSnackLines(snacks);
  const promo = await findPromo(promoCode);

  // Calculate all prices on the server.
  const totals = calculateTotals({
    price: screening.price,
    seatCount: seats.length,
    snackLines,
    promo,
  });

  // A sandbox charge must equal the total just calculated. If it does not, nothing is booked and the route refunds the charge.
  if (
    payment.provider === 'sandbox' &&
    roundMoney(payment.amount) !== totals.total
  ) {
    throw new HttpError(
      409,
      'The price changed while you were paying. Check the total and try again.'
    );
  }

  // The payment saved with the booking. Card numbers and security codes are never stored.
  const paymentRecord = {
    provider: payment.provider,
    chargeId: payment.chargeId,
    last4: payment.last4,
    amount: totals.total,
    paidAt: payment.paidAt ?? new Date(),
  };

  const session = await mongoose.startSession();

  try {
    let booking;

    await session.withTransaction(async () => {
      const now = new Date();

      // Check whether all selected seats are still held.
      const myHolds = await SeatHold.find({
        screening: screeningId,
        customer: holder,
        seat: { $in: seats },
        expiresAt: { $gt: now },
      })
        .session(session)
        .lean();

      if (myHolds.length !== seats.length) {
        throw new HttpError(
          409,
          'Some seats are no longer held by you. Choose them again.'
        );
      }

      // STAGE 6: Decrease snack stock atomically.
      for (const line of snackLines) {
        const result = await Snack.updateOne(
          {
            _id: line.snack,
            stock: { $gte: line.quantity },
          },
          {
            $inc: {
              stock: -line.quantity,
            },
          },
          { session }
        );

        if (result.modifiedCount !== 1) {
          throw new HttpError(
            409,
            `${line.name} sold out while you were checking out. Lower the quantity or remove it.`
          );
        }
      }

      // STAGE 6: Increase promotion usage atomically.
      if (promo) {
        const result = await Promotion.updateOne(
          {
            _id: promo._id,
            isActive: true,

            $expr: {
              $lt: ['$uses', '$maxUses'],
            },

            $or: [
              { expiresAt: null },
              { expiresAt: { $gt: now } },
            ],
          },
          {
            $inc: {
              uses: 1,
            },
          },
          { session }
        );

        if (result.modifiedCount !== 1) {
          throw new HttpError(
            409,
            'This promo code has just run out. Remove it and try again.'
          );
        }
      }

      // Remove temporary seat holds.
      await SeatHold.deleteMany(
        {
          _id: {
            $in: myHolds.map((h) => h._id),
          },
        },
        { session }
      );

      // Save the completed booking.
      [booking] = await Booking.create(
        [
          {
            reference,
            screening: screeningId,
            customer: customerId,
            guest,
            seats,

            // Stage 6 checkout information.
            snacks: snackLines,
            promoCode: promo ? promo.code : null,
            seatsTotal: totals.seatsTotal,
            snacksTotal: totals.snacksTotal,
            discount: totals.discount,
            total: totals.total,
            payment: paymentRecord,

            status: 'confirmed',
          },
        ],
        { session }
      );
    });

    return booking;
  } finally {
    await session.endSession();
  }
}

// ==================================================
// STAGE 5: Preserve staff seat hold functionality
// ==================================================

async function takeOverHolds({
  screeningId,
  seats,
  holderId,
  holder,
}) {
  if (
    holderId &&
    String(holderId) !== String(holder)
  ) {
    await SeatHold.updateMany(
      {
        screening: screeningId,
        seat: { $in: seats },
        customer: holderId,
      },
      {
        $set: {
          customer: holder,
        },
      }
    );
  }

  const held = await SeatHold.find({
    screening: screeningId,
    seat: { $in: seats },
    customer: holder,
    expiresAt: { $gt: new Date() },
  }).distinct('seat');

  const missing = seats.filter(
    (seat) => !held.includes(seat)
  );

  if (missing.length > 0) {
    await holdSeats({
      screeningId,
      customerId: holder,
      seats: missing,
    });
  }

  return missing;
}

// Staff can book seats for registered customers
// or walk-in guests without accounts.
export async function staffCreateBooking({
  screeningId,
  customerId,
  guest,
  holderId,
  seats,
}) {
  checkSeatList(seats);

  const holder = customerId ?? holderId;

  if (!holder) {
    throw new HttpError(
      400,
      'A booking needs a customer account or a walk-in name'
    );
  }

  const added = await takeOverHolds({
    screeningId,
    seats,
    holderId,
    holder,
  });

  try {
    return await confirmBooking({
      screeningId,
      customerId,
      guest,
      holderId: holder,
      seats,
      // Staff bookings are paid at the desk, so no card is charged.
      payment: { provider: 'counter' },
    });
  } catch (err) {
    if (added.length > 0) {
      await releaseSeats({
        screeningId,
        customerId: holder,
        seats: added,
      });
    }

    throw err;
  }
}

// ==================================================
// STAGE 6: Staff booking edit with updated totals
// ==================================================

export async function staffChangeSeats({
  bookingId,
  seats,
  holderId,
}) {
  checkSeatList(seats);

  const booking = await Booking.findById(
    bookingId
  );

  if (!booking) {
    throw new HttpError(404, 'Booking not found');
  }

  if (booking.status !== 'confirmed') {
    throw new HttpError(
      409,
      `A ${booking.status} booking cannot be changed`
    );
  }

  const screening = await loadOpenScreening(
    booking.screening
  );

  checkSeatsExist(screening, seats);

  const screeningId = String(booking.screening);

  const customerId = booking.customer
    ? String(booking.customer)
    : holderId;

  if (!customerId) {
    throw new HttpError(
      400,
      'A staff member must change a walk-in booking'
    );
  }

  // A booking paid online keeps its total. Changing the number of seats would leave the money taken
  // and the total out of step, so staff must delete the booking and book again.
  if (booking.payment?.provider === 'sandbox') {
    const nextTotal = roundMoney(
      Math.max(
        0,
        roundMoney(screening.price * seats.length) +
          (booking.snacksTotal ?? 0) -
          (booking.discount ?? 0)
      )
    );

    if (nextTotal !== roundMoney(booking.payment.amount)) {
      throw new HttpError(
        409,
        'This booking was paid online, so its total cannot change. Delete it and book again.'
      );
    }
  }

  const added = seats.filter(
    (seat) => !booking.seats.includes(seat)
  );

  const released = booking.seats.filter(
    (seat) => !seats.includes(seat)
  );

  // Preserve existing staff seat hold behaviour.
  const newlyHeld =
    added.length > 0
      ? await takeOverHolds({
          screeningId,
          seats: added,
          holderId,
          holder: customerId,
        })
      : [];

  try {
    // Recalculate the seat total.
    const seatsTotal = roundMoney(
      screening.price * seats.length
    );

    booking.seats = seats;
    booking.seatsTotal = seatsTotal;

    // Keep the original snack total and discount.
    booking.total = roundMoney(
      Math.max(
        0,
        seatsTotal +
          (booking.snacksTotal ?? 0) -
          (booking.discount ?? 0)
      )
    );

    await booking.save();
  } catch (err) {
    if (newlyHeld.length > 0) {
      await releaseSeats({
        screeningId,
        customerId,
        seats: newlyHeld,
      });
    }

    throw err;
  }

  if (added.length > 0) {
    await SeatHold.deleteMany({
      screening: screeningId,
      customer: customerId,
      seat: {
        $in: added,
      },
    });
  }

  return {
    booking,
    added,
    released,
  };
}

// ==================================================
// STAGE 6: Delete booking and restore snack stock
// ==================================================

export async function staffDeleteBooking({
  bookingId,
}) {
  const session = await mongoose.startSession();

  try {
    let deleted;

    await session.withTransaction(async () => {
      deleted = await Booking.findByIdAndDelete(
        bookingId,
        { session }
      );

      if (!deleted) {
        throw new HttpError(
          404,
          'Booking not found'
        );
      }

      // Restore purchased snacks to stock.
      for (const line of deleted.snacks ?? []) {
        // Older bookings may not contain a snack ID.
        if (line.snack) {
          await Snack.updateOne(
            {
              _id: line.snack,
            },
            {
              $inc: {
                stock: line.quantity,
              },
            },
            { session }
          );
        }
      }

      // Promotion uses are intentionally not restored.
    });

    // Give back a sandbox test payment for the deleted booking.
    if (deleted.payment?.provider === 'sandbox') {
      await refundSandboxCharge(deleted.payment.chargeId);
    }

    return deleted;
  } finally {
    await session.endSession();
  }
}