
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTotals,
  roundMoney,
} from '../src/services/pricing.js';

// Test 1: Money rounding
test('roundMoney keeps two decimal places', () => {
  assert.equal(roundMoney(0.1 + 0.2), 0.3);
  assert.equal(roundMoney(12), 12);
});

// Test 2: Tickets, snacks and promo discount
test('seats and snacks add up, and the promo comes off the subtotal', () => {
  const totals = calculateTotals({
    price: 10,
    seatCount: 2,
    snackLines: [
      { price: 4.5, quantity: 2 },
    ],
    promo: { percentOff: 20 },
  });

  assert.equal(totals.seatsTotal, 20);
  assert.equal(totals.snacksTotal, 9);
  assert.equal(totals.subtotal, 29);
  assert.equal(totals.discount, 5.8);
  assert.equal(totals.total, 23.2);
});

// Test 3: Booking without snacks or promo codes
test('no snacks and no promo: the total is just the seats', () => {
  const totals = calculateTotals({
    price: 10,
    seatCount: 3,
  });

  assert.deepEqual(totals, {
    seatsTotal: 30,
    snacksTotal: 0,
    subtotal: 30,
    discount: 0,
    total: 30,
  });
});

// Test 4: Total must never be negative
test('the total never goes below zero', () => {
  const totals = calculateTotals({
    price: 0,
    seatCount: 1,
    snackLines: [],
    promo: { percentOff: 100 },
  });

  assert.equal(totals.total, 0);
});
