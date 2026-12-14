/* LOOKOUT — Format painter (W10): copia/incolla stile dal pannello Proprietà. */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { PropertiesPanel } from '../components/PropertiesPanel';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement } from '../store/types';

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

function resetStore(
  elements: CanvasElement[],
  selectedIds: string[] = [],
): void {
  useProjectStore.getState().setProject({
    elements,
    page: {
      width: 600,
      height: 900,
      backgroundColor: '#ffffff',
      gridSize: 10,
      safeOutlook: false,
    },
  });
  if (selectedIds.length > 0) {
    useProjectStore.getState().selectMulti(selectedIds);
  }
}

function mountPanel(element: CanvasElement | null) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(<PropertiesPanel element={element} />);
  });
  return {
    container,
    unmount: () => act(() => root?.unmount()),
  };
}

function requireButton(
  container: ParentNode,
  label: string,
): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`,
  );
  if (!button) {
    throw new Error(`Pulsante non trovato: ${label}`);
  }
  return button;
}

function clickButton(button: HTMLButtonElement): void {
  act(() => {
    button.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

function storedElement(id: string): CanvasElement {
  const element = useProjectStore
    .getState()
    .elements.find(item => item.id === id);
  if (!element) {
    throw new Error(`Elemento non trovato nello store: ${id}`);
  }
  return element;
}

describe('Format painter nel pannello Proprietà (W10)', () => {
  beforeEach(() => {
    resetStore([]);
    document.body.innerHTML = '';
  });

  it('abilita copia con una selezione e incolla dopo la copia', () => {
    const source = makeElement('source', {
      fontFamily: 'Georgia',
      fontSize: 28,
      fontWeight: '700',
      color: '#334155',
      fill: '#ff0000',
    });
    const target = makeElement('target');
    resetStore([source, target], ['source']);

    const { container, unmount } = mountPanel(source);
    const copyButton = requireButton(container, 'Copia stile');
    const pasteButton = requireButton(container, 'Incolla stile');

    expect(copyButton.disabled).toBe(false);
    expect(pasteButton.disabled).toBe(true);
    expect(copyButton.getAttribute('title')).toContain('selezionato');
    expect(pasteButton.getAttribute('title')).toContain('Copia prima');
    expect(copyButton.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(pasteButton.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(
      container.querySelector(
        '[role="group"][aria-label="Copia e incolla stile"]',
      ),
    ).not.toBeNull();

    clickButton(copyButton);
    expect(useProjectStore.getState().copiedStyle).not.toBeNull();
    expect(container.textContent).toContain('Stile copiato');
    expect(requireButton(container, 'Incolla stile').disabled).toBe(false);

    act(() => {
      useProjectStore.getState().selectElement('target');
    });
    clickButton(requireButton(container, 'Incolla stile'));

    const storedTarget = storedElement('target');
    expect(storedTarget.fontFamily).toBe('Georgia');
    expect(storedTarget.fontSize).toBe(28);
    expect(storedTarget.fontWeight).toBe('700');
    expect(storedTarget.color).toBe('#334155');
    expect(storedTarget.fill).toBe('#ff0000');

    act(() => {
      useProjectStore.getState().undo();
    });
    expect(storedElement('target').fontFamily).toBe('Arial');
    unmount();
  });

  it('incolla su più elementi selezionati con un solo undo', () => {
    const source = makeElement('source', {
      fontFamily: 'Georgia',
      fontSize: 24,
      fill: '#00aa00',
    });
    const targetA = makeElement('target-a', { x: 10, y: 20 });
    const targetB = makeElement('target-b', { x: 30, y: 40 });
    resetStore([source, targetA, targetB], ['source']);
    useProjectStore.getState().copyStyle();
    act(() => {
      useProjectStore.getState().selectMulti(['target-a', 'target-b']);
    });

    const { container, unmount } = mountPanel(targetA);
    const pasteButton = requireButton(container, 'Incolla stile');
    expect(pasteButton.disabled).toBe(false);

    clickButton(pasteButton);

    expect(storedElement('target-a')).toMatchObject({
      x: 10,
      y: 20,
      fontFamily: 'Georgia',
      fontSize: 24,
      fill: '#00aa00',
    });
    expect(storedElement('target-b')).toMatchObject({
      x: 30,
      y: 40,
      fontFamily: 'Georgia',
      fontSize: 24,
      fill: '#00aa00',
    });
    expect(useProjectStore.getState().history.undoStack).toHaveLength(1);

    act(() => {
      useProjectStore.getState().undo();
    });
    expect(storedElement('target-a').fontFamily).toBe('Arial');
    expect(storedElement('target-b').fontFamily).toBe('Arial');
    unmount();
  });

  it('stato disabilitato coerente senza selezione, con selezione multipla o bloccato', () => {
    const source = makeElement('source', { fontFamily: 'Georgia' });
    const target = makeElement('target');
    const locked = makeElement('locked', { locked: true });
    resetStore([source, target, locked], ['source']);
    useProjectStore.getState().copyStyle();

    const { container, unmount } = mountPanel(source);
    expect(requireButton(container, 'Incolla stile').disabled).toBe(false);

    act(() => {
      useProjectStore.getState().selectMulti(['source', 'target']);
    });
    expect(requireButton(container, 'Copia stile').disabled).toBe(true);
    expect(requireButton(container, 'Incolla stile').disabled).toBe(false);

    act(() => {
      useProjectStore.getState().clearSelection();
    });
    expect(requireButton(container, 'Copia stile').disabled).toBe(true);
    expect(requireButton(container, 'Incolla stile').disabled).toBe(true);

    act(() => {
      useProjectStore.getState().selectElement('locked');
    });
    expect(requireButton(container, 'Copia stile').disabled).toBe(false);
    expect(requireButton(container, 'Incolla stile').disabled).toBe(true);
    unmount();
  });

  it('non mostra nomi tecnici CSS né emoji nei controlli', () => {
    const source = makeElement('source');
    resetStore([source], ['source']);
    const { container, unmount } = mountPanel(source);

    const text = container.textContent ?? '';
    expect(text).toContain('Copia stile');
    expect(text).toContain('Incolla stile');
    expect(text.toLowerCase()).not.toMatch(
      /\b(font-family|font-size|font-weight|text-align|letter-spacing|line-height|border-style|background-color)\b/,
    );
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false);
    unmount();
  });
});
