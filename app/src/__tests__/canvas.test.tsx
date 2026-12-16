import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import {
  CanvasLayer,
  getTransformPatch,
  shouldKeepAspectRatio,
} from '../canvas/CanvasLayer';
import { CanvasStage } from '../canvas/CanvasStage';
import {
  buildInlineTextPatch,
  getInlineEditableText,
} from '../canvas/InlineTextEditor';
import type { CanvasElement, ElementType, PageSettings } from '../store/types';

const mockCanvas = vi.hoisted(() => ({}));
const mockKonva = vi.hoisted(() => ({ default: {} }));
const mockKonvaEntries = vi.hoisted(() => ({
  current: null as Set<MockKonvaEntry> | null,
}));

vi.mock('canvas', () => mockCanvas);
vi.mock('konva', () => mockKonva);

interface MockKonvaApi {
  x: (value?: number) => number | undefined;
  y: (value?: number) => number | undefined;
  width: () => number;
  height: () => number;
  rotation: () => number;
  scaleX: () => number;
  scaleY: () => number;
  getClientRect: () => {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

interface MockKonvaEntry {
  props: Record<string, unknown>;
  api: MockKonvaApi;
}

type MockKonvaProps = Record<string, unknown>;

/* Mock minimale di react-konva: espone un ref Konva-like (x/y/getClientRect)
 * così CanvasLayer può registrare i nodi e correggere la Y durante il drag.
 * `__mockEntries` permette ai test di invocare gli handler di drag come farebbe
 * Konva. Le shape della griglia hanno un testid dedicato per orientamento, così
 * si può verificare che ci sia UN nodo per orientamento (non uno per riga). */
vi.mock('react-konva', async () => {
  const ReactModule = await import('react');
  const entries = new Set<MockKonvaEntry>();
  mockKonvaEntries.current = entries;

  function useEntry(props: MockKonvaProps): MockKonvaEntry {
    const entryRef = ReactModule.useRef<MockKonvaEntry | null>(null);
    if (entryRef.current === null) {
      const position = {
        x: Number(props.x) || 0,
        y: Number(props.y) || 0,
      };
      entryRef.current = {
        props,
        api: {
          x: (value?: number) => {
            if (typeof value === 'number') {
              position.x = value;
              return value;
            }
            return position.x;
          },
          y: (value?: number) => {
            if (typeof value === 'number') {
              position.y = value;
              return value;
            }
            return position.y;
          },
          width: () => Number(props.width) || 0,
          height: () => Number(props.height) || 0,
          rotation: () => Number(props.rotation) || 0,
          scaleX: () => Number(props.scaleX) || 1,
          scaleY: () => Number(props.scaleY) || 1,
          getClientRect: () => ({
            x: position.x,
            y: position.y,
            width: Number(props.width) || 0,
            height: Number(props.height) || 0,
          }),
        },
      };
    }
    const entry = entryRef.current;
    entry.props = props;
    ReactModule.useEffect(() => {
      entries.add(entry);
      return () => {
        entries.delete(entry);
      };
    }, [entry]);
    return entry;
  }

  function createNode(
    testId: string,
    resolveTestId?: (props: MockKonvaProps) => string,
  ) {
    return ReactModule.forwardRef<MockKonvaApi, MockKonvaProps>(
      (props, ref) => {
        const entry = useEntry(props);
        ReactModule.useImperativeHandle(ref, () => entry.api, [entry]);
        const resolved = resolveTestId ? resolveTestId(props) : testId;
        return ReactModule.createElement('div', { 'data-testid': resolved });
      },
    );
  }

  const createContainer = (testId: string) =>
    ReactModule.forwardRef<unknown, { children?: React.ReactNode }>(
      (props, ref) => {
        ReactModule.useImperativeHandle(ref, () => null);
        return ReactModule.createElement(
          'div',
          { 'data-testid': testId },
          props.children,
        );
      },
    );

  function gridTestId(props: MockKonvaProps): string {
    if (props.name === 'grid-vertical') {
      return 'konva-grid-vertical';
    }
    if (props.name === 'grid-horizontal') {
      return 'konva-grid-horizontal';
    }
    return 'konva-shape';
  }

  function lineTestId(props: MockKonvaProps): string {
    if (props.name === 'snap-guide-vertical') {
      return 'konva-guide-vertical';
    }
    if (props.name === 'snap-guide-horizontal') {
      return 'konva-guide-horizontal';
    }
    return 'konva-line';
  }

  return {
    Stage: createContainer('konva-stage'),
    Layer: createContainer('konva-layer'),
    Rect: createNode('konva-rect'),
    Text: createNode('konva-text'),
    Group: createNode('konva-group'),
    Image: createNode('konva-image'),
    Line: createNode('konva-line', lineTestId),
    Shape: createNode('konva-shape', gridTestId),
    Transformer: createContainer('konva-transformer'),
    Arrow: createNode('konva-arrow'),
    Circle: createNode('konva-circle'),
    Ellipse: createNode('konva-ellipse'),
    Path: createNode('konva-path'),
    RegularPolygon: createNode('konva-regular-polygon'),
    Star: createNode('konva-star'),
    __mockEntries: entries,
  };
});

function getMockEntries(): Set<MockKonvaEntry> {
  const entries = mockKonvaEntries.current;
  if (!entries) {
    throw new Error('react-konva mock non inizializzato');
  }
  return entries;
}

function findDraggableEntry(x: number, y: number): MockKonvaEntry {
  const entry = Array.from(getMockEntries()).find(
    candidate =>
      candidate.props.draggable === true &&
      candidate.props.x === x &&
      candidate.props.y === y,
  );
  if (!entry) {
    throw new Error(`nodo draggable a (${x}, ${y}) non trovato`);
  }
  return entry;
}

type DragHandler = (event: {
  target: { x: () => number; y: () => number };
}) => void;

function fireDrag(
  entry: MockKonvaEntry,
  handler: 'onDragStart' | 'onDragMove' | 'onDragEnd',
  nodeX: number,
  nodeY: number,
): void {
  const callback = entry.props[handler] as DragHandler | undefined;
  expect(typeof callback).toBe('function');
  act(() => {
    callback!({ target: { x: () => nodeX, y: () => nodeY } });
  });
}

type DblClickHandler = (event: { cancelBubble: boolean }) => void;

function findEntryByText(text: string): MockKonvaEntry | undefined {
  return Array.from(getMockEntries()).find(entry => entry.props.text === text);
}

function openTextEditor(
  rootContainer: HTMLElement,
  expectedText = 'Ciao',
): HTMLDivElement {
  const entry = findEntryByText(expectedText);
  expect(entry).toBeDefined();
  const callback = entry!.props.onDblClick as DblClickHandler | undefined;
  expect(typeof callback).toBe('function');
  act(() => {
    callback!({ cancelBubble: false });
  });
  const editor = rootContainer.querySelector(
    'div[contenteditable="true"][aria-label="Modifica testo"]',
  );
  expect(editor).not.toBeNull();
  return editor as HTMLDivElement;
}

function changeTextareaValue(editor: HTMLElement, value: string): void {
  act(() => {
    editor.textContent = value;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const tokenStyles = new Map<string, string>([
  ['--color-neutral-0', '#ffffff'],
  ['--shadow-lg', '0 12px 24px 0 rgba(15,23,42,.20)'],
  ['--color-accent-600', '#2563eb'],
  ['--color-accent-100', '#dbeafe'],
  ['--color-primary-300', '#94a3b8'],
  ['--state-error', '#dc2626'],
  ['--color-primary-900', '#0f172a'],
  ['--color-primary-200', '#cbd5e1'],
  ['--color-primary-500', '#334155'],
  ['--canvas-600', '600px'],
]);

function mockTokens() {
  const mockImplementation = (_element: Element) =>
    ({
      getPropertyValue: (name: string) => tokenStyles.get(name) || '',
    }) as unknown as CSSStyleDeclaration;
  vi.spyOn(window, 'getComputedStyle').mockImplementation(mockImplementation);
  (globalThis as unknown as { getComputedStyle: unknown }).getComputedStyle =
    mockImplementation;
}

function makeElement(
  id: string,
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return {
    id,
    type: 'SHAPE' as ElementType,
    x: 0,
    y: 0,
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
    ...overrides,
  };
}

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: false,
};

describe('CanvasLayer', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;

  function renderCanvas(): void {
    act(() => {
      root!.render(
        <CanvasStage width={600} height={900} zoom={1}>
          <CanvasLayer />
        </CanvasStage>,
      );
    });
  }

  beforeEach(() => {
    mockTokens();
    getMockEntries().clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);

    const state = useProjectStore.getState();
    state.setProject({
      elements: [
        makeElement('text-1', {
          type: 'TEXT',
          x: 100,
          y: 100,
          width: 220,
          height: 56,
          text: 'Ciao',
        }),
        makeElement('shape-1', { type: 'SHAPE', x: 200, y: 200 }),
      ],
      page: PAGE,
    });
  });

  afterEach(() => {
    act(() => {
      root!.unmount();
    });
    document.body.removeChild(container);
    vi.restoreAllMocks();
  });

  it('renders a canvas stage', () => {
    renderCanvas();
    expect(
      container.querySelector('[data-testid="konva-stage"]'),
    ).not.toBeNull();
  });

  it('doppio clic su TEXT apre un editor inline focalizzato e nasconde il testo Konva', () => {
    renderCanvas();
    const editor = openTextEditor(container);
    expect(document.activeElement).toBe(editor);
    expect(editor.textContent).toBe('Ciao');
    // Il nodo Konva non mostra più il testo mentre si edita.
    expect(findEntryByText('Ciao')).toBeUndefined();
    expect(findEntryByText('')).toBeDefined();
  });

  it('blur committa testo con newline in text/docs con una sola voce undo', () => {
    renderCanvas();
    const editor = openTextEditor(container);
    changeTextareaValue(editor, 'Ciao\nmondo');
    act(() => {
      editor.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    const state = useProjectStore.getState();
    const saved = state.elements.find(element => element.id === 'text-1');
    expect(saved?.text).toBe('Ciao\nmondo');
    expect(saved?.content).toBe('Ciao\nmondo');
    expect(saved?.richText).toBeUndefined();
    expect(state.selectedIds).toEqual(['text-1']);
    expect(state.history.undoStack).toHaveLength(1);
    expect(
      container.querySelector(
        'div[contenteditable="true"][aria-label="Modifica testo"]',
      ),
    ).toBeNull();
    act(() => {
      state.undo();
    });
    expect(
      useProjectStore
        .getState()
        .elements.find(element => element.id === 'text-1')?.text,
    ).toBe('Ciao');
  });

  it('Ctrl+Enter committa e Escape annulla mantenendo la selezione', () => {
    renderCanvas();
    const editor = openTextEditor(container);
    changeTextareaValue(editor, 'Prima\nSeconda');
    act(() => {
      editor.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          ctrlKey: true,
          bubbles: true,
        }),
      );
    });
    expect(
      useProjectStore
        .getState()
        .elements.find(element => element.id === 'text-1')?.text,
    ).toBe('Prima\nSeconda');

    const secondEditor = openTextEditor(container, 'Prima\nSeconda');
    expect(secondEditor.textContent).toBe('Prima\nSeconda');
    changeTextareaValue(secondEditor, 'Da annullare');
    act(() => {
      secondEditor.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    const state = useProjectStore.getState();
    expect(state.elements.find(element => element.id === 'text-1')?.text).toBe(
      'Prima\nSeconda',
    );
    expect(state.selectedIds).toEqual(['text-1']);
    expect(
      container.querySelector(
        'div[contenteditable="true"][aria-label="Modifica testo"]',
      ),
    ).toBeNull();
  });

  it('renders a layer with the canvas elements', () => {
    renderCanvas();
    const layer = container.querySelector('[data-testid="konva-layer"]');
    expect(layer).not.toBeNull();
    expect(
      container.querySelectorAll('[data-testid="konva-rect"]').length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      container.querySelector('[data-testid="konva-text"]'),
    ).not.toBeNull();
  });

  it('renders the transformer when an element is selected', () => {
    const state = useProjectStore.getState();
    state.selectMulti(['text-1']);
    renderCanvas();
    expect(
      container.querySelector('[data-testid="konva-transformer"]'),
    ).not.toBeNull();
  });

  it('does not persist width/height when the node does not expose them', () => {
    const patch = getTransformPatch({
      x: () => 10,
      y: () => 20,
      rotation: () => 45,
      scaleX: () => 2,
      scaleY: () => 1.5,
      width: () => 0,
      height: () => Number.NaN,
    });

    expect(patch).toEqual({
      x: 10,
      y: 20,
      rotation: 45,
      scaleX: 2,
      scaleY: 1.5,
    });
  });

  it('con griglia attiva disegna una sola shape per orientamento', () => {
    act(() => {
      useProjectStore.getState().toggleGrid();
    });
    renderCanvas();

    const horizontal = container.querySelectorAll(
      '[data-testid="konva-grid-horizontal"]',
    );
    const vertical = container.querySelectorAll(
      '[data-testid="konva-grid-vertical"]',
    );
    expect(horizontal).toHaveLength(1);
    expect(vertical).toHaveLength(1);
    // pageHeight 900 / 20 + 1 = 46 righe: un solo nodo Konva, non uno per riga.
    expect(
      container.querySelectorAll('[data-testid^="konva-grid-"]'),
    ).toHaveLength(2);
  });

  it('con griglia spenta non disegna righe né guide', () => {
    renderCanvas();
    expect(
      container.querySelector('[data-testid="konva-grid-horizontal"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="konva-guide-horizontal"]'),
    ).toBeNull();
  });

  it('durante il drag aggancia la Y alla riga e mostra la guida orizzontale', () => {
    act(() => {
      useProjectStore.getState().toggleGrid();
    });
    renderCanvas();

    const entry = findDraggableEntry(200, 200);

    // Avvio drag: y=200 è già una riga → guida orizzontale visibile.
    fireDrag(entry, 'onDragStart', 200, 200);
    expect(
      container.querySelector('[data-testid="konva-guide-horizontal"]'),
    ).not.toBeNull();

    // y=213: nessun bordo entro soglia → nessuna guida, la Y segue il pointer.
    fireDrag(entry, 'onDragMove', 200, 213);
    expect(
      container.querySelector('[data-testid="konva-guide-horizontal"]'),
    ).toBeNull();
    expect(entry.api.y()).toBe(213);

    // y=238: bordo superiore a 2 px dalla riga 240 → aggancio live.
    fireDrag(entry, 'onDragMove', 200, 238);
    expect(entry.api.y()).toBe(240);
    expect(
      container.querySelector('[data-testid="konva-guide-horizontal"]'),
    ).not.toBeNull();
    // La guida verticale resta: x=200 è anche su una colonna.
    expect(
      container.querySelector('[data-testid="konva-guide-vertical"]'),
    ).not.toBeNull();

    // Drag-end: salva x e y agganciate.
    fireDrag(entry, 'onDragEnd', 200, 238);
    const saved = useProjectStore
      .getState()
      .elements.find(element => element.id === 'shape-1');
    expect(saved?.x).toBe(200);
    expect(saved?.y).toBe(240);
    // Rotazione e scala non cambiano.
    expect(saved?.rotation).toBe(0);
    expect(saved?.scaleX).toBe(1);
    expect(saved?.scaleY).toBe(1);
  });

  it('converte centro ↔ top-left anche per la Y sulle shape centro-based', () => {
    useProjectStore.getState().setProject({
      elements: [
        makeElement('circle-1', {
          type: 'SHAPE',
          shapeType: 'circle',
          x: 200,
          y: 200,
          width: 100,
          height: 80,
        }),
      ],
      page: PAGE,
    });
    renderCanvas();

    // Il nodo Circle espone il centro: (250, 240) per una top-left (200, 200).
    const entry = findDraggableEntry(250, 240);
    fireDrag(entry, 'onDragMove', 250, 278);

    // Top-left dal pointer: (200, 238) → aggancio a 240 → centro 280.
    expect(entry.api.y()).toBe(280);

    fireDrag(entry, 'onDragEnd', 250, 278);
    const saved = useProjectStore
      .getState()
      .elements.find(element => element.id === 'circle-1');
    expect(saved?.x).toBe(200);
    expect(saved?.y).toBe(240);
  });

  it('durante il drag mostra più guide verticali allineate agli altri elementi e le nasconde al rilascio', () => {
    useProjectStore.getState().setProject({
      elements: [
        makeElement('target-1', {
          type: 'SHAPE',
          x: 100,
          y: 100,
          width: 200,
          height: 80,
        }),
        makeElement('shape-1', {
          type: 'SHAPE',
          x: 98,
          y: 400,
          width: 200,
          height: 50,
        }),
      ],
      page: PAGE,
    });
    renderCanvas();

    const entry = findDraggableEntry(98, 400);
    fireDrag(entry, 'onDragStart', 98, 400);
    // A x=100 i tre bordi (sx, centro, dx) sono allineati a target-1:
    // guide verticali multiple a 100, 200 e 300.
    expect(
      container.querySelectorAll('[data-testid="konva-guide-vertical"]'),
    ).toHaveLength(3);

    fireDrag(entry, 'onDragMove', 100, 400);
    expect(
      container.querySelectorAll('[data-testid="konva-guide-vertical"]'),
    ).toHaveLength(3);

    fireDrag(entry, 'onDragEnd', 98, 400);
    expect(
      container.querySelector('[data-testid="konva-guide-vertical"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="konva-guide-horizontal"]'),
    ).toBeNull();
    const saved = useProjectStore
      .getState()
      .elements.find(element => element.id === 'shape-1');
    expect(saved?.x).toBe(100);
  });

  it('con snap disattivato non aggancia né mostra guide', () => {
    useProjectStore.getState().setProject({
      elements: [
        makeElement('target-1', {
          type: 'SHAPE',
          x: 100,
          y: 100,
          width: 200,
          height: 80,
        }),
        makeElement('shape-1', {
          type: 'SHAPE',
          x: 98,
          y: 400,
          width: 200,
          height: 50,
        }),
      ],
      page: PAGE,
    });
    act(() => {
      useProjectStore.getState().toggleSnap();
    });
    renderCanvas();

    const entry = findDraggableEntry(98, 400);
    fireDrag(entry, 'onDragStart', 98, 400);
    expect(
      container.querySelector('[data-testid="konva-guide-vertical"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="konva-guide-horizontal"]'),
    ).toBeNull();

    fireDrag(entry, 'onDragMove', 103, 400);
    fireDrag(entry, 'onDragEnd', 103, 400);
    const saved = useProjectStore
      .getState()
      .elements.find(element => element.id === 'shape-1');
    expect(saved?.x).toBe(103);
    expect(saved?.y).toBe(400);
  });

  it('produces a stable render snapshot', () => {
    renderCanvas();
    expect(container.innerHTML).toMatchSnapshot();
  });
});

describe('inline text helpers', () => {
  it('legge il testo mostrato per TEXT e BUTTON', () => {
    expect(
      getInlineEditableText(makeElement('t', { type: 'TEXT', text: 'A' })),
    ).toBe('A');
    expect(
      getInlineEditableText(
        makeElement('b', { type: 'BUTTON', label: 'Vai', text: 'Alt' }),
      ),
    ).toBe('Vai');
  });

  it('per BUTTON salva text, content e label coerenti', () => {
    expect(
      buildInlineTextPatch(
        makeElement('b', { type: 'BUTTON', label: 'Vai', text: 'Vai' }),
        'Clic\nqui',
      ),
    ).toEqual({ text: 'Clic\nqui', content: 'Clic\nqui', label: 'Clic\nqui' });
    expect(
      buildInlineTextPatch(
        makeElement('t', { type: 'TEXT', text: 'A' }),
        'B\nC',
      ),
    ).toEqual({ text: 'B\nC', content: 'B\nC' });
  });
});

describe('shouldKeepAspectRatio', () => {
  it('default true quando il campo è assente o true', () => {
    expect(shouldKeepAspectRatio([makeElement('a')])).toBe(true);
    expect(
      shouldKeepAspectRatio([makeElement('a', { preserveAspectRatio: true })]),
    ).toBe(true);
  });

  it('selezione singola libera se preserveAspectRatio è false', () => {
    expect(
      shouldKeepAspectRatio([makeElement('a', { preserveAspectRatio: false })]),
    ).toBe(false);
  });

  it('selezione multipla vincola solo se tutte hanno il vincolo attivo', () => {
    expect(
      shouldKeepAspectRatio([
        makeElement('a', { preserveAspectRatio: true }),
        makeElement('b'),
      ]),
    ).toBe(true);
    expect(
      shouldKeepAspectRatio([
        makeElement('a', { preserveAspectRatio: true }),
        makeElement('b', { preserveAspectRatio: false }),
      ]),
    ).toBe(false);
  });
});
