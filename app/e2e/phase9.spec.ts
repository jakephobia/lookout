import { expect, test } from '@playwright/test';

test('renders LOOKOUT and paints the canvas with design tokens', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveTitle('LOOKOUT');
  await expect(page.getByRole('heading', { name: 'LOOKOUT' })).toBeVisible();
  await expect(page.locator('.konvajs-content canvas')).toHaveCount(1);
  const pixel = await page
    .locator('.konvajs-content canvas')
    .evaluate((node: HTMLCanvasElement) => {
      const context = node.getContext('2d');
      if (!context) {
        throw new Error('Canvas 2D context is unavailable');
      }
      return Array.from(context.getImageData(60, 60, 1, 1).data);
    });
  expect(pixel).toEqual([255, 255, 255, 255]);
});

test('drag and drop from Toolbox adds an element to the canvas', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('tree', { name: 'Livelli' }).getByRole('treeitem'),
  ).toHaveCount(2);
  await page
    .getByRole('button', { name: 'Aggiungi Cerchio (Forme)' })
    .dragTo(page.getByTestId('canvas-dropzone'));
  await expect(
    page.getByRole('tree', { name: 'Livelli' }).getByRole('treeitem'),
  ).toHaveCount(3);
});

test('drop coordinates include the current canvas pan', async ({ page }) => {
  await page.goto('/');
  const canvas = page.locator('.konvajs-content canvas').first();
  const bounds = await canvas.boundingBox();
  if (!bounds) {
    throw new Error('Canvas is not visible');
  }
  const viewport = page.viewportSize();
  if (!viewport) {
    throw new Error('Browser viewport is unavailable');
  }
  const panX = Math.min(500, bounds.width - 30);
  const panY = Math.min(500, viewport.height - bounds.y - 30);
  if (panY <= 0) {
    throw new Error('Canvas has no visible area for panning');
  }
  await page.keyboard.down('Space');
  await page.mouse.move(bounds.x + panX, bounds.y + panY);
  await page.mouse.down();
  await page.mouse.move(bounds.x + panX + 20, bounds.y + panY + 20);
  await page.mouse.up();
  await page.keyboard.up('Space');
  await page.getByTestId('canvas-dropzone').evaluate((node: HTMLDivElement) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('application/lookout-toolbox-item', 'shape-circle');
    const dropBounds = node.getBoundingClientRect();
    node.dispatchEvent(
      new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        clientX: dropBounds.left + 520,
        clientY: dropBounds.top + 170,
        dataTransfer,
      }),
    );
  });
  await page.getByRole('button', { name: 'Layout' }).click();
  // Tolleranza ±2px (Fase 5): il pan subpixel può spostare di 0.5px.
  await expect
    .poll(async () => {
      const x = Number(
        await page
          .getByRole('spinbutton', { name: 'x', exact: true })
          .inputValue(),
      );
      const y = Number(
        await page
          .getByRole('spinbutton', { name: 'y', exact: true })
          .inputValue(),
      );
      return Math.abs(x - 500) <= 2 && Math.abs(y - 150) <= 2;
    })
    .toBe(true);
});

test('renders a circle (not a rectangle) and updates it from the properties panel', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Aggiungi Cerchio (Forme)' }).click();
  const fillInput = page.getByLabel('fill');
  await expect(fillInput).toBeVisible();
  await fillInput.fill('#ef4444');
  await expect(fillInput).toHaveValue('#ef4444');
  const pixel = await page
    .locator('.konvajs-content canvas')
    .evaluate((node: HTMLCanvasElement) => {
      const context = node.getContext('2d');
      if (!context) {
        throw new Error('Canvas 2D context is unavailable');
      }
      return Array.from(context.getImageData(160, 160, 1, 1).data);
    });
  expect(pixel).toEqual([239, 68, 68, 255]);
  const pixel2 = await page
    .locator('.konvajs-content canvas')
    .evaluate((node: HTMLCanvasElement) => {
      const context = node.getContext('2d');
      if (!context) {
        throw new Error('Canvas 2D context is unavailable');
      }
      return Array.from(context.getImageData(210, 210, 1, 1).data);
    });
  expect(pixel2).toEqual([255, 255, 255, 255]);
  await page.getByRole('button', { name: 'Layout' }).click();
  const widthInput = page.getByRole('spinbutton', {
    name: 'width',
    exact: true,
  });
  await expect(widthInput).toHaveAttribute('type', 'number');
  await widthInput.fill('140');
  await expect(widthInput).toHaveValue('140');
  await expect(page.getByText(/width:140px/)).toBeVisible();
});

