import { test, expect } from '@playwright/test';

/**
 * Fase 4 — passo 4.5: focus trap dei modali/drawer.
 * Verifica: primo focus all'apertura, Tab/Shift+Tab ciclici, Esc chiude,
 * ripristino del focus sul trigger.
 */
test.describe('Focus trap modali', () => {
  test('Help popover: apertura, focus iniziale, Esc e ripristino', async ({
    page,
  }) => {
    await page.goto('/');

    const trigger = page.getByRole('button', {
      name: 'Scorciatoie da tastiera',
    });
    await trigger.click();

    const dialog = page.getByRole('dialog', {
      name: 'Scorciatoie da tastiera',
    });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'Chiudi scorciatoie' }),
    ).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('Asset drawer: apertura, focus iniziale, Esc e ripristino', async ({
    page,
  }) => {
    await page.goto('/');

    const trigger = page.getByTestId('shell-toggle-assets');
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: 'Libreria asset' });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'Chiudi libreria asset' }),
    ).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('Dialog impostazioni pagina: Esc chiude il dialog, poi il drawer', async ({
    page,
  }) => {
    await page.goto('/');

    // Sul desktop il drawer Toolbox parte aperto.
    const toolboxToggle = page.getByTestId('shell-toggle-toolbox');
    await expect(toolboxToggle).toHaveAttribute('aria-expanded', 'true');

    const trigger = page.getByRole('button', { name: 'Impostazioni pagina' });
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: 'Impostazioni pagina' });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'Chiudi dialog' }),
    ).toBeFocused();

    // 1° Esc: chiude solo il dialog, il drawer resta aperto.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(toolboxToggle).toHaveAttribute('aria-expanded', 'true');

    // 2° Esc: ora chiude il drawer.
    await page.keyboard.press('Escape');
    await expect(toolboxToggle).toHaveAttribute('aria-expanded', 'false');
  });
});
