import { create, type SetState } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { ProjectRepository } from '../storage/projectRepository';
import { CURRENT_PROJECT_VERSION } from '../storage/migrations';
import type { Project } from '../storage/types';
import {
  buildElementMap,
  collectDescendantIds,
  getElementAncestors,
  getElementDepth as getDepthFromMap,
  isEffectivelyVisible,
} from '../utils/elementTree';
import { compactVerticalGaps } from '../utils/verticalCompaction';
import {
  MAX_ELEMENTS,
  clampPageHeight,
  clampPageWidth,
  isPageGridSize,
} from '../utils/limits';
import {
  getVisibleLanguageDefinitions,
  isLanguageCode,
  normalizeLanguageBarConfig,
  LANGUAGE_CODES,
} from '../utils/languageBar';
import {
  MAX_NESTING_LEVEL,
  NESTING_WARNING_LEVEL,
  type CanvasElement,
  type Command,
  type ElementStyle,
  type LanguageBarConfig,
  type LanguageCode,
  type LanguagePageData,
  type NestingStatus,
  type PageSettings,
  type ProjectStore,
} from './types';

const MAX_HISTORY = 100;
const DUPLICATE_OFFSET = 20;
const UPDATE_COALESCE_MS = 500;
const MIN_ELEMENT_SIZE = 1;
const MIN_SCALE = 0.01;
const MAX_BORDER_WIDTH = 20;

const STYLE_KEYS = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'textAlign',
  'lineHeight',
  'letterSpacing',
  'fill',
  'color',
  'stroke',
  'strokeWidth',
  'borderStyle',
  'cornerRadius',
] as const;

interface ElementWithBackground extends CanvasElement {
  backgroundColor?: unknown;
}

function extractElementStyle(element: CanvasElement): ElementStyle {
  const style: ElementStyle = {};
  for (const key of STYLE_KEYS) {
    const value = element[key];
    if (typeof value !== 'undefined') {
      (style as Record<string, unknown>)[key] = value;
    }
  }
  const backgroundSource: ElementWithBackground = element;
  if (typeof backgroundSource.backgroundColor === 'string') {
    style.backgroundColor = backgroundSource.backgroundColor;
  }
  return style;
}

interface UpdateCommandPayload {
  id: string;
  prev: CanvasElement;
  next: CanvasElement;
  keys: string;
}

type StoreSet = SetState<ProjectStore>;

function updateElementById(
  elements: CanvasElement[],
  id: string,
  patch: Partial<CanvasElement>,
): CanvasElement[] {
  return elements.map(element => {
    if (element.id === id) {
      return { ...element, ...patch };
    }
    return element;
  });
}

// eslint-disable-next-line complexity
function sanitizeElementPatch(
  prev: CanvasElement,
  patch: Partial<CanvasElement>,
): Partial<CanvasElement> {
  const next: Partial<CanvasElement> = { ...patch };
  // L'id non è modificabile: cambiarlo romperebbe parentId e history.
  delete next.id;

  const nonNegativeKeys = [
    'strokeWidth',
    'fontSize',
    'lineHeight',
    'cornerRadius',
  ] as const;
  for (const key of nonNegativeKeys) {
    if (typeof next[key] !== 'number') {
      continue;
    }
    if (!Number.isFinite(next[key])) {
      delete next[key];
      continue;
    }
    next[key] = Math.max(0, next[key]!);
    if (key === 'strokeWidth') {
      next[key] = Math.min(MAX_BORDER_WIDTH, next[key]!);
    }
  }

  for (const key of ['width', 'height'] as const) {
    if (typeof next[key] !== 'number') {
      continue;
    }
    if (!Number.isFinite(next[key])) {
      delete next[key];
      continue;
    }
    next[key] = Math.max(MIN_ELEMENT_SIZE, next[key]!);
  }

  // Il flip (scale negativa) non è esportabile in email: manteniamo solo
  // il valore assoluto invece di collassare a 0.01.
  if (typeof next.scaleX === 'number') {
    next.scaleX = Number.isFinite(next.scaleX)
      ? Math.max(MIN_SCALE, Math.abs(next.scaleX))
      : Math.abs(prev.scaleX);
  }
  if (typeof next.scaleY === 'number') {
    next.scaleY = Number.isFinite(next.scaleY)
      ? Math.max(MIN_SCALE, Math.abs(next.scaleY))
      : Math.abs(prev.scaleY);
  }
  if (typeof next.opacity === 'number') {
    next.opacity = Number.isFinite(next.opacity)
      ? Math.min(1, Math.max(0, next.opacity))
      : prev.opacity;
  }
  // letter-spacing accetta valori negativi in CSS: nessun clamp.
  if (
    typeof next.letterSpacing === 'number' &&
    !Number.isFinite(next.letterSpacing)
  ) {
    delete next.letterSpacing;
  }
  for (const key of ['x', 'y', 'rotation', 'zIndex'] as const) {
    if (typeof next[key] === 'number' && !Number.isFinite(next[key])) {
      delete next[key];
    }
  }
  if (
    typeof next.parentId !== 'undefined' &&
    typeof next.parentId !== 'string'
  ) {
    delete next.parentId;
  }
  return next;
}

function assignZIndex(elements: CanvasElement[]): CanvasElement[] {
  return elements.map((element, index) => ({
    ...element,
    zIndex: index,
  }));
}

/**
 * Deep clone di elementi + pagina per una snapshot di pagina lingua.
 * I clone sono indipendenti: modificare una pagina lingua non altera le altre.
 */
function clonePageSnapshot(
  elements: CanvasElement[],
  page: PageSettings,
): LanguagePageData {
  return {
    elements: structuredClone(elements),
    page: structuredClone(page),
  };
}

function safeClone<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return value;
  }
}

/** Valida e normalizza la lingua attiva, con default 'it'. */
export function normalizeActiveLanguage(value: unknown): LanguageCode {
  return isLanguageCode(value) ? value : 'it';
}

// eslint-disable-next-line complexity
function isValidPageSettings(value: unknown): value is PageSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const page = value as Record<string, unknown>;
  return (
    typeof page.width === 'number' &&
    Number.isFinite(page.width) &&
    page.width > 0 &&
    typeof page.height === 'number' &&
    Number.isFinite(page.height) &&
    page.height > 0 &&
    typeof page.backgroundColor === 'string' &&
    typeof page.gridSize === 'number' &&
    isPageGridSize(page.gridSize) &&
    typeof page.safeOutlook === 'boolean'
  );
}

