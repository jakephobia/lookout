import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import {
  ShortcutListener,
  computeNudgeUpdates,
  NUDGE_STEP,
  NUDGE_STEP_SHIFT,
  NUDGE_COALESCE_MS,
} from '../components/ShortcutListener';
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

function mountShortcut(): { unmount: () => void } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(<ShortcutListener />);
  });
  return {
    unmount: () => {
      act(() => root!.unmount());
      container.remove();
    },
  };
}

function pressKey(
  key: string,
  init: Partial<KeyboardEventInit> = {},
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

function xOf(id: string): number | undefined {
  return useProjectStore.getState().elements.find(el => el.id === id)?.x;
}

function yOf(id: string): number | undefined {
  return useProjectStore.getState().elements.find(el => el.id === id)?.y;
}

describe('ShortcutListener — nudge fine con le frecce direzionali', () => {
  let shortcut: ReturnType<typeof mountShortcut> | null = null;
  let store: ReturnType<typeof useProjectStore.getState> | null = null;

  beforeEach(() => {
    act(() => {
      store = useProjectStore.getState();
      store.setProject({ elements: [], page: TEST_PAGE });
      store.clearSelection();
    });
    shortcut = mountShortcut();
  });

  afterEach(() => {
    shortcut?.unmount();
    shortcut = null;
    document
      .querySelectorAll('[role="dialog"], [aria-modal="true"]')
      .forEach(node => node.remove());
  });

  function resetStore(
    elements: CanvasElement[],
    selected: string[] = [],
  ): void {
    act(() => {
      store!.setProject({ elements, page: TEST_PAGE });
      store!.clearSelection();
      for (const id of selected) {
        store!.selectElement(id, { multi: true });
      }
    });
  }

  it('espone le costanti di passo (1px base, 10px con Shift)', () => {
    expect(NUDGE_STEP).toBe(1);
    expect(NUDGE_STEP_SHIFT).toBe(10);
  });

  it('sposta l elemento selezionato di 1 px per freccia (4 direzioni)', () => {
    resetStore([makeElement('el-1', { x: 10, y: 20 })], ['el-1']);

    pressKey('ArrowRight');
    expect(xOf('el-1')).toBe(11);
    expect(yOf('el-1')).toBe(20);

    pressKey('ArrowLeft');
    expect(xOf('el-1')).toBe(10);

    pressKey('ArrowUp');
    expect(yOf('el-1')).toBe(19);

    pressKey('ArrowDown');
    expect(yOf('el-1')).toBe(20);
  });

  it('con Shift premuto il passo è 10 px', () => {
    resetStore([makeElement('el-1', { x: 10, y: 20 })], ['el-1']);

    pressKey('ArrowRight', { shiftKey: true });
    expect(xOf('el-1')).toBe(20);

    pressKey('ArrowUp', { shiftKey: true });
    expect(yOf('el-1')).toBe(10);
  });

  it('chiama preventDefault così la pagina non scrolla', () => {
    resetStore([makeElement('el-1')], ['el-1']);

    const event = pressKey('ArrowDown');
    expect(event.defaultPrevented).toBe(true);
  });

  it('sposta anche i discendenti di un contenitore con la stessa delta', () => {
    resetStore(
      [
        makeElement('box', { type: 'CONTAINER', x: 0, y: 0 }),
        makeElement('child', { parentId: 'box', x: 5, y: 5 }),
      ],
      ['box'],
    );

    pressKey('ArrowRight');
    expect(xOf('box')).toBe(1);
    expect(xOf('child')).toBe(6);
    expect(yOf('child')).toBe(5);
  });

  it('padre e figlio selezionati insieme non raddoppiano lo spostamento', () => {
    resetStore(
      [
        makeElement('box', { type: 'CONTAINER', x: 0, y: 0 }),
        makeElement('child', { parentId: 'box', x: 5, y: 5 }),
      ],
      ['box', 'child'],
    );

    pressKey('ArrowRight', { shiftKey: true });
    expect(xOf('box')).toBe(10);
    expect(xOf('child')).toBe(15); // 5 + 10, non 5 + 20
  });

  it('non sposta elementi locked', () => {
    resetStore(
      [
        makeElement('el-1', { x: 10 }),
        makeElement('locked-1', { locked: true, x: 100 }),
      ],
      ['el-1', 'locked-1'],
    );

    pressKey('ArrowRight');
    expect(xOf('el-1')).toBe(11);
    expect(xOf('locked-1')).toBe(100);
  });

  it('ignora le frecce dentro input, textarea, select e contentEditable', () => {
    resetStore([makeElement('el-1', { x: 10 })], ['el-1']);

    const focusables: HTMLElement[] = [];
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const editable = document.createElement('div');
    editable.contentEditable = 'true';
    for (const el of [input, textarea, select, editable]) {
      document.body.appendChild(el);
      focusables.push(el);
    }

    for (const el of focusables) {
      el.focus();
      const event = pressKey('ArrowRight');
      expect(event.defaultPrevented).toBe(false);
      expect(xOf('el-1')).toBe(10);
    }

    for (const el of focusables) {
      el.remove();
    }
  });

  it('ignora le frecce quando c è un dialog/modale aperto', () => {
    resetStore([makeElement('el-1', { x: 10 })], ['el-1']);

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.appendChild(dialog);

    const event = pressKey('ArrowRight');
    expect(event.defaultPrevented).toBe(false);
    expect(xOf('el-1')).toBe(10);

    dialog.remove();
  });

  it('ignora le frecce su target interattivi (button, a, role button/tab)', () => {
    resetStore([makeElement('el-1', { x: 10 })], ['el-1']);

    const button = document.createElement('button');
    button.type = 'button';
    const link = document.createElement('a');
    link.href = '#';
    link.textContent = 'link';
    const roleButton = document.createElement('div');
    roleButton.setAttribute('role', 'button');
    roleButton.tabIndex = 0;
    const roleTab = document.createElement('div');
    roleTab.setAttribute('role', 'tab');
    roleTab.tabIndex = 0;

    const targets = [button, link, roleButton, roleTab];
    for (const target of targets) {
      document.body.appendChild(target);
      target.focus();
      const event = pressKey('ArrowRight');
      expect(event.defaultPrevented).toBe(false);
      expect(xOf('el-1')).toBe(10);
      target.blur();
      target.remove();
    }

    // Anche con focus sul body, un evento con target interattivo è ignorato.
    document.body.appendChild(button);
    const direct = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      button.dispatchEvent(direct);
    });
    expect(direct.defaultPrevented).toBe(false);
    expect(xOf('el-1')).toBe(10);
    button.remove();
  });

  it('fonde pressioni consecutive di frecce in un unico comando undo', () => {
    resetStore([makeElement('el-1', { x: 10, y: 20 })], ['el-1']);
    const undoBefore = useProjectStore.getState().history.undoStack.length;

    pressKey('ArrowRight');
    pressKey('ArrowRight');
    pressKey('ArrowDown');

    expect(xOf('el-1')).toBe(12);
    expect(yOf('el-1')).toBe(21);
    const undoAfter = useProjectStore.getState().history.undoStack.length;
    expect(undoAfter - undoBefore).toBe(1);

    act(() => {
      useProjectStore.getState().undo();
    });
    expect(xOf('el-1')).toBe(10);
    expect(yOf('el-1')).toBe(20);

    act(() => {
      useProjectStore.getState().redo();
    });
    expect(xOf('el-1')).toBe(12);
    expect(yOf('el-1')).toBe(21);
  });

  it('non fonde il nudge se cambia la selezione o scade la finestra', () => {
    resetStore(
      [
        makeElement('el-1', { x: 0, y: 0 }),
        makeElement('el-2', { x: 5, y: 5 }),
      ],
      ['el-1'],
    );
    pressKey('ArrowRight');
    expect(useProjectStore.getState().history.undoStack).toHaveLength(1);

    act(() => {
      useProjectStore.getState().clearSelection();
      useProjectStore.getState().selectElement('el-2');
    });
    pressKey('ArrowRight');
    expect(xOf('el-1')).toBe(1);
    expect(xOf('el-2')).toBe(6);
    expect(useProjectStore.getState().history.undoStack).toHaveLength(2);

    resetStore([makeElement('el-1', { x: 0, y: 0 })], ['el-1']);
    let now = 10000;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      pressKey('ArrowRight');
      now += NUDGE_COALESCE_MS + 1;
      pressKey('ArrowRight');
      expect(useProjectStore.getState().history.undoStack).toHaveLength(2);
      expect(xOf('el-1')).toBe(2);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('non intercetta le frecce con Ctrl/Alt/Meta premuti', () => {
    resetStore([makeElement('el-1', { x: 10 })], ['el-1']);

    for (const init of [
      { ctrlKey: true },
      { altKey: true },
      { metaKey: true },
    ]) {
      pressKey('ArrowRight', init);
      expect(xOf('el-1')).toBe(10);
    }
  });

  it('nudge reale: container con figlio locked non muove il nipote libero', () => {
    resetStore(
      [
        makeElement('box', { type: 'CONTAINER', x: 0, y: 0 }),
        makeElement('locked-child', {
          parentId: 'box',
          locked: true,
          x: 5,
          y: 5,
        }),
        makeElement('free-grandchild', {
          parentId: 'locked-child',
          x: 8,
          y: 8,
        }),
      ],
      ['box'],
    );

    pressKey('ArrowRight');
    expect(xOf('box')).toBe(1);
    expect(xOf('locked-child')).toBe(5);
    expect(xOf('free-grandchild')).toBe(8);
  });
});

describe('computeNudgeUpdates (pura)', () => {
  beforeEach(() => {
    const store = useProjectStore.getState();
    store.setProject({ elements: [], page: TEST_PAGE });
  });

  it('restituisce patch x/y per i soli elementi selezionati', () => {
    const elements = [
      makeElement('a', { x: 0, y: 0 }),
      makeElement('b', { x: 5, y: 5 }),
    ];
    const updates = computeNudgeUpdates(
      elements,
      ['a'],
      { x: 1, y: 0 },
      NUDGE_STEP,
    );
    expect(updates).toEqual([{ id: 'a', patch: { x: 1, y: 0 } }]);
  });

  it('sposta il sottoalbero del contenitore con la stessa delta', () => {
    const elements = [
      makeElement('box', { type: 'CONTAINER', x: 0, y: 0 }),
      makeElement('child', { parentId: 'box', x: 5, y: 5 }),
      makeElement('grandchild', {
        parentId: 'child',
        type: 'CONTAINER',
        x: 2,
        y: 2,
      }),
      makeElement('deep', { parentId: 'grandchild', x: 1, y: 1 }),
    ];
    const updates = computeNudgeUpdates(
      elements,
      ['box'],
      { x: 0, y: 1 },
      NUDGE_STEP,
    );
    expect(updates.map(u => u.id).sort()).toEqual([
      'box',
      'child',
      'deep',
      'grandchild',
    ]);
    for (const update of updates) {
      expect(update.patch.y).toBe(
        elements.find(el => el.id === update.id)!.y + 1,
      );
      expect(update.patch.x).toBe(elements.find(el => el.id === update.id)!.x);
    }
  });

  it('non duplica il discendente se anche il padre è selezionato', () => {
    const elements = [
      makeElement('box', { type: 'CONTAINER', x: 0, y: 0 }),
      makeElement('child', { parentId: 'box', x: 5, y: 5 }),
    ];
    const updates = computeNudgeUpdates(
      elements,
      ['box', 'child'],
      { x: 1, y: 0 },
      NUDGE_STEP_SHIFT,
    );
    expect(updates.map(u => u.id)).toEqual(['box', 'child']);
    expect(updates.find(u => u.id === 'child')?.patch).toEqual({
      x: 15,
      y: 5,
    });
  });

  it('salta gli elementi locked e non esplora il loro sottoalbero', () => {
    const elements = [
      makeElement('locked', { locked: true, x: 10, y: 10 }),
      makeElement('free', { x: 0, y: 0 }),
    ];
    expect(
      computeNudgeUpdates(elements, ['locked'], { x: 1, y: 0 }, 1),
    ).toEqual([]);
    expect(computeNudgeUpdates(elements, ['free'], { x: 1, y: 0 }, 1)).toEqual([
      { id: 'free', patch: { x: 1, y: 0 } },
    ]);
  });

  it('container→figlio locked→nipote libero: non muove né locked né nipote', () => {
    const elements = [
      makeElement('box', { type: 'CONTAINER', x: 0, y: 0 }),
      makeElement('locked-child', {
        parentId: 'box',
        locked: true,
        x: 5,
        y: 5,
      }),
      makeElement('free-grandchild', {
        parentId: 'locked-child',
        x: 8,
        y: 8,
      }),
    ];
    const updates = computeNudgeUpdates(
      elements,
      ['box'],
      { x: 1, y: 0 },
      NUDGE_STEP,
    );
    expect(updates).toEqual([{ id: 'box', patch: { x: 1, y: 0 } }]);
  });

  it('ignora selezione vuota e id inesistenti', () => {
    const elements = [makeElement('a', { x: 1 })];
    expect(computeNudgeUpdates(elements, [], { x: 1, y: 0 }, 1)).toEqual([]);
    expect(
      computeNudgeUpdates(elements, ['inesistente'], { x: 1, y: 0 }, 1),
    ).toEqual([]);
  });

  it('preserva solo numeri finiti (niente NaN/Infinity)', () => {
    const elements = [
      makeElement('ok', { x: 1, y: 2 }),
      makeElement('bad', {
        x: Infinity as unknown as number,
        y: NaN as unknown as number,
      }),
    ];
    const updates = computeNudgeUpdates(
      elements,
      ['ok', 'bad'],
      { x: 1, y: 0 },
      1,
    );
    expect(updates.map(u => u.id)).toEqual(['ok']);
    expect(updates[0]?.patch).toEqual({ x: 2, y: 2 });
  });
});
