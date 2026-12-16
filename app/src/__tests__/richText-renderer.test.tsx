/* eslint-disable no-undefined */
import ReactDOM from 'react-dom/client';
import { act, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementRenderer } from '../canvas/ElementRenderer';
import type { CanvasElement } from '../store/types';

vi.mock('react-konva', async () => {
  const ReactModule = await import('react');
  const createNode = (name: string) =>
    ReactModule.forwardRef<HTMLDivElement, Record<string, unknown>>(
      // eslint-disable-next-line complexity
      (props, ref) =>
        ReactModule.createElement(
          'div',
          {
            ref,
            'data-testid': `konva-${name}`,
            'data-text':
              typeof props.text === 'string' ? props.text : undefined,
            'data-font-style':
              props.fontStyle !== undefined
                ? String(props.fontStyle)
                : undefined,
            'data-font-family':
              props.fontFamily !== undefined
                ? String(props.fontFamily)
                : undefined,
            'data-font-size':
              props.fontSize !== undefined ? String(props.fontSize) : undefined,
            'data-letter-spacing':
              props.letterSpacing !== undefined
                ? String(props.letterSpacing)
                : undefined,
            'data-line-height':
              props.lineHeight !== undefined
                ? String(props.lineHeight)
                : undefined,
            'data-fill':
              props.fill !== undefined ? String(props.fill) : undefined,
            'data-x': props.x !== undefined ? String(props.x) : undefined,
            'data-y': props.y !== undefined ? String(props.y) : undefined,
            'data-text-decoration':
              props.textDecoration !== undefined
                ? String(props.textDecoration)
                : undefined,
          },
          props.children as ReactNode,
        ),
    );

  return {
    Group: createNode('group'),
    Image: createNode('image'),
    Rect: createNode('rect'),
    Text: createNode('text'),
  };
});

function makeTextElement(
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return {
    id: 'text-rich',
    type: 'TEXT',
    x: 10,
    y: 20,
    width: 300,
    height: 60,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: 'Ciao mondo',
    content: 'Ciao mondo',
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
    label: 'Ciao mondo',
    ...overrides,
  };
}

