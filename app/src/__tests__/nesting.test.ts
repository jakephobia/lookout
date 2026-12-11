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

describe('Container nesting', () => {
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

  it('promoteToContainer converts SHAPE to CONTAINER', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('container-1'));
    store.getState().promoteToContainer('container-1');

    const el = store.getState().elements.find(e => e.id === 'container-1');
    expect(el?.type).toBe('CONTAINER');
  });

  it('addChildToContainer returns added for depth 1', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('container-1'));
    store.getState().promoteToContainer('container-1');

    const child = makeElement('child-1', { type: 'TEXT' });
    const result = store.getState().addChildToContainer('container-1', child);
    expect(result).toBe('added');
  });

  it('addChildToContainer returns warning beyond 4 levels', () => {
    const store = useProjectStore;
    // Create a chain of 5 nested containers
    store.getState().addElement(makeElement('c1'));
    store.getState().promoteToContainer('c1');

    store.getState().addElement(makeElement('c2', { parentId: 'c1' }));
    store.getState().promoteToContainer('c2');

    store.getState().addElement(makeElement('c3', { parentId: 'c2' }));
    store.getState().promoteToContainer('c3');

    store.getState().addElement(makeElement('c4', { parentId: 'c3' }));
    store.getState().promoteToContainer('c4');

    // Depth of c4 is 4, so adding to c4 creates depth 5 = warning
    const child = makeElement('child-at-5', { type: 'TEXT' });
    const result = store.getState().addChildToContainer('c4', child);
    expect(result).toBe('warning');
  });

  it('addChildToContainer returns blocked beyond 10 levels', () => {
    const store = useProjectStore;
    // Create containers up to depth 10
    let parentId = '';
    for (let i = 1; i <= 10; i++) {
      const id = `c${i}`;
      store
        .getState()
        .addElement(makeElement(id, parentId ? { parentId } : {}));
      store.getState().promoteToContainer(id);
      parentId = id;
    }

    // Adding to c10 creates depth 11 = blocked
    const child = makeElement('child-at-11', { type: 'TEXT' });
    const result = store.getState().addChildToContainer(parentId, child);
    expect(result).toBe('blocked');
  });

  it('getElementDepth returns correct depth', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('c1'));
    store.getState().promoteToContainer('c1');
    store.getState().addElement(makeElement('c2', { parentId: 'c1' }));
    store.getState().promoteToContainer('c2');

    expect(store.getState().getElementDepth('c1')).toBe(1);
    expect(store.getState().getElementDepth('c2')).toBe(2);
  });

  it('getMaxNestingDepth returns maximum depth', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('c1'));
    store.getState().promoteToContainer('c1');
    store.getState().addElement(makeElement('c2', { parentId: 'c1' }));
    store.getState().promoteToContainer('c2');

    expect(store.getState().getMaxNestingDepth()).toBe(2);
  });

  it('blocks adding a container to itself or to a descendant', () => {
    const store = useProjectStore;
    store.getState().addElement(makeElement('container-1'));
    store.getState().promoteToContainer('container-1');
    const self = makeElement('container-1');

    expect(store.getState().addChildToContainer('container-1', self)).toBe(
      'blocked',
    );

    const child = makeElement('child-1', { parentId: 'container-1' });
    store.getState().addElement(child);
    store.getState().promoteToContainer('child-1');
    expect(
      store
        .getState()
        .addChildToContainer('child-1', makeElement('container-1')),
    ).toBe('blocked');
  });
});
