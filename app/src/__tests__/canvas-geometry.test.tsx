/* LOOKOUT — Test di geometria canvas: drag/resize, centro vs top-left, drop con zoom/pan.

Copre il finding Step 2 chunk A: per circle/ellipse/poligoni/stelle Konva espone
x,y come CENTRO mentre CanvasElement.x/y è top-left. Il drag-end (e il transform
end per la resize) devono convertire in top-left prima di salvare.
*/

import { act, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import { ElementRenderer, toTopLeft } from '../canvas/ElementRenderer';
import {
  applyResizeSnapToPatch,
  getTransformPatch,
} from '../canvas/CanvasLayer';
import { getCanvasDropPoint } from '../hooks/useElementDrag';
import type { CanvasElement, ElementType, PageSettings } from '../store/types';

interface KonvaMockNode {
  x: () => number;
  y: () => number;
  width: () => number;
  height: () => number;
  onDragEnd: (e: { target: unknown }) => void;
}

/* react-konva simulato: i nodi espongono un'API Konva-like (x/y/width/height)
 * tramite ref e rendono il proprio onDragEnd invocabile dal test, così si
 * esercita il vero handleDragEnd di ElementRenderer. */
vi.mock('react-konva', async () => {
  const ReactModule = await import('react');

  const createNode = (name: string) =>
    ReactModule.forwardRef<any, Record<string, unknown>>((props, ref) => {
      const api = ReactModule.useRef<{
        x: () => number;
        y: () => number;
        width: () => number;
        height: () => number;
        onDragEnd: unknown;
        onClick: unknown;
      }>({
        x: () => Number(props.x) || 0,
        y: () => Number(props.y) || 0,
        width: () => Number(props.width) || 0,
        height: () => Number(props.height) || 0,
        onDragEnd: props.onDragEnd,
        onClick: props.onClick,
      });
      api.current.x = () => Number(props.x) || 0;
      api.current.y = () => Number(props.y) || 0;
      api.current.width = () => Number(props.width) || 0;
      api.current.height = () => Number(props.height) || 0;
      api.current.onDragEnd = props.onDragEnd;
      api.current.onClick = props.onClick;
      ReactModule.useImperativeHandle(ref, () => api.current);
      return ReactModule.createElement('div', {
        ref,
        'data-testid': `konva-${name}`,
      });
    });

  return {
    Stage: ReactModule.forwardRef<any, Record<string, unknown>>((props, ref) =>
      ReactModule.createElement(
        'div',
        { ref, 'data-testid': 'konva-stage' },
        props.children as ReactNode,
      ),
    ),
    Layer: ReactModule.forwardRef<any, Record<string, unknown>>((props, ref) =>
      ReactModule.createElement(
        'div',
        { ref, 'data-testid': 'konva-layer' },
        props.children as ReactNode,
      ),
    ),
    Rect: createNode('rect'),
    Text: ReactModule.forwardRef<any, Record<string, unknown>>((props, ref) => {
      const api = ReactModule.useRef<{
        x: () => number;
        y: () => number;
        width: () => number;
        height: () => number;
        onDragEnd: unknown;
        onClick: unknown;
      }>({
        x: () => 0,
        y: () => 0,
        width: () => 0,
        height: () => 0,
        onDragEnd: props.onDragEnd,
        onClick: props.onClick,
      });
      api.current.x = () => Number(props.x) || 0;
      api.current.y = () => Number(props.y) || 0;
      api.current.width = () => Number(props.width) || 0;
      api.current.height = () => Number(props.height) || 0;
      api.current.onDragEnd = props.onDragEnd;
      api.current.onClick = props.onClick;
      ReactModule.useImperativeHandle(ref, () => api.current);
      return ReactModule.createElement(
        'div',
        {
          ref,
          'data-testid': 'konva-text',
        },
        typeof props.text === 'string' ? props.text : null,
      );
    }),
    Group: createNode('group'),
    Image: createNode('image'),
    Line: createNode('line'),
    Transformer: ReactModule.forwardRef<any, Record<string, unknown>>(
      (props, ref) =>
        ReactModule.createElement(
          'div',
          { ref, 'data-testid': 'konva-transformer' },
          props.children as ReactNode,
        ),
    ),
    Arrow: createNode('arrow'),
    Circle: createNode('circle'),
    Ellipse: createNode('ellipse'),
    Path: createNode('path'),
    RegularPolygon: createNode('regular-polygon'),
    Star: createNode('star'),
  };
});

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'el-1',
    type: 'SHAPE' as ElementType,
    x: 100,
    y: 100,
    width: 100,
    height: 100,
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
    shapeType: 'rect',
    ...overrides,
  };
}

