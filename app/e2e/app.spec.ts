import { expect, test } from '@playwright/test';

test('renders LOOKOUT and paints the canvas with design tokens', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page).toHaveTitle('LOOKOUT');
  await expect(page.getByRole('heading', { name: 'LOOKOUT' })).toBeVisible();
  await expect(page.locator('.konvajs-content canvas')).toHaveCount(1);

  const pixel = await page.locator('.konvajs-content canvas').evaluate(node => {
    const context = (node as HTMLCanvasElement).getContext('2d');

    if (!context) {
      throw new Error('Canvas 2D context is unavailable');
    }

    return Array.from(context.getImageData(60, 60, 1, 1).data);
  });

  expect(pixel).toEqual([255, 255, 255, 255]);
});
