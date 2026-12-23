import { test, expect } from '@playwright/test';
import { staffToken, makeFilmAndScreen, newRunId, api } from './helpers.js';

// Journey 1: a new customer registers, chooses a seat, pays with a sandbox test card and sees the confirmation.
test('a customer books a seat and sees the confirmation', async ({ page }) => {
  const runId = newRunId();
  const token = await staffToken();
  const { film, screen } = await makeFilmAndScreen(token, runId);
  // A screening in 2027, so the customer catalogue shows it (it hides past showtimes).
  await api('POST', '/api/screenings', {
    token,
    body: { film: film._id, screen: screen._id, startsAt: '2027-03-15T18:00:00', price: 12 },
  });

  await page.goto('/');
  await page.getByRole('tab', { name: 'Register' }).click();
  await page.getByLabel('Full name').fill('E2E Customer');
  await page.getByLabel('Email').fill(`customer-${runId}@example.test`);
  await page.getByLabel('Password').fill('CustomerPass123');
  await page.getByRole('button', { name: 'Create account' }).click();

  // Choose a seat for this run's film. Choosing a seat holds it.
  const filmCard = page.locator('article.film', { hasText: film.title });
  await expect(filmCard).toBeVisible();
  await filmCard.getByRole('button', { name: 'Choose seats' }).click();
  await page.getByRole('button', { name: 'Seat A1: free' }).click();
  await page.getByRole('button', { name: 'Checkout 1 seat' }).click();

  // Checkout: accept the terms, pay with the sandbox test card, then see the confirmation.
  await expect(page.getByRole('heading', { name: /^Checkout:/ })).toBeVisible();
  await page.getByLabel('I have read and accept these terms').check();
  await page.getByLabel('Card number').fill('4242424242424242');
  await page.getByLabel('Expiry date').fill('12/30');
  await page.getByLabel('Security code').fill('123');
  await page.getByRole('button', { name: /^Pay and confirm/ }).click();

  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible();
  await expect(page.getByText(/BK-/)).toBeVisible();
});
