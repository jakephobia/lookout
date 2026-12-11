/**
 * 6.9 — Baseline comportamentale editor-state (PIANO-RIFATTURA-UI).
 *
 * Pattern riusati da e2e/phase6.spec.ts ed e2e/responsive.spec.ts.
 * Correzione annotata rispetto all'ipotesi iniziale: gli spinbutton x/y
 * NON sono nel pannello di default: compaiono solo dopo click sulla
 * scheda "Layout" (PropertiesPanel: LAYOUT_PROPS include x/y/zIndex;
 * phase6 fa lo stesso click prima di leggere x/y).
 * Il posizionamento da click Toolbox e fisso a (100,100):
 * App.tsx buildElementFromToolboxItem chiama createElementFromToolboxItem
 * con x=100, y=100.
 */
import { expect, test, type Page } from '@playwright/test';

// CORREZIONE SPEC (evidenza failure Playwright, strict mode): esistono DUE
// <header> nel DOM — topbar shell (.lookout-topbar) e header interno
// dell'inspector (.lookout-inspector-header) — quindi locator('header')
// ambiguo. Si seleziona solo l'header shell.
function shellHeader(page: Page) {
  return page.locator('header.lookout-topbar');
}

test('editor state: shell+canvas, aggiunta da Toolbox, Proprieta x/y coerenti, Undo', async ({
  page,
}) => {
  await page.goto('/');

  // Shell + canvas visibili (pattern responsive.spec.ts).
  await expect(page.getByRole('heading', { name: 'LOOKOUT' })).toBeVisible();
  await expect(shellHeader(page)).toBeVisible();
  await expect(
    page.locator('.konvajs-content canvas').first(),
  ).toBeVisible();
  await expect(page.getByTestId('canvas-dropzone')).toBeVisible();

  const layers = page.getByRole('tree', { name: 'Livelli' });
  const items = layers.getByRole('treeitem');
  await expect(items).toHaveCount(2);
  const initialCount = await items.count();

  // Aggiungi un elemento dalla Toolbox via click (pattern phase6).
  await page
    .getByRole('button', { name: 'Aggiungi Cerchio (Forme)' })
    .click();
  await expect(items).toHaveCount(initialCount + 1);

  // Pannello Proprieta: scheda Layout -> spinbutton x/y visibili (correzione
  // annotata sopra: senza questo click gli spinbutton non sono nel DOM
  // visibile, il pannello di default e Design).
  await page.getByRole('button', { name: 'Layout' }).click();
  const xInput = page.getByRole('spinbutton', { name: 'x', exact: true });
  const yInput = page.getByRole('spinbutton', { name: 'y', exact: true });
  await expect(xInput).toBeVisible();
  await expect(yInput).toBeVisible();
  // Valore coerente col placement fisso da click (100,100).
  await expect(xInput).toHaveValue('100');
  await expect(yInput).toHaveValue('100');

  // Undo dalla Topbar (aria-label "Annulla", Topbar.tsx) rimuove l'aggiunta.
  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(items).toHaveCount(initialCount);
});
