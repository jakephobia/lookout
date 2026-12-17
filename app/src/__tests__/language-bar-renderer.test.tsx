/* LOOKOUT — Test: rendering canvas della "Barra della lingua" (SHAPE + shapeType 'language-bar').
 *
 * Usa lo stesso mock minimale di react-konva dei test canvas: i nodi Konva
 * vengono registrati con i loro props così il test può ispezionare la
 * struttura generata senza rendering grafico reale.
 */

import React, { act, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementRenderer } from '../canvas/ElementRenderer';
import type { CanvasElement, LanguageBarConfig } from '../store/types';

/* ------------------------------------------------------------------ */
/* Mock react-konva                                                   */
/* ------------------------------------------------------------------ */

interface MockKonvaApi {
  x: (value?: number) => number | undefined;
  y: (value?: number) => number | undefined;
  width: () => number;
  height: () => number;
}

interface MockKonvaEntry {
  props: Record<string, unknown>;
  api: MockKonvaApi;
  testId: string;
}

const mockKonvaEntries = vi.hoisted(() => ({
  current: null as Set<MockKonvaEntry> | null,
}));

vi.mock('react-konva', async () => {
  const ReactModule = await import('react');
  const entries = new Set<MockKonvaEntry>();
  mockKonvaEntries.current = entries;

  function useEntry(
    props: Record<string, unknown>,
    testId: string,
  ): MockKonvaEntry {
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
        },
        testId,
      };
    }
    const entry = entryRef.current!;
    entry.props = props;
    ReactModule.useEffect(() => {
      entries.add(entry);
      return () => {
        entries.delete(entry);
      };
    }, [entry]);
    return entry;
  }

  function createNode(testId: string) {
    return ReactModule.forwardRef<MockKonvaApi, Record<string, unknown>>(
      (props, ref) => {
        const entry = useEntry(props, testId);
        ReactModule.useImperativeHandle(ref, () => entry.api, [entry]);
        return ReactModule.createElement(
          'div',
          { 'data-testid': testId },
          props.children as ReactNode,
        );
      },
    );
  }

  function createContainer(testId: string) {
    return ReactModule.forwardRef<unknown, { children?: React.ReactNode }>(
      (props, ref) => {
        ReactModule.useImperativeHandle(ref, () => null);
        return ReactModule.createElement(
          'div',
          { 'data-testid': testId },
          props.children as ReactNode,
        );
      },
    );
  }

  return {
    Stage: createContainer('konva-stage'),
    Layer: createContainer('konva-layer'),
    Rect: createNode('konva-rect'),
    Text: createNode('konva-text'),
    Group: createNode('konva-group'),
    Star: createNode('konva-star'),
    Line: createNode('konva-line'),
    Image: createNode('konva-image'),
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

function entriesOfKind(kind: string): MockKonvaEntry[] {
  return Array.from(getMockEntries()).filter(
    entry => entry.testId === `konva-${kind}`,
  );
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function makeLanguageBarElement(
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  const languageBar: LanguageBarConfig = {
    style: 'flags-pipes',
    languages: ['it', 'en', 'zh'],
    activeLanguage: 'it',
    showFlags: true,
    labelMode: 'short',
    activeColor: '#2563eb',
    activeTextColor: '#ffffff',
  };
  const element: CanvasElement = {
    id: 'lang-bar-1',
    type: 'SHAPE',
    shapeType: 'language-bar',
    x: 100,
    y: 100,
    width: 250,
    height: 36,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    locked: false,
    visible: true,
    opacity: 1,
    fill: 'transparent',
    stroke: '#cbd5e1',
    strokeWidth: 0,
    borderStyle: 'none',
    color: '#0f172a',
    fontFamily: 'Arial',
    fontSize: 15,
    fontWeight: 'bold',
    text: '',
    imageSrc: null,
    textAlign: 'left',
    cornerRadius: 0,
    label: '',
    languageBar,
    ...overrides,
  };
  if (overrides.languageBar) {
    element.languageBar = overrides.languageBar;
  }
  return element;
}

function renderElement(element: CanvasElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  const registerNode = vi.fn();
  const unregisterNode = vi.fn();
  const onSelect = vi.fn();
  const onDragEnd = vi.fn();
  act(() => {
    root.render(
      <ElementRenderer
        element={element}
        registerNode={registerNode}
        unregisterNode={unregisterNode}
        onSelect={onSelect}
        onDragEnd={onDragEnd}
      />,
    );
  });
  return {
    container,
    entries: () => Array.from(getMockEntries()),
    unmount: () => {
      act(() => {
        root.unmount();
      });
      document.body.removeChild(container);
    },
  };
}

function textEntries(): MockKonvaEntry[] {
  return entriesOfKind('text');
}

function rectEntries(): MockKonvaEntry[] {
  return entriesOfKind('rect');
}

describe('ElementRenderer — barra della lingua', () => {
  beforeEach(() => {
    getMockEntries().clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renderizza i testi IT EN CN (label mode short)', () => {
    renderElement(makeLanguageBarElement());
    const texts = textEntries().map(entry => entry.props.text);
    expect(texts).toEqual(['IT', 'EN', 'CN']);
    // Nodo gruppo radice con le trasformazioni comuni dell'elemento.
    const root = Array.from(getMockEntries()).find(
      entry => entry.testId === 'konva-group' && entry.props.draggable === true,
    );
    expect(root).toBeDefined();
    expect(root!.props.x).toBe(100);
    expect(root!.props.y).toBe(100);
    expect(root!.props.rotation).toBe(0);
    expect(root!.props.opacity).toBe(1);
  });

  it('label mode full mostra Italiano English 中文', () => {
    renderElement(
      makeLanguageBarElement({
        languageBar: {
          ...makeLanguageBarElement().languageBar!,
          labelMode: 'full',
        },
      }),
    );
    const texts = textEntries().map(entry => entry.props.text);
    expect(texts).toEqual(['Italiano', 'English', '中文']);
  });

  it('font family prevede il fallback per il cinese', () => {
    renderElement(
      makeLanguageBarElement({
        languageBar: {
          ...makeLanguageBarElement().languageBar!,
          labelMode: 'full',
        },
      }),
    );
    const zh = textEntries().find(entry => entry.props.text === '中文');
    expect(zh).toBeDefined();
    expect(String(zh!.props.fontFamily)).toContain('Microsoft YaHei');
  });

  it('una lingua rimossa non compare nei testi', () => {
    renderElement(
      makeLanguageBarElement({
        languageBar: {
          ...makeLanguageBarElement().languageBar!,
          languages: ['it', 'en'],
        },
      }),
    );
    const texts = textEntries().map(entry => entry.props.text);
    expect(texts).toEqual(['IT', 'EN']);
    expect(texts).not.toContain('CN');
  });

  it('activeLanguage applica lo stile attivo al testo', () => {
    const baseConfig = makeLanguageBarElement().languageBar!;

    const { unmount: unmountFirst } = renderElement(
      makeLanguageBarElement({
        languageBar: { ...baseConfig, activeLanguage: 'it' },
      }),
    );
    const firstTexts = textEntries();
    const itText = firstTexts.find(entry => entry.props.text === 'IT')!;
    const enText = firstTexts.find(entry => entry.props.text === 'EN')!;
    // flags-pipes non ha sfondo proprio della tab: il testo attivo usa activeColor.
    expect(itText.props.fill).toBe('#2563eb');
    expect(enText.props.fill).toBe('#0f172a'); // element.color (inattivo)
    unmountFirst();
    getMockEntries().clear();

    renderElement(
      makeLanguageBarElement({
        languageBar: { ...baseConfig, activeLanguage: 'en' },
      }),
    );
    const secondTexts = textEntries();
    expect(
      secondTexts.find(entry => entry.props.text === 'EN')!.props.fill,
    ).toBe('#2563eb');
    expect(
      secondTexts.find(entry => entry.props.text === 'IT')!.props.fill,
    ).toBe('#0f172a');
  });

  it('flags-pipes disegna i separatori | tra le lingue', () => {
    renderElement(makeLanguageBarElement());
    const separators = rectEntries().filter(
      entry => entry.props.width === 2 && (entry.props.height as number) > 10,
    );
    expect(separators).toHaveLength(2);
    for (const sep of separators) {
      expect(sep.props.fill).toBe('#94a3b8');
      expect(sep.props.listening).toBe(false);
    }
  });

  it('stili diversi producono strutture differenti', () => {
    const { unmount: unmountPipes } = renderElement(makeLanguageBarElement());
    const pipesSeparators = rectEntries().filter(
      entry => entry.props.width === 2 && (entry.props.height as number) > 10,
    );
    expect(pipesSeparators).toHaveLength(2);
    unmountPipes();
    getMockEntries().clear();

    const { unmount: unmountPills } = renderElement(
      makeLanguageBarElement({
        languageBar: {
          ...makeLanguageBarElement().languageBar!,
          style: 'pills',
          activeLanguage: 'en',
        },
      }),
    );
    const pillsSeparators = rectEntries().filter(
      entry => entry.props.width === 2 && (entry.props.height as number) > 10,
    );
    expect(pillsSeparators).toHaveLength(0);
    // La tab attiva ('en') ha lo sfondo activeColor.
    const activeTab = rectEntries().find(
      entry =>
        entry.props.fill === '#2563eb' &&
        (entry.props.width as number) > 20 &&
        (entry.props.height as number) > 20,
    );
    expect(activeTab).toBeDefined();
    unmountPills();
  });

  it('underline disegna la linea sottile attiva sotto il testo', () => {
    renderElement(
      makeLanguageBarElement({
        languageBar: {
          ...makeLanguageBarElement().languageBar!,
          style: 'underline',
          showFlags: false,
        },
      }),
    );
    const underlines = rectEntries().filter(
      entry =>
        entry.props.fill === '#2563eb' &&
        (entry.props.height as number) > 0 &&
        (entry.props.height as number) <= 4,
    );
    expect(underlines).toHaveLength(1);
  });

  it('bandierine zh ed en usano coordinate locali (nessuna doppia traslazione)', () => {
    const base = makeLanguageBarElement();
    const elementX = 200;
    const elementY = 150;

    const { unmount: unmountZh } = renderElement(
      makeLanguageBarElement({
        x: elementX,
        y: elementY,
        languageBar: { ...base.languageBar!, languages: ['zh'] },
      }),
    );
    const stars = entriesOfKind('star');
    expect(stars.length).toBeGreaterThanOrEqual(5);
    for (const star of stars) {
      const sx = Number(star.props.x);
      const sy = Number(star.props.y);
      expect(sx).toBeGreaterThanOrEqual(0);
      expect(sx).toBeLessThan(50);
      expect(sy).toBeGreaterThanOrEqual(0);
      expect(sy).toBeLessThan(50);
      expect(sx).not.toBeGreaterThanOrEqual(elementX);
    }
    unmountZh();
    getMockEntries().clear();

    renderElement(
      makeLanguageBarElement({
        x: elementX,
        y: elementY,
        languageBar: { ...base.languageBar!, languages: ['en'] },
      }),
    );
    const lines = entriesOfKind('line');
    expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const line of lines) {
      const points = line.props.points as number[];
      for (const value of points) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(50);
      }
    }
    const flagRects = rectEntries().filter(
      entry => Number(entry.props.x) >= 0 && Number(entry.props.x) < 50,
    );
    expect(flagRects.length).toBeGreaterThan(0);
  });

  it('testo delle tab ha height pari alla tab, y 0 e verticalAlign middle', () => {
    renderElement(makeLanguageBarElement());
    const texts = textEntries();
    expect(texts).toHaveLength(3);
    const expectedTabHeight = Math.round(36 * 0.72);
    for (const text of texts) {
      expect(text.props.y).toBe(0);
      expect(text.props.height).toBe(expectedTabHeight);
      expect(text.props.verticalAlign).toBe('middle');
      expect(text.props.align).toBe('left');
      expect(Number(text.props.width)).toBeGreaterThan(0);
    }
  });

  it('shapeType language-bar senza config usa la config di default', () => {
    const base = makeLanguageBarElement();
    const { languageBar, ...element } = base;
    expect(languageBar).toBeDefined();
    element.shapeType = 'language-bar';
    renderElement(element);
    const texts = textEntries().map(entry => entry.props.text);
    expect(texts).toEqual(['IT', 'EN', 'CN']);
    // Le tab attive usano il colore di default #2563eb.
    const activeBg = rectEntries().find(
      entry => entry.props.fill === '#f1f5f9' || entry.props.fill === '#2563eb',
    );
    // flags-pipes non ha sfondo tab: basta che i testi siano presenti e nessun crash.
    expect(activeBg).toBeUndefined();
  });

  it('SHAPE senza languageBar renderizza la forma generica senza crash', () => {
    const base = makeLanguageBarElement();
    const { languageBar, ...element } = base;
    expect(languageBar).toBeDefined();
    element.shapeType = 'rect';
    let threw = false;
    try {
      renderElement(element);
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
    const rects = entriesOfKind('rect');
    expect(rects.length).toBeGreaterThanOrEqual(1);
    // Forma generica: un Rect con le dimensioni dell'elemento.
    expect(
      rects.some(
        entry =>
          (entry.props.width as number) === 250 &&
          (entry.props.height as number) === 36,
      ),
    ).toBe(true);
  });
});
