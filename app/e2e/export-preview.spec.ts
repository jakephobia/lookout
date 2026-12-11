import { test, expect } from '@playwright/test';

/**
 * Fase 6 — residuo: e2e dedicato a ExportPreviewModal.
 * Apertura dall'export, focus iniziale, tab Codice con doctype, Esc e focus.
 */
test.describe('Export preview', () => {
  test('apertura, tab Codice con doctype, Esc ripristina il focus', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Aggiungi Titolo (Testo)' }).click();

    const exportButton = page.getByRole('button', {
      name: 'Esporta HTML',
      exact: true,
    });
    await exportButton.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Chiudi anteprima' }),
    ).toBeFocused();

    await dialog.getByRole('tab', { name: 'Codice' }).click();
    const codeSurface = dialog.locator('pre').first();
    await expect(codeSurface).toBeVisible();
    await expect(codeSurface).toContainText('<!DOCTYPE html>');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(exportButton).toBeFocused();
  });
});
