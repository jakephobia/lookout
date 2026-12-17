/* LOOKOUT — Test per verticalCompaction (Fase 3 / W15).
 *
 * Copre: analyzeVerticalGaps e compactVerticalGaps con i casi richiesti:
 * - gap 145 → target
 * - due colonne stessa riga non spezzate
 * - più gap consecutivi
 * - elemento locked
 * - figli di container spostati insieme
 * - nessun gap
 */

import { describe, expect, it } from 'vitest';
import {
  analyzeVerticalGaps,
  compactVerticalGaps,
  type VerticalGapOptions,
} from '../utils/verticalCompaction';
import type { CanvasElement, PageSettings } from '../store/types';

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: false,
};

function makeElement(
  id: string,
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return {
    id,
    type: 'SHAPE',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    fill: '#ffffff',
    stroke: '#cbd5e1',
    strokeWidth: 0,
    text: '',
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#1e293b',
    textAlign: 'left',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    ...overrides,
  };
}

function gapsOf(
  elements: CanvasElement[],
  options: VerticalGapOptions = {},
): ReturnType<typeof analyzeVerticalGaps> {
  return analyzeVerticalGaps(elements, PAGE, options);
}

describe('analyzeVerticalGaps', () => {
  it('restituisce array vuoto con meno di 2 elementi radice', () => {
    expect(gapsOf([makeElement('a', { y: 0, height: 100 })])).toHaveLength(0);
    expect(gapsOf([])).toHaveLength(0);
  });

  it('segnala un gap > soglia tra due blocchi (145 px)', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('b', { y: 245, height: 100 }),
    ];
    const gaps = gapsOf(elements, { thresholdPx: 64 });
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.startY).toBe(100);
    expect(gaps[0]!.endY).toBe(245);
    expect(gaps[0]!.gapPx).toBe(145);
    expect(gaps[0]!.beforeElementIds).toEqual(['a']);
    expect(gaps[0]!.afterElementIds).toEqual(['b']);
  });

  it('non segnala gap sotto la soglia', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('b', { y: 130, height: 100 }),
    ];
    expect(gapsOf(elements, { thresholdPx: 64 })).toHaveLength(0);
  });

  it('due colonne affiancate nella stessa riga non spezzano il gap', () => {
    const elements = [
      makeElement('a', { x: 0, y: 0, width: 100, height: 100 }),
      makeElement('b', { x: 120, y: 0, width: 100, height: 100 }),
      makeElement('c', { y: 200, height: 100 }),
    ];
    const gaps = gapsOf(elements, { thresholdPx: 64 });
    // a e b sono affiancate (stessa riga), c è sotto con gap 100 (> 64)
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.beforeElementIds).toContain('a');
    expect(gaps[0]!.beforeElementIds).toContain('b');
    expect(gaps[0]!.afterElementIds).toEqual(['c']);
  });

  it('elementi sovrapposti non generano falsi positivi', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('b', { y: 50, height: 100 }), // sovrapposta a a (riga 0-150)
      makeElement('c', { y: 250, height: 100 }), // gap 100 > 64
    ];
    const gaps = gapsOf(elements, { thresholdPx: 64 });
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.beforeElementIds).toContain('a');
    expect(gaps[0]!.beforeElementIds).toContain('b');
    expect(gaps[0]!.afterElementIds).toEqual(['c']);
  });

  it('più gap consecutivi vengono tutti segnalati', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('b', { y: 200, height: 100 }),
      makeElement('c', { y: 450, height: 100 }),
    ];
    const gaps = gapsOf(elements, { thresholdPx: 64 });
    expect(gaps).toHaveLength(2);
    expect(gaps[0]!.gapPx).toBe(100);
    expect(gaps[1]!.gapPx).toBe(150);
  });

  it('ignora gli elementi figlio (seguono il genitore)', () => {
    const elements = [
      makeElement('container', { type: 'CONTAINER', y: 0, height: 100 }),
      makeElement('child', { parentId: 'container', y: 200, height: 50 }),
      makeElement('b', { y: 250, height: 100 }),
    ];
    const gaps = gapsOf(elements, { thresholdPx: 64 });
    // Il child ha parentId quindi non è radice; container (0-100) e b (250-350)
    // generano un gap di 150.
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.beforeElementIds).toEqual(['container']);
    expect(gaps[0]!.afterElementIds).toEqual(['b']);
  });

  it('ignora elementi non visibili', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100, visible: false }),
      makeElement('b', { y: 200, height: 100 }),
    ];
    expect(gapsOf(elements, { thresholdPx: 64 })).toHaveLength(0);
  });
});