describe('ElementRenderer rich text', () => {
  let container = document.createElement('div');
  let root = ReactDOM.createRoot(container);

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    if (container.parentNode) {
      document.body.removeChild(container);
    }
  });

  function renderElement(element: CanvasElement, editing = false): void {
    act(() => {
      root.render(
        <ElementRenderer
          element={element}
          registerNode={vi.fn()}
          unregisterNode={vi.fn()}
          onSelect={vi.fn()}
          onDragEnd={vi.fn()}
          editing={editing}
        />,
      );
    });
  }

  it('disegna segmenti separati con stile misto per il richText', () => {
    renderElement(
      makeTextElement({
        richText: [
          { text: 'Ciao ' },
          { text: 'mondo', bold: true, color: '#dc2626' },
        ],
      }),
    );

    const segments = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="konva-text"]'),
    );
    expect(segments).toHaveLength(2);
    expect(segments[0]!.dataset.text).toBe('Ciao ');
    expect(segments[0]!.dataset.fontStyle).toBe('normal');
    expect(segments[0]!.dataset.fill).toBe('#1e293b');
    expect(segments[1]!.dataset.text).toBe('mondo');
    expect(segments[1]!.dataset.fontStyle).toBe('bold');
    expect(segments[1]!.dataset.fill).toBe('#dc2626');
    expect(Number(segments[1]!.dataset.x)).toBeGreaterThan(0);
    expect(
      container.querySelector('[data-testid="konva-group"]'),
    ).not.toBeNull();
  });

  it('rispetta override di font size, corsivo e sottolineatura', () => {
    renderElement(
      makeTextElement({
        text: 'Grande',
        content: 'Grande',
        richText: [
          {
            text: 'Grande',
            italic: true,
            underline: true,
            fontSize: 24,
            fontFamily: 'Georgia',
          },
        ],
      }),
    );
    const segment = container.querySelector<HTMLElement>(
      '[data-testid="konva-text"]',
    );
    expect(segment?.dataset.fontStyle).toBe('italic');
    expect(segment?.dataset.fontSize).toBe('24');
    expect(segment?.dataset.textDecoration).toBe('underline');
  });

  it('senza richText resta il singolo Konva.Text di sempre', () => {
    renderElement(makeTextElement());
    const segments = container.querySelectorAll('[data-testid="konva-text"]');
    expect(segments).toHaveLength(1);
    expect((segments[0] as HTMLElement).dataset.text).toBe('Ciao mondo');
  });

  it('ignora richText orfano e ricade sul testo piatto', () => {
    renderElement(
      makeTextElement({
        text: 'Ciao mondo',
        content: 'Ciao mondo',
        richText: [{ text: 'Vecchio', bold: true }],
      }),
    );
    const segments = container.querySelectorAll('[data-testid="konva-text"]');
    expect(segments).toHaveLength(1);
    expect((segments[0] as HTMLElement).dataset.text).toBe('Ciao mondo');
  });

  it('nasconde i segmenti durante l’editing inline', () => {
    renderElement(
      makeTextElement({
        text: 'Ciao',
        content: 'Ciao',
        richText: [{ text: 'Ciao', bold: true }],
      }),
      true,
    );
    expect(
      container.querySelectorAll('[data-testid="konva-text"]'),
    ).toHaveLength(0);
    expect(
      container.querySelector('[data-testid="konva-group"]'),
    ).not.toBeNull();
  });

  it('manda a capo i segmenti mantenendo lo stile e centra la riga', () => {
    renderElement(
      makeTextElement({
        width: 70,
        textAlign: 'center',
        richText: [{ text: 'Ciao ' }, { text: 'mondo', bold: true }],
      }),
    );
    const segments = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="konva-text"]'),
    );
    expect(segments.length).toBeGreaterThanOrEqual(2);
    const yValues = new Set(segments.map(segment => segment.dataset.y));
    expect(yValues.size).toBeGreaterThanOrEqual(2);
    const firstX = Number(segments[0]!.dataset.x);
    expect(firstX).toBeGreaterThanOrEqual(0);
  });

  it('con textAlign justify distribuisce lo spazio tra le parole fino alla larghezza box', () => {
    const richText = [
      { text: 'Ciao ' },
      { text: 'mondo', bold: true },
      { text: ' bello' },
    ];
    const common = {
      text: 'Ciao mondo bello',
      content: 'Ciao mondo bello',
      width: 120,
      richText,
    };

    renderElement(makeTextElement({ ...common, textAlign: 'left' }));
    const leftBold = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="konva-text"]'),
    ).find(
      segment =>
        segment.dataset.fontStyle === 'bold' &&
        segment.dataset.text === 'mondo',
    );
    expect(leftBold).toBeDefined();
    const leftBoldX = Number(leftBold!.dataset.x);
    expect(leftBoldX).toBeCloseTo(44.8, 3);

    renderElement(makeTextElement({ ...common, textAlign: 'justify' }));
    const justifiedSegments = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="konva-text"]'),
    );
    const justifiedBold = justifiedSegments.find(
      segment =>
        segment.dataset.fontStyle === 'bold' &&
        segment.dataset.text === 'mondo',
    );
    expect(justifiedBold).toBeDefined();
    const justifiedBoldX = Number(justifiedBold!.dataset.x);
    expect(justifiedBoldX).toBeGreaterThan(leftBoldX);
    // Nel fallback jsdom ogni carattere bold misura 16 * 0.56 * 1.06.
    const boldWidth = 5 * 16 * 0.56 * 1.06;
    expect(justifiedBoldX + boldWidth).toBeCloseTo(120, 3);

    // L'ultima riga del paragrafo resta allineata a sinistra.
    const lastLine = justifiedSegments.find(
      segment => segment.dataset.text === 'bello',
    );
    expect(lastLine).toBeDefined();
    expect(Number(lastLine!.dataset.x)).toBe(0);
    expect(Number(lastLine!.dataset.y)).toBeGreaterThan(0);
  });

  it('con justify la riga chiusa da un \\n esplicito non viene giustificata', () => {
    renderElement(
      makeTextElement({
        text: 'Ciao mondo\nprova',
        content: 'Ciao mondo\nprova',
        width: 120,
        textAlign: 'justify',
        richText: [
          { text: 'Ciao ' },
          { text: 'mondo', bold: true },
          { text: '\nprova' },
        ],
      }),
    );
    const segments = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="konva-text"]'),
    );
    const bold = segments.find(segment => segment.dataset.text === 'mondo');
    expect(bold).toBeDefined();
    expect(Number(bold!.dataset.x)).toBeCloseTo(44.8, 3);
    expect(bold!.dataset.fontStyle).toBe('bold');
    const lastLine = segments.find(segment => segment.dataset.text === 'prova');
    expect(lastLine).toBeDefined();
    expect(Number(lastLine!.dataset.x)).toBe(0);
    expect(Number(lastLine!.dataset.y)).toBeCloseTo(16 * 1.2, 3);
  });

  it('con richText center, right e left mantengono le posizioni attese', () => {
    const richText = [{ text: 'Ciao ' }, { text: 'mondo', bold: true }];
    const common = {
      text: 'Ciao mondo',
      content: 'Ciao mondo',
      width: 120,
      richText,
    };

    renderElement(makeTextElement({ ...common, textAlign: 'left' }));
    const leftFirst = container.querySelector<HTMLElement>(
      '[data-testid="konva-text"]',
    );
    expect(Number(leftFirst!.dataset.x)).toBe(0);

    renderElement(makeTextElement({ ...common, textAlign: 'center' }));
    const centerFirst = container.querySelector<HTMLElement>(
      '[data-testid="konva-text"]',
    );
    expect(Number(centerFirst!.dataset.x)).toBeCloseTo((120 - 92.288) / 2, 3);

    renderElement(makeTextElement({ ...common, textAlign: 'right' }));
    const rightFirst = container.querySelector<HTMLElement>(
      '[data-testid="konva-text"]',
    );
    expect(Number(rightFirst!.dataset.x)).toBeCloseTo(120 - 92.288, 3);
  });

  it('applica tipografia, colore, interlinea e letterSpacing dell’elemento nel ramo richText', () => {
    renderElement(
      makeTextElement({
        text: 'Ciao mondo bello',
        content: 'Ciao mondo bello',
        width: 120,
        fontFamily: 'Georgia',
        fontSize: 20,
        fontWeight: '600',
        color: '#112233',
        lineHeight: 1.5,
        letterSpacing: 2,
        richText: [
          { text: 'Ciao ' },
          { text: 'mondo', bold: true },
          { text: ' bello' },
        ],
      }),
    );
    const segments = Array.from(
      container.querySelectorAll<HTMLElement>('[data-testid="konva-text"]'),
    );
    const baseSegment = segments.find(
      segment => segment.dataset.text === 'Ciao',
    );
    expect(baseSegment).toBeDefined();
    expect(baseSegment!.dataset.fontFamily).toBe('Georgia');
    expect(baseSegment!.dataset.fontSize).toBe('20');
    expect(baseSegment!.dataset.fontStyle).toBe('600');
    expect(baseSegment!.dataset.fill).toBe('#112233');
    expect(baseSegment!.dataset.letterSpacing).toBe('2');
    expect(baseSegment!.dataset.lineHeight).toBe('1.5');

    const boldSegment = segments.find(
      segment => segment.dataset.text === 'mondo',
    );
    expect(boldSegment?.dataset.fontStyle).toBe('bold');

    const ys = Array.from(
      new Set(segments.map(segment => Number(segment.dataset.y))),
    ).sort((first, second) => first - second);
    expect(ys.length).toBeGreaterThanOrEqual(2);
    expect(ys[1]! - ys[0]!).toBeCloseTo(20 * 1.5, 5);
  });
});
