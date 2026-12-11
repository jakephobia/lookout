import { expect, test } from '@playwright/test';

// Baseline generata su Windows; su altre piattaforme (CI Linux) viene saltata.
test.skip(
  process.platform !== 'win32',
  'Visual baseline generata su Windows (snapshot -win32).',
);

test.use({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
});

test('editor shell visual regression at 1440x900', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('.lookout-shell')).toBeVisible();
  await expect(page.locator('.konvajs-content canvas')).toBeVisible();

  await expect(page).toHaveScreenshot('shell-1440x900.png', {
    animations: 'disabled',
  });
});