describe('compactVerticalGaps', () => {
  it('riduce un gap 145 px al target 16 px spostando il blocco sotto', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('b', { y: 245, height: 100 }),
    ];
    const result = compactVerticalGaps(elements, PAGE);
    expect(result.gapsFixed).toBe(1);
    expect(result.shiftedPx).toBe(129); // 145 - 16
    expect(result.elements.find(e => e.id === 'a')!.y).toBe(0);
    expect(result.elements.find(e => e.id === 'b')!.y).toBe(116); // 245 - 129
  });

  it('due colonne stessa riga non spezzate: solo il blocco sotto si sposta', () => {
    const elements = [
      makeElement('a', { x: 0, y: 0, width: 100, height: 100 }),
      makeElement('b', { x: 120, y: 0, width: 100, height: 100 }),
      makeElement('c', { y: 200, height: 100 }),
    ];
    const result = compactVerticalGaps(elements, PAGE);
    expect(result.gapsFixed).toBe(1);
    expect(result.elements.find(e => e.id === 'a')!.y).toBe(0);
    expect(result.elements.find(e => e.id === 'b')!.y).toBe(0);
    expect(result.elements.find(e => e.id === 'c')!.y).toBe(116); // 200 - 84
  });

  it('più gap consecutivi vengono compattati entrambi', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('b', { y: 200, height: 100 }),
      makeElement('c', { y: 450, height: 100 }),
    ];
    const result = compactVerticalGaps(elements, PAGE);
    expect(result.gapsFixed).toBe(2);
    expect(result.elements.find(e => e.id === 'a')!.y).toBe(0);
    // b: gap1=100→16, shift=84. b.y = 200-84 = 116
    expect(result.elements.find(e => e.id === 'b')!.y).toBe(116);
    // c: dopo gap1 c.y=450-84=366. gap2: b.bottom=216, c.top=366, gap=150→16, shift=134.
    // c.y = 366-134 = 232. Totale shift c = 84+134 = 218.
    expect(result.elements.find(e => e.id === 'c')!.y).toBe(232);
    expect(result.shiftedPx).toBe(302); // b:84, c:218 → totale 302
  });

  it('elemento locked sotto il gap blocca la compattazione di quel gap', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('locked', { y: 245, height: 100, locked: true }),
      makeElement('b', { y: 450, height: 100 }),
    ];
    const result = compactVerticalGaps(elements, PAGE);
    // Gap 1 (a→locked, 145px): locked è sotto il gap (y >= 245) → saltato.
    // Gap 2 (locked→b, 105px): b è sotto (non locked) → compattato.
    expect(result.gapsFixed).toBe(1);
    expect(result.elements.find(e => e.id === 'locked')!.y).toBe(245);
    // b: gap 105 → 16, shift 89. b.y = 450 - 89 = 361
    expect(result.elements.find(e => e.id === 'b')!.y).toBe(361);
  });

  it('figli di container si spostano insieme al genitore', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('container', { type: 'CONTAINER', y: 245, height: 100 }),
      makeElement('child', {
        parentId: 'container',
        x: 10,
        y: 10,
        width: 50,
        height: 50,
      }),
      makeElement('b', { y: 450, height: 100 }),
    ];
    const result = compactVerticalGaps(elements, PAGE);
    expect(result.gapsFixed).toBe(2);
    // container si sposta con il primo gap (shift 129): 245-129 = 116
    const container = result.elements.find(e => e.id === 'container')!;
    const child = result.elements.find(e => e.id === 'child')!;
    expect(container.y).toBe(116);
    // child mantiene l'offset relativo: y assoluto = 10 + (116-245) = -119
    expect(child.y).toBe(-119);
    expect(child.parentId).toBe('container');
    // b si sposta con entrambi i gap: 450 - 129 - 218 = 103... aspetta
    // Gap 2: container.bottom=216, b.top=450, gap=234, shift=218. b.y = 450-218 = 232
    expect(result.elements.find(e => e.id === 'b')!.y).toBe(232);
  });

  it('nessuna modifica se non ci sono gap', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('b', { y: 110, height: 100 }), // gap 10 < 64
    ];
    const result = compactVerticalGaps(elements, PAGE);
    expect(result.gapsFixed).toBe(0);
    expect(result.shiftedPx).toBe(0);
    expect(result.elements).toEqual(elements);
  });

  it('preserva zIndex, id e stili', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100, zIndex: 5, fill: '#ff0000' }),
      makeElement('b', { y: 245, height: 100, zIndex: 3, fill: '#00ff00' }),
    ];
    const result = compactVerticalGaps(elements, PAGE);
    const a = result.elements.find(e => e.id === 'a')!;
    const b = result.elements.find(e => e.id === 'b')!;
    expect(a.zIndex).toBe(5);
    expect(a.fill).toBe('#ff0000');
    expect(b.zIndex).toBe(3);
    expect(b.fill).toBe('#00ff00');
    expect(result.elements.map(e => e.id)).toEqual(['a', 'b']);
  });

  it('target gap personalizzato', () => {
    const elements = [
      makeElement('a', { y: 0, height: 100 }),
      makeElement('b', { y: 200, height: 100 }),
    ];
    const result = compactVerticalGaps(elements, PAGE, {
      thresholdPx: 64,
      targetGapPx: 40,
    });
    expect(result.gapsFixed).toBe(1);
    expect(result.elements.find(e => e.id === 'b')!.y).toBe(140); // 200 - (100-40)
  });
});
