import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  passesLuhn,
  readCard,
  chargeSandboxCard,
} from '../src/services/paymentSandbox.js';

// An expiry date two years from now, in MM/YY.
function futureExpiry() {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 2);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
}

// Test 1: The Luhn check catches a typo in a card number.
test('the Luhn check accepts the sandbox cards and rejects a typo', () => {
  assert.equal(passesLuhn('4242424242424242'), true);
  assert.equal(passesLuhn('4000000000000002'), true);
  assert.equal(passesLuhn('4242424242424241'), false);
});

// Test 2: Card details are checked before any charge.
test('readCard accepts a well-formed card and returns only the last four digits', () => {
  const card = readCard({
    number: '4242 4242 4242 4242',
    expiry: futureExpiry(),
    cvc: '123',
  });
  assert.deepEqual(card, { number: '4242424242424242', last4: '4242' });
});

test('readCard rejects a bad number, a bad or expired date, and a bad security code', () => {
  const good = { number: '4242424242424242', expiry: futureExpiry(), cvc: '123' };

  assert.throws(() => readCard({ ...good, number: '4242424242424241' }), { status: 400 });
  assert.throws(() => readCard({ ...good, expiry: '13/30' }), { status: 400 });
  assert.throws(() => readCard({ ...good, expiry: '2030-12' }), { status: 400 });
  assert.throws(() => readCard({ ...good, expiry: '01/20' }), { status: 400 });
  assert.throws(() => readCard({ ...good, cvc: '12' }), { status: 400 });
  assert.throws(() => readCard(undefined), { status: 400 });
});

// Test 3: Only the sandbox test cards pay.
test('the approved sandbox card pays and the declined card is refused with 402', async () => {
  const approved = await chargeSandboxCard({
    card: { number: '4242424242424242', expiry: futureExpiry(), cvc: '123' },
    amount: 19.6,
  });

  assert.equal(approved.provider, 'sandbox');
  assert.equal(approved.last4, '4242');
  assert.equal(approved.amount, 19.6);
  assert.match(approved.chargeId, /^test_ch_[0-9a-f]{16}$/);

  // The full card number never appears in the charge record.
  assert.ok(!JSON.stringify(approved).includes('4242424242424242'));

  await assert.rejects(
    chargeSandboxCard({
      card: { number: '4000000000000002', expiry: futureExpiry(), cvc: '123' },
      amount: 10,
    }),
    { status: 402, message: /declined/i }
  );

  // A valid-looking card that is not a sandbox test card is refused too.
  await assert.rejects(
    chargeSandboxCard({
      card: { number: '5555555555554444', expiry: futureExpiry(), cvc: '123' },
      amount: 10,
    }),
    { status: 402, message: /sandbox test card/i }
  );
});