import { useEffect, useRef } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { isEditableTarget } from '../utils/dom';
import { buildElementMap, getElementAncestors } from '../utils/elementTree';
import type { CanvasElement, Command } from '../store/types';

/** Passo in pixel del nudge fine con una freccia direzionale. */
export const NUDGE_STEP = 1;
/** Passo in pixel del nudge fine con Shift + freccia (stile Canva). */
export const NUDGE_STEP_SHIFT = 10;
/** Finestra in ms entro cui pressioni consecutive di frecce si fondono in un undo. */
export const NUDGE_COALESCE_MS = 500;

const INTERACTIVE_SELECTOR =
  'button, a, select, input, textarea, [role="button"], [role="tab"]';

interface NudgeSession {
  commandId: string;
  selectedKey: string;
  baseElements: CanvasElement[];
  lastElements: CanvasElement[];
  time: number;
}

type NudgeUpdate = { id: string; patch: { x: number; y: number } };

function canCoalesceNudge(
  session: NudgeSession | null,
  now: number,
  selectedKey: string,
  previousElements: CanvasElement[],
  state: ReturnType<typeof useProjectStore.getState>,
): session is NudgeSession {
  if (!session || now - session.time > NUDGE_COALESCE_MS) {
    return false;
  }
  if (session.selectedKey !== selectedKey) {
    return false;
  }
  if (session.lastElements !== previousElements) {
    return false;
  }
  const lastCommand =
    state.history.undoStack[state.history.undoStack.length - 1];
  return lastCommand?.id === session.commandId;
}

function combinaNudge(
  session: NudgeSession,
  pushedCommand: Command,
  finalElements: CanvasElement[],
  selectedKey: string,
  now: number,
): NudgeSession {
  const previousCommandId = session.commandId;
  const baseElements = session.baseElements;
  const combined: Command = {
    id: pushedCommand.id,
    type: 'UPDATE_ELEMENT',
    payload: {},
    timestamp: now,
    undo: () => {
      useProjectStore.setState({ elements: baseElements, dirty: true });
    },
    redo: () => {
      useProjectStore.setState({ elements: finalElements, dirty: true });
    },
  };
  useProjectStore.setState(current => {
    const stack = current.history.undoStack;
    if (
      stack.length < 2 ||
      stack[stack.length - 1]?.id !== pushedCommand.id ||
      stack[stack.length - 2]?.id !== previousCommandId
    ) {
      return {};
    }
    return {
      history: {
        undoStack: [...stack.slice(0, -2), combined],
        redoStack: [],
      },
    };
  });
  return {
    commandId: combined.id,
    selectedKey,
    baseElements,
    lastElements: finalElements,
    time: now,
  };
}

interface NudgeVector {
  x: number;
  y: number;
}

const NUDGE_VECTORS: Record<string, NudgeVector> = {
  arrowleft: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
  arrowup: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
};

/**
 * Vero quando il focus è su un dialogo/modale aperto: in quel caso le
 * frecce non devono muovere gli elementi sul canvas.
 */
function modalAperto(): boolean {
  return (
    document.querySelector('[role="dialog"]') !== null ||
    document.querySelector('[aria-modal="true"]') !== null
  );
}

/** Vero quando il target è un controllo interattivo o editabile. */
function targetInterattivo(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }
  if (isEditableTarget(target)) {
    return true;
  }
  const element = target as Element;
  if (typeof element.closest !== 'function') {
    return false;
  }
  if (element.closest(INTERACTIVE_SELECTOR) !== null) {
    return true;
  }
  const editableAncestor = element.closest('[contenteditable]');
  if (editableAncestor) {
    return (editableAncestor as HTMLElement).isContentEditable === true;
  }
  return false;
}

/** Vero quando il focus o il target dell'evento è interattivo/editabile. */
function targetEditabile(event?: KeyboardEvent): boolean {
  if (event && targetInterattivo(event.target)) {
    return true;
  }
  return targetInterattivo(document.activeElement);
}

