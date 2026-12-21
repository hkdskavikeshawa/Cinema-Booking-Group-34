import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { handleError, HttpError } from './crud.js';
import {
  confirmBooking,
  staffCreateBooking,
  staffChangeSeats,
  staffDeleteBooking,
} from '../services/seats.js';
import { broadcastSeats } from '../realtime.js';

const router = Router();
router.use(requireAuth);

// Staff: every booking, newest first, with the film, screen and customer names.
router.get('/', requireRole('staff'), async (req, res) => {
  try {
    const bookings = await Booking.find()
      .sort({ createdAt: -1 })
      .populate({
        path: 'screening',
        populate: [{ path: 'film', select: 'title' }, { path: 'screen', select: 'name' }],
      })
      .populate('customer', 'name email')
      .lean();
    res.json(bookings);
  } catch (err) {
    handleError(res, err);
  }
});

// Customer: my bookings, newest first, with the film and showtime. View only.
router.get('/mine', async (req, res) => {
  try {
    // Walk-in bookings that staff made with this customer's email are shown too.
    const me = await User.findById(req.user.id).lean();
    const filter = me?.email
      ? { $or: [{ customer: req.user.id }, { customer: null, 'guest.email': me.email }] }
      : { customer: req.user.id };
    const bookings = await Booking.find(filter)
      .sort({ createdAt: -1 })
      .populate({
        path: 'screening',
        populate: [{ path: 'film', select: 'title' }, { path: 'screen', select: 'name' }],
      })
      .lean();
    res.json(bookings);
  } catch (err) {
    handleError(res, err);
  }
});

// Customer: books the seats I have held. The terms must be accepted first.
router.post('/', async (req, res) => {
  try {
    const { screeningId, seats, termsAccepted } = req.body ?? {};
    if (termsAccepted !== true) {
      return res.status(400).json({ error: 'You must accept the terms before booking' });
    }
    const booking = await confirmBooking({ screeningId, customerId: req.user.id, seats });
    broadcastSeats(req.app.get('io'), screeningId, 'seat-booked', booking.seats);
    res.status(201).json(booking);
  } catch (err) {
    handleError(res, err);
  }
});

// Staff: adds a booking. If the email belongs to an account, the booking goes on that account.
// If not, staff give the customer's name (and a phone number if they like), and the booking is
// saved as a walk-in with that name and email.
router.post('/staff', requireRole('staff'), async (req, res) => {
  try {
    const { customerEmail, customerName, phone, screeningId, seats } = req.body ?? {};
    const email = String(customerEmail ?? '').trim().toLowerCase();
    if (!email.includes('@')) throw new HttpError(400, 'Enter a valid customer email');
    // Case-insensitive match, so Customer@Test.com finds customer@test.com.
    const customer = await User.findOne({ email }).collation({ locale: 'en', strength: 2 });
    let booking;
    if (customer) {
      booking = await staffCreateBooking({
        screeningId,
        customerId: customer._id,
        holderId: req.user.id,
        seats,
      });
    } else {
      const name = String(customerName ?? '').trim();
      if (!name) {
        throw new HttpError(
          404,
          "No account uses that email. Enter the customer's name to book them as a walk-in."
        );
      }
      const guest = { name, email, phone: String(phone ?? '').trim() || undefined };
      booking = await staffCreateBooking({ screeningId, guest, holderId: req.user.id, seats });
    }
    broadcastSeats(req.app.get('io'), String(screeningId), 'seat-booked', booking.seats);
    res.status(201).json(booking);
  } catch (err) {
    handleError(res, err);
  }
});

// Staff: changes the seats of a booking before its film starts.
router.put('/:id', requireRole('staff'), async (req, res) => {
  try {
    const { seats } = req.body ?? {};
    const { booking, added, released } = await staffChangeSeats({
      bookingId: req.params.id,
      seats,
      holderId: req.user.id,
    });
    const io = req.app.get('io');
    const screeningId = String(booking.screening);
    if (released.length > 0) broadcastSeats(io, screeningId, 'seat-released', released);
    if (added.length > 0) broadcastSeats(io, screeningId, 'seat-booked', added);
    res.json(booking);
  } catch (err) {
    handleError(res, err);
  }
});

// Staff: deletes a booking. Its seats are freed straight away.
router.delete('/:id', requireRole('staff'), async (req, res) => {
  try {
    const booking = await staffDeleteBooking({ bookingId: req.params.id });
    broadcastSeats(req.app.get('io'), String(booking.screening), 'seat-released', booking.seats);
    res.json(booking);
  } catch (err) {
    handleError(res, err);
  }
});

export default router;