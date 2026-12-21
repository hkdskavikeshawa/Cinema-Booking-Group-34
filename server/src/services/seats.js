import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Screening from '../models/Screening.js';
import SeatHold from '../models/SeatHold.js';
import Booking from '../models/Booking.js';
import { HttpError } from '../routes/crud.js';

// How long a hold lasts before the seat is free again.
export const HOLD_MINUTES = 5;
const MAX_SEATS_PER_REQUEST = 10;

// Turns a screen layout into seat labels. Row A with 3 seats gives A1, A2, A3.
export function seatLabels(screen) {
  return screen.layout.flatMap(({ row, seats }) =>
    Array.from({ length: seats }, (_, i) => `${row}${i + 1}`)
  );
}

function checkSeatList(seats) {
  if (!Array.isArray(seats) || seats.length === 0) {
    throw new HttpError(400, 'Choose at least one seat');
  }
  if (seats.length > MAX_SEATS_PER_REQUEST) {
    throw new HttpError(400, `You can choose up to ${MAX_SEATS_PER_REQUEST} seats at once`);
  }
  if (new Set(seats).size !== seats.length) {
    throw new HttpError(400, 'The same seat was listed twice');
  }
}

// Loads the screening with its screen. Screenings that have started are refused.
async function loadOpenScreening(screeningId) {
  const screening = await Screening.findById(screeningId).populate('screen');
  if (!screening) throw new HttpError(404, 'Screening not found');
  if (screening.startsAt <= new Date()) {
    throw new HttpError(409, 'This screening has already started');
  }
  return screening;
}

function checkSeatsExist(screening, seats) {
  const valid = new Set(seatLabels(screening.screen));
  const unknown = seats.find((seat) => !valid.has(seat));
  if (unknown) throw new HttpError(400, `Seat ${unknown} does not exist in this screen`);
}

// Holds seats for one customer. Either every seat is held, or none is.
export async function holdSeats({ screeningId, customerId, seats }) {
  checkSeatList(seats);
  const screening = await loadOpenScreening(screeningId);
  checkSeatsExist(screening, seats);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + HOLD_MINUTES * 60_000);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // Expired holds go first, so an old hold never blocks a seat.
      // The TTL index also deletes them, but it runs only about once a minute.
      await SeatHold.deleteMany(
        { screening: screeningId, seat: { $in: seats }, expiresAt: { $lte: now } },
        { session }
      );

      // A confirmed booking also blocks the seat.
      const booked = await Booking.exists({
        screening: screeningId,
        status: 'confirmed',
        seats: { $in: seats },
      }).session(session);
      if (booked) throw new HttpError(409, 'seat taken');

      // The unique index on (screening, seat) allows only one hold per seat.
      // A clash raises error 11000, and the whole transaction rolls back.
      await SeatHold.insertMany(
        seats.map((seat) => ({ screening: screeningId, seat, customer: customerId, expiresAt })),
        { session }
      );
    });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'seat taken');
    throw err;
  } finally {
    await session.endSession();
  }
  return { screeningId, seats, expiresAt };
}

// Gives back seats this customer holds. Other people's holds are never touched.
export async function releaseSeats({ screeningId, customerId, seats }) {
  checkSeatList(seats);
  const mine = await SeatHold.find({
    screening: screeningId,
    customer: customerId,
    seat: { $in: seats },
  }).lean();
  if (mine.length === 0) return [];
  await SeatHold.deleteMany({ _id: { $in: mine.map((h) => h._id) } });
  return mine.map((h) => h.seat);
}

// The seat map for one screening. Each seat is free, mine (held by me), held (by someone
// else), booked, or yours (part of my own confirmed booking). Expired holds never show.
export async function seatMap({ screeningId, customerId }) {
  const screening = await Screening.findById(screeningId).populate('screen');
  if (!screening) throw new HttpError(404, 'Screening not found');

  const now = new Date();
  const [holds, bookings] = await Promise.all([
    SeatHold.find({ screening: screeningId, expiresAt: { $gt: now } }).lean(),
    Booking.find({ screening: screeningId, status: 'confirmed' }).lean(),
  ]);

  const booked = new Set();
  const yours = new Set();
  for (const b of bookings) {
    const set = String(b.customer) === String(customerId) ? yours : booked;
    for (const seat of b.seats) set.add(seat);
  }
  const holdBySeat = new Map(holds.map((h) => [h.seat, h]));
  const mine = holds.filter((h) => String(h.customer) === String(customerId));

  const seats = seatLabels(screening.screen).map((seat) => {
    if (yours.has(seat)) return { seat, state: 'yours' };
    if (booked.has(seat)) return { seat, state: 'booked' };
    const hold = holdBySeat.get(seat);
    if (!hold) return { seat, state: 'free' };
    return { seat, state: String(hold.customer) === String(customerId) ? 'mine' : 'held' };
  });

  return {
    screeningId,
    holdMinutes: HOLD_MINUTES,
    myExpiresAt: mine.length ? new Date(Math.min(...mine.map((h) => h.expiresAt))) : null,
    seats,
  };
}

