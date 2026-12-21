
import Screening from '../models/Screening.js';
import Snack from '../models/Snack.js';
import Promotion from '../models/Promotion.js';
import { HttpError } from '../routes/crud.js';
import { isUsable, discountFor } from '../rules/promotions.js';

// Maximum quantity of one snack per booking.
export const MAX_SNACK_QUANTITY = 10;

// Round money to two decimal places.
export function roundMoney(amount) {
  return Math.round(amount * 100) / 100;
}

// Calculate ticket prices, snack prices and discounts.
export function calculateTotals({
  price,
  seatCount,
  snackLines = [],
  promo = null,
}) {
  const seatsTotal = roundMoney(price * seatCount);

  const snacksTotal = roundMoney(
    snackLines.reduce(
      (sum, line) => sum + line.price * line.quantity,
      0
    )
  );

  const subtotal = roundMoney(seatsTotal + snacksTotal);

  const discount = promo
    ? discountFor(promo, subtotal)
    : 0;

  const total = roundMoney(
    Math.max(0, subtotal - discount)
  );

  return {
    seatsTotal,
    snacksTotal,
    subtotal,
    discount,
    total,
  };
}

// Validate selected snacks and get prices from the database.
export async function buildSnackLines(snacks) {
  const list = snacks ?? [];

  if (!Array.isArray(list)) {
    throw new HttpError(400, 'Snacks must be a list');
  }

  const seen = new Set();
  const lines = [];

  for (const item of list) {
    const snackId = String(item?.snackId ?? '');
    const quantity = item?.quantity;

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_SNACK_QUANTITY
    ) {
      throw new HttpError(
        400,
        `Choose 1 to ${MAX_SNACK_QUANTITY} of each snack`
      );
    }

    if (seen.has(snackId)) {
      throw new HttpError(
        400,
        'Each snack can be listed only once'
      );
    }

    seen.add(snackId);

    const snack = await Snack.findById(snackId);

    if (!snack) {
      throw new HttpError(404, 'Snack not found');
    }

    if (snack.stock < quantity) {
      const left =
        snack.stock === 0
          ? `${snack.name} is sold out`
          : `Only ${snack.stock} ${snack.name} left`;

      throw new HttpError(409, left);
    }

    lines.push({
      snack: snack._id,
      name: snack.name,
      price: snack.price,
      quantity,
    });
  }

  return lines;
}

// Find and validate a promotion code.
export async function findPromo(code) {
  const clean = String(code ?? '')
    .trim()
    .toUpperCase();

  if (clean === '') {
    return null;
  }

  const promo = await Promotion.findOne({
    code: clean,
  });

  if (!promo || !isUsable(promo)) {
    throw new HttpError(
      400,
      'This promo code is not valid or has run out'
    );
  }

  return promo;
}

// Calculate the order price without saving a booking.
export async function quoteOrder({
  screeningId,
  seatCount,
  snacks,
  promoCode,
}) {
  const screening = await Screening.findById(
    screeningId
  );

  if (!screening) {
    throw new HttpError(404, 'Screening not found');
  }

  if (screening.startsAt <= new Date()) {
    throw new HttpError(
      409,
      'This screening has already started'
    );
  }

  const snackLines = await buildSnackLines(snacks);
  const promo = await findPromo(promoCode);

  const totals = calculateTotals({
    price: screening.price,
    seatCount,
    snackLines,
    promo,
  });

  return {
    ...totals,
    snacks: snackLines,
    promoCode: promo ? promo.code : null,
    percentOff: promo ? promo.percentOff : 0,
  };
}
