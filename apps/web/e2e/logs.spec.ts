import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { logInViaApi, seedDemoUser } from './support/seed';

function failOnConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of 401/.test(message.text())) {
      errors.push(message.text());
    }
  });
  return errors;
}

/** "YYYY-MM-DD" → its row on the month grid. */
const row = (page: Page, date: string) =>
  page
    .getByRole('table', { name: 'Each habit, day by day, with the day’s note' })
    .getByRole('row')
    .filter({
      has: page
        .getByRole('rowheader')
        .filter({ hasText: new RegExp(`\\D${Number(date.slice(8))}$`) }),
    });

test('the month: page through it, write a note, keep a to-do and change yesterday', async ({
  page,
}) => {
  const errors = failOnConsoleErrors(page);
  await logInViaApi(page.request, seedDemoUser());
  const { date: today } = await (await page.request.get('/api/v1/today')).json();
  const month = today.slice(0, 7);
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);

  await page.goto('/logs');
  await expect(page.locator('tr[aria-current="date"]')).toBeVisible();

  // Back a month and forward again, in the URL.
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page).toHaveURL(/\?month=\d{4}-\d{2}$/);
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page).toHaveURL(/\/logs$/);

  // Today's note, kept through a reload.
  await page
    .locator('tr[aria-current="date"]')
    .getByRole('button', { name: /^Add a note for / })
    .click();
  await page.getByRole('textbox', { name: /^Note for / }).fill('Playwright was here');
  await page.keyboard.press('Enter');
  await expect(
    page.locator('tr[aria-current="date"]').getByRole('button', { name: /: Playwright was here$/ }),
  ).toBeVisible();

  // A to-do, added and ticked.
  const todos = page.getByRole('region', { name: /^To do in / });
  await todos.getByRole('button', { name: 'Add item' }).click();
  await todos.getByRole('textbox', { name: 'New to-do' }).fill('Water the plants');
  await page.keyboard.press('Enter');
  await todos.getByRole('textbox', { name: 'New to-do' }).press('Escape');
  await todos.getByRole('checkbox', { name: 'Water the plants' }).click();
  await expect(todos.getByRole('checkbox', { name: 'Water the plants' })).toBeChecked();

  await page.reload();
  await expect(
    page.locator('tr[aria-current="date"]').getByRole('button', { name: /: Playwright was here$/ }),
  ).toBeVisible();
  await expect(todos.getByRole('checkbox', { name: 'Water the plants' })).toBeChecked();

  // Flip yesterday's Cold shower, and Today agrees.
  if (yesterday.slice(0, 7) !== month) {
    await page.goto(`/logs?month=${yesterday.slice(0, 7)}`);
  }
  const cell = row(page, yesterday).getByRole('button', { name: /^Cold shower, / });
  const before = await cell.getAttribute('aria-pressed');
  await cell.click();
  const after = before === 'true' ? 'false' : 'true';
  await expect(
    row(page, yesterday).getByRole('button', { name: /^Cold shower, / }),
  ).toHaveAttribute('aria-pressed', after);
  await page.goto(`/today?date=${yesterday}`);
  await expect(
    page
      .getByRole('article', { name: 'Cold shower' })
      .getByRole('button', { name: 'Cold shower done' }),
  ).toHaveAttribute('aria-pressed', after);

  expect(errors).toEqual([]);
});

test('the month passes axe’s WCAG A and AA checks, in light and dark', async ({ page }) => {
  await logInViaApi(page.request, seedDemoUser());
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto('/logs');
    await expect(page.locator('tr[aria-current="date"]')).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(results.violations, colorScheme).toEqual([]);
  }
});
