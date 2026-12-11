import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, beforeEach } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import { LayersPanel } from '../layers/LayersPanel';
import type { CanvasElement, ElementType } from '../store/types';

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

describe('useProjectStore — nesting (Step 2, chunk C)', () => {
  beforeEach(() => {
    const state = useProjectStore.getState();
    state.setProject({
      elements: [],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: false,
      },
    });
  });

  it('duplicateElement di una foglia genera una copia radice offsettata', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1', { x: 10, y: 10 }));
    store.getState().duplicateElement('el-1');

    const state = store.getState();
    expect(state.elements).toHaveLength(2);
    const copy = state.elements.find(el => el.id !== 'el-1');
    expect(copy?.parentId).toBeUndefined();
    expect(copy?.x).toBe(30);
    expect(copy?.y).toBe(30);
  });

  it("duplicateElement duplica l'intero sottoalbero con nuovi ID e parent riscritti", () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('g1', { type: 'CONTAINER' }));
    store.getState().promoteToContainer('g1');
    store
      .getState()
      .addElement(makeElement('c1', { parentId: 'g1', type: 'CONTAINER' }));
    store.getState().promoteToContainer('c1');
    store.getState().addElement(makeElement('n1', { parentId: 'c1' }));

    store.getState().duplicateElement('c1');

    const state = store.getState();
    expect(state.elements).toHaveLength(5);
    const originalIds = new Set(['g1', 'c1', 'n1']);
    const copies = state.elements.filter(el => !originalIds.has(el.id));
    expect(copies).toHaveLength(2);
    expect(new Set(state.elements.map(el => el.id)).size).toBe(5); // nessun ID duplicato

    // La radice della copia è sganciata dal genitore originale (g1 non è duplicato)
    const c1Copy = copies.find(el => el.type === 'CONTAINER' && !el.parentId);
    expect(c1Copy).toBeDefined();
    expect(c1Copy?.x).toBe(20);
    expect(c1Copy?.y).toBe(20);

    // I parentId interni al sottoalbero sono riscritti sulle nuove copie
    const n1Copy = copies.find(el => el.parentId === c1Copy?.id);
    expect(n1Copy).toBeDefined();
    expect(n1Copy?.x).toBe(20);
    expect(n1Copy?.y).toBe(20);

    // zIndex normalizzato su tutti gli elementi
    expect(state.elements.map(el => el.zIndex)).toEqual([0, 1, 2, 3, 4]);
  });

  it('duplicateElement di un sottoalbero è reversibile (undo/redo)', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('container-1', { type: 'CONTAINER' }));
    store.getState().promoteToContainer('container-1');
    store
      .getState()
      .addElement(makeElement('child-1', { parentId: 'container-1' }));

    store.getState().duplicateElement('container-1');
    expect(store.getState().elements).toHaveLength(4);

    store.getState().undo();
    expect(store.getState().elements).toHaveLength(2);

    store.getState().redo();
    expect(store.getState().elements).toHaveLength(4);
    const copy = store
      .getState()
      .elements.find(el => el.id !== 'container-1' && el.id !== 'child-1');
    expect(copy?.parentId).toBeUndefined();
  });

  it('deleteElement di un container sgancia i figli senza creare orfani; l undo ripristina i link', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('container-1', { type: 'CONTAINER' }));
    store.getState().promoteToContainer('container-1');
    store
      .getState()
      .addElement(makeElement('child-1', { parentId: 'container-1' }));
    store
      .getState()
      .addElement(makeElement('grandchild-1', { parentId: 'child-1' }));

    store.getState().deleteElement('container-1');

    const state = store.getState();
    expect(state.elements.find(el => el.id === 'container-1')).toBeUndefined();
    // Figlio diretto: sganciato (diventa radice)
    expect(
      state.elements.find(el => el.id === 'child-1')?.parentId,
    ).toBeUndefined();
    // Nipote: mantiene il legame col padre, nessun orfano
    expect(state.elements.find(el => el.id === 'grandchild-1')?.parentId).toBe(
      'child-1',
    );
    expect(state.elements).toHaveLength(2);

    store.getState().undo();
    const restored = store.getState();
    expect(restored.elements.find(el => el.id === 'container-1')).toBeDefined();
    expect(restored.elements.find(el => el.id === 'child-1')?.parentId).toBe(
      'container-1',
    );
    expect(
      restored.elements.find(el => el.id === 'grandchild-1')?.parentId,
    ).toBe('child-1');
    expect(restored.elements).toHaveLength(3);
  });

  it('moveElement blocca un elemento locked', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1', { x: 10, y: 10 }));
    store.getState().updateElement('el-1', { locked: true });

    store.getState().moveElement('el-1', 100, 100);

    expect(store.getState().elements.find(el => el.id === 'el-1')?.x).toBe(10);
    expect(store.getState().elements.find(el => el.id === 'el-1')?.y).toBe(10);
  });

  it('moveElement blocca un elemento il cui antenato container è locked', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('container-1', { type: 'CONTAINER' }));
    store.getState().promoteToContainer('container-1');
    store
      .getState()
      .addElement(
        makeElement('child-1', { parentId: 'container-1', x: 5, y: 5 }),
      );
    store.getState().updateElement('container-1', { locked: true });

    store.getState().moveElement('child-1', 100, 100);

    const child = store.getState().elements.find(el => el.id === 'child-1');
    expect(child?.x).toBe(5);
    expect(child?.y).toBe(5);
  });

  it('moveElement sposta elemento e discendenti quando nessun antenato è locked', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('container-1', { type: 'CONTAINER' }));
    store.getState().promoteToContainer('container-1');
    store
      .getState()
      .addElement(
        makeElement('child-1', { parentId: 'container-1', x: 5, y: 5 }),
      );

    store.getState().moveElement('container-1', 40, 60);

    const state = store.getState();
    expect(state.elements.find(el => el.id === 'container-1')?.x).toBe(40);
    expect(state.elements.find(el => el.id === 'child-1')?.x).toBe(45);
    expect(state.elements.find(el => el.id === 'child-1')?.y).toBe(65);
  });

  it('un elemento locked accetta patch solo per locked e visible', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('el-1', { x: 10, visible: true, locked: false }));
    store.getState().updateElement('el-1', { locked: true });

    // Un patch che tocca altri campi viene rifiutato per intero mentre è locked
    store.getState().updateElement('el-1', { x: 90 });
    expect(store.getState().elements[0]?.x).toBe(10);

    // locked e visible insieme sono accettati (solo chiavi lock/visibility)
    store.getState().updateElement('el-1', { visible: false, locked: false });

    const el = store.getState().elements[0];
    expect(el?.x).toBe(10);
    expect(el?.visible).toBe(false);
    expect(el?.locked).toBe(false);
  });

  it('updateElement blocca un ciclo: un antenato non può diventare discendente', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('container-1', { type: 'CONTAINER' }));
    store.getState().promoteToContainer('container-1');
    store
      .getState()
      .addElement(
        makeElement('child-1', { parentId: 'container-1', type: 'CONTAINER' }),
      );
    store.getState().promoteToContainer('child-1');

    // container-1 come figlio di child-1 (suo discendente) crea un ciclo
    store.getState().updateElement('container-1', { parentId: 'child-1' });

    expect(
      store.getState().elements.find(el => el.id === 'container-1')?.parentId,
    ).toBeUndefined();
  });

  it('updateElement rispetta il cap di profondità 10 anche nell attach di un sottoalbero', () => {
    const store = useProjectStore;
    let parentId = '';
    for (let i = 1; i <= 10; i++) {
      const id = `c${i}`;
      store
        .getState()
        .addElement(makeElement(id, parentId ? { parentId } : {}));
      store.getState().promoteToContainer(id);
      parentId = id;
    }
    // c10 ha profondità 10

    // Sottoalbero di 2 livelli: attaccarlo sotto c10 porterebbe a profondità 12 → bloccato
    store.getState().addElement(makeElement('sub-root', { type: 'CONTAINER' }));
    store.getState().promoteToContainer('sub-root');
    store
      .getState()
      .addElement(makeElement('sub-child', { parentId: 'sub-root' }));

    store.getState().updateElement('sub-root', { parentId: 'c10' });
    expect(
      store.getState().elements.find(el => el.id === 'sub-root')?.parentId,
    ).toBeUndefined();

    // Sotto c8 (profondità 8): 8 + 1 + 1 = 10 → ammesso
    store.getState().updateElement('sub-root', { parentId: 'c8' });
    expect(
      store.getState().elements.find(el => el.id === 'sub-root')?.parentId,
    ).toBe('c8');
  });

  it('addChildToContainer consente profondità 10 e rifiuta 11, con warning oltre 4', () => {
    const store = useProjectStore;
    let parentId = '';
    for (let i = 1; i <= 10; i++) {
      const id = `c${i}`;
      store
        .getState()
        .addElement(makeElement(id, parentId ? { parentId } : {}));
      store.getState().promoteToContainer(id);
      parentId = id;
    }
    // c1..c10 creano profondità 1..10 (warning da 5 in su, mai blocked fino a 10)
    expect(store.getState().getMaxNestingDepth()).toBe(10);

    // Aggiungere sotto c10 crea profondità 11 → blocked
    const blocked = store
      .getState()
      .addChildToContainer('c10', makeElement('child-11', { type: 'TEXT' }));
    expect(blocked).toBe('blocked');
    expect(store.getState().getMaxNestingDepth()).toBe(10);

    // Aggiungere sotto c9 crea profondità 10 → warning (non blocked)
    const warned = store
      .getState()
      .addChildToContainer('c9', makeElement('child-10', { type: 'TEXT' }));
    expect(warned).toBe('warning');
    expect(store.getState().getMaxNestingDepth()).toBe(10);
  });

  it('getEffectiveVisible eredita la visibilità: genitore nascosto nasconde i discendenti', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('container-1', { type: 'CONTAINER' }));
    store.getState().promoteToContainer('container-1');
    store
      .getState()
      .addElement(makeElement('child-1', { parentId: 'container-1' }));
    store
      .getState()
      .addElement(makeElement('grandchild-1', { parentId: 'child-1' }));

    expect(store.getState().getEffectiveVisible('grandchild-1')).toBe(true);

    store.getState().updateElement('container-1', { visible: false });
    expect(store.getState().getEffectiveVisible('container-1')).toBe(false);
    expect(store.getState().getEffectiveVisible('child-1')).toBe(false);
    expect(store.getState().getEffectiveVisible('grandchild-1')).toBe(false);

    // Mostrare il child non basta: il nonno resta nascosto
    store.getState().updateElement('child-1', { visible: true });
    expect(store.getState().getEffectiveVisible('grandchild-1')).toBe(false);

    store.getState().updateElement('container-1', { visible: true });
    expect(store.getState().getEffectiveVisible('grandchild-1')).toBe(true);
  });

  it('reorderElements preserva i parentId ed è reversibile', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('container-1', { type: 'CONTAINER' }));
    store.getState().promoteToContainer('container-1');
    store
      .getState()
      .addElement(makeElement('child-1', { parentId: 'container-1' }));
    store
      .getState()
      .addElement(makeElement('child-2', { parentId: 'container-1' }));
    store.getState().addElement(makeElement('sibling-1'));

    store.getState().reorderElements(['sibling-1', 'container-1']);

    const state = store.getState();
    expect(state.elements.map(el => el.id)).toEqual([
      'sibling-1',
      'container-1',
      'child-1',
      'child-2',
    ]);
    expect(state.elements.find(el => el.id === 'child-1')?.parentId).toBe(
      'container-1',
    );
    expect(state.elements.find(el => el.id === 'child-2')?.parentId).toBe(
      'container-1',
    );

    store.getState().undo();
    expect(store.getState().elements.map(el => el.id)).toEqual([
      'container-1',
      'child-1',
      'child-2',
      'sibling-1',
    ]);
  });
});

