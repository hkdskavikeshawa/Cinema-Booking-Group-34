// A promotion can be used when it is active, not expired, and has uses left.
export function isUsable(promo, now = new Date()) {
  if (promo.isActive === false) return false;
  if (promo.expiresAt && promo.expiresAt <= now) return false;
  return promo.uses < promo.maxUses;
}

// The discount in money, rounded to the cent.
export function discountFor(promo, subtotal) {
  const raw = subtotal * (promo.percentOff / 100);
  return Math.round(raw * 100) / 100;
}