function isValidLanguagePageData(value: unknown): value is LanguagePageData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const entry = value as { elements?: unknown; page?: unknown };
  return Array.isArray(entry.elements) && isValidPageSettings(entry.page);
}

/**
 * Normalizza le pagine lingua: accetta solo codici LanguageCode validi,
 * scarta entry malformate e clona gli elementi per evitare alias.
 */
export function normalizeLanguagePages(
  value: unknown,
): Partial<Record<LanguageCode, LanguagePageData>> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const source = value as Record<string, unknown>;
  const normalized: Partial<Record<LanguageCode, LanguagePageData>> = {};
  for (const lang of LANGUAGE_CODES) {
    if (!Object.prototype.hasOwnProperty.call(source, lang)) {
      continue;
    }
    const entry = source[lang];
    if (!isValidLanguagePageData(entry)) {
      continue;
    }
    normalized[lang] = {
      elements: safeClone(entry.elements),
      page: safeClone(entry.page),
    };
  }
  return normalized;
}

function hasLanguageBarElement(element: CanvasElement): boolean {
  return element.shapeType === 'language-bar' || Boolean(element.languageBar);
}

/** Agiorna immutabilmente `languageBar.activeLanguage` su tutte le barre. */
function syncLanguageBarActiveLanguage(
  elements: CanvasElement[],
  lang: LanguageCode,
): CanvasElement[] {
  return elements.map(element => {
    if (!hasLanguageBarElement(element)) {
      return element;
    }
    const config = normalizeLanguageBarConfig(element.languageBar);
    if (element.languageBar && config.activeLanguage === lang) {
      return element;
    }
    return {
      ...element,
      languageBar: { ...config, activeLanguage: lang },
    };
  });
}

function buildLanguageSnapshot(
  elements: CanvasElement[],
  page: PageSettings,
  lang: LanguageCode,
): LanguagePageData {
  return {
    elements: safeClone(syncLanguageBarActiveLanguage(elements, lang)),
    page: safeClone(page),
  };
}

function findLanguageBarElement(
  elements: CanvasElement[],
): CanvasElement | undefined {
  return elements.find(hasLanguageBarElement);
}

/**
 * Crea le pagine mancanti per le lingue visibili in `config`, copiando la
 * pagina corrente dello stato. Non sovrascrive pagine già esistenti.
 */
function ensureMissingLanguagePages(
  config: LanguageBarConfig | undefined,
  set: StoreSet,
  get: () => ProjectStore,
): void {
  const normalized = normalizeLanguageBarConfig(config);
  const languages = normalized.languages;
  const state = get();
  const missing = languages.filter(lang => !state.languagePages[lang]);
  if (missing.length === 0) {
    return;
  }
  set(prevState => {
    const languagePages = { ...prevState.languagePages };
    let changed = false;
    for (const lang of missing) {
      if (!languagePages[lang]) {
        // Clone indipendente per ogni lingua: nessuna condivisione di array.
        languagePages[lang] = clonePageSnapshot(state.elements, state.page);
        changed = true;
      }
    }
    return changed ? { languagePages } : prevState;
  });
}

/**
 * Restituisce true se tra gli elementi c'è almeno una barra della lingua.
 */
export function hasLanguageBar(elements: CanvasElement[]): boolean {
  return elements.some(hasLanguageBarElement);
}

export interface LanguageBarProjectInfo {
  hasLanguageBar: boolean;
  element: CanvasElement | undefined;
  config: LanguageBarConfig | null;
  /** Lingue visibili della barra, in ordine canonico. */
  languages: LanguageCode[];
}

/**
 * Trova la prima barra della lingua con priorità: pagina attiva (`elements`),
 * poi pagina default 'it', poi le altre lingue. Restituisce la config
 * normalizzata e le lingue visibili.
 */
export function getLanguageBarProjectInfo(args: {
  elements: CanvasElement[];
  languagePages?: ProjectStore['languagePages'];
}): LanguageBarProjectInfo {
  const { elements, languagePages } = args;
  const first = findLanguageBarElement(elements);
  let element = first;
  let config: LanguageBarConfig | null = first
    ? normalizeLanguageBarConfig(first.languageBar)
    : null;

  if (!element && languagePages) {
    for (const lang of LANGUAGE_CODES) {
      const page = languagePages[lang];
      if (page) {
        const found = findLanguageBarElement(page.elements);
        if (found) {
          element = found;
          config = normalizeLanguageBarConfig(found.languageBar);
          break;
        }
      }
    }
  }

  const languages = config
    ? getVisibleLanguageDefinitions(config).map(def => def.code)
    : [];
  return {
    hasLanguageBar: Boolean(element),
    element,
    config,
    languages,
  };
}

function findElement(
  elements: CanvasElement[],
  id: string,
): CanvasElement | undefined {
  return elements.find(element => element.id === id);
}

/**
 * Dopo un aggiornamento di un elemento barra della lingua, crea le pagine
 * mancanti per le lingue appena abilitate (senza sovrascrivere).
 */
function maybeCreateLanguagePagesForElement(
  id: string,
  set: StoreSet,
  get: () => ProjectStore,
): void {
  const element = findElement(get().elements, id);
  if (!element || !hasLanguageBarElement(element)) {
    return;
  }
  ensureMissingLanguagePages(element.languageBar, set, get);
}

function elementDepth(elements: CanvasElement[], id: string): number {
  const map = buildElementMap(elements);
  return getDepthFromMap(map.get(id), map);
}

/**
 * Profondità massima del sottoalbero radicato in `id` (radice inclusa).
 */
function subtreeMaxDepthOf(
  elements: CanvasElement[],
  id: string,
  map: Map<string, CanvasElement>,
): number {
  let max = getDepthFromMap(map.get(id), map);
  for (const descendantId of collectDescendantIds(elements, id)) {
    const descendant = map.get(descendantId);
    if (descendant) {
      max = Math.max(max, getDepthFromMap(descendant, map));
    }
  }
  return max;
}

/**
 * Deep clone degli elementi selezionati per il buffer di clipboard.
 * Ogni clone riceve un nuovo ID; i parentId vengono riscritti per
 * mantenere la gerarchia solo fra elementi tutti presenti nel buffer,
 * altrimenti l'elemento viene sganciato (parentId = undefined).
 */