const page: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: false,
};

function resetStore(elements: CanvasElement[]): void {
  useProjectStore.getState().setProject({ elements, page });
}

function currentElement(id: string): CanvasElement | undefined {
  return useProjectStore.getState().elements.find(e => e.id === id);
}

describe('toTopLeft', () => {
  it.each([
    ['circle', 150, 100, 100, 80, 100, 60],
    ['ellipse', 200, 150, 180, 100, 110, 100],
    ['star-5', 300, 200, 120, 120, 240, 140],
    ['star-8', 250, 180, 120, 120, 190, 120],
    ['triangle', 150, 150, 120, 104, 90, 98],
    ['pentagon', 200, 200, 140, 130, 130, 135],
    ['hexagon', 180, 160, 140, 120, 110, 100],
    ['octagon', 220, 220, 140, 120, 150, 160],
    ['seal', 100, 100, 120, 120, 40, 40],
  ])(
    'converte il centro di %s in top-left',
    (shapeType, nodeX, nodeY, width, height, expectedX, expectedY) => {
      expect(
        toTopLeft(makeElement({ shapeType, width, height }), nodeX, nodeY),
      ).toEqual({ x: expectedX, y: expectedY });
    },
  );

  it.each([
    'rect',
    'square',
    'line',
    'arrow-right',
    'ribbon',
    'badge',
    'label',
    'spacer',
  ])('lascia invariata la top-left di %s', shapeType => {
    const element = makeElement({
      shapeType,
      x: 123,
      y: 456,
      width: 100,
      height: 100,
    });
    expect(toTopLeft(element, 123, 456)).toEqual({ x: 123, y: 456 });
  });

  it('lascia invariata la top-left di un elemento TEXT', () => {
    const element = makeElement({ type: 'TEXT', x: 123, y: 456 });
    expect(toTopLeft(element, 123, 456)).toEqual({ x: 123, y: 456 });
  });

  it('lascia invariata la top-left di un elemento IMAGE', () => {
    const element = makeElement({ type: 'IMAGE', x: 123, y: 456 });
    expect(toTopLeft(element, 123, 456)).toEqual({ x: 123, y: 456 });
  });
});

describe('ElementRenderer handleDragEnd (centro → top-left)', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;
  let registerNode: ReturnType<typeof vi.fn> | null = null;
  let onDragEnd: ReturnType<typeof vi.fn> | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    registerNode = vi.fn<(id: string, node: unknown) => void>();
    onDragEnd = vi.fn<(id: string, x: number, y: number) => void>();
  });

  afterEach(() => {
    act(() => {
      root!.unmount();
    });
    document.body.removeChild(container);
    vi.restoreAllMocks();
  });

  function renderEl(element: CanvasElement): void {
    act(() => {
      root!.render(
        <ElementRenderer
          element={element}
          registerNode={registerNode as (id: string, node: unknown) => void}
          unregisterNode={vi.fn()}
          onSelect={vi.fn()}
          onDragEnd={onDragEnd as (id: string, x: number, y: number) => void}
        />,
      );
    });
  }

  function lastNode(): KonvaMockNode {
    const calls = registerNode!.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    return calls[calls.length - 1]![1] as KonvaMockNode;
  }

  function dragEnd(
    nodeX: number,
    nodeY: number,
    width: number,
    height: number,
  ): void {
    const node = lastNode();
    node.x = () => nodeX;
    node.y = () => nodeY;
    node.width = () => width;
    node.height = () => height;
    act(() => {
      node.onDragEnd({ target: node });
    });
  }

  it('salva top-left per un cerchio trascinato (non il centro)', () => {
    const element = makeElement({
      id: 'circle-1',
      shapeType: 'circle',
      x: 100,
      y: 100,
      width: 100,
      height: 80,
    });
    renderEl(element);
    // Il nodo Konva segnala il centro (150, 100).
    dragEnd(150, 100, 100, 80);
    expect(onDragEnd).toHaveBeenLastCalledWith('circle-1', 100, 60);
  });

  it('salva top-left per un ellisse', () => {
    const element = makeElement({
      id: 'ellipse-1',
      shapeType: 'ellipse',
      x: 200,
      y: 150,
      width: 180,
      height: 100,
    });
    renderEl(element);
    dragEnd(290, 200, 180, 100);
    expect(onDragEnd).toHaveBeenLastCalledWith('ellipse-1', 200, 150);
  });

  it('salva top-left per una stella 6 punte', () => {
    const element = makeElement({
      id: 'star-1',
      shapeType: 'star-6',
      x: 300,
      y: 200,
      width: 120,
      height: 120,
    });
    renderEl(element);
    dragEnd(360, 260, 120, 120);
    expect(onDragEnd).toHaveBeenLastCalledWith('star-1', 300, 200);
  });

  it('salva top-left per un poligono (triangolo)', () => {
    const element = makeElement({
      id: 'tri-1',
      shapeType: 'triangle',
      x: 150,
      y: 150,
      width: 120,
      height: 104,
    });
    renderEl(element);
    dragEnd(210, 202, 120, 104);
    expect(onDragEnd).toHaveBeenLastCalledWith('tri-1', 150, 150);
  });

  it('lascia invariata la top-left di un rettangolo', () => {
    const element = makeElement({
      id: 'rect-1',
      shapeType: 'rect',
      x: 123,
      y: 456,
      width: 100,
      height: 100,
    });
    renderEl(element);
    dragEnd(123, 456, 100, 100);
    expect(onDragEnd).toHaveBeenLastCalledWith('rect-1', 123, 456);
  });

  it('lascia invariata la top-left di un testo', () => {
    const element = makeElement({
      id: 'text-1',
      type: 'TEXT',
      x: 123,
      y: 456,
      width: 220,
      height: 56,
    });
    renderEl(element);
    dragEnd(123, 456, 220, 56);
    expect(onDragEnd).toHaveBeenLastCalledWith('text-1', 123, 456);
  });

  it('non accumula drift trascinando ripetutamente la stessa posizione', () => {
    const element = makeElement({
      id: 'drift-1',
      shapeType: 'circle',
      x: 100,
      y: 100,
      width: 100,
      height: 100,
    });
    renderEl(element);
    dragEnd(150, 150, 100, 100);
    dragEnd(150, 150, 100, 100);
    dragEnd(150, 150, 100, 100);
    expect(onDragEnd).toHaveBeenLastCalledWith('drift-1', 100, 100);
    expect(onDragEnd).toHaveBeenCalledTimes(3);
  });
});

