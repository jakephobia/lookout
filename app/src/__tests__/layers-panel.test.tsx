import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import { LayersPanel } from '../layers/LayersPanel';
import type { CanvasElement, ElementType, PageSettings } from '../store/types';

const TEST_PAGE: PageSettings = {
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

function renderPanel(): {
  container: HTMLElement;
  unmount: () => void;
} {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(<LayersPanel />);
  });
  return {
    container,
    unmount: () => {
      root!.unmount();
      container.remove();
    },
  };
}

function rowById(container: HTMLElement, id: string): HTMLElement {
  const row = container.querySelector<HTMLElement>(`[data-layer-id="${id}"]`);
  if (!row) {
    throw new Error(`Riga livello non trovata: ${id}`);
  }
  return row;
}

function setRowRect(row: HTMLElement, top: number, height: number): void {
  row.getBoundingClientRect = () =>
    ({
      x: 0,
      y: top,
      top,
      left: 0,
      right: 100,
      bottom: top + height,
      width: 100,
      height,
      toJSON: () => ({}),
    }) as DOMRect;
}

interface MockDataTransfer {
  effectAllowed: string;
  dropEffect: string;
  contents: Map<string, string>;
  setData: (format: string, value: string) => void;
  getData: (format: string) => string;
}

function createDataTransfer(): MockDataTransfer {
  const contents = new Map<string, string>();
  return {
    effectAllowed: 'uninitialized',
    dropEffect: 'none',
    contents,
    setData: (format, value) => {
      contents.set(format, value);
    },
    getData: format => contents.get(format) ?? '',
  };
}

function createDragEvent(
  type: string,
  dataTransfer: MockDataTransfer,
  clientY = 0,
): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  Object.defineProperty(event, 'clientY', { value: clientY });
  return event;
}

function dragReorder(
  container: HTMLElement,
  sourceId: string,
  targetId: string,
  position: 'before' | 'after',
): void {
  const dataTransfer = createDataTransfer();
  const source = rowById(container, sourceId);
  const target = rowById(container, targetId);
  setRowRect(target, 0, 40);
  const pointerY = position === 'before' ? 5 : 35;
  act(() => {
    source.dispatchEvent(createDragEvent('dragstart', dataTransfer));
  });
  act(() => {
    target.dispatchEvent(createDragEvent('dragover', dataTransfer, pointerY));
  });
  act(() => {
    target.dispatchEvent(createDragEvent('drop', dataTransfer, pointerY));
  });
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function visibleLabels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('[data-layer-label]')).map(
    label => label.textContent ?? '',
  );
}

