/* LOOKOUT — W20 (D19): maniglia altezza pagina.
 *
 * Copre: bordo dell'ultimo elemento visibile (clamp inferiore), allungamento,
 * minimo di pagina, tastiera, drag in coordinate schermo/zoom e persistenza
 * nello store tramite `setPage`.
 */

import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PageHeightHandle } from '../canvas/PageHeightHandle';
import {
  clampPageHeightTarget,
  getContentBottom,
  getPageHeightAfterKey,
  getPageHeightFromPointer,
  getPageHeightLimits,
} from '../canvas/pageHeight';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement, ElementType, PageSettings } from '../store/types';
import { PAGE_HEIGHT_MAX, PAGE_HEIGHT_MIN } from '../utils/limits';

const CONTENT_BOTTOM = 640;

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'el-1',
    type: 'SHAPE' as ElementType,
    shapeType: 'rect',
    x: 0,
    y: 500,
    width: 100,
    height: 140,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    locked: false,
    visible: true,
    fill: '#ffffff',
    stroke: '#cbd5e1',
    strokeWidth: 1,
    opacity: 1,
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

function makePage(height: number): PageSettings {
  return {
    width: 600,
    height,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
}

describe('W20 — geometria altezza pagina', () => {
  it('usa y + height * |scaleY| e ignora gli elementi nascosti', () => {
    const elements = [
      makeElement({ id: 'a', y: 100, height: 50 }),
      makeElement({ id: 'b', y: 300, height: 20, scaleY: 1.5 }),
      makeElement({ id: 'c', y: 600, height: 100, visible: false }),
    ];
    expect(getContentBottom(elements)).toBe(330);
    expect(getPageHeightLimits(elements).min).toBe(330);
  });

  it('senza contenuto usa il minimo di pagina esistente', () => {
    expect(getContentBottom([])).toBe(0);
    expect(getPageHeightLimits([])).toEqual({
      min: PAGE_HEIGHT_MIN,
      max: PAGE_HEIGHT_MAX,
    });
  });

  it('arrotonda per eccesso il bordo dell ultimo elemento', () => {
    const elements = [makeElement({ y: 700, height: 43.2 })];
    expect(getPageHeightLimits(elements).min).toBe(744);
  });

  it('clamp: mai sotto il contenuto, mai sopra il massimo, px interi', () => {
    const elements = [makeElement({ y: 500, height: 140 })];
    expect(clampPageHeightTarget({ target: 300, current: 900, elements })).toBe(
      CONTENT_BOTTOM,
    );
    expect(
      clampPageHeightTarget({ target: 99999, current: 900, elements }),
    ).toBe(PAGE_HEIGHT_MAX);
    expect(
      clampPageHeightTarget({ target: 900.6, current: 900, elements }),
    ).toBe(901);
  });

  it('drag: delta schermo diviso per lo zoom', () => {
    expect(
      getPageHeightFromPointer({
        startHeight: 900,
        deltaClientY: 300,
        zoom: 1.5,
        elements: [],
      }),
    ).toBe(1100);
    expect(
      getPageHeightFromPointer({
        startHeight: 900,
        deltaClientY: -10000,
        zoom: 1,
        elements: [],
      }),
    ).toBe(PAGE_HEIGHT_MIN);
  });

  it('tastiera: passo base e clamp sul contenuto', () => {
    const elements = [makeElement({ y: 500, height: 140 })];
    expect(getPageHeightAfterKey({ current: 900, delta: 10, elements })).toBe(
      910,
    );
    expect(getPageHeightAfterKey({ current: 650, delta: -10, elements })).toBe(
      CONTENT_BOTTOM,
    );
    expect(getPageHeightAfterKey({ current: 640, delta: -50, elements })).toBe(
      CONTENT_BOTTOM,
    );
  });
});

describe('W20 — PageHeightHandle', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;

  function resetStore(initialHeight = 900): void {
    useProjectStore.getState().setProject({
      elements: [makeElement()],
      page: makePage(initialHeight),
    });
  }

  beforeEach(() => {
    resetStore();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root!.unmount();
    });
    document.body.removeChild(container);
  });

  function mount(zoom = 1, bottomOffsetPx = 900): void {
    act(() => {
      root!.render(
        <PageHeightHandle zoom={zoom} bottomOffsetPx={bottomOffsetPx} />,
      );
    });
  }

  function handleElement(): HTMLElement {
    const handle = container.querySelector<HTMLElement>(
      '[data-testid="page-height-handle"]',
    );
    expect(handle).not.toBeNull();
    return handle as HTMLElement;
  }

  function pressKey(key: string, shiftKey = false): void {
    act(() => {
      handleElement().dispatchEvent(
        new KeyboardEvent('keydown', {
          key,
          shiftKey,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
  }

  function pageHeight(): number {
    return useProjectStore.getState().page.height;
  }

  it('espone il ruolo separator con limiti e valore correnti', () => {
    mount();
    const handle = handleElement();
    expect(handle.getAttribute('role')).toBe('separator');
    expect(handle.getAttribute('aria-orientation')).toBe('horizontal');
    expect(handle.getAttribute('aria-label')).toBe('Altezza pagina');
    expect(handle.getAttribute('aria-valuenow')).toBe('900');
    expect(handle.getAttribute('aria-valuemin')).toBe(String(CONTENT_BOTTOM));
    expect(handle.getAttribute('aria-valuemax')).toBe(String(PAGE_HEIGHT_MAX));
    expect(handle.tabIndex).toBe(0);
  });

  it('resta ancorata al bordo inferiore visivo a ogni zoom', () => {
    mount(1.5, 1350);
    expect(handleElement().style.top).toBe('1350px');
  });

  it('ArrowDown allunga di 10 px e salva in page', () => {
    mount();
    pressKey('ArrowDown');
    expect(pageHeight()).toBe(910);
    expect(useProjectStore.getState().page).toMatchObject({
      width: 600,
      height: 910,
    });
    expect(useProjectStore.getState().dirty).toBe(true);
  });

  it('Shift+ArrowDown allunga di 50 px', () => {
    mount();
    pressKey('ArrowDown', true);
    expect(pageHeight()).toBe(950);
  });

  it('accorciando non scende sotto l ultimo elemento visibile', () => {
    mount();
    act(() => {
      useProjectStore.getState().setPage({ height: 650 });
    });
    expect(handleElement().getAttribute('aria-valuenow')).toBe('650');
    pressKey('ArrowUp');
    expect(pageHeight()).toBe(CONTENT_BOTTOM);
    pressKey('ArrowUp');
    expect(pageHeight()).toBe(CONTENT_BOTTOM);
  });

  it('non allunga la pagina con ArrowUp se è già sotto il contenuto', () => {
    resetStore(300);
    mount();
    expect(handleElement().getAttribute('aria-valuemin')).toBe('300');
    pressKey('ArrowUp');
    expect(pageHeight()).toBe(300);
    pressKey('ArrowDown');
    expect(pageHeight()).toBe(310);
  });

  it('riflette un altezza cambiata da un altro controllo', () => {
    mount();
    act(() => {
      useProjectStore.getState().setPage({ height: 750 });
    });
    expect(handleElement().getAttribute('aria-valuenow')).toBe('750');
  });

  it('drag: allunga e accorcia in px schermo, con clamp sul contenuto', () => {
    mount();
    const handle = handleElement();
    act(() => {
      handle.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          button: 0,
          clientY: 900,
          pointerId: 7,
        }),
      );
    });
    expect(handleElement().getAttribute('data-dragging')).toBe('true');

    act(() => {
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientY: 1000, pointerId: 7 }),
      );
    });
    expect(pageHeight()).toBe(1000);

    // Trascinamento sopra l'ultimo elemento: si ferma al suo bordo.
    act(() => {
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientY: 0, pointerId: 7 }),
      );
    });
    expect(pageHeight()).toBe(CONTENT_BOTTOM);

    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7 }));
    });
    expect(handleElement().getAttribute('data-dragging')).toBe('false');

    // Dopo il rilascio i listener sono rimossi.
    act(() => {
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientY: 1200, pointerId: 7 }),
      );
    });
    expect(pageHeight()).toBe(CONTENT_BOTTOM);
  });

  it('drag: delta schermo convertito con lo zoom e clamp sul massimo', () => {
    mount(1.5, 1350);
    const handle = handleElement();
    act(() => {
      handle.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          button: 0,
          clientY: 500,
          pointerId: 9,
        }),
      );
    });
    act(() => {
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientY: 800, pointerId: 9 }),
      );
    });
    // 300 px schermo / 1.5 = 200 px pagina.
    expect(pageHeight()).toBe(1100);

    act(() => {
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientY: 20500, pointerId: 9 }),
      );
    });
    expect(pageHeight()).toBe(PAGE_HEIGHT_MAX);
  });
});