function buildClipboard(elements: CanvasElement[]): CanvasElement[] {
  const idMap = new Map<string, string>();
  const clones: CanvasElement[] = [];
  for (const element of elements) {
    const newId = uuidv4();
    idMap.set(element.id, newId);
    // Deep clone della config languageBar per evitare che il buffer
    // condivida riferimenti con gli elementi originali.
    const clone: CanvasElement = { ...element, id: newId };
    if (clone.languageBar) {
      clone.languageBar = structuredClone(clone.languageBar);
    }
    clones.push(clone);
  }
  for (const clone of clones) {
    // I parentId sono uuid (mai stringa vuota): truthy equivale a definito.
    if (clone.parentId && idMap.has(clone.parentId)) {
      clone.parentId = idMap.get(clone.parentId)!;
    } else {
      delete clone.parentId;
    }
  }
  return clones;
}

function orderAtZIndex(
  elements: CanvasElement[],
  id: string,
  moved: CanvasElement,
): CanvasElement[] {
  const rest = elements.filter(element => element.id !== id);
  const target = Math.min(Math.max(0, moved.zIndex), rest.length);
  rest.splice(target, 0, moved);
  return assignZIndex(rest);
}

function buildAddCommand(element: CanvasElement, set: StoreSet): Command {
  return {
    id: uuidv4(),
    type: 'ADD_ELEMENT',
    payload: { element },
    timestamp: Date.now(),
    undo: () => {
      set(state => ({
        elements: assignZIndex(state.elements.filter(e => e.id !== element.id)),
        dirty: true,
      }));
    },
    redo: () => {
      set(state => ({
        elements: assignZIndex([...state.elements, element]),
        dirty: true,
      }));
    },
  };
}

function buildUpdateCommand(
  id: string,
  prev: CanvasElement,
  next: CanvasElement,
  set: StoreSet,
  keys = '',
  timestamp = Date.now(),
): Command {
  return {
    id: uuidv4(),
    type: 'UPDATE_ELEMENT',
    payload: { id, prev, next, keys } satisfies UpdateCommandPayload,
    timestamp,
    undo: () => {
      set(state => ({
        elements: updateElementById(state.elements, id, prev),
        dirty: true,
      }));
    },
    redo: () => {
      set(state => ({
        elements: updateElementById(state.elements, id, next),
        dirty: true,
      }));
    },
  };
}

function buildDeleteCommand(
  element: CanvasElement,
  index: number,
  set: StoreSet,
): Command {
  return {
    id: uuidv4(),
    type: 'DELETE_ELEMENT',
    payload: { element, index },
    timestamp: Date.now(),
    undo: () => {
      set(state => {
        const elements = [...state.elements];
        elements.splice(index, 0, element);
        return { elements: assignZIndex(elements), dirty: true };
      });
    },
    redo: () => {
      set(state => ({
        elements: assignZIndex(state.elements.filter(e => e.id !== element.id)),
        dirty: true,
      }));
    },
  };
}

function buildDuplicateCommand(
  copies: CanvasElement[],
  set: StoreSet,
): Command {
  const copiedIds = new Set(copies.map(copy => copy.id));
  return {
    id: uuidv4(),
    type: 'DUPLICATE_ELEMENT',
    payload: { elements: copies },
    timestamp: Date.now(),
    undo: () => {
      set(state => ({
        elements: assignZIndex(
          state.elements.filter(el => !copiedIds.has(el.id)),
        ),
        dirty: true,
      }));
    },
    redo: () => {
      set(state => ({
        elements: assignZIndex([...state.elements, ...copies]),
        dirty: true,
      }));
    },
  };
}

function buildReorderCommand(
  prev: CanvasElement[],
  next: CanvasElement[],
  set: StoreSet,
): Command {
  return {
    id: uuidv4(),
    type: 'REORDER_ELEMENTS',
    payload: { prev, next },
    timestamp: Date.now(),
    undo: () => {
      set({ elements: prev, dirty: true });
    },
    redo: () => {
      set({ elements: next, dirty: true });
    },
  };
}

function pushHistory(set: StoreSet, command: Command): void {
  set(state => {
    const undoStack = [...state.history.undoStack, command];
    if (undoStack.length > MAX_HISTORY) {
      undoStack.shift();
    }
    return {
      history: { undoStack, redoStack: [] },
      dirty: true,
    };
  });
}

function areSameOnKeys(
  prev: CanvasElement,
  next: CanvasElement,
  keys: string,
): boolean {
  if (!keys) {
    return false;
  }
  return keys.split(',').every(key => {
    const typedKey = key as keyof CanvasElement;
    return prev[typedKey] === next[typedKey];
  });
}

function readUpdatePayload(command: Command): UpdateCommandPayload | null {
  if (command.type !== 'UPDATE_ELEMENT') {
    return null;
  }
  const payload = command.payload as Partial<UpdateCommandPayload>;
  if (
    typeof payload.id !== 'string' ||
    !payload.prev ||
    !payload.next ||
    typeof payload.keys !== 'string'
  ) {
    return null;
  }
  return payload as UpdateCommandPayload;
}

const projectRepository = new ProjectRepository();

let autosaveTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Le modifiche rapide e omogenee (es. digitazione in un input) producono un
 * solo comando di undo: il comando precedente viene sostituito mantenendo il
 * suo `prev`, così l'undo torna al valore prima della raffica.
 */
