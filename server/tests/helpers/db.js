import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import User from '../../src/models/User.js';
import Film from '../../src/models/Film.js';
import Screen from '../../src/models/Screen.js';
import Screening from '../../src/models/Screening.js';
import Booking from '../../src/models/Booking.js';
import SeatHold from '../../src/models/SeatHold.js';
import Snack from '../../src/models/Snack.js';
import Promotion from '../../src/models/Promotion.js';


process.env.JWT_SECRET ??= 'test-secret';

const MODELS = [User, Film, Screen, Screening, Booking, SeatHold,Snack,Promotion];
let replSet = null;

// Starts a one-member replica set in memory. Transactions need a replica set.
export async function connectTestDb() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri(), { dbName: 'cinema_test' });
  // Build indexes now. The race test depends on the unique index on seat holds.
  await Promise.all(MODELS.map((m) => m.init()));
}

export async function disconnectTestDb() {
  await mongoose.disconnect();
  await replSet?.stop();
  replSet = null;
}

export async function clearDb() {
  await Promise.all(MODELS.map((m) => m.deleteMany({})));
}

// One film, one screen with rows A to E (five seats each), one screening starting in an hour,
// and customers.
export async function makeScreening({ customers = 2 } = {}) {
  const film = await Film.create({ title: 'Test Film', durationMinutes: 120 });
  const screen = await Screen.create({
    name: `Screen ${randomUUID()}`,
    layout: [
      { row: 'A', seats: 5 },
      { row: 'B', seats: 5 },
      { row: 'C', seats: 5 },
      { row: 'D', seats: 5 },
      { row: 'E', seats: 5 },
    ],
  });
  const startsAt = new Date(Date.now() + 60 * 60_000);
  const screening = await Screening.create({
    film: film._id,
    screen: screen._id,
    startsAt,
    endsAt: new Date(startsAt.getTime() + 135 * 60_000),
    price: 10,
  });

  const people = [];
  for (let i = 0; i < customers; i++) {
    people.push(
      await User.create({
        name: `Customer ${i}`,
        email: `${randomUUID()}@test.com`,
        passwordHash: 'not-used-in-tests',
        role: 'customer',
      })
    );
  }
  return { screeningId: String(screening._id), customers: people };
}

// A signed token for a user, built the same way as the login route.
export function tokenFor(user) {
  return jwt.sign({ role: user.role }, process.env.JWT_SECRET, {
    subject: String(user._id),
    expiresIn: '1h',
  });
}
