import { test, expect } from '@playwright/test';
import { STAFF, staffToken, makeFilmAndScreen, newRunId } from './helpers.js';

// Journey 2: a staff member logs in and schedules a screening, then finds it in the list.
test('staff schedule a screening and see it in the list', async ({ page }) => {
  const runId = newRunId();
  // The film and the screen must exist before a screening can use them.
  const { film, screen } = await makeFilmAndScreen(await staffToken(), runId);

  await page.goto('/');
  await page.getByLabel('Email').fill(STAFF.email);
  await page.getByLabel('Password').fill(STAFF.password);
  await page.getByRole('button', { name: 'Log in' }).click();

  await page.getByRole('button', { name: 'Screenings', exact: true }).click();
  await page.getByRole('button', { name: '+ Add new' }).click();
  await page.getByLabel('Film', { exact: true }).selectOption({ label: film.title });
  await page.getByLabel('Screen', { exact: true }).selectOption({ label: screen.name });
  await page.getByLabel('Starts at').fill('2027-04-20T19:30');
  await page.getByLabel('Price', { exact: true }).fill('12.5');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(film.title) })).toBeVisible();
});