function pushUpdateHistory(
  set: StoreSet,
  id: string,
  prev: CanvasElement,
  next: CanvasElement,
  keys: string,
): void {
  set(state => {
    const now = Date.now();
    const undoStack = [...state.history.undoStack];
    const last = undoStack[undoStack.length - 1];
    const lastPayload = last ? readUpdatePayload(last) : null;
    const canCoalesce =
      typeof last !== 'undefined' &&
      lastPayload !== null &&
      lastPayload.id === id &&
      lastPayload.keys === keys &&
      now - last.timestamp <= UPDATE_COALESCE_MS;

    if (canCoalesce && lastPayload) {
      if (areSameOnKeys(lastPayload.prev, next, keys)) {
        // Toggle che torna al valore iniziale: il comando diventa no-op.
        undoStack.pop();
      } else {
        undoStack[undoStack.length - 1] = buildUpdateCommand(
          id,
          lastPayload.prev,
          next,
          set,
          keys,
          now,
        );
      }
    } else {
      undoStack.push(buildUpdateCommand(id, prev, next, set, keys, now));
      if (undoStack.length > MAX_HISTORY) {
        undoStack.shift();
      }
    }
    return {
      history: { undoStack, redoStack: [] },
      dirty: true,
    };
  });
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
  elements: [],
  selectedIds: [],
  page: {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: true,
  },
  view: {
    zoom: 1,
    grid: false,
    snapEnabled: true,
    wireframe: false,
    preview: false,
  },
  history: { undoStack: [], redoStack: [] },
  dirty: false,
  currentProject: null,
  activeLanguage: 'it',
  languagePages: {},
  clipboard: null,
  copiedStyle: null,

  setProject: project => {
    set({
      elements: assignZIndex(project.elements),
      selectedIds: [],
      page: project.page,
      view: {
        zoom: 1,
        grid: false,
        snapEnabled: true,
        wireframe: false,
        preview: false,
      },
      history: { undoStack: [], redoStack: [] },
      dirty: false,
      activeLanguage: 'it',
      languagePages: {},
      clipboard: null,
      copiedStyle: null,
    });
  },

  // eslint-disable-next-line complexity
  updateElement: (id, patch) => {
    const state = get();
    const prev = findElement(state.elements, id);
    if (!prev) {
      return;
    }
    const patchKeys = Object.keys(patch);
    const canToggleLockOrVisibility = patchKeys.every(
      key => key === 'locked' || key === 'visible',
    );
    if (prev.locked && !canToggleLockOrVisibility) {
      return;
    }
    const sanitizedPatch = sanitizeElementPatch(prev, patch);

    if ('parentId' in sanitizedPatch) {
      const parentId = sanitizedPatch.parentId;
      if (typeof parentId === 'string') {
        const parent = findElement(state.elements, parentId);
        const createsCycle =
          parentId === id ||
          collectDescendantIds(state.elements, id).has(parentId);
        if (!parent || parent.type !== 'CONTAINER' || createsCycle) {
          delete sanitizedPatch.parentId;
        } else {
          const map = buildElementMap(state.elements);
          const elementDepthValue = getDepthFromMap(map.get(id), map);
          const subtreeMax = subtreeMaxDepthOf(state.elements, id, map);
          const newMaxDepth =
            getDepthFromMap(parent, map) + 1 + (subtreeMax - elementDepthValue);
          if (newMaxDepth > MAX_NESTING_LEVEL) {
            delete sanitizedPatch.parentId;
          }
        }
      }
    }

    const changedKeys = (Object.keys(sanitizedPatch) as (keyof CanvasElement)[])
      .filter(key => sanitizedPatch[key] !== prev[key])
      .sort();
    if (changedKeys.length === 0) {
      return;
    }
    const changedPatch: Partial<CanvasElement> = {};
    for (const key of changedKeys) {
      (changedPatch as Record<string, unknown>)[key as string] =
        sanitizedPatch[key];
    }
    // `parentId: undefined` deve restare nel patch: updateElementById lo
    // sovrascrive sul valore precedente (necessario per il detach).
    const next = { ...prev, ...changedPatch };
    const keySignature = changedKeys.join(',');

    if (typeof changedPatch.zIndex === 'number') {
      const moved = { ...next, zIndex: Math.trunc(changedPatch.zIndex) };
      const prevElements = state.elements;
      const elements = orderAtZIndex(state.elements, id, moved);
      const prevIds = state.elements.map(element => element.id);
      const nextIds = elements.map(element => element.id);
      if (prevIds.every((value, index) => value === nextIds[index])) {
        const restPatch = { ...changedPatch };
        delete restPatch.zIndex;
        const restKeys = Object.keys(restPatch).sort().join(',');
        if (restKeys.length === 0) {
          return;
        }
        const updated = { ...prev, ...restPatch };
        const updatedElements = updateElementById(state.elements, id, updated);
        pushUpdateHistory(set, id, prev, updated, restKeys);
        set({ elements: updatedElements, dirty: true });
        maybeCreateLanguagePagesForElement(id, set, get);
        return;
      }
      const command: Command = {
        id: uuidv4(),
        type: 'UPDATE_ELEMENT',
        payload: { id, prev, next: moved, keys: keySignature },
        timestamp: Date.now(),
        undo: () => {
          set({ elements: prevElements, dirty: true });
        },
        redo: () => {
          set({ elements, dirty: true });
        },
      };
      pushHistory(set, command);
      set({ elements, dirty: true });
      maybeCreateLanguagePagesForElement(id, set, get);
      return;
    }

    const elements = updateElementById(state.elements, id, next);
    pushUpdateHistory(set, id, prev, next, keySignature);
    set({ elements, dirty: true });
    maybeCreateLanguagePagesForElement(id, set, get);
  },

  updateElements: updates => {
    const state = get();
    const byId = new Map(state.elements.map(element => [element.id, element]));
    const nextById = new Map<string, CanvasElement>();

    for (const { id, patch } of updates) {
      const prev = byId.get(id);
      if (!prev || prev.locked) {
        continue;
      }
      const sanitized = sanitizeElementPatch(prev, patch);
      const hasChanges = Object.keys(sanitized).some(
        key =>
          (sanitized as Record<string, unknown>)[key] !==
          (prev as unknown as Record<string, unknown>)[key],
      );
      if (hasChanges) {
        nextById.set(id, { ...prev, ...sanitized });
      }
    }

    if (nextById.size === 0) {
      return;
    }
    const prevElements = state.elements;
    const elements = state.elements.map(
      element => nextById.get(element.id) ?? element,
    );
    const command: Command = {
      id: uuidv4(),
      type: 'UPDATE_ELEMENT',
      payload: {},
      timestamp: Date.now(),
      undo: () => {
        set({ elements: prevElements, dirty: true });
      },
      redo: () => {
        set({ elements, dirty: true });
      },
    };
    pushHistory(set, command);
    set({ elements, dirty: true });
  },

  moveElement: (id, x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return;
    }
    const state = get();
    const element = findElement(state.elements, id);
    if (!element || element.locked) {
      return;
    }
    const ancestors = getElementAncestors(
      element,
      buildElementMap(state.elements),
    );
    if (ancestors.some(ancestor => ancestor.locked)) {
      return;
    }
    const dx = x - element.x;
    const dy = y - element.y;
    if (dx === 0 && dy === 0) {
      return;
    }

    const descendants = collectDescendantIds(state.elements, id);
    if (descendants.size === 0) {
      get().updateElement(id, { x, y });
      return;
    }

    const prevElements = state.elements;
    const elements = state.elements.map(item => {
      if (item.id === id) {
        return { ...item, x, y };
      }
      if (descendants.has(item.id)) {
        return { ...item, x: item.x + dx, y: item.y + dy };
      }
      return item;
    });
    const command: Command = {
      id: uuidv4(),
      type: 'UPDATE_ELEMENT',
      payload: { id, prev: element, next: { ...element, x, y } },
      timestamp: Date.now(),
      undo: () => {
        set({ elements: prevElements, dirty: true });
      },
      redo: () => {
        set({ elements, dirty: true });
      },
    };
    pushHistory(set, command);
    set({ elements, dirty: true });
  },

  addElement: element => {
    const state = get();
    if (state.elements.length >= MAX_ELEMENTS) {
      return;
    }
    if (state.elements.some(item => item.id === element.id)) {
      return;
    }
    const elements = assignZIndex([...state.elements, element]);
    const elementWithZIndex = elements[elements.length - 1]!;
    const command = buildAddCommand(elementWithZIndex, set);
    pushHistory(set, command);
    set({ elements, dirty: true });
    // Se l'elemento aggiunto è una barra della lingua, assicura che esistano
    // le pagine per tutte le lingue visibili (copia della pagina corrente,
    // barra inclusa, senza sovrascrivere pagine già presenti).
    if (hasLanguageBarElement(element)) {
      ensureMissingLanguagePages(element.languageBar, set, get);
    }
  },

  deleteElement: id => {
    const state = get();
    const element = findElement(state.elements, id);
    if (!element || element.locked) {
      return;
    }

    const hasChildren = state.elements.some(item => item.parentId === id);
    if (hasChildren) {
      const prevElements = state.elements;
      const elements = assignZIndex(
        state.elements
          .filter(item => item.id !== id)
          .map(item => {
            if (item.parentId !== id) {
              return item;
            }
            const next = { ...item };
            delete next.parentId;
            return next;
          }),
      );
      const command: Command = {
        id: uuidv4(),
        type: 'DELETE_ELEMENT',
        payload: { element },
        timestamp: Date.now(),
        undo: () => {
          set({ elements: prevElements, dirty: true });
        },
        redo: () => {
          set({ elements, dirty: true });
        },
      };
      pushHistory(set, command);
      set({
        elements,
        selectedIds: state.selectedIds.filter(selectedId => selectedId !== id),
        dirty: true,
      });
      return;
    }

    const index = state.elements.findIndex(e => e.id === id);
    const elements = assignZIndex(state.elements.filter(e => e.id !== id));
    const command = buildDeleteCommand(element, index, set);
    pushHistory(set, command);
    set({
      elements,
      selectedIds: state.selectedIds.filter(selectedId => selectedId !== id),
      dirty: true,
    });
  },

  duplicateElement: id => {
    const state = get();
    const element = findElement(state.elements, id);
    if (!element) {
      return;
    }
    const descendantIds = collectDescendantIds(state.elements, id);
    const subtreeIds = new Set([id, ...descendantIds]);
    const subtree = state.elements.filter(el => subtreeIds.has(el.id));

    const idMap = new Map<string, string>();
    const copies: CanvasElement[] = [];
    for (const el of subtree) {
      const newId = uuidv4();
      idMap.set(el.id, newId);
      const copy: CanvasElement = {
        ...el,
        id: newId,
        x: el.x + DUPLICATE_OFFSET,
        y: el.y + DUPLICATE_OFFSET,
      };
      // Deep clone della config languageBar per evitare riferimenti condivisi.
      if (copy.languageBar) {
        copy.languageBar = structuredClone(copy.languageBar);
      }
      copies.push(copy);
    }
    // Riscrive i parentId all'interno del sottoalbero; la radice della
    // copia viene sganciata perché il suo genitore non è duplicato.
    for (const copy of copies) {
      if (copy.parentId && idMap.has(copy.parentId)) {
        copy.parentId = idMap.get(copy.parentId)!;
      } else {
        delete copy.parentId;
      }
    }

    const elements = assignZIndex([...state.elements, ...copies]);
    const command = buildDuplicateCommand(copies, set);
    pushHistory(set, command);
    set({ elements, dirty: true });
  },

  promoteToContainer: id => {
    const state = get();
    const element = findElement(state.elements, id);
    if (!element || element.type !== 'SHAPE') {
      return;
    }
    state.updateElement(id, {
      type: 'CONTAINER',
      shapeType: 'container',
    });
  },

  addChildToContainer: (containerId, child): NestingStatus => {
    const state = get();
    const container = findElement(state.elements, containerId);
    if (!container || container.type !== 'CONTAINER' || container.locked) {
      return 'blocked';
    }
    if (
      child.id === containerId ||
      state.elements.some(item => item.id === child.id)
    ) {
      return 'blocked';
    }
    if (collectDescendantIds(state.elements, containerId).has(child.id)) {
      return 'blocked';
    }
    const childDepth = elementDepth(state.elements, containerId) + 1;
    if (childDepth > MAX_NESTING_LEVEL) {
      return 'blocked';
    }
    const elementWithParent = { ...child, parentId: containerId };
    state.addElement(elementWithParent);
    if (childDepth > NESTING_WARNING_LEVEL) {
      return 'warning';
    }
    return 'added';
  },

  removeChildFromContainer: childId => {
    const state = get();
    const child = findElement(state.elements, childId);
    if (!child || !child.parentId) {
      return;
    }
    // eslint-disable-next-line no-undefined
    state.updateElement(childId, { parentId: undefined });
  },

  getContainerChildren: containerId => {
    const state = get();
    return state.elements.filter(element => element.parentId === containerId);
  },

  getElementDepth: id => {
    const state = get();
    return elementDepth(state.elements, id);
  },

  getMaxNestingDepth: () => {
    const state = get();
    if (state.elements.length === 0) {
      return 0;
    }
    const map = buildElementMap(state.elements);
    return Math.max(
      ...state.elements.map(element => getDepthFromMap(element, map)),
    );
  },

  getEffectiveVisible: id => {
    const state = get();
    const element = findElement(state.elements, id);
    if (!element) {
      return false;
    }
    return isEffectivelyVisible(element, buildElementMap(state.elements));
  },

  reorderElements: orderedIds => {
    const state = get();
    const byId = new Map(state.elements.map(element => [element.id, element]));
    const ordered: CanvasElement[] = [];
    const orderedSet = new Set<string>();
    for (const id of orderedIds) {
      const element = byId.get(id);
      if (element) {
        ordered.push(element);
        orderedSet.add(id);
      }
    }
    state.elements.forEach(element => {
      if (!orderedSet.has(element.id)) {
        ordered.push(element);
      }
    });
    const lockedChanged = state.elements.some(element => {
      if (!element.locked) {
        return false;
      }
      const oldIndex = state.elements.findIndex(
        current => current.id === element.id,
      );
      return (
        ordered.findIndex(current => current.id === element.id) !== oldIndex
      );
    });
    if (lockedChanged) {
      return;
    }
    const prev = state.elements;
    const next = assignZIndex(ordered);
    const command = buildReorderCommand(prev, next, set);
    pushHistory(set, command);
    set({ elements: next, dirty: true });
  },

  moveElementUp: id => {
    const state = get();
    const index = state.elements.findIndex(element => element.id === id);
    const element = state.elements[index];
    if (!element || element.locked || index === state.elements.length - 1) {
      return;
    }
    const descendants = collectDescendantIds(state.elements, id);
    const neighbor = state.elements[index + 1]!;
    if (descendants.has(neighbor.id)) {
      return;
    }
    const next = [...state.elements];
    [next[index]!, next[index + 1]!] = [next[index + 1]!, next[index]!];
    const nextWithZIndex = assignZIndex(next);
    const command = buildReorderCommand(state.elements, nextWithZIndex, set);
    pushHistory(set, command);
    set({ elements: nextWithZIndex, dirty: true });
  },

  moveElementDown: id => {
    const state = get();
    const index = state.elements.findIndex(element => element.id === id);
    const element = state.elements[index];
    if (!element || element.locked || index <= 0) {
      return;
    }
    const descendants = collectDescendantIds(state.elements, id);
    const neighbor = state.elements[index - 1]!;
    if (descendants.has(neighbor.id)) {
      return;
    }
    const next = [...state.elements];
    [next[index]!, next[index - 1]!] = [next[index - 1]!, next[index]!];
    const nextWithZIndex = assignZIndex(next);
    const command = buildReorderCommand(state.elements, nextWithZIndex, set);
    pushHistory(set, command);
    set({ elements: nextWithZIndex, dirty: true });
  },

  moveToTop: id => {
    const state = get();
    const index = state.elements.findIndex(element => element.id === id);
    const element = state.elements[index];
    if (
      !element ||
      element.locked ||
      index === state.elements.length - 1 ||
      collectDescendantIds(state.elements, id).size > 0
    ) {
      return;
    }
    const next = [
      ...state.elements.slice(0, index),
      ...state.elements.slice(index + 1),
      element,
    ];
    const nextWithZIndex = assignZIndex(next);
    const command = buildReorderCommand(state.elements, nextWithZIndex, set);
    pushHistory(set, command);
    set({ elements: nextWithZIndex, dirty: true });
  },

  moveToBottom: id => {
    const state = get();
    const index = state.elements.findIndex(element => element.id === id);
    const element = state.elements[index];
    if (!element || element.locked || index <= 0) {
      return;
    }
    const next = [
      element,
      ...state.elements.slice(0, index),
      ...state.elements.slice(index + 1),
    ];
    const nextWithZIndex = assignZIndex(next);
    const command = buildReorderCommand(state.elements, nextWithZIndex, set);
    pushHistory(set, command);
    set({ elements: nextWithZIndex, dirty: true });
  },

  selectElement: (id, options = {}) => {
    const state = get();
    const multi = options.multi === true;
    if (multi) {
      if (state.selectedIds.includes(id)) {
        return;
      }
      set({ selectedIds: [...state.selectedIds, id] });
    } else {
      set({ selectedIds: [id] });
    }
  },

  selectMulti: ids => {
    const unique = Array.from(new Set(ids));
    set({ selectedIds: unique });
  },

  clearSelection: () => {
    set({ selectedIds: [] });
  },

  setDirty: () => {
    set({ dirty: true });
  },

  markClean: () => {
    set({ dirty: false });
  },

  pushHistory: command => {
    pushHistory(set, command);
  },

  undo: () => {
    const state = get();
    const stack = state.history.undoStack;
    const command = stack[stack.length - 1];
    if (!command) {
      return;
    }
    command.undo();
    const afterUndo = get();
    const existingIds = new Set(afterUndo.elements.map(element => element.id));
    const selectedIds = afterUndo.selectedIds.filter(selectedId =>
      existingIds.has(selectedId),
    );
    if (selectedIds.length !== afterUndo.selectedIds.length) {
      set({ selectedIds });
    }
    set(storeState => {
      const undoStack = storeState.history.undoStack.slice(0, -1);
      const redoStack = [...storeState.history.redoStack, command];
      return { history: { undoStack, redoStack } };
    });
  },

  redo: () => {
    const state = get();
    const stack = state.history.redoStack;
    const command = stack[stack.length - 1];
    if (!command) {
      return;
    }
    command.redo();
    const afterRedo = get();
    const existingIds = new Set(afterRedo.elements.map(element => element.id));
    const selectedIds = afterRedo.selectedIds.filter(selectedId =>
      existingIds.has(selectedId),
    );
    if (selectedIds.length !== afterRedo.selectedIds.length) {
      set({ selectedIds });
    }
    set(storeState => {
      const redoStack = storeState.history.redoStack.slice(0, -1);
      const undoStack = [...storeState.history.undoStack, command];
      return { history: { undoStack, redoStack } };
    });
  },

  toggleGrid: () => {
    set(state => ({ view: { ...state.view, grid: !state.view.grid } }));
  },

  toggleSnap: () => {
    set(state => ({
      view: { ...state.view, snapEnabled: !state.view.snapEnabled },
    }));
  },

  toggleWireframe: () => {
    set(state => ({
      view: { ...state.view, wireframe: !state.view.wireframe },
    }));
  },

  setPreview: preview => {
    set(state => ({ view: { ...state.view, preview } }));
  },

  setZoom: zoom => {
    set(state => ({ view: { ...state.view, zoom } }));
  },

  // eslint-disable-next-line complexity
  setPage: patch => {
    const state = get();
    const prev = state.page;
    const next: Partial<PageSettings> = {};
    let changed = false;

    if (typeof patch.width === 'number') {
      if (Number.isFinite(patch.width) && patch.width > 0) {
        const width = clampPageWidth(patch.width);
        if (width !== prev.width) {
          next.width = width;
          changed = true;
        }
      }
    }
    if (typeof patch.height === 'number') {
      if (Number.isFinite(patch.height) && patch.height > 0) {
        const height = clampPageHeight(patch.height);
        if (height !== prev.height) {
          next.height = height;
          changed = true;
        }
      }
    }
    if (typeof patch.backgroundColor === 'string') {
      if (patch.backgroundColor !== prev.backgroundColor) {
        next.backgroundColor = patch.backgroundColor;
        changed = true;
      }
    }
    if (typeof patch.gridSize === 'number') {
      if (isPageGridSize(patch.gridSize) && patch.gridSize !== prev.gridSize) {
        next.gridSize = patch.gridSize;
        changed = true;
      }
    }
    if (typeof patch.safeOutlook === 'boolean') {
      if (patch.safeOutlook !== prev.safeOutlook) {
        next.safeOutlook = patch.safeOutlook;
        changed = true;
      }
    }

    if (changed) {
      set({ page: { ...state.page, ...next }, dirty: true });
    }
  },

  compactVerticalGaps: () => {
    const state = get();
    const result = compactVerticalGaps(state.elements, state.page, {
      thresholdPx: 64,
      targetGapPx: 16,
    });
    if (result.gapsFixed === 0) {
      return { gapsFixed: 0, shiftedPx: 0 };
    }
    const prevElements = state.elements;
    const command = {
      id: uuidv4(),
      type: 'UPDATE_ELEMENT' as const,
      payload: { prev: prevElements, next: result.elements },
      timestamp: Date.now(),
      undo: () => {
        set({ elements: prevElements, dirty: true });
      },
      redo: () => {
        set({ elements: result.elements, dirty: true });
      },
    };
    // Push history e applica lo stato compattato. La selezione viene
    // mantenuta se gli ID selezionati esistono ancora.
    set(nextState => {
      const undoStack = [...nextState.history.undoStack, command];
      if (undoStack.length > MAX_HISTORY) {
        undoStack.shift();
      }
      return {
        history: { undoStack, redoStack: [] },
        elements: result.elements,
        dirty: true,
      };
    });
    return { gapsFixed: result.gapsFixed, shiftedPx: result.shiftedPx };
  },

  copyElements: () => {
    const state = get();
    const selected = state.getSelectedElements();
    if (selected.length === 0) {
      return;
    }
    set({ clipboard: { elements: buildClipboard(selected) } });
  },

  cutElements: () => {
    const state = get();
    const selected = state
      .getSelectedElements()
      .filter(element => !element.locked);
    if (selected.length === 0) {
      return;
    }
    // Il buffer cattura la gerarchia originale prima di qualsiasi rimozione.
    set({ clipboard: { elements: buildClipboard(selected) } });

    // Rimuove prima i discendenti più profondi così deleteElement non
    // stacca mai un fratello che viene anch'esso tagliato.
    const ordered = [...selected].sort(
      (a, b) =>
        elementDepth(state.elements, b.id) - elementDepth(state.elements, a.id),
    );
    for (const element of ordered) {
      const current = get();
      const el = findElement(current.elements, element.id);
      if (!el || el.locked) {
        continue;
      }
      current.deleteElement(el.id);
    }
  },

  pasteElements: () => {
    const state = get();
    const clipboard = state.clipboard;
    if (!clipboard || clipboard.elements.length === 0) {
      return;
    }

    const idMap = new Map<string, string>();
    const pasted: CanvasElement[] = [];
    for (const element of clipboard.elements) {
      const newId = uuidv4();
      idMap.set(element.id, newId);
      const copy: CanvasElement = { ...element, id: newId };
      // Deep clone della config languageBar per evitare riferimenti condivisi
      // con il buffer di clipboard.
      if (copy.languageBar) {
        copy.languageBar = structuredClone(copy.languageBar);
      }
      pasted.push(copy);
    }
    // Mantieni il legame solo se il genitore è anch'esso incollato.
    for (const element of pasted) {
      if (element.parentId && idMap.has(element.parentId)) {
        element.parentId = idMap.get(element.parentId)!;
      } else {
        delete element.parentId;
      }
    }
    // Offset di posizione e zIndex coerente (in coda, in ordine).
    const offset = pasted.map(element => ({
      ...element,
      x: element.x + DUPLICATE_OFFSET,
      y: element.y + DUPLICATE_OFFSET,
    }));
    const pastedIds = new Set(offset.map(element => element.id));
    const elements = assignZIndex([...state.elements, ...offset]);
    const command: Command = {
      id: uuidv4(),
      type: 'ADD_ELEMENT',
      payload: { elements: offset },
      timestamp: Date.now(),
      undo: () => {
        set(storeState => ({
          elements: assignZIndex(
            storeState.elements.filter(el => !pastedIds.has(el.id)),
          ),
          selectedIds: storeState.selectedIds.filter(id => !pastedIds.has(id)),
          dirty: true,
        }));
      },
      redo: () => {
        set(storeState => ({
          elements: assignZIndex([...storeState.elements, ...offset]),
          selectedIds: [
            ...storeState.selectedIds,
            ...offset.map(element => element.id),
          ],
          dirty: true,
        }));
      },
    };
    pushHistory(set, command);
    set({
      elements,
      selectedIds: offset.map(element => element.id),
      dirty: true,
    });
  },

  copyStyle: () => {
    const state = get();
    if (state.selectedIds.length !== 1) {
      return;
    }
    const element = state.getSelectedElement();
    if (!element) {
      return;
    }
    set({ copiedStyle: extractElementStyle(element) });
  },

  pasteStyle: () => {
    const state = get();
    const copiedStyle = state.copiedStyle;
    if (!copiedStyle) {
      return;
    }
    const selected = state.getSelectedElements();
    if (selected.length === 0) {
      return;
    }
    state.updateElements(
      selected.map(element => ({ id: element.id, patch: copiedStyle })),
    );
  },

  getSelectedElements: () => {
    const state = get();
    const selectedSet = new Set(state.selectedIds);
    return state.elements.filter(element => selectedSet.has(element.id));
  },

  getSelectedElement: () => {
    const state = get();
    if (state.selectedIds.length !== 1) {
      return null;
    }
    const selectedId = state.selectedIds[0];
    if (!selectedId) {
      return null;
    }
    return findElement(state.elements, selectedId) ?? null;
  },

  loadProject: project => {
    let elements = safeClone(project.data.elements);
    // Limita il numero di elementi a MAX_ELEMENTS: scarta in modo sicuro
    // eventuali elementi in eccesso invece di fallire il caricamento.
    if (elements.length > MAX_ELEMENTS) {
      elements = elements.slice(0, MAX_ELEMENTS);
    }
    const page = safeClone(project.data.page);
    const activeLanguage = normalizeActiveLanguage(project.data.activeLanguage);
    // normalizeLanguagePages tiene solo chiavi valide in LANGUAGE_CODES,
    // scartando in modo sicuro eventuali pagine oltre le lingue supportate.
    const languagePages = normalizeLanguagePages(project.data.languagePages);
    set({
      elements: assignZIndex(elements),
      selectedIds: [],
      page,
      view: {
        zoom: 1,
        grid: false,
        snapEnabled: true,
        wireframe: false,
        preview: false,
      },
      history: { undoStack: [], redoStack: [] },
      currentProject: project,
      dirty: false,
      activeLanguage,
      languagePages,
      clipboard: null,
      copiedStyle: null,
    });
    projectRepository.setCurrentProject(project);
  },

  // eslint-disable-next-line complexity
  saveProject: async () => {
    const state = get();
    const now = new Date().toISOString();
    const existing = state.currentProject;
    const savedElements = state.elements;
    const savedPage = state.page;
    const savedLanguagePages = state.languagePages;
    const savedActiveLanguage = state.activeLanguage;
    let draftCreated = false;
    // Un progetto nuovo/draft non ha ancora un record persistito: al primo
    // salvataggio creiamo un Project reale così sessione, lista progetti e
    // cronologia versioni restano coerenti.
    const base: Project = existing ?? {
      id: uuidv4(),
      name: 'Progetto senza titolo',
      version: CURRENT_PROJECT_VERSION,
      tag: '',
      data: {
        elements: savedElements,
        page: savedPage,
        assets: [],
        presets: [],
      },
      createdAt: now,
      updatedAt: now,
      dirty: false,
    };
    if (!existing) {
      draftCreated = true;
      projectRepository.setCurrentProject(base);
      set({ currentProject: base });
    }
    const project: Project = {
      ...base,
      data: {
        ...base.data,
        elements: savedElements,
        page: savedPage,
        activeLanguage: savedActiveLanguage,
        // Non duplicare la pagina della lingua attiva dentro languagePages:
        // è già rappresentata da elements/page. Salva solo le altre lingue
        // per evitare dati stale e superare le quote di archiviazione.
        languagePages: Object.fromEntries(
          Object.entries(savedLanguagePages).filter(
            ([lang]) => lang !== savedActiveLanguage,
          ),
        ),
      },
      updatedAt: now,
      dirty: false,
    };
    try {
      await projectRepository.saveProject(project);
    } catch (error) {
      if (draftCreated && get().currentProject?.id === project.id) {
        projectRepository.setCurrentProject(null);
        set({ currentProject: null });
      }
      throw error;
    }
    // Sincronizza solo se il progetto salvato è ancora quello corrente:
    // un cambio progetto nel frattempo non deve essere sovrascritto.
    if (get().currentProject?.id === project.id) {
      projectRepository.setCurrentProject(project);
      const latest = get();
      const unchanged =
        latest.elements === savedElements &&
        latest.page === savedPage &&
        latest.languagePages === savedLanguagePages &&
        latest.activeLanguage === savedActiveLanguage;
      set(
        unchanged
          ? { currentProject: project, dirty: false }
          : { currentProject: project },
      );
    }
  },

  switchLanguage: lang => {
    const state = get();
    if (!isLanguageCode(lang)) {
      return;
    }
    const sourceLang = normalizeActiveLanguage(state.activeLanguage);
    if (lang === sourceLang) {
      return;
    }
    const basePages = normalizeLanguagePages(state.languagePages);
    const existingTarget = basePages[lang];
    const targetIsNew =
      !existingTarget || !isValidLanguagePageData(existingTarget);
    const languagePages: Partial<Record<LanguageCode, LanguagePageData>> = {
      ...basePages,
      [sourceLang]: buildLanguageSnapshot(
        state.elements,
        state.page,
        sourceLang,
      ),
    };
    const next = targetIsNew
      ? buildLanguageSnapshot(state.elements, state.page, lang)
      : buildLanguageSnapshot(
          existingTarget.elements,
          existingTarget.page,
          lang,
        );
    languagePages[lang] = next;
    set({
      languagePages,
      activeLanguage: lang,
      elements: assignZIndex(safeClone(next.elements)),
      page: safeClone(next.page),
      selectedIds: [],
      history: { undoStack: [], redoStack: [] },
      dirty: state.dirty || targetIsNew,
    });
  },

  copyCurrentPageToLanguage: lang => {
    const state = get();
    if (!isLanguageCode(lang)) {
      return;
    }
    const sourceLang = normalizeActiveLanguage(state.activeLanguage);
    if (lang === sourceLang) {
      return;
    }
    // Salva anche la pagina sorgente: tornando indietro con le tab non si
    // perdono le modifiche fatte prima della copia.
    const basePages = normalizeLanguagePages(state.languagePages);
    const sourceSnapshot = buildLanguageSnapshot(
      state.elements,
      state.page,
      sourceLang,
    );
    const targetSnapshot = buildLanguageSnapshot(
      state.elements,
      state.page,
      lang,
    );
    const languagePages: Partial<Record<LanguageCode, LanguagePageData>> = {
      ...basePages,
      [sourceLang]: sourceSnapshot,
      [lang]: targetSnapshot,
    };
    set({
      languagePages,
      activeLanguage: lang,
      elements: assignZIndex(safeClone(targetSnapshot.elements)),
      page: safeClone(targetSnapshot.page),
      selectedIds: [],
      history: { undoStack: [], redoStack: [] },
      dirty: true,
    });
  },

  ensureLanguagePages: languages => {
    const state = get();
    const languagePages = { ...state.languagePages };
    let changed = false;
    for (const lang of languages) {
      if (!languagePages[lang]) {
        languagePages[lang] = clonePageSnapshot(state.elements, state.page);
        changed = true;
      }
    }
    if (changed) {
      set({ languagePages });
    }
  },

  startAutosave: () => {
    const state = get();
    projectRepository.setCurrentProject(state.currentProject);
    if (autosaveTimer) {
      clearInterval(autosaveTimer);
    }
    autosaveTimer = setInterval(() => {
      const current = get();
      if (current.dirty && current.currentProject) {
        current.saveProject().catch(error => {
          console.warn('Autosave failed', error);
        });
      }
    }, 30_000);
  },

  stopAutosave: () => {
    if (autosaveTimer) {
      clearInterval(autosaveTimer);
      autosaveTimer = null;
    }
  },

  setCurrentProject: project => {
    set({ currentProject: project });
    projectRepository.setCurrentProject(project);
  },
}));