describe('LayersPanel', () => {
  const setDesignTokens = () => {
    const style = document.documentElement.style;
    style.setProperty('--state-error', '#ef4444');
    style.setProperty('--color-accent-600', '#2563eb');
    style.setProperty('--state-disabled', '#94a3b8');
  };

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
        document.body.removeChild(container);
      },
    };
  }

  function rowHead(item: Element): string {
    const labelSpan = item.querySelector('span');
    return labelSpan?.textContent ?? '';
  }

  function itemWithText(container: HTMLElement, label: string) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`^#\\d+ ${escaped}$`);
    return Array.from(container.querySelectorAll('[role="treeitem"]')).find(
      item => pattern.test(rowHead(item)),
    );
  }

  beforeEach(() => {
    setDesignTokens();
    const state = useProjectStore.getState();
    state.setProject({
      elements: [],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: false,
      },
    });
  });

  it('mostra lo stato vuoto senza elementi', () => {
    const { container, unmount } = renderPanel();
    expect(container.querySelector('p')?.textContent).toBe('Nessun elemento');
    expect(container.querySelector('[role="tree"]')).toBeNull();
    unmount();
  });

  it("rende l'albero gerarchico con livelli e etichette del genitore", () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(
        makeElement('container-1', {
          type: 'CONTAINER',
          label: 'Contenitore A',
        }),
      );
      store.promoteToContainer('container-1');
      store.addElement(
        makeElement('child-1', { parentId: 'container-1', label: 'Figlio A' }),
      );
      store.addElement(
        makeElement('child-2', { parentId: 'container-1', label: 'Figlio B' }),
      );
      store.addElement(makeElement('root-1', { label: 'Radice' }));
    });

    const { container, unmount } = renderPanel();
    expect(container.querySelectorAll('[role="treeitem"]')).toHaveLength(4);

    const containerItem = itemWithText(
      container,
      "CONTAINER · 'Contenitore A'",
    );
    expect(containerItem?.getAttribute('aria-level')).toBe('1');

    const childItem = itemWithText(container, "SHAPE · 'Figlio A'");
    expect(childItem?.getAttribute('aria-level')).toBe('2');
    expect(childItem?.textContent).toContain('Contenitore A');

    const rootItem = itemWithText(container, "SHAPE · 'Radice'");
    expect(rootItem?.getAttribute('aria-level')).toBe('1');
    unmount();
  });

  it('il controllo di sgancio rimuove il parentId', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('container-1', { type: 'CONTAINER' }));
      store.promoteToContainer('container-1');
      store.addElement(makeElement('child-1', { parentId: 'container-1' }));
    });

    const { container, unmount } = renderPanel();
    const childItem = itemWithText(container, 'SHAPE · chil')!;
    const select = childItem.querySelector('select')!;
    expect(select.value).toBe('container-1');

    act(() => {
      select.value = '';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(
      useProjectStore.getState().elements.find(el => el.id === 'child-1')
        ?.parentId,
    ).toBeUndefined();
    // Dopo il detach l'elemento torna al livello 1 dell'albero
    expect(
      itemWithText(container, 'SHAPE · chil')?.getAttribute('aria-level'),
    ).toBe('1');
    unmount();
  });

  it('il controllo di collegamento imposta il parentId su un contenitore ammissibile', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('root-1'));
      store.addElement(makeElement('container-1', { type: 'CONTAINER' }));
      store.promoteToContainer('container-1');
    });

    const { container, unmount } = renderPanel();
    const rootItem = itemWithText(container, 'SHAPE · root')!;
    const select = rootItem.querySelector('select')!;
    expect(select.value).toBe('');

    act(() => {
      select.value = 'container-1';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(
      useProjectStore.getState().elements.find(el => el.id === 'root-1')
        ?.parentId,
    ).toBe('container-1');
    unmount();
  });

  it('le opzioni di collegamento non includono l elemento né i suoi discendenti', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('container-1', { type: 'CONTAINER' }));
      store.promoteToContainer('container-1');
      store.addElement(
        makeElement('child-1', { parentId: 'container-1', type: 'CONTAINER' }),
      );
      store.promoteToContainer('child-1');
      store.addElement(makeElement('grandchild-1', { parentId: 'child-1' }));
      // Contenitore locked: non deve essere proponibile come nuovo genitore
      store.addElement(
        makeElement('locked-1', { type: 'CONTAINER', locked: true }),
      );
      store.promoteToContainer('locked-1');
    });

    const { container, unmount } = renderPanel();
    const childItem = itemWithText(container, 'CONTAINER · chil')!;
    const select = childItem.querySelector('select')!;
    const values = Array.from(select.querySelectorAll('option')).map(
      option => option.value,
    );

    expect(values).not.toContain('child-1'); // se stesso
    expect(values).not.toContain('grandchild-1'); // discendente → ciclo
    expect(values).not.toContain('locked-1'); // container locked
    expect(values).toContain('container-1'); // genitore già valido
    unmount();
  });

  it('i controlli visibilità e lock aggiornano lo store', () => {
    const store = useProjectStore.getState();
    act(() => {
      store.addElement(makeElement('el-1'));
    });

    const { container, unmount } = renderPanel();
    const item = itemWithText(container, 'SHAPE · el-1')!;

    const hideButton = item.querySelector<HTMLElement>(
      '[aria-label="Nascondi elemento"]',
    )!;
    act(() => {
      hideButton.click();
    });
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'el-1')?.visible,
    ).toBe(false);

    const showButton = item.querySelector<HTMLElement>(
      '[aria-label="Mostra elemento"]',
    )!;
    act(() => {
      showButton.click();
    });
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'el-1')?.visible,
    ).toBe(true);

    const lockButton = item.querySelector<HTMLElement>(
      '[aria-label="Blocca elemento"]',
    )!;
    act(() => {
      lockButton.click();
    });
    expect(
      useProjectStore.getState().elements.find(el => el.id === 'el-1')?.locked,
    ).toBe(true);
    unmount();
  });
});
