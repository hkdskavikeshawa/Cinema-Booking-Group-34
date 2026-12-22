
import nodemailer from 'nodemailer';
import Booking from '../models/Booking.js';

// Configure the email transport.
const transport = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 1025),
      secure: false,
      connectionTimeout: 5000,
    })
  : nodemailer.createTransport({
      jsonTransport: true,
    });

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
