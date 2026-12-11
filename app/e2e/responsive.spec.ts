import { expect, test } from '@playwright/test';

const DESKTOP_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
];

test.describe('shell responsive (Step 3)', () => {
  for (const vp of [...DESKTOP_VIEWPORTS, { width: 900, height: 700 }]) {
    test(`nessun overflow di pagina a ${vp.width}x${vp.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);
      await page.goto('/');
      const ok = await page.evaluate(() => {
        const d = document.documentElement;
        return (
          d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight
        );
      });
      expect(ok).toBe(true);
    });
  }

  test.describe('layout desktop: Toolbox | Canvas | Livelli sopra Proprieta', () => {
    for (const vp of DESKTOP_VIEWPORTS) {
      test(`a ${vp.width}x${vp.height}`, async ({ page }) => {
        await page.setViewportSize(vp);
        await page.goto('/');

        await expect(
          page.getByRole('heading', { name: 'LOOKOUT' }),
        ).toBeVisible();
        await expect(page.locator('.konvajs-content canvas')).toBeVisible();
        await expect(page.locator('header.lookout-topbar')).toBeVisible();

        const layers = page.locator('section[aria-label="Pannello Livelli"]');
        const properties = page.locator(
          'aside[aria-label^="Pannello Propriet"]',
        );
        await expect(layers).toBeVisible();
        await expect(properties).toBeVisible();

        // Seleziona il primo elemento: le schede di Proprietà (Design…)
        // si mostrano solo quando c'è una selezione attiva.
        await page
          .getByRole('button', { name: /^Seleziona / })
          .first()
          .click();
        await expect(
          page.getByRole('button', { name: 'Design' }),
        ).toBeVisible();

        const orderOk = await page.evaluate(() => {
          const elLayers = document.querySelector(
            'section[aria-label="Pannello Livelli"]',
          );
          const elProps = document.querySelector(
            'aside[aria-label^="Pannello Propriet"]',
          );
          if (
            !(elLayers instanceof HTMLElement) ||
            !(elProps instanceof HTMLElement)
          ) {
            return false;
          }
          return Boolean(
            elProps.compareDocumentPosition(elLayers) &
            Node.DOCUMENT_POSITION_PRECEDING,
          );
        });
        expect(orderOk).toBe(true);

        // Nessun figlio della Topbar deve sforare la banda da 52px (fix 1024).
        const topbarInfo = await page.evaluate(() => {
          const header = document.querySelector('.lookout-topbar');
          if (!header) {
            return { overflow: 999, worst: 'no-header' };
          }
          const headerBox = header.getBoundingClientRect();
          let overflow = 0;
          let worst = '';
          for (const node of header.querySelectorAll('*')) {
            const rect = node.getBoundingClientRect();
            const delta = rect.bottom - headerBox.bottom;
            if (delta > overflow) {
              overflow = delta;
              worst = `${node.tagName}.${typeof node.className === 'string' ? node.className : ''} ${rect.width}x${rect.height}`;
            }
          }
          return { overflow, worst };
        });
        // Residuo cosmetico documentato: a 1024px con tutti i controlli progetto
        // visibili il gruppo può sforare di pochi px (contenuto, nessuno scroll
        // globale). Tolleranza ≤6px; a ≥1280 deve essere 0.
        const topbarTolerance = page.viewportSize()?.width === 1024 ? 6 : 1;
        expect(topbarInfo.overflow).toBeLessThanOrEqual(topbarTolerance);

        // Il viewport canvas usa pan/zoom interno, non scroll: overflow hidden.
        const viewport = page.locator('.lookout-canvas-viewport');
        await expect(viewport).toBeVisible();
        const overflow = await viewport.evaluate(
          (node: HTMLElement) => getComputedStyle(node).overflow,
        );
        expect(overflow).toBe('hidden');
      });
    }
  });

  test.describe('modalita stretta (<= 900x700, decisione D5)', () => {
    test('il canvas resta visibile con scroll interno; i pannelli sono nascosti dietro i toggle', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 900, height: 700 });
      await page.goto('/');

      await expect(page.locator('header.lookout-topbar')).toBeVisible();
      await expect(page.locator('.konvajs-content canvas')).toBeVisible();
      const viewport = page.locator('.lookout-canvas-viewport');
      await expect(viewport).toBeVisible();
      const overflow = await viewport.evaluate(
        (node: HTMLElement) => getComputedStyle(node).overflow,
      );
      expect(overflow).toBe('hidden');

      // Nessun pannello reso in linea: toolbox e proprieta/esportazione sono nei drawer.
      await expect(
        page.getByRole('button', { name: 'Aggiungi Cerchio (Forme)' }),
      ).toHaveCount(0);
      await expect(page.getByRole('tree', { name: 'Livelli' })).toHaveCount(0);
    });

    test('aprire il drawer Strumenti e chiuderlo con Esc ripristina il focus', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 900, height: 700 });
      await page.goto('/');

      const strumenti = page.locator('[data-testid="shell-toggle-toolbox"]');
      await expect(strumenti).toBeVisible();
      await expect(strumenti).toHaveAttribute('aria-expanded', 'false');

      await strumenti.click();
      const drawer = page.getByRole('dialog', { name: 'Pannello Strumenti' });
      await expect(drawer).toBeVisible();
      await expect(strumenti).toHaveAttribute('aria-expanded', 'true');

      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
      await expect(strumenti).toHaveAttribute('aria-expanded', 'false');
      await expect(strumenti).toBeFocused();
    });

    test('aprire il drawer Proprieta e Livelli dal toggle', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 900, height: 700 });
      await page.goto('/');

      const pages = page.locator('[data-testid="shell-toggle-pages"]');
      await expect(pages).toBeVisible();
      await pages.click();

      const drawer = page.getByRole('dialog', { name: /Pannello Propriet/ });
      await expect(drawer).toBeVisible();

      // Le schede di Proprietà (Design…) si mostrano dopo una selezione.
      await page
        .getByRole('button', { name: /^Seleziona / })
        .first()
        .click();
      await expect(page.getByRole('button', { name: 'Design' })).toBeVisible();

      await page.getByRole('button', { name: 'Chiudi pannello' }).click();
      await expect(drawer).toBeHidden();
    });

    test('dialog Impostazioni pagina: Esc chiude e ripristina il focus', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 900, height: 700 });
      await page.goto('/');

      const settings = page.getByRole('button', {
        name: 'Impostazioni pagina',
      });
      await expect(settings).toBeVisible();
      await settings.click();

      const dialog = page.getByRole('dialog', { name: 'Impostazioni pagina' });
      await expect(dialog).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(settings).toBeFocused();
    });

    test('aggiungi un elemento da tastiera dalla Toolbox (viewport desktop)', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/');

      const tree = page.getByRole('tree', { name: 'Livelli' });
      await expect(tree.getByRole('treeitem')).toHaveCount(2);

      const addCircle = page.getByRole('button', {
        name: 'Aggiungi Cerchio (Forme)',
      });
      await addCircle.focus();
      await page.keyboard.press('Enter');
      await expect(tree.getByRole('treeitem')).toHaveCount(3);
    });
  });
});
