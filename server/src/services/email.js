import nodemailer from 'nodemailer';
import Booking from '../models/Booking.js';

// Email delivery to real inboxes. The SMTP settings come from server/.env and are never committed.
// Without SMTP_HOST, emails are built but not sent, and a warning is logged.
const smtpConfigured = Boolean(process.env.SMTP_HOST);

const transport = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      // true for port 465. Port 587 starts unencrypted and upgrades to TLS.
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
      connectionTimeout: 10000,
    })
  : nodemailer.createTransport({
      jsonTransport: true,
    });

if (!smtpConfigured) {
  console.warn('SMTP_HOST is not set: confirmation emails are not sent.');
}

// Cinema timezone.
const TIMEZONE =
  process.env.CINEMA_TIMEZONE || 'Asia/Colombo';

// Send a booking confirmation email.
export async function sendConfirmationEmail(bookingId) {
  try {
    const booking = await Booking.findById(bookingId)
      .populate({
        path: 'screening',
        populate: [
          { path: 'film', select: 'title' },
          { path: 'screen', select: 'name' },
        ],
      })
      .populate('customer', 'name email')
      .lean();

    if (!booking) return;

    // Support both registered customers and walk-in guests.
    const recipient = booking.customer ?? booking.guest;

    if (!recipient?.email) return;

    const when = new Date(
      booking.screening.startsAt
    ).toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: TIMEZONE,
    });

    const snackText = booking.snacks?.length
      ? booking.snacks
          .map((s) => `${s.quantity} x ${s.name}`)
          .join(', ')
      : 'None';

    // Only a paid booking reaches this email, so say how it was paid.
    const paymentText =
      booking.payment?.provider === 'sandbox'
        ? `Payment: sandbox test card ending ${booking.payment.last4} (no real money taken)`
        : booking.payment?.provider === 'counter'
          ? 'Payment: paid at the cinema counter'
          : 'Payment: not recorded';

    const text = [
      `Hello ${recipient.name || 'Customer'},`,
      '',
      `Your booking ${booking.reference} is confirmed.`,
      '',
      `Film: ${booking.screening.film.title}`,
      `Starts: ${when} (${TIMEZONE})`,
      `Screen: ${booking.screening.screen.name}`,
      `Seats: ${booking.seats.join(', ')}`,
      `Snacks: ${snackText}`,
      `Promo code: ${booking.promoCode || 'None'}`,
      `Promo discount: ${Number(booking.discount ?? 0).toFixed(2)}`,
      `Total: ${Number(booking.total).toFixed(2)}`,
      paymentText,
      '',
      'Bookings cannot be changed, cancelled or refunded.',
      '',
      'Thank you for booking with us!',
    ].join('\n');

    await transport.sendMail({
      from:
        process.env.MAIL_FROM ||
        'Cinema <bookings@cinema.local>',
      to: recipient.email,
      subject: `Booking ${booking.reference} confirmed`,
      text,
    });
  } catch (err) {
    console.error(
      'Confirmation email not sent:',
      err.message
    );
  }
}