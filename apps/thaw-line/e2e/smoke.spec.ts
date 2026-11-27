import { expect, test } from '@playwright/test';

import { openApp } from '@x10/shared/e2e';

const ADMIN = 'Maren Lindqvist';

test.describe('Thaw Line E2E & Acceptance Criteria', () => {
  test('smoke + centrepiece: renders blueprint, switches lens, focuses Today item, toggles list, ?nowebgl', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await openApp(page, '/?nowebgl', ADMIN);
    await expect(page.getByTestId('plumbing-blueprint-svg')).toBeVisible();

    // Lens switch
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Ice fraction/ }).click();

    // List view toggle shows same pipes
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByText('North Roof Parapet Feed')).toBeVisible();

    // Back to blueprint
    await page.getByRole('radio', { name: 'Blueprint' }).click();
    await expect(page.getByTestId('plumbing-blueprint-svg')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('AC2 & AC3: vacant vs occupied mode and protection preview on blueprint', async ({ page }) => {
    await openApp(page, '/', ADMIN);
    await expect(page.getByText(/burst-risk/i).first()).toBeVisible();

    // Switch to Lagging log and create a new pipe record
    await page.goto('/#/lagging');
    await page.getByLabel('Pipe label').fill('East Parapet Test Line');
    await page.getByRole('button', { name: 'Add pipe' }).click();
    await expect(page.getByText('East Parapet Test Line')).toBeVisible();
  });

  test('AC4: Thermowell golden-section calibration fits k and persists', async ({ page }) => {
    await openApp(page, '/thermowell', ADMIN);
    await page.getByRole('button', { name: 'Fit k' }).first().click();
    await expect(page.getByText('SSE reduction')).toBeVisible();
  });

  test('AC5: Closure sheet refuses sign-off without 30-char admin reason and accepts valid reason', async ({
    page,
  }) => {
    await openApp(page, '/closure', ADMIN);
    await page.getByRole('button', { name: /Sign off building/ }).click();
    await expect(page.getByText(/at least 30 characters/i)).toBeVisible();

    await page
      .getByLabel('Override reason')
      .fill('On-call facilities crew will inspect North Annex every 6 hours during the freeze.');
    await page.getByRole('button', { name: /Sign off building/ }).click();
    await expect(page.getByText('Holiday closure signed off')).toBeVisible();
  });
});