describe('LayersPanel — livelli avanzati', () => {
  beforeEach(() => {
    useProjectStore.getState().setProject({
      elements: [],
      page: TEST_PAGE,
    });
  });

  it('riordina con drag&drop tramite reorderElements, mostra l indicatore e supporta undo', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('a', { label: 'A' }));
      store.addElement(makeElement('b', { label: 'B' }));
      store.addElement(makeElement('c', { label: 'C' }));
    });
    const { container, unmount } = renderPanel();

    const dataTransfer = createDataTransfer();
    const source = rowById(container, 'c');
    const target = rowById(container, 'a');
    setRowRect(target, 0, 40);
    act(() => {
      source.dispatchEvent(createDragEvent('dragstart', dataTransfer));
    });
    act(() => {
      target.dispatchEvent(createDragEvent('dragover', dataTransfer, 5));
    });
    expect(
      container.querySelector('[data-layer-drop-indicator="before"]'),
    ).not.toBeNull();

    act(() => {
      target.dispatchEvent(createDragEvent('drop', dataTransfer, 5));
    });

    expect(useProjectStore.getState().elements.map(el => el.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(container.querySelector('[data-layer-drop-indicator]')).toBeNull();

    act(() => {
      useProjectStore.getState().undo();
    });
    expect(useProjectStore.getState().elements.map(el => el.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    unmount();
  });

  it('funziona con il nesting esistente preservando i parentId', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('container-1', { type: 'CONTAINER' }));
      store.promoteToContainer('container-1');
      store.addElement(
        makeElement('child-1', { parentId: 'container-1', label: 'Figlio 1' }),
      );
      store.addElement(
        makeElement('child-2', { parentId: 'container-1', label: 'Figlio 2' }),
      );
      store.addElement(makeElement('sibling-1', { label: 'Fratello' }));
    });
    const { container, unmount } = renderPanel();

    dragReorder(container, 'sibling-1', 'container-1', 'before');
    expect(useProjectStore.getState().elements.map(el => el.id)).toEqual([
      'sibling-1',
      'container-1',
      'child-1',
      'child-2',
    ]);
    const firstState = useProjectStore.getState();
    expect(firstState.elements.find(el => el.id === 'child-1')?.parentId).toBe(
      'container-1',
    );
    expect(firstState.elements.find(el => el.id === 'child-2')?.parentId).toBe(
      'container-1',
    );

    dragReorder(container, 'child-2', 'child-1', 'before');
    const reordered = useProjectStore.getState().elements;
    expect(reordered.map(el => el.id)).toEqual([
      'sibling-1',
      'container-1',
      'child-2',
      'child-1',
    ]);
    expect(reordered.find(el => el.id === 'child-2')?.parentId).toBe(
      'container-1',
    );
    expect(reordered.find(el => el.id === 'child-1')?.parentId).toBe(
      'container-1',
    );
    expect(
      container
        .querySelector('[data-layer-id="child-2"]')
        ?.closest('[role="treeitem"]')
        ?.getAttribute('aria-level'),
    ).toBe('2');
    unmount();
  });

  it('filtra per nome e tipo, mantiene i genitori e mostra lo stato vuoto della ricerca', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(
        makeElement('text-1', { type: 'TEXT', label: 'Titolo' }),
      );
      store.addElement(makeElement('shape-1', { label: 'Rettangolo' }));
      store.addElement(
        makeElement('image-1', { type: 'IMAGE', label: 'Foto' }),
      );
      store.addElement(
        makeElement('container-1', { type: 'CONTAINER', label: 'Riquadro' }),
      );
      store.promoteToContainer('container-1');
      store.addElement(
        makeElement('child-1', {
          type: 'TEXT',
          parentId: 'container-1',
          label: 'Nota',
        }),
      );
    });
    const { container, unmount } = renderPanel();
    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="Cerca livello per nome o tipo"]',
    );
    expect(input).not.toBeNull();
    if (!input) {
      throw new Error('Campo di ricerca non trovato');
    }

    setInputValue(input, 'immagine');
    expect(visibleLabels(container)).toEqual(['Immagine · Foto']);

    setInputValue(input, 'forma');
    expect(visibleLabels(container)).toEqual(['Forma · Rettangolo']);

    setInputValue(input, 'nota');
    expect(visibleLabels(container)).toEqual([
      'Contenitore · Riquadro',
      'Testo · Nota',
    ]);
    expect(
      container
        .querySelector('[data-layer-id="child-1"]')
        ?.closest('[role="treeitem"]')
        ?.getAttribute('aria-level'),
    ).toBe('2');

    setInputValue(input, 'nessun-match');
    expect(container.querySelectorAll('[role="treeitem"]')).toHaveLength(0);
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'Nessun livello corrisponde alla ricerca.',
    );

    const clearButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="Cancella ricerca"]',
    );
    expect(clearButton).not.toBeNull();
    act(() => {
      clearButton?.click();
    });
    expect(input.value).toBe('');
    expect(container.querySelectorAll('[role="treeitem"]')).toHaveLength(5);
    unmount();
  });

  it('mostra una miniatura o uno swatch coerente con il tipo di elemento', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(
        makeElement('shape-1', {
          type: 'SHAPE',
          label: 'Box',
          fill: '#123456',
        }),
      );
      store.addElement(
        makeElement('text-1', {
          type: 'TEXT',
          label: 'Titolo',
          color: '#ff0000',
        }),
      );
      store.addElement(
        makeElement('divider-1', {
          type: 'DIVIDER',
          label: 'Linea',
          stroke: '#00ff00',
        }),
      );
      store.addElement(
        makeElement('image-1', {
          type: 'IMAGE',
          label: 'Foto',
          imageSrc: 'data:image/png;base64,AAAA',
        }),
      );
    });
    const { container, unmount } = renderPanel();

    const shapePreview = rowById(
      container,
      'shape-1',
    ).querySelector<HTMLElement>('.ui-layer-preview');
    expect(shapePreview).not.toBeNull();
    expect(shapePreview?.className).toContain('ui-swatch');
    expect(shapePreview?.style.backgroundColor).toMatch(
      /#123456|rgb\(18,\s*52,\s*86\)/i,
    );

    const textPreview = rowById(container, 'text-1').querySelector<HTMLElement>(
      '.ui-layer-preview',
    );
    expect(textPreview?.style.backgroundColor).toMatch(
      /#ff0000|rgb\(255,\s*0,\s*0\)/i,
    );

    const dividerPreview = rowById(
      container,
      'divider-1',
    ).querySelector<HTMLElement>('.ui-layer-preview');
    expect(dividerPreview?.style.backgroundColor).toMatch(
      /#00ff00|rgb\(0,\s*255,\s*0\)/i,
    );

    const imagePreview = rowById(
      container,
      'image-1',
    ).querySelector<HTMLImageElement>('img[data-layer-preview="image"]');
    expect(imagePreview).not.toBeNull();
    expect(imagePreview?.getAttribute('src')).toBe(
      'data:image/png;base64,AAAA',
    );
    expect(imagePreview?.getAttribute('alt')).toBe('');
    unmount();
  });

  it('elimina un livello con il pulsante dedicato e ripristina con undo', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('leaf-1', { label: 'Foglia' }));
      store.addElement(
        makeElement('locked-1', { label: 'Bloccato', locked: true }),
      );
      store.addElement(
        makeElement('container-1', { type: 'CONTAINER', label: 'Gruppo' }),
      );
      store.promoteToContainer('container-1');
      store.addElement(
        makeElement('child-1', { parentId: 'container-1', label: 'Figlio' }),
      );
    });
    const { container, unmount } = renderPanel();

    const leafDelete = rowById(
      container,
      'leaf-1',
    ).querySelector<HTMLButtonElement>('[aria-label="Elimina livello"]');
    expect(leafDelete).not.toBeNull();
    expect(leafDelete?.disabled).toBe(false);
    act(() => {
      leafDelete?.click();
    });
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'leaf-1'),
    ).toBeUndefined();

    act(() => {
      useProjectStore.getState().undo();
    });
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'leaf-1'),
    ).toBeDefined();

    const lockedDelete = rowById(
      container,
      'locked-1',
    ).querySelector<HTMLButtonElement>('[aria-label="Elimina livello"]');
    expect(lockedDelete?.disabled).toBe(true);

    const containerDelete = rowById(
      container,
      'container-1',
    ).querySelector<HTMLButtonElement>('[aria-label="Elimina livello"]');
    expect(containerDelete?.disabled).toBe(false);
    act(() => {
      containerDelete?.click();
    });
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'container-1'),
    ).toBeUndefined();
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'child-1')
        ?.parentId,
    ).toBeUndefined();
    act(() => {
      useProjectStore.getState().undo();
    });
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'container-1'),
    ).toBeDefined();
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'child-1')
        ?.parentId,
    ).toBe('container-1');

    const childDelete = rowById(
      container,
      'child-1',
    ).querySelector<HTMLButtonElement>('[aria-label="Elimina livello"]');
    expect(childDelete?.disabled).toBe(false);
    act(() => {
      childDelete?.click();
    });
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'child-1'),
    ).toBeUndefined();
    act(() => {
      useProjectStore.getState().undo();
    });
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'child-1')
        ?.parentId,
    ).toBe('container-1');
    unmount();
  });

  it('offre pulsanti nativi e focalizzabili per spostare su e giù da tastiera', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('a', { label: 'A' }));
      store.addElement(makeElement('b', { label: 'B' }));
      store.addElement(makeElement('c', { label: 'C' }));
    });
    const { container, unmount } = renderPanel();

    const rowA = rowById(container, 'a');
    const upButton = rowA.querySelector<HTMLButtonElement>(
      '[aria-label="Sposta su"]',
    );
    const downButton = rowA.querySelector<HTMLButtonElement>(
      '[aria-label="Sposta giù"]',
    );
    expect(upButton?.tagName).toBe('BUTTON');
    expect(upButton?.type).toBe('button');
    expect(upButton?.disabled).toBe(false);
    expect(downButton?.disabled).toBe(true);
    expect(
      rowA.querySelector('[role="group"][aria-label="Riordina Forma · A"]'),
    ).not.toBeNull();

    upButton?.focus();
    expect(document.activeElement).toBe(upButton);
    act(() => {
      upButton?.click();
    });
    expect(useProjectStore.getState().elements.map(el => el.id)).toEqual([
      'b',
      'a',
      'c',
    ]);

    const movedDownButton = rowById(
      container,
      'a',
    ).querySelector<HTMLButtonElement>('[aria-label="Sposta giù"]');
    expect(movedDownButton?.disabled).toBe(false);
    act(() => {
      movedDownButton?.click();
    });
    expect(useProjectStore.getState().elements.map(el => el.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    unmount();
  });

  it('racchiude la lista in un contenitore scrollabile dedicato', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('a', { label: 'A' }));
      store.addElement(makeElement('b', { label: 'B' }));
    });
    const { container, unmount } = renderPanel();

    const scroll = container.querySelector<HTMLElement>('[data-layers-scroll]');
    expect(scroll).not.toBeNull();
    expect(scroll?.style.overflowY).toBe('auto');
    expect(Number.parseFloat(scroll?.style.minHeight ?? 'NaN')).toBe(0);
    // maxHeight rimosso: la lista riempie l'altezza della sezione genitore
    expect(scroll?.style.maxHeight).toBe('');
    expect(scroll?.style.flex).toContain('1');
    expect(scroll?.querySelector('[role="tree"]')).not.toBeNull();
    // La ricerca resta fissa sopra il contenitore scrollabile
    expect(scroll?.querySelector('input')).toBeNull();
    const search = container.querySelector(
      'input[aria-label="Cerca livello per nome o tipo"]',
    );
    expect(search).not.toBeNull();
    expect(scroll?.contains(search!)).toBe(false);

    // La sezione Livelli stessa riempie l'altezza (flex: 1, min-height 0)
    const section = container.querySelector<HTMLElement>(
      'section[aria-label="Pannello Livelli"]',
    );
    expect(section).not.toBeNull();
    expect(section?.style.flex).toContain('1');
    expect(Number.parseFloat(section?.style.minHeight ?? 'NaN')).toBe(0);
    expect(section?.style.overflow).toBe('hidden');
    unmount();
  });

  it('non mostra il dropdown contenitore nella UI dei livelli', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('container-1', { type: 'CONTAINER' }));
      store.promoteToContainer('container-1');
      store.addElement(
        makeElement('child-1', { parentId: 'container-1', label: 'Figlio' }),
      );
      store.addElement(makeElement('root-1', { label: 'Radice' }));
    });
    const { container, unmount } = renderPanel();

    expect(container.querySelector('select')).toBeNull();
    expect(container.querySelector('[aria-label*="contenitore"]')).toBeNull();
    expect(container.querySelector('[aria-label*="Sgancia"]')).toBeNull();
    // Il parentId resta nel modello e la gerarchia resta resa
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'child-1')
        ?.parentId,
    ).toBe('container-1');
    expect(
      container
        .querySelector('[data-layer-id="child-1"]')
        ?.closest('[role="treeitem"]')
        ?.getAttribute('aria-level'),
    ).toBe('2');
    unmount();
  });

  it('rende ogni livello su una sola riga compatta senza seconda riga genitore', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(
        makeElement('container-1', { type: 'CONTAINER', label: 'Gruppo' }),
      );
      store.promoteToContainer('container-1');
      store.addElement(
        makeElement('child-1', { parentId: 'container-1', label: 'Figlio' }),
      );
    });
    const { container, unmount } = renderPanel();

    const row = rowById(container, 'child-1');
    expect(row.style.display).toBe('flex');
    expect(row.style.flexDirection).toBe('row');
    expect(row.style.flexWrap).toBe('nowrap');
    const rowHeight = Number.parseFloat(row.style.height);
    expect(rowHeight).toBeGreaterThanOrEqual(28);
    expect(rowHeight).toBeLessThanOrEqual(34);
    // Tutti i controlli principali sono nella stessa riga, nessun testo genitore
    expect(row.querySelector('[data-layer-label]')?.textContent).toBe(
      'Forma · Figlio',
    );
    expect(row.textContent).not.toContain('Gruppo');
    expect(row.querySelectorAll('button').length).toBeGreaterThan(0);
    expect(
      row.querySelector('[aria-label="Seleziona Forma · Figlio"]'),
    ).not.toBeNull();
    expect(
      row.querySelector('[aria-label="Nascondi elemento"]'),
    ).not.toBeNull();
    expect(row.querySelector('[aria-label="Blocca elemento"]')).not.toBeNull();
    expect(row.querySelector('[role="group"]')).not.toBeNull();
    expect(row.querySelector('[aria-label="Elimina livello"]')).not.toBeNull();
    unmount();
  });
});
