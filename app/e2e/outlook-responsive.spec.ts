import { expect, test, type Page } from '@playwright/test';
import { compileExport } from '../src/compiler/compileExport';
import type { CanvasElement, PageSettings } from '../src/store/types';

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: false,
};

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'text-1',
    type: 'TEXT',
    x: 20,
    y: 30,
    width: 200,
    height: 40,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: 'Testo',
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#1e293b',
    fontWeight: 'normal',
    textAlign: 'left',
    lineHeight: 1.2,
    letterSpacing: 0,
    fill: 'transparent',
    stroke: '#cbd5e1',
    strokeWidth: 0,
    borderStyle: 'none',
    cornerRadius: 0,
    imageSrc: null,
    label: 'Testo',
    ...overrides,
  };
}

/** HTML reale dell'export: due celle affiancate e un'immagine. */
function buildResponsiveHtml(): string {
  const elements: CanvasElement[] = [
    makeElement({ id: 'left', x: 20, y: 40, text: 'LEFT' }),
    makeElement({ id: 'right', x: 320, y: 40, text: 'RIGHT' }),
    makeElement({
      id: 'image',
      type: 'IMAGE',
      x: 20,
      y: 120,
      width: 240,
      height: 120,
      src: 'https://cdn.example.com/promo.png',
      alt: 'Promo',
      cornerRadius: 0,
    }),
  ];
  const result = compileExport(elements, PAGE);
  expect(result.html).toContain('@media only screen and (max-width: 620px)');
  return result.html;
}

interface CellMetrics {
  readonly display: string;
  readonly box: { x: number; y: number; width: number; height: number };
}

async function cellMetrics(page: Page, text: string): Promise<CellMetrics> {
  const cell = page.locator('.lk-cell').filter({ hasText: text }).first();
  await expect(cell).toHaveCount(1);
  const display = await cell.evaluate(node => getComputedStyle(node).display);
  const box = await cell.boundingBox();
  if (!box) {
    throw new Error(`Cella ${text} non visibile`);
  }
  return { display, box };
}

test.describe('export HTML responsive per Outlook Mobile (chunk 3)', () => {
  test('a 375px container, celle e immagini si adattano alla larghezza', async ({
    page,
  }) => {
    const html = buildResponsiveHtml();
    await page.route('**/*', route => route.abort());
    await page.setViewportSize({ width: 375, height: 900 });
    await page.setContent(html, { waitUntil: 'domcontentloaded' });

    const containerWidth = await page
      .locator('.lk-container')
      .first()
      .evaluate(node => node.getBoundingClientRect().width);
    expect(containerWidth).toBeLessThanOrEqual(375);

    const left = await cellMetrics(page, 'LEFT');
    const right = await cellMetrics(page, 'RIGHT');
    expect(left.display).toBe('block');
    expect(right.display).toBe('block');
    expect(right.box.x).toBeCloseTo(left.box.x, 0);
    expect(right.box.y).toBeGreaterThanOrEqual(
      left.box.y + left.box.height - 1,
    );

    const image = page.locator('.lk-img');
    await expect(image).toHaveCount(1);
    const imageBox = await image.boundingBox();
    if (!imageBox) {
      throw new Error('Immagine non visibile');
    }
    expect(imageBox.width).toBeGreaterThanOrEqual(300);
    expect(imageBox.width).toBeLessThanOrEqual(376);
  });

  test('a 800px il layout desktop resta affiancato', async ({ page }) => {
    const html = buildResponsiveHtml();
    await page.route('**/*', route => route.abort());
    await page.setViewportSize({ width: 800, height: 900 });
    await page.setContent(html, { waitUntil: 'domcontentloaded' });

    const left = await cellMetrics(page, 'LEFT');
    const right = await cellMetrics(page, 'RIGHT');
    expect(left.display).toBe('table-cell');
    expect(right.display).toBe('table-cell');
    expect(Math.abs(right.box.y - left.box.y)).toBeLessThanOrEqual(1);
    expect(right.box.x).toBeGreaterThanOrEqual(left.box.x + left.box.width - 1);
  });
});
