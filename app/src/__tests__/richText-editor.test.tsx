import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InlineTextEditor } from '../canvas/InlineTextEditor';
import type { CanvasElement, PageSettings } from '../store/types';
import { useProjectStore } from '../store/useProjectStore';

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: false,
};

function makeTextElement(
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return {
    id: 'text-1',
    type: 'TEXT',
    x: 40,
    y: 60,
    width: 260,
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

function collectTextNodes(root: Node): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    if (current.nodeType === 3) {
      nodes.push(current as Text);
    }
    current = walker.nextNode();
  }
  return nodes;
}

function locateOffset(
  root: Node,
  target: number,
): { node: Text; offset: number } {
  let remaining = target;
  const textNodes = collectTextNodes(root);
  for (const textNode of textNodes) {
    if (remaining <= textNode.data.length) {
      return { node: textNode, offset: remaining };
    }
    remaining -= textNode.data.length;
  }
  const last = textNodes[textNodes.length - 1];
  if (last) {
    return { node: last, offset: last.data.length };
  }
  throw new Error('Nessun nodo di testo nell’editor');
}

function selectText(editor: HTMLElement, start: number, end: number): void {
  const selection = window.getSelection();
  if (!selection) {
    throw new Error('Selection non disponibile');
  }
  const range = document.createRange();
  const startPos = locateOffset(editor, start);
  const endPos = locateOffset(editor, end);
  range.setStart(startPos.node, startPos.offset);
  range.setEnd(endPos.node, endPos.offset);
  selection.removeAllRanges();
  selection.addRange(range);
  act(() => {
    document.dispatchEvent(new Event('selectionchange'));
  });
}

function clickElement(element: Element): void {
  act(() => {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

function pressKey(
  editor: HTMLElement,
  key: string,
  options: KeyboardEventInit = {},
): void {
  act(() => {
    editor.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...options,
      }),
    );
  });
}

describe('InlineTextEditor rich text (TEXT)', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    if (container.parentNode) {
      document.body.removeChild(container);
    }
    window.getSelection()?.removeAllRanges();
    vi.restoreAllMocks();
  });

  function mountEditor(element: CanvasElement = makeTextElement()): {
    editor: HTMLDivElement;
    onDone: ReturnType<typeof vi.fn>;
  } {
    useProjectStore.getState().setProject({
      elements: [element],
      page: PAGE,
    });
    const onDone = vi.fn();
    act(() => {
      root!.render(
        <InlineTextEditor
          editingElementId={element.id}
          onDone={onDone}
          stage={null}
          zoom={1}
        />,
      );
    });
    const editor = container.querySelector<HTMLDivElement>(
      'div[contenteditable="true"][aria-label="Modifica testo"]',
    );
    expect(editor).not.toBeNull();
    return { editor: editor!, onDone };
  }

  it('applica il grassetto solo alla porzione selezionata e lo salva in richText', () => {
    const { editor, onDone } = mountEditor();
    expect(editor.textContent).toBe('Ciao mondo');
    expect(
      container.querySelector('[data-testid="inline-text-toolbar"]'),
    ).not.toBeNull();

    selectText(editor, 5, 10);
    const boldButton = container.querySelector(
      '[data-testid="inline-format-bold"]',
    );
    expect(boldButton).not.toBeNull();
    clickElement(boldButton!);

    const spans = editor.querySelectorAll('span');
    expect(spans).toHaveLength(1);
    expect(spans[0]!.textContent).toBe('mondo');
    expect(spans[0]!.style.fontWeight).toBe('700');
    expect(window.getSelection()?.toString()).toBe('mondo');
    expect(editor.textContent).toBe('Ciao mondo');

    pressKey(editor, 'Enter', { ctrlKey: true });

    const saved = useProjectStore
      .getState()
      .elements.find(element => element.id === 'text-1');
    expect(saved?.text).toBe('Ciao mondo');
    expect(saved?.content).toBe('Ciao mondo');
    expect(saved?.richText).toEqual([
      { text: 'Ciao ' },
      { text: 'mondo', bold: true },
    ]);
    expect(useProjectStore.getState().history.undoStack).toHaveLength(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('Ctrl/Cmd+B applica il grassetto alla selezione e il blur committa', () => {
    const { editor } = mountEditor();
    selectText(editor, 0, 4);
    pressKey(editor, 'b', { ctrlKey: true });

    expect(editor.querySelector('span')?.textContent).toBe('Ciao');
    expect(editor.querySelector('span')?.style.fontWeight).toBe('700');

    act(() => {
      editor.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    const saved = useProjectStore
      .getState()
      .elements.find(element => element.id === 'text-1');
    expect(saved?.richText).toEqual([
      { text: 'Ciao', bold: true },
      { text: ' mondo' },
    ]);
  });

  it('Escape annulla le modifiche di formattazione', () => {
    const { editor, onDone } = mountEditor();
    selectText(editor, 0, 4);
    clickElement(
      container.querySelector('[data-testid="inline-format-italic"]')!,
    );
    expect(editor.querySelector('span')?.style.fontStyle).toBe('italic');

    pressKey(editor, 'Escape');

    const saved = useProjectStore
      .getState()
      .elements.find(element => element.id === 'text-1');
    expect(saved?.text).toBe('Ciao mondo');
    expect(saved?.richText).toBeUndefined();
    expect(useProjectStore.getState().history.undoStack).toHaveLength(0);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('apre un testo già formattato con gli span e “Pulisci” azzera richText', () => {
    const { editor } = mountEditor(
      makeTextElement({
        richText: [{ text: 'Ciao', bold: true }, { text: ' mondo' }],
      }),
    );
    const initialSpan = editor.querySelector('span');
    expect(initialSpan?.textContent).toBe('Ciao');
    expect(initialSpan?.style.fontWeight).toBe('700');

    selectText(editor, 0, 4);
    expect(
      container
        .querySelector('[data-testid="inline-format-bold"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true');

    selectText(editor, 0, 10);
    clickElement(
      container.querySelector('[data-testid="inline-format-clear"]')!,
    );
    expect(editor.querySelectorAll('span')).toHaveLength(0);
    expect(editor.textContent).toBe('Ciao mondo');

    pressKey(editor, 'Enter', { ctrlKey: true });
    const saved = useProjectStore
      .getState()
      .elements.find(element => element.id === 'text-1');
    // Dopo la rimozione della formattazione il patch azzera richText.
    expect(saved?.richText).toBeUndefined();
    expect(saved?.text).toBe('Ciao mondo');
  });

  it('gestisce sottolineatura e corsivo combinati su selezione parziale', () => {
    const { editor } = mountEditor();
    selectText(editor, 5, 10);
    pressKey(editor, 'i', { ctrlKey: true });
    pressKey(editor, 'u', { ctrlKey: true });
    const span = editor.querySelector('span');
    expect(span?.textContent).toBe('mondo');
    expect(span?.style.fontStyle).toBe('italic');
    expect(span?.style.textDecoration).toBe('underline');

    pressKey(editor, 'Enter', { ctrlKey: true });
    const saved = useProjectStore
      .getState()
      .elements.find(element => element.id === 'text-1');
    expect(saved?.richText).toEqual([
      { text: 'Ciao ' },
      { text: 'mondo', italic: true, underline: true },
    ]);
  });
});
