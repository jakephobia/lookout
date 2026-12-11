/**
 * 6.9 — Baseline comportamentale drag-drop (PIANO-RIFATTURA-UI).
 *
 * Drop sintetico con DataTransfer "application/lookout-toolbox-item"
 * (pattern phase6.spec.ts, test "drop coordinates include the current
 * canvas pan"). Differenze rispetto a quel test:
 * - nessun pan applicato: x/y attesi = offset del drop dentro la dropzone
 *   (createElementFromToolboxItem pone l'angolo top-left in x/y, senza
 *   centraggio: baseElement in elementFactory.ts).
 * - tolleranza +/-2px obbligatoria su x/y (pan/arrotondamenti subpixel,
 *   stessa tolleranza di phase6).
 *
 * Correzione annotata su zIndex: nello store zIndex e 0-based e viene
 * riassegnato come indice di array (assignZIndex in useProjectStore.ts):
 * un elemento appena aggiunto e in coda, quindi zIndex = max+1.
 * In Livelli (LayersPanel.tsx LayerRow) LO STESSO valore e mostrato
 * 1-based come "#<zIndex+1>" e "z<zIndex+1>": le asserzioni distinguono
 * i due sistemi (spinbutton 0-based, Livelli 1-based).
 *
 * Correzione annotata su Ctrl+Z: ShortcutListener ignora le scorciatoie
 * se il focus e in un target editabile (input). Prima di Ctrl+Z si clicca
 * la scheda Layout (focus su <button>, non editabile).
 */
import { expect, test, type Page } from '@playwright/test';

async function syntheticDrop(
  page: Page,
  toolboxItemId: string,
  offsetX: number,
  offsetY: number,
): Promise<void> {
  await page.getByTestId('canvas-dropzone').evaluate(
    (node, args) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.setData('application/lookout-toolbox-item', args.itemId);
      const bounds = node.getBoundingClientRect();
      node.dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          clientX: bounds.left + args.offsetX,
          clientY: bounds.top + args.offsetY,
          dataTransfer,
        }),
      );
    },
    { itemId: toolboxItemId, offsetX, offsetY },
  );
}

async function openLayoutPanel(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Layout' }).click();
}

function spinbutton(page: Page, name: string) {
  return page.getByRole('spinbutton', { name, exact: true });
}

test('drop sintetico: tipo creato, x/y entro +/-2px, selezionato, zIndex=max+1', async ({
  page,
}) => {
  await page.goto('/');

  const layers = page.getByRole('tree', { name: 'Livelli' });
  const items = layers.getByRole('treeitem');
  await expect(items).toHaveCount(2);
  const initialCount = await items.count();
  // zIndex 0-based esistenti: 0..initialCount-1 (assignZIndex). Il nuovo
  // elemento in coda avra zIndex = initialCount = max+1.
  const expectedZIndex = initialCount;

  await syntheticDrop(page, 'shape-circle', 200, 180);
  await expect(items).toHaveCount(initialCount + 1);

  // Tipo elemento creato: etichetta Livelli "<TYPE> ..." (LayersPanel
  // elementLabel). shape-circle -> type SHAPE (elementFactory TOOLBOX_ITEMS).
  const lastItem = items.last();
  await expect(lastItem).toContainText('SHAPE');
  // In Livelli lo stesso zIndex e 1-based: "#<expectedZIndex+1>".
  await expect(lastItem).toContainText(`#${expectedZIndex + 1}`);

  // Elemento selezionato: aria-selected sul treeitem e spinbutton Layout
  // con i valori dell'elemento appena droppato.
  await expect(lastItem).toHaveAttribute('aria-selected', 'true');
  await openLayoutPanel(page);
  await expect
    .poll(async () => {
      const x = Number(await spinbutton(page, 'x').inputValue());
      const y = Number(await spinbutton(page, 'y').inputValue());
      const zIndex = Number(await spinbutton(page, 'zIndex').inputValue());
      return (
        Math.abs(x - 200) <= 2 &&
        Math.abs(y - 180) <= 2 &&
        zIndex === expectedZIndex
      );
    })
    .toBe(true);
});

test('3 drop: ordine stacking nei Livelli e Ctrl+Z rimuove l\'ultimo', async ({
  page,
}) => {
  await page.goto('/');

  const layers = page.getByRole('tree', { name: 'Livelli' });
  const items = layers.getByRole('treeitem');
  await expect(items).toHaveCount(2);
  const initialCount = await items.count();

  // Tre tipi distinti cosi l'ordine e leggibile dalle etichette Livelli
  // (tre SHAPE avrebbero etichette quasi identiche "SHAPE · el-xxxx").
  const drops = [
    { itemId: 'shape-circle', x: 60, y: 120, label: 'SHAPE' },
    { itemId: 'text-title', x: 240, y: 120, label: 'Titolo' },
    { itemId: 'email-cta', x: 420, y: 120, label: 'BUTTON' },
  ];

  for (const [index, drop] of drops.entries()) {
    const expectedZIndex = initialCount + index;
    await syntheticDrop(page, drop.itemId, drop.x, drop.y);
    await expect(items).toHaveCount(initialCount + index + 1);
    await openLayoutPanel(page);
    // Elemento selezionato dopo il drop: spinbutton coerenti entro +/-2px
    // e zIndex crescente = max precedente + 1, a ogni drop.
    await expect
      .poll(async () => {
        const x = Number(await spinbutton(page, 'x').inputValue());
        const y = Number(await spinbutton(page, 'y').inputValue());
        const zIndex = Number(await spinbutton(page, 'zIndex').inputValue());
        return (
          Math.abs(x - drop.x) <= 2 &&
          Math.abs(y - drop.y) <= 2 &&
          zIndex === expectedZIndex
        );
      })
      .toBe(true);
  }

  // Ordine stacking: gli ultimi tre treeitem sono i drop in ordine di
  // creazione SHAPE -> TEXT Titolo -> BUTTON (array order = zIndex order,
  // rootIds in LayersPanel segue l'ordine dello store).
  const texts = await items.allTextContents();
  expect(texts).toHaveLength(initialCount + drops.length);
  expect(texts[initialCount]).toContain('SHAPE');
  expect(texts[initialCount + 1]).toContain('Titolo');
  expect(texts[initialCount + 2]).toContain('BUTTON');

  // Ctrl+Z rimuove l'ultimo drop (BUTTON). Focus non-editable prima della
  // scorciatoia: click su Layout (vedi nota in testata).
  await openLayoutPanel(page);
  await page.keyboard.press('Control+z');
  await expect(items).toHaveCount(initialCount + drops.length - 1);
  const afterUndo = await items.allTextContents();
  expect(afterUndo).toHaveLength(initialCount + drops.length - 1);
  expect(afterUndo[afterUndo.length - 1]).toContain('Titolo');
  expect(afterUndo.some(text => text.includes('BUTTON'))).toBe(false);
});
