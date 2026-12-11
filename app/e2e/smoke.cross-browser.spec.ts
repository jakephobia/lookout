import { expect, test } from '@playwright/test';

// Smoke funzionale cross-browser (Passo 6.8): nessun confronto pixel/screenshot,
// solo controllo che shell, canvas e titolo progetto siano presenti nel browser
// in esecuzione (chromium/firefox/webkit via flag CLI --browser) e che non
// compaiano pageerror bloccanti durante il caricamento.
test('cross-browser smoke: shell, canvas e titolo progetto senza pageerror', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => {
    pageErrors.push(error.message);
  });

  await page.goto('/');

  await expect(page.locator('.lookout-shell')).toBeVisible();
  await expect(page.locator('.konvajs-content canvas').first()).toBeVisible();
  await expect(page.getByLabel('Titolo progetto')).toBeVisible();
  await expect(page).toHaveTitle(/LOOKOUT/);

  expect(pageErrors).toEqual([]);
});
