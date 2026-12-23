// Creates a staff account, or turns an existing account into a staff account.
// The browser tests use it. The app has no sign-up for staff, on purpose.
//
// Run it from the server folder with the database address in MONGO_URL:
//   node scripts/make-staff.js staff@example.test StaffPass123
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../src/models/User.js';

const [email, password, name = 'Staff member'] = process.argv.slice(2);

if (!email || !password || password.length < 8) {
  console.error('Usage: node scripts/make-staff.js <email> <password of 8+ characters> [name]');
  process.exit(1);
}
if (!process.env.MONGO_URL) {
  console.error('MONGO_URL is not set. Check server/.env');
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URL);
const passwordHash = await bcrypt.hash(password, 10);
await User.updateOne(
  { email: email.toLowerCase() },
  { $set: { name, passwordHash, role: 'staff' } },
  { upsert: true }
);
await mongoose.disconnect();
console.log(`Staff account ready: ${email.toLowerCase()}`);
