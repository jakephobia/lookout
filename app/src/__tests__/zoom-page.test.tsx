/* LOOKOUT — W20 (D18): lo zoom scala insieme contenuto e foglio.
 *
 * Il bug originale: Stage a 600x900 con scaleX/scaleY = zoom tagliava il
 * contenuto a destra (e in basso) appena lo zoom superava 1. Qui si verifica
 * che il canvas cresca (pageWidth * zoom) mentre le coordinate logiche degli
 * elementi, lo sfondo pagina e la griglia restano quelle della pagina.
 */

import { act, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import { CanvasStage } from '../canvas/CanvasStage';
import { CanvasLayer } from '../canvas/CanvasLayer';
import { getCanvasDropPoint } from '../hooks/useElementDrag';
import { getColumnLines, snapElementX } from '../utils/snapping';
import type { CanvasElement, ElementType, PageSettings } from '../store/types';

vi.mock('react-konva', async () => {
  const ReactModule = await import('react');

  const Stage = ReactModule.forwardRef<HTMLDivElement, Record<string, unknown>>(
    (props, ref) =>
      ReactModule.createElement(
        'div',
        {
          ref,
          'data-testid': 'konva-stage',
          'data-width': String(props.width),
          'data-height': String(props.height),
          'data-scale-x': String(props.scaleX),
          'data-scale-y': String(props.scaleY),
        },
        props.children as ReactNode,
      ),
  );

  const Rect = (props: Record<string, unknown>) =>
    ReactModule.createElement('div', {
      'data-testid': 'konva-rect',
      'data-name': typeof props.name === 'string' ? props.name : null,
      'data-x': String(props.x ?? 0),
      'data-y': String(props.y ?? 0),
      'data-width': String(props.width ?? 0),
      'data-height': String(props.height ?? 0),
    });

  const Line = (props: Record<string, unknown>) =>
    ReactModule.createElement('div', {
      'data-testid': 'konva-line',
      'data-points': JSON.stringify(props.points ?? []),
    });

  const Transformer = ReactModule.forwardRef<
    HTMLDivElement,
    Record<string, unknown>
  >((_props, ref) =>
    ReactModule.createElement('div', {
      ref,
      'data-testid': 'konva-transformer',
    }),
  );

  // La griglia usa una sola Shape con sceneFunc: qui la eseguiamo con un
  // contesto finto per esporre i segmenti disegnati (moveTo/lineTo).
  const Shape = (props: Record<string, unknown>) => {
    const points: number[][] = [];
    const context = {
      beginPath: vi.fn(),
      moveTo: (x: number, y: number) => {
        points.push([x, y]);
      },
      lineTo: (x: number, y: number) => {
        points.push([x, y]);
      },
      strokeShape: vi.fn(),
    };
    const sceneFunc = props.sceneFunc;
    if (typeof sceneFunc === 'function') {
      (sceneFunc as (ctx: unknown, shape: unknown) => void)(context, {});
    }
    return ReactModule.createElement('div', {
      'data-testid': 'konva-shape',
      'data-name': typeof props.name === 'string' ? props.name : null,
      'data-points': JSON.stringify(points),
    });
  };

  return {
    Stage,
    Layer: (props: Record<string, unknown>) =>
      ReactModule.createElement(
        'div',
        { 'data-testid': 'konva-layer' },
        props.children as ReactNode,
      ),
    Rect,
    Text: Rect,
    Group: (props: Record<string, unknown>) =>
      ReactModule.createElement(
        'div',
        { 'data-testid': 'konva-group' },
        props.children as ReactNode,
      ),
    Line,
    Shape,
    Transformer,
    Arrow: Rect,
    Circle: Rect,
    Ellipse: Rect,
    Path: Rect,
    RegularPolygon: Rect,
    Star: Rect,
  };
});

const PAGE_WIDTH = 600;
const PAGE_HEIGHT = 900;

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'el-1',
    type: 'SHAPE' as ElementType,
    shapeType: 'rect',
    x: 100,
    y: 200,
    width: 120,
    height: 40,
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

function makePage(): PageSettings {
  return {
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
}

describe('W20 — zoom che scala la pagina', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    useProjectStore.getState().setProject({
      elements: [makeElement()],
      page: makePage(),
    });
  });

  afterEach(() => {
    act(() => {
      root!.unmount();
    });
    document.body.removeChild(container);
  });

  function renderCanvas(zoom: number): void {
    act(() => {
      root!.render(
        <CanvasStage width={PAGE_WIDTH} height={PAGE_HEIGHT} zoom={zoom}>
          <CanvasLayer />
        </CanvasStage>,
      );
    });
  }

  function stageElement(): HTMLElement {
    const stage = container.querySelector<HTMLElement>(
      '[data-testid="konva-stage"]',
    );
    expect(stage).not.toBeNull();
    return stage as HTMLElement;
  }

  function backgroundElement(): HTMLElement {
    const background = container.querySelector<HTMLElement>(
      '[data-name="canvas-background"]',
    );
    expect(background).not.toBeNull();
    return background as HTMLElement;
  }

  it.each([
    { zoom: 1, expectedWidth: 600, expectedHeight: 900 },
    { zoom: 1.5, expectedWidth: 900, expectedHeight: 1350 },
    { zoom: 0.5, expectedWidth: 300, expectedHeight: 450 },
  ])(
    'a zoom $zoom il canvas è $expectedWidth x $expectedHeight',
    ({ zoom, expectedWidth, expectedHeight }) => {
      renderCanvas(zoom);
      const stage = stageElement();
      expect(stage.getAttribute('data-width')).toBe(String(expectedWidth));
      expect(stage.getAttribute('data-height')).toBe(String(expectedHeight));
      expect(stage.getAttribute('data-scale-x')).toBe(String(zoom));
      expect(stage.getAttribute('data-scale-y')).toBe(String(zoom));
    },
  );

  it('lo sfondo resta logico (600x900) mentre il canvas cresce: niente tagli', () => {
    renderCanvas(1.5);
    const background = backgroundElement();
    expect(background.getAttribute('data-width')).toBe('600');
    expect(background.getAttribute('data-height')).toBe('900');
    // Il canvas è più largo del foglio: l'eccedenza è visibile, non tagliata.
    expect(stageElement().getAttribute('data-width')).toBe('900');
  });

  it('le coordinate logiche degli elementi non cambiano con lo zoom', () => {
    renderCanvas(1.5);
    const elementRect = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="konva-rect"]'),
    ).find(
      rect =>
        rect.getAttribute('data-x') === '100' &&
        rect.getAttribute('data-y') === '200',
    );
    expect(elementRect).toBeDefined();
    expect(elementRect?.getAttribute('data-width')).toBe('120');
  });

  it('la maniglia altezza resta attaccata al bordo inferiore visivo', () => {
    renderCanvas(1.5);
    const handle = container.querySelector<HTMLElement>(
      '[data-testid="page-height-handle"]',
    );
    expect(handle).not.toBeNull();
    expect((handle as HTMLElement).style.top).toBe('1350px');
  });

  it('la griglia usa i confini della pagina logica anche a zoom 1.5', () => {
    renderCanvas(1.5);
    act(() => {
      useProjectStore.getState().toggleGrid();
    });
    const shapes = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="konva-shape"]'),
    );
    const verticalGrid = shapes.find(
      shape => shape.getAttribute('data-name') === 'grid-vertical',
    );
    const points = JSON.parse(
      verticalGrid?.getAttribute('data-points') ?? '[]',
    ) as number[][];
    // Una shape per orientamento: 2 punti (moveTo/lineTo) per colonna.
    expect(points).toHaveLength(getColumnLines(PAGE_WIDTH).length * 2);
    // Ultima colonna: x = 600 (pagina, non 900 canvas), altezza = 900
    // (pagina, non 1350).
    expect(points.slice(-2).flat()).toEqual([600, 0, 600, 900]);
  });

  it('snapping e drop restano in coordinate pagina a ogni zoom', () => {
    expect(snapElementX({ x: 51, width: 100, pageWidth: PAGE_WIDTH })).toEqual({
      x: 50,
      guideX: 50,
      snapped: true,
    });
    // Drop al centro del canvas a zoom 1.5 → centro della pagina (300, 450).
    expect(
      getCanvasDropPoint(450, 675, {
        left: 0,
        top: 0,
        stageX: 0,
        stageY: 0,
        scaleX: 1.5,
        scaleY: 1.5,
      }),
    ).toEqual({ x: 300, y: 450 });
  });
});