/**
 * Patch x/y finito per un bersaglio del nudge. Restituisce null quando il
 * risultato non è finito, così si preservano solo numeri validi.
 */
function patchIfFinite(
  target: CanvasElement,
  vector: NudgeVector,
  step: number,
): { x: number; y: number } | null {
  const nextX = target.x + vector.x * step;
  const nextY = target.y + vector.y * step;
  if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) {
    return null;
  }
  return { x: nextX, y: nextY };
}

/** Vero quando l'elemento ha un antenato locked. */
function haAntenatoLocked(
  element: CanvasElement,
  map: Map<string, CanvasElement>,
): boolean {
  return getElementAncestors(element, map).some(ancestor => ancestor.locked);
}

/**
 * Vero quando un antenato dell'elemento è anch'esso selezionato: il
 * discendente si muove con l'antenato, quindi va saltato per non raddoppiare.
 */
function antenatoSelezionato(
  element: CanvasElement,
  map: Map<string, CanvasElement>,
  selectedSet: Set<string>,
): boolean {
  return getElementAncestors(element, map).some(ancestor =>
    selectedSet.has(ancestor.id),
  );
}

/**
 * Aggiunge gli aggiornamenti di nudge per l'elemento e i suoi discendenti
 * tramite visita in ampiezza, evitando doppioni (set `moved`). Se un nodo è
 * locked viene saltato insieme a tutto il suo sottoalbero.
 */
function aggiungiSottoalbero(
  id: string,
  elements: CanvasElement[],
  map: Map<string, CanvasElement>,
  moved: Set<string>,
  vector: NudgeVector,
  step: number,
  updates: Array<{ id: string; patch: { x: number; y: number } }>,
): void {
  const queue: string[] = [id];
  while (queue.length > 0) {
    const targetId = queue.shift()!;
    if (moved.has(targetId)) {
      continue;
    }
    const target = map.get(targetId);
    if (!target || target.locked) {
      continue;
    }
    moved.add(targetId);
    const patch = patchIfFinite(target, vector, step);
    if (patch) {
      updates.push({ id: targetId, patch });
    }
    for (const child of elements) {
      if (child.parentId === targetId) {
        queue.push(child.id);
      }
    }
  }
}

/**
 * Calcola gli aggiornamenti x/y per il nudge fine degli elementi selezionati.
 * Funzione pura e testabile senza React/store: restituisce le patch da
 * applicare con `state.updateElements(...)` (un unico comando di undo).
 *
 * Regole:
 * - elementi locked mai spostati;
 * - se un antenato è già selezionato, il discendente si muove con esso:
 *   niente doppi quando padre e figlio sono selezionati insieme;
 * - i discendenti di un contenitore selezionato ricevono la stessa delta;
 * - si preservano solo numeri finiti; nessun grid snap.
 */
export function computeNudgeUpdates(
  elements: CanvasElement[],
  selectedIds: string[],
  vector: NudgeVector,
  step: number,
): Array<{ id: string; patch: { x: number; y: number } }> {
  const map = buildElementMap(elements);
  const selectedSet = new Set(selectedIds);
  const updates: Array<{ id: string; patch: { x: number; y: number } }> = [];
  const moved = new Set<string>();

  for (const id of selectedIds) {
    const element = map.get(id);
    if (!element || element.locked) {
      continue;
    }
    if (
      haAntenatoLocked(element, map) ||
      antenatoSelezionato(element, map, selectedSet)
    ) {
      continue;
    }
    aggiungiSottoalbero(id, elements, map, moved, vector, step, updates);
  }

  return updates;
}

