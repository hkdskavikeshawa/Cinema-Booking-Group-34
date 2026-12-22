import crypto from 'node:crypto';
import { HttpError } from '../routes/crud.js';

// Payment sandbox: a local stand-in for a card processor's test mode.
// No real money moves and no card details are stored. Only the test cards below are accepted.
// To use a real processor later, replace this file and keep the same function names.
export const SANDBOX_APPROVED_CARD = '4242424242424242';
export const SANDBOX_DECLINED_CARD = '4000000000000002';

// Checks a card number with the Luhn algorithm, so a typo is caught before the test card check.
export function passesLuhn(digits) {
  let sum = 0;
  let double = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);

    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }

    sum += n;
    double = !double;
  }

  return sum % 10 === 0;
}

// Reads the card details sent by the browser. Returns the number and last four digits, or throws 400.
// The full number and the security code are never saved.
export function readCard(card) {
  const number = String(card?.number ?? '').replace(/[\s-]/g, '');
  const expiry = String(card?.expiry ?? '').trim();
  const cvc = String(card?.cvc ?? '').trim();

  if (!/^\d{13,19}$/.test(number) || !passesLuhn(number)) {
    throw new HttpError(400, 'Enter a valid card number');
  }

  const match = /^(\d{2})\/(\d{2})$/.exec(expiry);

  if (!match || Number(match[1]) < 1 || Number(match[1]) > 12) {
    throw new HttpError(400, 'Enter the expiry date as MM/YY');
  }

  // A card is valid until the end of its expiry month, so compare with the start of the next month.
  const validUntil = new Date(
    Date.UTC(2000 + Number(match[2]), Number(match[1]), 1)
  );

  if (validUntil <= new Date()) {
    throw new HttpError(400, 'This card has expired');
  }

  if (!/^\d{3}$/.test(cvc)) {
    throw new HttpError(400, 'Enter the 3-digit security code');
  }

  return { number, last4: number.slice(-4) };
}

// Takes a test payment for the amount the server calculated. Only the sandbox test cards pass.
export async function chargeSandboxCard({ card, amount }) {
  const { number, last4 } = readCard(card);

  if (number === SANDBOX_DECLINED_CARD) {
    throw new HttpError(402, 'Sandbox test card declined. Try 4242 4242 4242 4242.');
  }

  if (number !== SANDBOX_APPROVED_CARD) {
    throw new HttpError(402, 'Use a sandbox test card, for example 4242 4242 4242 4242.');
  }

  return {
    provider: 'sandbox',
    chargeId: `test_ch_${crypto.randomBytes(8).toString('hex')}`,
    last4,
    amount,
    paidAt: new Date(),
  };
}

// Charges that have been given back. A set is enough for a local sandbox.
const refunded = new Set();

// Gives back a test payment. Used when a booking cannot be saved, or when a paid booking is deleted.
export async function refundSandboxCharge(chargeId) {
  if (chargeId) {
    refunded.add(chargeId);
  }
}

// True if a test payment has been given back. Used by the tests.
export function sandboxChargeRefunded(chargeId) {
  return refunded.has(chargeId);
}