describe('getCanvasDropPoint (drop con zoom e pan)', () => {
  it('converte schermo → canvas con zoom diverso da 1 e pan', () => {
    expect(
      getCanvasDropPoint(500, 400, {
        left: 100,
        top: 80,
        stageX: 50,
        stageY: 20,
        scaleX: 2,
        scaleY: 2,
      }),
    ).toEqual({ x: 175, y: 150 });
  });

  it('zoom 1 senza pan è identità', () => {
    expect(
      getCanvasDropPoint(10, 20, {
        left: 0,
        top: 0,
        stageX: 0,
        stageY: 0,
        scaleX: 1,
        scaleY: 1,
      }),
    ).toEqual({ x: 10, y: 20 });
  });

  it('fallback a scala unitaria se lo scale è 0', () => {
    expect(
      getCanvasDropPoint(150, 80, {
        left: 100,
        top: 50,
        stageX: 0,
        stageY: 0,
        scaleX: 0,
        scaleY: 0,
      }),
    ).toEqual({ x: 50, y: 30 });
  });
});

describe('store: moveElement, undo/redo, roundtrip', () => {
  beforeEach(() => {
    resetStore([
      makeElement({
        id: 'c-1',
        type: 'SHAPE',
        shapeType: 'circle',
        x: 100,
        y: 100,
        width: 100,
        height: 100,
      }),
      makeElement({
        id: 't-1',
        type: 'TEXT',
        x: 50,
        y: 50,
        width: 220,
        height: 56,
      }),
    ]);
  });

  it('moveElement salva top-left e undo/redo ripristina le coordinate esatte', () => {
    useProjectStore.getState().moveElement('c-1', 200, 150);
    expect(currentElement('c-1')?.x).toBe(200);
    expect(currentElement('c-1')?.y).toBe(150);
    // Il testo non è toccato.
    expect(currentElement('t-1')?.x).toBe(50);

    useProjectStore.getState().undo();
    expect(currentElement('c-1')?.x).toBe(100);
    expect(currentElement('c-1')?.y).toBe(100);

    useProjectStore.getState().redo();
    expect(currentElement('c-1')?.x).toBe(200);
    expect(currentElement('c-1')?.y).toBe(150);
  });

  it('ripetere moveElement nella stessa posizione non accumula drift', () => {
    useProjectStore.getState().moveElement('c-1', 100, 60);
    useProjectStore.getState().moveElement('c-1', 100, 60);
    useProjectStore.getState().moveElement('c-1', 100, 60);
    expect(currentElement('c-1')?.x).toBe(100);
    expect(currentElement('c-1')?.y).toBe(60);
  });

  it('x/y non-zero sono preservati al setProject (roundtrip salvataggio/ricaricamento)', () => {
    resetStore([
      makeElement({
        id: 'r-1',
        type: 'SHAPE',
        shapeType: 'ellipse',
        x: 123,
        y: 456,
        width: 180,
        height: 100,
      }),
    ]);
    const el = currentElement('r-1');
    expect(el?.x).toBe(123);
    expect(el?.y).toBe(456);
    expect(el?.width).toBe(180);
    expect(el?.height).toBe(100);
  });
});