function eseguiNudge(
  event: KeyboardEvent,
  nudge: { vector: NudgeVector; step: number },
  sessionRef: { current: NudgeSession | null },
  updateElements: (updates: NudgeUpdate[]) => void,
): void {
  event.preventDefault();
  const state = useProjectStore.getState();
  const selectedKey = [...state.selectedIds].sort().join('\u0000');
  const previousElements = state.elements;
  const updates = computeNudgeUpdates(
    state.elements,
    state.selectedIds,
    nudge.vector,
    nudge.step,
  );
  if (updates.length === 0) {
    sessionRef.current = null;
    return;
  }
  const now = Date.now();
  const session = sessionRef.current;
  const coalesce = canCoalesceNudge(
    session,
    now,
    selectedKey,
    previousElements,
    state,
  );
  updateElements(updates);
  const after = useProjectStore.getState();
  const pushedCommand =
    after.history.undoStack[after.history.undoStack.length - 1];
  if (!pushedCommand) {
    sessionRef.current = null;
    return;
  }
  sessionRef.current =
    coalesce && session
      ? combinaNudge(session, pushedCommand, after.elements, selectedKey, now)
      : {
          commandId: pushedCommand.id,
          selectedKey,
          baseElements: previousElements,
          lastElements: after.elements,
          time: now,
        };
}

/**
 * Riconosce una pressione di freccia direzionale valida per il nudge:
 * senza Ctrl/Alt/Meta (Shift ammesso). Restituisce vector e passo.
 */
function vectoreNudge(
  event: KeyboardEvent,
): { vector: NudgeVector; step: number } | null {
  const vector = NUDGE_VECTORS[event.key.toLowerCase()];
  if (!vector || event.altKey || event.metaKey) {
    return null;
  }
  return {
    vector,
    step: event.shiftKey ? NUDGE_STEP_SHIFT : NUDGE_STEP,
  };
}

/** Gestisce Ctrl+Z/Y/D e restituisce true se lo shortcut è stato consumato. */
function gestisciCtrl(
  event: KeyboardEvent,
  actions: {
    undo: () => void;
    redo: () => void;
    duplicateElement: (id: string) => void;
  },
): boolean {
  const key = event.key.toLowerCase();
  if (key === 'z') {
    event.preventDefault();
    actions.undo();
    return true;
  }
  if (key === 'y') {
    event.preventDefault();
    actions.redo();
    return true;
  }
  if (key === 'd') {
    event.preventDefault();
    useProjectStore
      .getState()
      .getSelectedElements()
      .forEach(element => actions.duplicateElement(element.id));
    return true;
  }
  return false;
}

export function ShortcutListener() {
  const undo = useProjectStore(state => state.undo);
  const redo = useProjectStore(state => state.redo);
  const duplicateElement = useProjectStore(state => state.duplicateElement);
  const deleteElement = useProjectStore(state => state.deleteElement);
  const toggleGrid = useProjectStore(state => state.toggleGrid);
  const toggleWireframe = useProjectStore(state => state.toggleWireframe);
  const updateElements = useProjectStore(state => state.updateElements);
  const nudgeSessionRef = useRef<NudgeSession | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (targetEditabile(event) || modalAperto()) {
        return;
      }

      if (event.ctrlKey) {
        nudgeSessionRef.current = null;
        if (gestisciCtrl(event, { undo, redo, duplicateElement })) {
          return;
        }
        return;
      }

      const nudge = vectoreNudge(event);
      if (nudge) {
        eseguiNudge(event, nudge, nudgeSessionRef, updateElements);
        return;
      }

      nudgeSessionRef.current = null;
      const key = event.key.toLowerCase();

      if (key === 'delete') {
        event.preventDefault();
        useProjectStore
          .getState()
          .getSelectedElements()
          .forEach(element => deleteElement(element.id));
        return;
      }
      if (key === 'g') {
        event.preventDefault();
        toggleGrid();
        return;
      }
      if (key === 'w') {
        event.preventDefault();
        toggleWireframe();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      nudgeSessionRef.current = null;
    };
  }, [
    undo,
    redo,
    duplicateElement,
    deleteElement,
    toggleGrid,
    toggleWireframe,
    updateElements,
  ]);

  return null;
}
