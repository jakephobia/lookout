import { expect, test, type Page } from '@playwright/test';

function canvasPixel(page: Page, x: number, y: number): Promise<number[]> {
  return page.locator('.konvajs-content canvas').evaluate(
    (node, coords) => {
      const context = (node as HTMLCanvasElement).getContext('2d');

      if (!context) {
        throw new Error('Canvas 2D context is unavailable');
      }

      return Array.from(context.getImageData(coords.x, coords.y, 1, 1).data);
    },
    { x, y },
  );
}

test('drag and drop from Toolbox adds an element to the canvas', async ({
  page,
}) => {
  await page.goto('/');

  const layerItems = page
    .getByRole('tree', { name: 'Livelli' })
    .getByRole('treeitem');
  await expect(layerItems).toHaveCount(2);

  await page
    .getByRole('button', { name: 'Aggiungi Cerchio (Forme)' })
    .dragTo(page.getByTestId('canvas-dropzone'));

  await expect(layerItems).toHaveCount(3);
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

  await page.getByTestId('canvas-dropzone').evaluate(node => {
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

  // The circle occupies the 100,100-220,220 box, so its center is 160,160.
  await expect
    .poll(() => canvasPixel(page, 160, 160))
    .toEqual([239, 68, 68, 255]);

  // A rectangle would paint this corner; the circle does not reach it.
  await expect
    .poll(() => canvasPixel(page, 210, 210))
    .toEqual([255, 255, 255, 255]);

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

test('container nesting shows the >4 warning and blocks beyond 10 levels', async ({
  page,
}) => {
  await page.goto('/');

  await page
    .getByRole('button', { name: 'Aggiungi Container (Struttura)' })
    .click();

  const depth = page.getByTestId('nesting-depth');
  const addContainer = page.getByRole('button', {
    name: 'Aggiungi container figlio',
  });

  await expect(depth).toHaveText('Livello corrente: 1 / 10');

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
