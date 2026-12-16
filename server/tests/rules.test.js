import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screeningEnd, overlaps, CLEANING_MINUTES } from '../src/rules/screenings.js';
import { isUsable, discountFor } from '../src/rules/promotions.js';
import { canMove } from '../src/rules/bookingState.js';

// Screenings

test('a screening lasts the film length plus the cleaning break', () => {
  const start = new Date('2026-12-20T18:00:00Z');
  const end = screeningEnd(start, 120);
  assert.equal((end - start) / 60000, 120 + CLEANING_MINUTES);
});

test('back-to-back screenings on the same screen do not clash', () => {
  const first = [new Date('2026-12-20T18:00:00Z'), new Date('2026-12-20T20:00:00Z')];
  const second = [new Date('2026-12-20T20:00:00Z'), new Date('2026-12-20T22:00:00Z')];
  assert.equal(overlaps(...first, ...second), false);
});

test('screenings that share any time clash', () => {
  const first = [new Date('2026-12-20T18:00:00Z'), new Date('2026-12-20T20:00:00Z')];
  const second = [new Date('2026-12-20T19:30:00Z'), new Date('2026-12-20T21:30:00Z')];
  assert.equal(overlaps(...first, ...second), true);
});

// Promotions

test('a promotion with uses left and no expiry date can be used', () => {
  const promo = { isActive: true, uses: 2, maxUses: 5, expiresAt: null };
  assert.equal(isUsable(promo), true);
});

test('a promotion that has used all its uses cannot be used', () => {
  const promo = { isActive: true, uses: 5, maxUses: 5, expiresAt: null };
  assert.equal(isUsable(promo), false);
});

test('an expired promotion cannot be used', () => {
  const promo = { isActive: true, uses: 0, maxUses: 5, expiresAt: new Date('2026-01-01T00:00:00Z') };
  assert.equal(isUsable(promo, new Date('2026-06-01T00:00:00Z')), false);
});

test('a discount is rounded to the cent', () => {
  assert.equal(discountFor({ percentOff: 10 }, 33.33), 3.33);
});

// Booking states

test('a pending booking can be confirmed', () => {
  assert.equal(canMove('pending', 'confirmed'), true);
});

test('a cancelled booking cannot be confirmed again', () => {
  assert.equal(canMove('cancelled', 'confirmed'), false);
});