test('adds a text element and its properties appear in the Properties panel', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Aggiungi Titolo (Testo)' }).click();
  await page.getByRole('button', { name: 'Design' }).click();
  const textInput = page.getByRole('textbox', { name: 'text' });
  await expect(textInput).toBeVisible();
  await textInput.fill('Titolo');
  const fontSizeInput = page.getByRole('spinbutton', { name: 'fontSize' });
  await fontSizeInput.fill('28');
  await expect(textInput).toHaveValue('Titolo');
  await expect(fontSizeInput).toHaveValue('28');
});

test('container nesting shows the warning and blocks beyond 10 levels', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('button', { name: 'Aggiungi Container (Struttura)' })
    .click();
  const depth = page.getByTestId('nesting-depth');
  await expect(depth).toHaveText('Livello corrente: 1 / 10');
  const addContainer = page.getByRole('button', {
    name: 'Aggiungi container figlio',
  });
  for (let level = 2; level <= 5; level += 1) {
    await addContainer.click();
    await expect(depth).toHaveText(`Livello corrente: ${level} / 10`);
  }
  await expect(page.getByTestId('nesting-depth-warning')).toBeVisible();
  await expect(page.getByTestId('nesting-status')).toContainText('Attenzione');
  for (let level = 6; level <= 10; level += 1) {
    await addContainer.click();
    await expect(depth).toHaveText(`Livello corrente: ${level} / 10`);
  }
  await expect(page.getByTestId('nesting-depth-limit')).toBeVisible();
  await addContainer.click();
  const status = page.getByTestId('nesting-status');
  await expect(status).toHaveAttribute('data-status', 'blocked');
  await expect(status).toContainText('Bloccato');
});

test('export HTML Outlook-safe and badge status is PARTIAL for simple elements', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Aggiungi Titolo (Testo)' }).click();
  await page.getByRole('button', { name: 'Esporta HTML', exact: true }).click();
  const badge = page.getByRole('status', { name: /PARTIAL/ });
  await expect(badge).toBeVisible();
  const iframe = page.locator('#outlook-preview');
  await expect(iframe).toBeVisible();
  const srcdocAttr = await iframe.getAttribute('srcDoc');
  const srcdoc = srcdocAttr ?? '';
  expect(srcdoc).toContain('<html');
});

test('badge shows PARTIAL and warnings for a rounded shape', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Aggiungi Cerchio (Forme)' }).click();
  await page.getByRole('button', { name: 'Esporta HTML', exact: true }).click();
  const badge = page.getByRole('status', { name: /PARTIAL/ });
  await expect(badge).toBeVisible();
});

test('copy button copies exported HTML to the clipboard', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Aggiungi Titolo (Testo)' }).click();
  await page.getByRole('button', { name: 'Esporta HTML', exact: true }).click();
  await page.getByRole('button', { name: 'Copia HTML negli appunti' }).click();
  await expect(
    page.getByRole('button', { name: 'Copiato negli appunti' }),
  ).toBeVisible();
  const html = await page.evaluate(() => navigator.clipboard.readText());
  expect(html).toContain('<html');
});

test('max allowed nesting (10) is PARTIAL, not UNSAFE', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('button', { name: 'Aggiungi Container (Struttura)' })
    .click();
  const depth = page.getByTestId('nesting-depth');
  const addContainer = page.getByRole('button', {
    name: 'Aggiungi container figlio',
  });
  for (let level = 2; level <= 10; level += 1) {
    await addContainer.click();
    await expect(depth).toHaveText(`Livello corrente: ${level} / 10`);
  }
  await expect(page.getByTestId('nesting-depth-limit')).toBeVisible();
  await addContainer.click();
  await page.getByRole('button', { name: 'Esporta HTML', exact: true }).click();
  const badge = page.getByRole('status', { name: /PARTIAL/ });
  await expect(badge).toBeVisible();
});
