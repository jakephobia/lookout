import { describe, expect, it, beforeEach } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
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

describe('canvas clipboard — copy / cut / paste', () => {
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

  it('copy non modifica gli elementi né la history', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1'));
    store.getState().selectElement('el-1');

    const before = store.getState().elements.map(el => el.id);
    const historyBefore = store.getState().history.undoStack.length;
    store.getState().copyElements();

    expect(store.getState().elements.map(el => el.id)).toEqual(before);
    // copy non aggiunge comandi di undo
    expect(store.getState().history.undoStack).toHaveLength(historyBefore);
    expect(store.getState().clipboard!.elements).toHaveLength(1);
    expect(store.getState().clipboard!.elements[0]!.id).not.toBe('el-1');
  });

  it('copy/incolla un singolo elemento: nuovo ID, stesse proprietà, zIndex coerente', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('el-1', { x: 10, y: 20, fill: '#ff0000' }));
    store.getState().selectElement('el-1');

    store.getState().copyElements();
    const clipboard = store.getState().clipboard!;
    expect(clipboard.elements).toHaveLength(1);
    expect(clipboard.elements[0]!.id).not.toBe('el-1');

    store.getState().pasteElements();
    const state = store.getState();
    expect(state.elements).toHaveLength(2);

    const pasted = state.elements.find(el => el.id !== 'el-1')!;
    // l'incolla genera un ID nuovo, diverso dall'originale e dal clone nel buffer
    expect(pasted.id).not.toBe('el-1');
    expect(pasted.id).not.toBe(clipboard.elements[0]!.id);
    expect(pasted.fill).toBe('#ff0000');
    expect(pasted.x).toBe(10 + 20);
    expect(pasted.y).toBe(20 + 20);
    // zIndex coerente: incollato in coda
    expect(pasted.zIndex).toBe(1);
    expect(state.elements.map(el => el.zIndex)).toEqual([0, 1]);
    // selezione aggiornata all'incollato
    expect(state.selectedIds).toEqual([pasted.id]);
  });

  it("cut rimuove l'elemento e incolla altrove", () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1', { x: 10, y: 10 }));
    store.getState().selectElement('el-1');

    store.getState().cutElements();
    expect(store.getState().elements).toHaveLength(0);
    expect(store.getState().clipboard!.elements).toHaveLength(1);
    expect(store.getState().selectedIds).toEqual([]);

    store.getState().pasteElements();
    const state = store.getState();
    expect(state.elements).toHaveLength(1);
    expect(state.elements[0]!.id).not.toBe('el-1');
    expect(state.elements[0]!.x).toBe(10 + 20);
    expect(state.elements[0]!.y).toBe(10 + 20);
    expect(state.selectedIds).toEqual([state.elements[0]!.id]);
  });

  it('paste con buffer vuoto è un no-op', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1'));
    // nessun copy: clipboard è null
    store.getState().pasteElements();
    expect(store.getState().elements).toHaveLength(1);
    expect(store.getState().elements[0]!.id).toBe('el-1');
  });

  it('paste di elementi nidificati riscrive i parentId e non crea orfani', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(
        makeElement('container-1', { type: 'CONTAINER', x: 0, y: 0 }),
      );
    store
      .getState()
      .addElement(
        makeElement('child-1', { parentId: 'container-1', x: 10, y: 10 }),
      );
    store
      .getState()
      .addElement(
        makeElement('child-2', { parentId: 'container-1', x: 20, y: 20 }),
      );
    store.getState().selectMulti(['container-1', 'child-1', 'child-2']);

    store.getState().copyElements();
    const clipboard = store.getState().clipboard!;
    expect(clipboard.elements).toHaveLength(3);
    // i cloni del buffer hanno ID nuovi e gerarchia interna riscritta
    const clipboardContainer = clipboard.elements.find(
      el => el.type === 'CONTAINER',
    )!;
    expect(clipboardContainer.id).not.toBe('container-1');
    expect(clipboard.elements.every(el => el.id !== 'container-1')).toBe(true);
    expect(
      clipboard.elements.filter(el => el.parentId === clipboardContainer.id),
    ).toHaveLength(2);

    store.getState().pasteElements();
    const state = store.getState();
    expect(state.elements).toHaveLength(6);

    const pastedContainer = state.elements.find(
      el => el.type === 'CONTAINER' && el.id !== 'container-1',
    )!;
    const pastedChildren = state.elements.filter(
      el => el.parentId === pastedContainer.id,
    );
    expect(pastedChildren).toHaveLength(2);

    // nessun orfano: ogni parentId punta a un elemento esistente
    const allIds = new Set(state.elements.map(el => el.id));
    for (const el of state.elements) {
      if (el.parentId) {
        expect(allIds.has(el.parentId)).toBe(true);
      }
    }
    // i legami puntano al nuovo container incollato
    expect(pastedChildren.every(el => el.parentId === pastedContainer.id)).toBe(
      true,
    );
    // offset applicato a tutti
    expect(pastedContainer.x).toBe(20);
    expect(pastedContainer.y).toBe(20);
    expect(pastedChildren.every(el => el.x >= 30)).toBe(true);
    expect(pastedChildren.every(el => el.y >= 30)).toBe(true);
  });

  it('paste mantiene ordine e zIndex degli incollati', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a', { x: 0 }));
    store.getState().addElement(makeElement('b', { x: 100 }));
    store.getState().addElement(makeElement('c', { x: 200 }));
    store.getState().selectMulti(['a', 'b', 'c']);

    store.getState().copyElements();
    store.getState().pasteElements();

    const state = store.getState();
    const ids = state.elements.map(el => el.id);
    expect(ids.slice(0, 3)).toEqual(['a', 'b', 'c']);
    // ordine relativo degli incollati preservato (offset +20 su x)
    expect(state.elements.slice(3).map(el => el.x)).toEqual([20, 120, 220]);
    // zIndex sequenziale
    expect(state.elements.map(el => el.zIndex)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('cut non rimuove gli elementi bloccati', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1', { locked: true }));
    store.getState().selectElement('el-1');

    store.getState().cutElements();
    expect(store.getState().elements).toHaveLength(1);
    expect(store.getState().clipboard).toBeNull();
  });

  it('setZoom e setPreview modificano lo stato in modo osservabile', () => {
    const store = useProjectStore;
    store.getState().setZoom(1.5);
    expect(store.getState().view.zoom).toBe(1.5);

    store.getState().setPreview(true);
    expect(store.getState().view.preview).toBe(true);

    store.getState().setPreview(false);
    expect(store.getState().view.preview).toBe(false);

    store.getState().setZoom(0.5);
    expect(store.getState().view.zoom).toBe(0.5);
  });

  it('moveElement sposta il container e i discendenti; undo/redo coerente senza orfani', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(
        makeElement('container-1', { type: 'CONTAINER', x: 0, y: 0 }),
      );
    store
      .getState()
      .addElement(
        makeElement('child-1', { parentId: 'container-1', x: 10, y: 10 }),
      );

    store.getState().moveElement('container-1', 40, 60);
    const state = store.getState();
    expect(state.elements.find(el => el.id === 'container-1')!.x).toBe(40);
    expect(state.elements.find(el => el.id === 'container-1')!.y).toBe(60);
    expect(state.elements.find(el => el.id === 'child-1')!.x).toBe(50);
    expect(state.elements.find(el => el.id === 'child-1')!.y).toBe(70);

    store.getState().undo();
    const afterUndo = store.getState();
    expect(afterUndo.elements.find(el => el.id === 'container-1')!.x).toBe(0);
    expect(afterUndo.elements.find(el => el.id === 'child-1')!.x).toBe(10);
    const allIds = new Set(afterUndo.elements.map(el => el.id));
    for (const el of afterUndo.elements) {
      if (el.parentId) {
        expect(allIds.has(el.parentId)).toBe(true);
      }
    }

    store.getState().redo();
    const afterRedo = store.getState();
    expect(afterRedo.elements.find(el => el.id === 'container-1')!.x).toBe(40);
    expect(afterRedo.elements.find(el => el.id === 'child-1')!.x).toBe(50);
  });
});
