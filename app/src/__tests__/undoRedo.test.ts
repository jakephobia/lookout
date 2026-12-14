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

describe('undo/redo — profondità 100 operazioni', () => {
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

  it('supporta almeno 100 operazioni nello stack di undo', () => {
    const store = useProjectStore;

    // 100 addElement
    for (let i = 0; i < 100; i++) {
      store.getState().addElement(makeElement(`el-${i}`, { x: i * 10 }));
    }

    expect(store.getState().history.undoStack).toHaveLength(100);
    expect(store.getState().elements).toHaveLength(100);
    expect(store.getState().dirty).toBe(true);

    // Undo di tutte le 100 operazioni
    for (let i = 0; i < 100; i++) {
      store.getState().undo();
    }
    expect(store.getState().elements).toHaveLength(0);
    expect(store.getState().history.redoStack).toHaveLength(100);

    // Redo di tutte le 100 operazioni
    for (let i = 0; i < 100; i++) {
      store.getState().redo();
    }
    expect(store.getState().elements).toHaveLength(100);
    expect(store.getState().history.undoStack).toHaveLength(100);
  });

  it('il 101° addElement espelle il comando più vecchio (stack min 100)', () => {
    const store = useProjectStore;

    for (let i = 0; i < 100; i++) {
      store.getState().addElement(makeElement(`el-${i}`));
    }
    expect(store.getState().history.undoStack).toHaveLength(100);

    // L'101° operazione elimina la più vecchia
    store.getState().addElement(makeElement('el-100', { x: 1000 }));
    expect(store.getState().history.undoStack).toHaveLength(100);

    // Il primo comando (el-0) non è più nello stack: non può essere annullato
    for (let i = 0; i < 100; i++) {
      store.getState().undo();
    }
    // el-0 resta perché il suo comando è stato espulso
    expect(store.getState().elements).toHaveLength(1);
    expect(store.getState().elements[0]!.id).toBe('el-0');
  });

  it('undo oltre lo stack vuoto è un no-op', () => {
    const store = useProjectStore;
    store.getState().undo();
    store.getState().redo();
    expect(store.getState().elements).toHaveLength(0);
    expect(store.getState().history.undoStack).toHaveLength(0);
    expect(store.getState().history.redoStack).toHaveLength(0);
  });

  it('pasteStyle su più elementi produce un solo comando di undo', () => {
    const store = useProjectStore;
    store.getState().setProject({
      elements: [
        makeElement('source', {
          fontFamily: 'Georgia',
          fontSize: 26,
          fill: '#ff0000',
        }),
        makeElement('target-a'),
        makeElement('target-b'),
      ],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: false,
      },
    });

    store.getState().selectElement('source');
    store.getState().copyStyle();
    store.getState().selectMulti(['target-a', 'target-b']);
    store.getState().pasteStyle();

    expect(store.getState().history.undoStack).toHaveLength(1);
    expect(
      store.getState().elements.find(element => element.id === 'target-a')
        ?.fontFamily,
    ).toBe('Georgia');
    expect(
      store.getState().elements.find(element => element.id === 'target-b')
        ?.fontFamily,
    ).toBe('Georgia');

    store.getState().undo();
    expect(
      store.getState().elements.find(element => element.id === 'target-a')
        ?.fontFamily,
    ).toBe('Arial');
    expect(
      store.getState().elements.find(element => element.id === 'target-b')
        ?.fontFamily,
    ).toBe('Arial');

    store.getState().redo();
    expect(
      store.getState().elements.find(element => element.id === 'target-a')
        ?.fontFamily,
    ).toBe('Georgia');
    expect(
      store.getState().elements.find(element => element.id === 'target-b')
        ?.fontFamily,
    ).toBe('Georgia');
  });

  it('mixed add/update/delete mantiene consistenza dopo 100 operazioni', () => {
    const store = useProjectStore;

    // 50 add + 30 update + 20 delete = 100 operazioni
    for (let i = 0; i < 50; i++) {
      store.getState().addElement(makeElement(`el-${i}`));
    }
    for (let i = 0; i < 30; i++) {
      // Valore diverso dall'iniziale: un update no-op non deve creare history.
      store.getState().updateElement(`el-${i}`, { x: (i + 1) * 5 });
    }
    for (let i = 30; i < 50; i++) {
      store.getState().deleteElement(`el-${i}`);
    }

    expect(store.getState().history.undoStack).toHaveLength(100);
    expect(store.getState().elements).toHaveLength(30);

    // Undo tutto
    for (let i = 0; i < 100; i++) {
      store.getState().undo();
    }
    expect(store.getState().elements).toHaveLength(0);

    // Redo tutto
    for (let i = 0; i < 100; i++) {
      store.getState().redo();
    }
    expect(store.getState().elements).toHaveLength(30);
  });
});