// Turns my unexpired holds into a confirmed booking. Every seat must be mine and still held.
// For a walk-in, customerId is empty, guest holds the name and email, and holderId is the staff
// member whose holds are turned into the booking.
export async function confirmBooking({ screeningId, customerId, seats, guest, holderId }) {
  checkSeatList(seats);
  const screening = await loadOpenScreening(screeningId);
  checkSeatsExist(screening, seats);

  const holder = holderId ?? customerId;
  const reference = `BK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const total = screening.price * seats.length;
  const session = await mongoose.startSession();
  try {
    let booking;
    await session.withTransaction(async () => {
      // Only holds that are still open count. Expired holds are ignored here too.
      const myHolds = await SeatHold.find({
        screening: screeningId,
        customer: holder,
        seat: { $in: seats },
        expiresAt: { $gt: new Date() },
      })
        .session(session)
        .lean();
      if (myHolds.length !== seats.length) {
        throw new HttpError(409, 'Some seats are no longer held by you. Choose them again.');
      }
      await SeatHold.deleteMany({ _id: { $in: myHolds.map((h) => h._id) } }, { session });
      [booking] = await Booking.create(
        [{ reference, screening: screeningId, customer: customerId, guest, seats, total, status: 'confirmed' }],
        { session }
      );
    });
    return booking;
  } finally {
    await session.endSession();
  }
}

// Staff hold seats while they pick them in the staff form (holderId is the staff member).
// This hands those holds to whoever the booking is for, then holds any chosen seat that isn't
// held yet. It returns the seats that were newly held, so they can be given back on failure.
async function takeOverHolds({ screeningId, seats, holderId, holder }) {
  if (holderId && String(holderId) !== String(holder)) {
    await SeatHold.updateMany(
      { screening: screeningId, seat: { $in: seats }, customer: holderId },
      { $set: { customer: holder } }
    );
  }
  const held = await SeatHold.find({
    screening: screeningId,
    seat: { $in: seats },
    customer: holder,
    expiresAt: { $gt: new Date() },
  }).distinct('seat');
  const missing = seats.filter((seat) => !held.includes(seat));
  if (missing.length > 0) await holdSeats({ screeningId, customerId: holder, seats: missing });
  return missing;
}

// Staff: books seats for a customer. The seats are held first, so the same rules apply as for
// an online booking, and two bookings cannot take the same seat.
// holderId is the staff member. Seats they already hold in the staff form are handed over.
// A walk-in with no account has no customerId: the seats stay held by the staff member until
// the booking is made, and the booking stores the guest's name and email instead.
export async function staffCreateBooking({ screeningId, customerId, guest, holderId, seats }) {
  checkSeatList(seats);
  const holder = customerId ?? holderId;
  if (!holder) throw new HttpError(400, 'A booking needs a customer account or a walk-in name');
  const added = await takeOverHolds({ screeningId, seats, holderId, holder });
  try {
    return await confirmBooking({ screeningId, customerId, guest, holderId: holder, seats });
  } catch (err) {
    if (added.length > 0) await releaseSeats({ screeningId, customerId: holder, seats: added });
    throw err;
  }
}

// Staff: changes the seats of a confirmed booking before the screening starts.
// Seats the booking keeps stay as they are. New seats are held for the customer first.
// A walk-in booking has no customer account, so its new seats are held for the staff member.
export async function staffChangeSeats({ bookingId, seats, holderId }) {
  checkSeatList(seats);
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new HttpError(404, 'Booking not found');
  if (booking.status !== 'confirmed') {
    throw new HttpError(409, `A ${booking.status} booking cannot be changed`);
  }
  const screening = await loadOpenScreening(booking.screening);
  checkSeatsExist(screening, seats);

  const screeningId = String(booking.screening);
  const customerId = booking.customer ? String(booking.customer) : holderId;
  if (!customerId) throw new HttpError(400, 'A staff member must change a walk-in booking');
  const added = seats.filter((seat) => !booking.seats.includes(seat));
  const released = booking.seats.filter((seat) => !seats.includes(seat));

  // New seats the staff member already holds in the form are handed over; others are held now.
  const newlyHeld =
    added.length > 0
      ? await takeOverHolds({ screeningId, seats: added, holderId, holder: customerId })
      : [];
  try {
    booking.seats = seats;
    booking.total = screening.price * seats.length;
    await booking.save();
  } catch (err) {
    if (newlyHeld.length > 0) await releaseSeats({ screeningId, customerId, seats: newlyHeld });
    throw err;
  }
  if (added.length > 0) {
    await SeatHold.deleteMany({ screening: screeningId, customer: customerId, seat: { $in: added } });
  }
  return { booking, added, released };
}

// Staff: deletes a booking and frees its seats. The record is removed, not kept.
export async function staffDeleteBooking({ bookingId }) {
  const booking = await Booking.findByIdAndDelete(bookingId);
  if (!booking) throw new HttpError(404, 'Booking not found');
  return booking;
}