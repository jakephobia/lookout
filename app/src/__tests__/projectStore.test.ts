import { describe, expect, it, beforeEach } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import { MAX_ELEMENTS } from '../utils/limits';
import type {
  CanvasElement,
  ElementType,
  LanguageBarConfig,
  PageSettings,
} from '../store/types';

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
    strokeWidth: 0,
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

describe('useProjectStore', () => {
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

  it('addElement adds an element and marks dirty', () => {
    const store = useProjectStore;
    const el = makeElement('el-1');
    store.getState().addElement(el);

    const state = store.getState();
    expect(state.elements).toHaveLength(1);
    expect(state.elements[0]!.id).toBe('el-1');
    expect(state.dirty).toBe(true);
  });

  it('updateElement modifies an element and pushes history', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1', { x: 10 }));
    store.getState().updateElement('el-1', { x: 90 });

    const state = store.getState();
    expect(state.elements[0]!.x).toBe(90);
    expect(state.dirty).toBe(true);

    store.getState().undo();
    expect(store.getState().elements[0]!.x).toBe(10);

    store.getState().redo();
    expect(store.getState().elements[0]!.x).toBe(90);
  });

  it('deleteElement removes an element and deselects it', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1'));
    store.getState().selectElement('el-1');
    store.getState().deleteElement('el-1');

    const state = store.getState();
    expect(state.elements).toHaveLength(0);
    expect(state.selectedIds).toEqual([]);
  });

  it('duplicateElement creates a copy offset from the original', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1', { x: 10, y: 10 }));
    store.getState().duplicateElement('el-1');

    const state = store.getState();
    expect(state.elements).toHaveLength(2);
    const copy = state.elements.find(el => el.id !== 'el-1');
    expect(copy).toBeDefined();
    expect(copy?.x).toBe(30);
    expect(copy?.y).toBe(30);
  });

  it('duplicates nested elements as roots and clamps invalid numeric patches', () => {
    const store = useProjectStore;
    store
      .getState()
      .addElement(makeElement('container-1', { type: 'CONTAINER' }));
    store
      .getState()
      .addElement(makeElement('nested-1', { parentId: 'container-1' }));
    store.getState().duplicateElement('nested-1');

    const copy = store
      .getState()
      .elements.find(
        element => element.id !== 'nested-1' && element.id !== 'container-1',
      );
    expect(copy?.parentId).toBeUndefined();

    store.getState().updateElement('nested-1', {
      width: -10,
      opacity: 3,
      x: Number.NaN,
    });
    const nested = store
      .getState()
      .elements.find(element => element.id === 'nested-1');
    expect(nested?.width).toBe(1);
    expect(nested?.opacity).toBe(1);
  });

  it('selectElement and clearSelection manage selectedIds', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1'));
    store.getState().addElement(makeElement('el-2'));

    store.getState().selectElement('el-1');
    expect(store.getState().selectedIds).toEqual(['el-1']);

    store.getState().selectElement('el-2', { multi: true });
    expect(store.getState().selectedIds).toEqual(['el-1', 'el-2']);

    store.getState().clearSelection();
    expect(store.getState().selectedIds).toEqual([]);
  });

  it('getSelectedElements returns only selected elements', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1'));
    store.getState().addElement(makeElement('el-2'));
    store.getState().selectMulti(['el-1']);

    expect(store.getState().getSelectedElements()).toHaveLength(1);
    expect(store.getState().getSelectedElement()?.id).toBe('el-1');
  });

  it('getSelectedElement returns null when not exactly one selected', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1'));
    store.getState().addElement(makeElement('el-2'));
    store.getState().selectMulti(['el-1', 'el-2']);

    expect(store.getState().getSelectedElement()).toBeNull();

    store.getState().clearSelection();
    expect(store.getState().getSelectedElement()).toBeNull();
  });

  it('moveElementUp / moveElementDown change z-index order', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));
    store.getState().addElement(makeElement('c'));

    store.getState().moveElementUp('a');
    expect(store.getState().elements.map(el => el.id)).toEqual(['b', 'a', 'c']);

    store.getState().moveElementDown('c');
    expect(store.getState().elements.map(el => el.id)).toEqual(['b', 'c', 'a']);
  });

  it('moveToTop / moveToBottom change z-index order', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));
    store.getState().addElement(makeElement('c'));

    store.getState().moveToTop('a');
    expect(store.getState().elements.map(el => el.id)).toEqual(['b', 'c', 'a']);

    store.getState().moveToBottom('c');
    expect(store.getState().elements.map(el => el.id)).toEqual(['c', 'b', 'a']);
  });

  it('reorderElements applies a custom order', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));
    store.getState().addElement(makeElement('c'));

    store.getState().reorderElements(['c', 'a', 'b']);
    expect(store.getState().elements.map(el => el.id)).toEqual(['c', 'a', 'b']);
  });

  it('lock and visibility are stored via updateElement', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1'));

    store.getState().updateElement('el-1', { locked: true });
    expect(store.getState().elements[0]!.locked).toBe(true);

    store.getState().updateElement('el-1', { visible: false });
    expect(store.getState().elements[0]!.visible).toBe(false);
  });

  it('undo/redo respects a depth of 100 operations', () => {
    const store = useProjectStore;
    for (let i = 0; i < 100; i++) {
      store.getState().addElement(makeElement(`el-${i}`));
    }
    expect(store.getState().history.undoStack).toHaveLength(100);
    expect(store.getState().elements).toHaveLength(100);

    for (let i = 0; i < 100; i++) {
      store.getState().undo();
    }
    expect(store.getState().elements).toHaveLength(0);
    expect(store.getState().history.redoStack).toHaveLength(100);

    for (let i = 0; i < 100; i++) {
      store.getState().redo();
    }
    expect(store.getState().elements).toHaveLength(100);
  });

  it('undo beyond the stack is a no-op', () => {
    const store = useProjectStore;
    store.getState().undo();
    store.getState().redo();
    expect(store.getState().elements).toHaveLength(0);
  });

  it('updateElement zIndex changes render order and undo restores it', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));
    store.getState().addElement(makeElement('c'));

    store.getState().updateElement('a', { zIndex: 5 });

    expect(store.getState().elements.map(el => el.id)).toEqual(['b', 'c', 'a']);
    expect(store.getState().elements.map(el => el.zIndex)).toEqual([0, 1, 2]);

    store.getState().undo();
    expect(store.getState().elements.map(el => el.id)).toEqual(['a', 'b', 'c']);
  });

  it('applies the other fields of a mixed patch when the order is unchanged', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));

    store.getState().updateElement('b', { x: 9, y: 8, zIndex: 99 });

    const b = store.getState().elements.find(el => el.id === 'b');
    expect(b?.x).toBe(9);
    expect(b?.y).toBe(8);
    expect(store.getState().elements.map(el => el.id)).toEqual(['a', 'b']);
    expect(store.getState().elements.map(el => el.zIndex)).toEqual([0, 1]);
  });

  it('treats zIndex as the target position and clamps out-of-range values', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));
    store.getState().addElement(makeElement('c'));

    store.getState().updateElement('c', { zIndex: 0 });
    expect(store.getState().elements.map(el => el.id)).toEqual(['c', 'a', 'b']);

    store.getState().updateElement('c', { zIndex: 1 });
    expect(store.getState().elements.map(el => el.id)).toEqual(['a', 'c', 'b']);

    store.getState().updateElement('c', { zIndex: 99 });
    expect(store.getState().elements.map(el => el.id)).toEqual(['a', 'b', 'c']);

    store.getState().updateElement('c', { zIndex: -5 });
    expect(store.getState().elements.map(el => el.id)).toEqual(['c', 'a', 'b']);
  });

  it('normalizes zIndex after delete and add', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));
    store.getState().addElement(makeElement('c'));

    store.getState().deleteElement('b');
    store.getState().addElement(makeElement('d'));

    expect(store.getState().elements.map(el => el.id)).toEqual(['a', 'c', 'd']);
    expect(store.getState().elements.map(el => el.zIndex)).toEqual([0, 1, 2]);
  });

  it('normalizes zIndex when duplicating an element', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));

    store.getState().duplicateElement('a');

    expect(store.getState().elements).toHaveLength(3);
    expect(store.getState().elements.map(el => el.zIndex)).toEqual([0, 1, 2]);
  });

  it('normalizes zIndex when loading a project', () => {
    const store = useProjectStore;
    store.getState().setProject({
      elements: [
        makeElement('a', { zIndex: 5 }),
        makeElement('b', { zIndex: 5 }),
      ],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: false,
      },
    });

    expect(store.getState().elements.map(el => el.zIndex)).toEqual([0, 1]);
  });

  it('moveElement moves container descendants and undo restores them', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('container-1'));
    store.getState().promoteToContainer('container-1');
    store
      .getState()
      .addElement(makeElement('child-1', { parentId: 'container-1' }));

    store.getState().moveElement('container-1', 40, 60);

    const container = store
      .getState()
      .elements.find(el => el.id === 'container-1');
    const child = store.getState().elements.find(el => el.id === 'child-1');
    expect(container?.x).toBe(40);
    expect(container?.y).toBe(60);
    expect(child?.x).toBe(40);
    expect(child?.y).toBe(60);

    store.getState().undo();
    expect(
      store.getState().elements.find(el => el.id === 'container-1')?.x,
    ).toBe(0);
    expect(store.getState().elements.find(el => el.id === 'child-1')?.x).toBe(
      0,
    );
  });

  it('deleteElement detaches children and undo restores the parent link', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('container-1'));
    store.getState().promoteToContainer('container-1');
    store
      .getState()
      .addElement(makeElement('child-1', { parentId: 'container-1' }));

    store.getState().deleteElement('container-1');

    expect(
      store.getState().elements.find(el => el.id === 'container-1'),
    ).toBeUndefined();
    expect(
      store.getState().elements.find(el => el.id === 'child-1')?.parentId,
    ).toBeUndefined();

    store.getState().undo();
    expect(
      store.getState().elements.find(el => el.id === 'container-1'),
    ).toBeDefined();
    expect(
      store.getState().elements.find(el => el.id === 'child-1')?.parentId,
    ).toBe('container-1');
  });

  it('undo of delete restores the original stacking position', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));
    store.getState().addElement(makeElement('c'));

    store.getState().deleteElement('b');
    store.getState().undo();

    expect(store.getState().elements.map(el => el.id)).toEqual(['a', 'b', 'c']);
    expect(store.getState().elements.map(el => el.zIndex)).toEqual([0, 1, 2]);
  });

  it('removeChildFromContainer detaches the child and undo restores it', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('container-1'));
    store.getState().promoteToContainer('container-1');
    store.getState().addChildToContainer('container-1', makeElement('child-1'));

    store.getState().removeChildFromContainer('child-1');
    expect(
      store.getState().elements.find(el => el.id === 'child-1')?.parentId,
    ).toBeUndefined();

    store.getState().undo();
    expect(
      store.getState().elements.find(el => el.id === 'child-1')?.parentId,
    ).toBe('container-1');
  });

  it('does not push history for a no-op update', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1', { x: 0 }));
    const historyLength = store.getState().history.undoStack.length;

    store.getState().updateElement('el-1', { x: 0 });

    expect(store.getState().history.undoStack).toHaveLength(historyLength);
  });

  it('coalesces rapid updates of the same properties into one undo step', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1', { x: 0 }));

    store.getState().updateElement('el-1', { x: 10 });
    store.getState().updateElement('el-1', { x: 20 });
    store.getState().updateElement('el-1', { x: 30 });

    expect(store.getState().elements[0]!.x).toBe(30);
    expect(store.getState().history.undoStack).toHaveLength(2);
    store.getState().undo();
    expect(store.getState().elements[0]!.x).toBe(0);
  });

  it('ignores id changes and self/cyclic parent assignments', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('container-1'));
    store.getState().promoteToContainer('container-1');

    store.getState().updateElement('container-1', {
      id: 'hacked',
      parentId: 'container-1',
    });

    const container = store
      .getState()
      .elements.find(el => el.id === 'container-1');
    expect(container?.id).toBe('container-1');
    expect(container?.parentId).toBeUndefined();
  });

  it('allows negative letter-spacing but clamps border width', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('el-1'));

    store.getState().updateElement('el-1', {
      letterSpacing: -2,
      strokeWidth: 80,
    });

    const element = store.getState().elements[0];
    expect(element?.letterSpacing).toBe(-2);
    expect(element?.strokeWidth).toBe(20);
  });

  it('locked elements cannot be edited, deleted, moved or brought to top', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a', { x: 10 }));
    store.getState().updateElement('a', { locked: true });

    store.getState().updateElement('a', { x: 90 });
    expect(store.getState().elements[0]!.x).toBe(10);

    store.getState().moveElement('a', 50, 60);
    expect(store.getState().elements[0]!.x).toBe(10);

    store.getState().deleteElement('a');
    expect(store.getState().elements).toHaveLength(1);

    store.getState().moveToTop('a');
    expect(store.getState().elements[0]!.zIndex).toBe(0);

    store.getState().updateElement('a', { locked: false });
    store.getState().updateElement('a', { x: 90 });
    expect(store.getState().elements[0]!.x).toBe(90);
  });

  it('collapses a rapid toggle back to the original value into no command', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    const historyLength = store.getState().history.undoStack.length;

    store.getState().updateElement('a', { visible: false });
    store.getState().updateElement('a', { visible: true });

    expect(store.getState().elements[0]!.visible).toBe(true);
    expect(store.getState().history.undoStack).toHaveLength(historyLength);
  });

  it('prunes selectedIds after undoing an add', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().selectElement('a');

    store.getState().undo();

    expect(store.getState().elements).toHaveLength(0);
    expect(store.getState().selectedIds).toEqual([]);
  });

  it('updateElements applies a batch with a single undo command', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a', { x: 0 }));
    store.getState().addElement(makeElement('b', { x: 0 }));

    store.getState().updateElements([
      { id: 'a', patch: { x: 30 } },
      { id: 'b', patch: { x: 40 } },
    ]);
    expect(store.getState().elements.map(el => el.x)).toEqual([30, 40]);

    store.getState().undo();
    expect(store.getState().elements.map(el => el.x)).toEqual([0, 0]);
  });

  it('copyStyle copia solo tipografia, colori e bordi e pasteStyle li applica a più elementi', () => {
    const store = useProjectStore;
    const source = makeElement('source', {
      x: 10,
      y: 20,
      width: 300,
      height: 120,
      rotation: 15,
      scaleX: 2,
      scaleY: 2,
      visible: false,
      fontFamily: 'Georgia',
      fontSize: 24,
      fontWeight: '700',
      textAlign: 'center',
      lineHeight: 1.4,
      letterSpacing: -1,
      color: '#112233',
      fill: '#ff0000',
      stroke: '#00ff00',
      strokeWidth: 4,
      borderStyle: 'dashed',
      cornerRadius: 12,
      opacity: 0.4,
      text: 'Sorgente',
      content: 'contenuto',
      label: 'etichetta',
    });
    const targetA = makeElement('target-a', {
      x: 50,
      y: 60,
      width: 180,
      height: 70,
      text: 'Target A',
      content: 'contenuto A',
    });
    const targetB = makeElement('target-b', {
      type: 'TEXT',
      x: 90,
      y: 140,
      width: 220,
      height: 40,
      text: 'Target B',
      opacity: 0.8,
    });
    store.getState().setProject({
      elements: [source, targetA, targetB],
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
    expect(store.getState().copiedStyle).toEqual({
      fontFamily: 'Georgia',
      fontSize: 24,
      fontWeight: '700',
      textAlign: 'center',
      lineHeight: 1.4,
      letterSpacing: -1,
      color: '#112233',
      fill: '#ff0000',
      stroke: '#00ff00',
      strokeWidth: 4,
      borderStyle: 'dashed',
      cornerRadius: 12,
    });

    store.getState().selectMulti(['target-a', 'target-b']);
    store.getState().pasteStyle();

    const storedA = store
      .getState()
      .elements.find(element => element.id === 'target-a');
    const storedB = store
      .getState()
      .elements.find(element => element.id === 'target-b');
    expect(storedA).toMatchObject({
      x: 50,
      y: 60,
      width: 180,
      height: 70,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      zIndex: 1,
      text: 'Target A',
      content: 'contenuto A',
      locked: false,
      visible: true,
      opacity: 1,
      fontFamily: 'Georgia',
      fontSize: 24,
      fontWeight: '700',
      textAlign: 'center',
      lineHeight: 1.4,
      letterSpacing: -1,
      color: '#112233',
      fill: '#ff0000',
      stroke: '#00ff00',
      strokeWidth: 4,
      borderStyle: 'dashed',
      cornerRadius: 12,
    });
    expect(storedB).toMatchObject({
      x: 90,
      y: 140,
      width: 220,
      height: 40,
      zIndex: 2,
      text: 'Target B',
      opacity: 0.8,
      fontFamily: 'Georgia',
      fontSize: 24,
      fontWeight: '700',
      textAlign: 'center',
      lineHeight: 1.4,
      letterSpacing: -1,
      color: '#112233',
      fill: '#ff0000',
      stroke: '#00ff00',
      strokeWidth: 4,
      borderStyle: 'dashed',
      cornerRadius: 12,
    });
  });

  it('copyStyle richiede una sola selezione e pasteStyle salta gli elementi bloccati', () => {
    const store = useProjectStore;
    store.getState().setProject({
      elements: [
        makeElement('a', { fontFamily: 'Georgia', fontSize: 22 }),
        makeElement('b', { locked: true }),
        makeElement('c'),
      ],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: false,
      },
    });

    store.getState().selectMulti(['a', 'b']);
    store.getState().copyStyle();
    expect(store.getState().copiedStyle).toBeNull();

    store.getState().selectElement('a');
    store.getState().copyStyle();
    expect(store.getState().copiedStyle).toEqual({
      fontFamily: 'Georgia',
      fontSize: 22,
      textAlign: 'left',
      fill: '#ffffff',
      color: '#1e293b',
      stroke: '#cbd5e1',
      strokeWidth: 0,
      cornerRadius: 0,
    });

    store.getState().selectMulti(['b', 'c']);
    store.getState().pasteStyle();
    const storedB = store
      .getState()
      .elements.find(element => element.id === 'b');
    const storedC = store
      .getState()
      .elements.find(element => element.id === 'c');
    expect(storedB?.fontFamily).toBe('Arial');
    expect(storedC?.fontFamily).toBe('Georgia');
    expect(storedC?.fontSize).toBe(22);
  });

  it('copyStyle e pasteStyle trasferiscono backgroundColor quando presente', () => {
    const store = useProjectStore;
    type ElementWithBackground = CanvasElement & { backgroundColor?: string };
    const source: ElementWithBackground = {
      ...makeElement('source'),
      backgroundColor: '#fefefe',
    };
    const target: ElementWithBackground = {
      ...makeElement('target'),
      backgroundColor: '#000000',
    };
    store.getState().setProject({
      elements: [source, target],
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
    expect(store.getState().copiedStyle?.backgroundColor).toBe('#fefefe');

    store.getState().selectElement('target');
    store.getState().pasteStyle();
    const storedTarget = store
      .getState()
      .elements.find(
        element => element.id === 'target',
      ) as ElementWithBackground;
    expect(storedTarget.backgroundColor).toBe('#fefefe');
  });

  it('normalizes zIndex on undo/redo of add and duplicate', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a'));
    store.getState().addElement(makeElement('b'));
    store.getState().addElement(makeElement('c'));

    store.getState().undo(); // rimuove c
    expect(store.getState().elements.map(el => el.zIndex)).toEqual([0, 1]);
    store.getState().redo();
    expect(store.getState().elements.map(el => el.zIndex)).toEqual([0, 1, 2]);

    store.getState().duplicateElement('a');
    expect(store.getState().elements).toHaveLength(4);
    expect(store.getState().elements.map(el => el.zIndex)).toEqual([
      0, 1, 2, 3,
    ]);
    store.getState().undo();
    expect(store.getState().elements.map(el => el.zIndex)).toEqual([0, 1, 2]);
  });

  it('compactVerticalGaps sposta gli elementi sotto i gap e registra undo/redo', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a', { y: 0, height: 100 }));
    store.getState().addElement(makeElement('b', { y: 245, height: 100 }));

    const result = store.getState().compactVerticalGaps();
    expect(result.gapsFixed).toBe(1);
    expect(result.shiftedPx).toBe(129);

    const state = store.getState();
    expect(state.elements.find(e => e.id === 'a')!.y).toBe(0);
    expect(state.elements.find(e => e.id === 'b')!.y).toBe(116);
    expect(state.dirty).toBe(true);

    // Undo ripristina
    store.getState().undo();
    expect(store.getState().elements.find(e => e.id === 'b')!.y).toBe(245);

    // Redo ricompatt
    store.getState().redo();
    expect(store.getState().elements.find(e => e.id === 'b')!.y).toBe(116);
  });

  it('compactVerticalGaps è no-op quando non ci sono gap', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a', { y: 0, height: 100 }));
    store.getState().addElement(makeElement('b', { y: 110, height: 100 }));

    const historyBefore = store.getState().history.undoStack.length;
    const result = store.getState().compactVerticalGaps();

    expect(result.gapsFixed).toBe(0);
    expect(result.shiftedPx).toBe(0);
    expect(store.getState().history.undoStack).toHaveLength(historyBefore);
  });

  it('compactVerticalGaps salta gap con elemento locked sotto', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('a', { y: 0, height: 100 }));
    store
      .getState()
      .addElement(makeElement('locked', { y: 245, height: 100, locked: true }));

    const result = store.getState().compactVerticalGaps();
    expect(result.gapsFixed).toBe(0);
    expect(store.getState().elements.find(e => e.id === 'locked')!.y).toBe(245);
  });

  it('loadProject limita gli elementi a MAX_ELEMENTS', () => {
    const store = useProjectStore;
    const elements: CanvasElement[] = [];
    for (let i = 0; i <= MAX_ELEMENTS + 10; i += 1) {
      elements.push(makeElement(`el-${i}`));
    }
    const project = {
      id: 'p-1',
      name: 'Test',
      version: 1,
      data: {
        elements,
        page: {
          width: 600,
          height: 900,
          backgroundColor: '#ffffff',
          gridSize: 10,
          safeOutlook: false,
        } as PageSettings,
        assets: [],
        presets: [],
      },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    store.getState().loadProject(project);
    expect(store.getState().elements).toHaveLength(MAX_ELEMENTS);
  });

  it('loadProject scarta pagine lingua oltre LANGUAGE_CODES', () => {
    const store = useProjectStore;
    const project = {
      id: 'p-1',
      name: 'Test',
      version: 1,
      data: {
        elements: [],
        page: {
          width: 600,
          height: 900,
          backgroundColor: '#ffffff',
          gridSize: 10,
          safeOutlook: false,
        } as PageSettings,
        assets: [],
        presets: [],
        languagePages: {
          it: {
            elements: [],
            page: {
              width: 600,
              height: 900,
              backgroundColor: '#ffffff',
              gridSize: 10,
              safeOutlook: false,
            } as PageSettings,
          },
          xx: {
            elements: [],
            page: {
              width: 600,
              height: 900,
              backgroundColor: '#ffffff',
              gridSize: 10,
              safeOutlook: false,
            } as PageSettings,
          } as any,
        },
      },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    store.getState().loadProject(project);
    expect(store.getState().languagePages).not.toHaveProperty('xx');
    expect(Object.keys(store.getState().languagePages)).toContain('it');
  });

  it('duplicateElement deep-clona languageBar (no shared reference)', () => {
    const store = useProjectStore;
    const languageBar = {
      style: 'flags-pipes' as const,
      languages: ['it', 'en'],
      activeLanguage: 'it' as const,
      showFlags: true,
      labelMode: 'short' as const,
      activeColor: '#2563eb',
      activeTextColor: '#ffffff',
    } as LanguageBarConfig;
    store.getState().addElement(makeElement('a', { languageBar }));

    store.getState().duplicateElement('a');

    const original = store.getState().elements.find(e => e.id === 'a')!;
    const copy = store.getState().elements.find(e => e.id !== 'a')!;
    expect(copy.languageBar).not.toBe(original.languageBar);
    expect(copy.languageBar).toEqual(original.languageBar);
  });

  it('copy/paste deep-clona languageBar (no shared reference con clipboard)', () => {
    const store = useProjectStore;
    const languageBar = {
      style: 'pills' as const,
      languages: ['it'],
      activeLanguage: 'it' as const,
      showFlags: false,
      labelMode: 'full' as const,
      activeColor: '#2563eb',
      activeTextColor: '#ffffff',
    } as LanguageBarConfig;
    store.getState().addElement(makeElement('a', { languageBar }));
    store.getState().selectElement('a');
    store.getState().copyElements();

    const clipboard = store.getState().clipboard!;
    expect(clipboard.elements[0]!.languageBar).not.toBe(languageBar);
    expect(clipboard.elements[0]!.languageBar).toEqual(languageBar);

    store.getState().pasteElements();
    const pasted = store.getState().elements.find(e => e.id !== 'a');
    expect(pasted?.languageBar).not.toBe(clipboard.elements[0]!.languageBar);
    expect(pasted?.languageBar).toEqual(languageBar);
  });
});