describe('getTransformPatch (resize / transform)', () => {
  const baseNode = {
    rotation: () => 0,
    scaleX: () => 1,
    scaleY: () => 1,
    width: () => 100,
    height: () => 80,
  };

  it('converte centro in top-left per una circle al transformend', () => {
    const node = { ...baseNode, x: () => 150, y: () => 100 };
    const element = makeElement({
      shapeType: 'circle',
      x: 100,
      y: 60,
      width: 100,
      height: 80,
    });
    const patch = getTransformPatch(node, element);
    expect(patch.x).toBe(100);
    expect(patch.y).toBe(60);
  });

  it('lascia invariata la top-left per un rect', () => {
    const node = { ...baseNode, x: () => 123, y: () => 456 };
    const element = makeElement({ shapeType: 'rect', x: 123, y: 456 });
    const patch = getTransformPatch(node, element);
    expect(patch.x).toBe(123);
    expect(patch.y).toBe(456);
  });

  it('non converte quando l element non è fornito', () => {
    const node = { ...baseNode, x: () => 150, y: () => 100 };
    const patch = getTransformPatch(node);
    expect(patch.x).toBe(150);
    expect(patch.y).toBe(100);
  });

  it('basa scale nel width/height reali e resetta scaleX/scaleY a 1 sul testo senza toccare il font', () => {
    const node = {
      x: () => 10,
      y: () => 20,
      rotation: () => 0,
      scaleX: () => 2,
      scaleY: () => 1.5,
      width: () => 100,
      height: () => 50,
    };
    const text = makeElement({
      type: 'TEXT',
      fontSize: 16,
      letterSpacing: 2,
      x: 10,
      y: 20,
      width: 100,
      height: 50,
    });
    const patch = getTransformPatch(node, text);
    expect(patch).toMatchObject({
      x: 10,
      y: 20,
      width: 200,
      height: 75,
      scaleX: 1,
      scaleY: 1,
    });
    expect(patch).not.toHaveProperty('fontSize');
    expect(patch).not.toHaveProperty('letterSpacing');
  });

  it('basa la scala anche nel centro → top-left delle shape centro-based', () => {
    const node = {
      x: () => 150,
      y: () => 100,
      rotation: () => 0,
      scaleX: () => 2,
      scaleY: () => 1.5,
      width: () => 100,
      height: () => 80,
    };
    const element = makeElement({
      shapeType: 'circle',
      x: 100,
      y: 60,
      width: 100,
      height: 80,
    });
    expect(getTransformPatch(node, element)).toMatchObject({
      x: 50,
      y: 40,
      width: 200,
      height: 120,
      scaleX: 1,
      scaleY: 1,
    });
  });

  it('applyResizeSnapToPatch aggancia il patch finale mantenendo il bordo fisso', () => {
    const patch = applyResizeSnapToPatch(
      { x: 50, y: 100, width: 203, height: 100, scaleX: 1, scaleY: 1 },
      {
        snapEnabled: true,
        pageWidth: 600,
        pageHeight: 900,
        preserveAspectRatio: false,
        fixedEdges: { left: true, top: true, right: false, bottom: false },
      },
    );
    expect(patch).toMatchObject({
      x: 50,
      y: 100,
      width: 200,
      height: 100,
    });
  });

  it('applyResizeSnapToPatch non fa nulla con snap disattivato', () => {
    const original = {
      x: 50,
      y: 100,
      width: 203,
      height: 100,
      scaleX: 1,
      scaleY: 1,
    };
    expect(
      applyResizeSnapToPatch(original, {
        snapEnabled: false,
        pageWidth: 600,
        pageHeight: 900,
        preserveAspectRatio: false,
      }),
    ).toBe(original);
  });
});
