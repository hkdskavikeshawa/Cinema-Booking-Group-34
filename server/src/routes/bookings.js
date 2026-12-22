import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { handleError, HttpError } from './crud.js';

import {
  assertReadyToBuy,
  confirmBooking,
  staffCreateBooking,
  staffChangeSeats,
  staffDeleteBooking,
} from '../services/seats.js';

import { broadcastSeats } from '../realtime.js';

// STAGE 6: Confirmation email service.
import { sendConfirmationEmail } from '../services/email.js';

// STAGE 7: Server prices and the payment sandbox.
import { quoteOrder } from '../services/pricing.js';
import {
  chargeSandboxCard,
  refundSandboxCharge,
} from '../services/paymentSandbox.js';

const router = Router();

router.use(requireAuth);

// Staff: Get all bookings, newest first.
router.get('/', requireRole('staff'), async (req, res) => {
  try {
    const bookings = await Booking.find()
      .sort({ createdAt: -1 })
      .populate({
        path: 'screening',
        populate: [
          { path: 'film', select: 'title' },
          { path: 'screen', select: 'name' },
        ],
      })
      .populate('customer', 'name email')
      .lean();

    res.json(bookings);
  } catch (err) {
    handleError(res, err);
  }
});

// Customer: View their own bookings.
// Includes walk-in bookings made using the customer's email.
router.get('/mine', async (req, res) => {
  try {
    const me = await User.findById(req.user.id).lean();

    const filter = me?.email
      ? {
          $or: [
            { customer: req.user.id },
            {
              customer: null,
              'guest.email': me.email,
            },
          ],
        }
      : { customer: req.user.id };

    const bookings = await Booking.find(filter)
      .sort({ createdAt: -1 })
      .populate({
        path: 'screening',
        populate: [
          { path: 'film', select: 'title' },
          { path: 'screen', select: 'name' },
        ],
      })
      .lean();

    res.json(bookings);
  } catch (err) {
    handleError(res, err);
  }
});

// ==================================================
// STAGE 6: Customer booking with snacks and promo code
// ==================================================

router.post('/', async (req, res) => {
  try {
    const {
      screeningId,
      seats,
      snacks,
      promoCode,
      termsAccepted,
      card,
    } = req.body ?? {};

    // Customer must accept the booking terms.
    if (termsAccepted !== true) {
      return res.status(400).json({
        error: 'You must accept the terms before booking',
      });
    }

    // Check the seats and holds first, so no money is taken for a booking that cannot happen.
    await assertReadyToBuy({
      screeningId,
      customerId: req.user.id,
      seats,
    });

    // Work out the price on the server, then take the sandbox payment for exactly that amount.
    // A declined card stops here: nothing is booked.
    const quote = await quoteOrder({
      screeningId,
      seatCount: seats.length,
      snacks,
      promoCode,
    });

    const payment = await chargeSandboxCard({
      card,
      amount: quote.total,
    });

    // The booking is confirmed only after payment. If it cannot be saved, the payment is given back.
    let booking;

    try {
      booking = await confirmBooking({
        screeningId,
        customerId: req.user.id,
        seats,
        snacks,
        promoCode,
        payment,
      });
    } catch (err) {
      await refundSandboxCharge(payment.chargeId).catch((refundErr) =>
        console.error('Sandbox refund failed:', refundErr.message)
      );
      throw err;
    }

    // Broadcast booked seats to all connected clients.
    broadcastSeats(
      req.app.get('io'),
      screeningId,
      'seat-booked',
      booking.seats
    );

    // STAGE 6: Send email after successful booking.
    await sendConfirmationEmail(booking._id);

    res.status(201).json(booking);
  } catch (err) {
    handleError(res, err);
  }
});

// ==================================================
// Staff: Create registered customer or walk-in booking
// ==================================================

router.post('/staff', requireRole('staff'), async (req, res) => {
  try {
    const {
      customerEmail,
      customerName,
      phone,
      screeningId,
      seats,
    } = req.body ?? {};

    const email = String(customerEmail ?? '')
      .trim()
      .toLowerCase();

    if (!email.includes('@')) {
      throw new HttpError(
        400,
        'Enter a valid customer email'
      );
    }

    // Find a registered customer by email.
    const customer = await User.findOne({
      email,
    }).collation({
      locale: 'en',
      strength: 2,
    });

    let booking;

    if (customer) {
      // Booking for an existing customer account.
      booking = await staffCreateBooking({
        screeningId,
        customerId: customer._id,
        holderId: req.user.id,
        seats,
      });
    } else {
      // Booking for a walk-in guest.
      const name = String(customerName ?? '').trim();

      if (!name) {
        throw new HttpError(
          404,
          "No account uses that email. Enter the customer's name to book them as a walk-in."
        );
      }

      const guest = {
        name,
        email,
        phone: String(phone ?? '').trim() || undefined,
      };

      booking = await staffCreateBooking({
        screeningId,
        guest,
        holderId: req.user.id,
        seats,
      });
    }

    // Update the live seat map.
    broadcastSeats(
      req.app.get('io'),
      String(screeningId),
      'seat-booked',
      booking.seats
    );

    // STAGE 6: Send email for staff-created bookings.
    // Supports registered customers and walk-in guests.
    await sendConfirmationEmail(booking._id);

    res.status(201).json(booking);
  } catch (err) {
    handleError(res, err);
  }
});

// ==================================================
// Staff: Update booking seats
// ==================================================

router.put('/:id', requireRole('staff'), async (req, res) => {
  try {
    const { seats } = req.body ?? {};

    const {
      booking,
      added,
      released,
    } = await staffChangeSeats({
      bookingId: req.params.id,
      seats,
      holderId: req.user.id,
    });

    const io = req.app.get('io');

    const screeningId = String(booking.screening);

    // Notify connected clients about released seats.
    if (released.length > 0) {
      broadcastSeats(
        io,
        screeningId,
        'seat-released',
        released
      );
    }

    // Notify connected clients about newly booked seats.
    if (added.length > 0) {
      broadcastSeats(
        io,
        screeningId,
        'seat-booked',
        added
      );
    }

    res.json(booking);
  } catch (err) {
    handleError(res, err);
  }
});

// ==================================================
// Staff: Delete booking and restore snack stock
// ==================================================

router.delete('/:id', requireRole('staff'), async (req, res) => {
  try {
    // The seat service also restores purchased snack stock.
    const booking = await staffDeleteBooking({
      bookingId: req.params.id,
    });

    // Release booked seats for all connected clients.
    broadcastSeats(
      req.app.get('io'),
      String(booking.screening),
      'seat-released',
      booking.seats
    );

    res.json(booking);
  } catch (err) {
    handleError(res, err);
  }
});

export default router;