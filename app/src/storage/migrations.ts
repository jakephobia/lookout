import { v4 as uuidv4 } from 'uuid';
import {
  Project,
  CanvasElement,
  ProjectData,
  PageSettings,
  Preset,
  AssetRef,
} from './types';
import {
  MAX_PROJECT_ASSETS,
  MAX_PROJECT_ELEMENTS,
  MAX_PROJECT_ID_LENGTH,
  MAX_PROJECT_LANGUAGE_PAGES,
  MAX_PROJECT_NAME_LENGTH,
  MAX_PROJECT_PRESETS,
} from './limits';

/** Versione corrente del formato progetto. */
export const CURRENT_PROJECT_VERSION = 2;

/**
 * Controlla se un valore è un oggetto non-null.
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

/** Verifica che l'oggetto abbia i campi id/name/version corretti. */
function hasIdShape(c: Record<string, unknown>): boolean {
  return (
    typeof c.id === 'string' &&
    c.id.length > 0 &&
    c.id.length <= MAX_PROJECT_ID_LENGTH &&
    typeof c.name === 'string' &&
    c.name.length <= MAX_PROJECT_NAME_LENGTH &&
    typeof c.version === 'number'
  );
}

/** Verifica che un elemento abbia almeno id/type utilizzabili. */
function hasElementShape(value: unknown): boolean {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= MAX_PROJECT_ID_LENGTH &&
    typeof value.type === 'string' &&
    value.type.length > 0
  );
}

/** Verifica che la pagina abbia dimensioni finite e positive. */
function hasPageShape(value: unknown): boolean {
  if (!isObject(value)) {
    return false;
  }
  const { width, height } = value;
  return (
    typeof width === 'number' &&
    Number.isFinite(width) &&
    width > 0 &&
    typeof height === 'number' &&
    Number.isFinite(height) &&
    height > 0
  );
}

function hasLanguagePageShape(value: unknown): boolean {
  if (
    !isObject(value) ||
    !Array.isArray(value.elements) ||
    !hasPageShape(value.page)
  ) {
    return false;
  }
  return (
    value.elements.length <= MAX_PROJECT_ELEMENTS &&
    value.elements.every(hasElementShape)
  );
}

function hasLanguagePagesShape(
  languagePages: unknown,
  activeElementCount: number,
): boolean {
  if (typeof languagePages === 'undefined') {
    return true;
  }
  if (!isObject(languagePages)) {
    return false;
  }
  const entries = Object.entries(languagePages);
  if (entries.length > MAX_PROJECT_LANGUAGE_PAGES) {
    return false;
  }
  let totalElements = activeElementCount;
  for (const [, languagePage] of entries) {
    if (!hasLanguagePageShape(languagePage)) {
      return false;
    }
    totalElements += (languagePage as { elements: unknown[] }).elements.length;
    if (totalElements > MAX_PROJECT_ELEMENTS) {
      return false;
    }
  }
  return true;
}

/** Verifica che l'oggetto abbia la struttura data corretta e entro i limiti. */
function hasDataShape(c: Record<string, unknown>): boolean {
  if (
    !isObject(c.data) ||
    !Array.isArray(c.data.elements) ||
    !hasPageShape(c.data.page) ||
    !Array.isArray(c.data.assets) ||
    !Array.isArray(c.data.presets)
  ) {
    return false;
  }
  if (
    c.data.elements.length > MAX_PROJECT_ELEMENTS ||
    !c.data.elements.every(hasElementShape) ||
    c.data.assets.length > MAX_PROJECT_ASSETS ||
    c.data.presets.length > MAX_PROJECT_PRESETS
  ) {
    return false;
  }
  return hasLanguagePagesShape(c.data.languagePages, c.data.elements.length);
}

/**
 * Determina se un record è già nel formato v2 (struttura `data` corretta).
 */
function isV2Project(record: unknown): record is Project {
  if (!isObject(record)) {
    return false;
  }
  const c = record as Record<string, unknown>;
  if (!hasIdShape(c) || !hasDataShape(c)) {
    return false;
  }
  return c.version === CURRENT_PROJECT_VERSION;
}

/** Interfaccia per un record progetto v1 (legacy). */
interface LegacyProjectRecord {
  id?: string;
  name?: string;
  version?: number;
  tag?: string;
  createdAt?: string;
  updatedAt?: string;
  dirty?: boolean;
  data?: {
    elements?: unknown[];
    page?: unknown;
    assets?: unknown[];
    presets?: unknown[];
    elements_v1?: unknown[];
  };
  elements?: unknown[];
  page?: unknown;
  assets?: unknown[];
  presets?: unknown[];
}

/** Legge un campo stringa con default vuoto. */
function asString(obj: Record<string, unknown>, key: string): string {
  const v = obj[key];
  return typeof v === 'string' ? v : '';
}

/** Legge un campo numero con default. */
function asNumber(
  obj: Record<string, unknown>,
  key: string,
  def: number,
): number {
  const v = obj[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : def;
}

/** Legge un campo booleano con default. */
function asBoolean(
  obj: Record<string, unknown>,
  key: string,
  def: boolean,
): boolean {
  const v = obj[key];
  return typeof v === 'boolean' ? v : def;
}

/** Legge un campo opzionale stringa. */
function asOptionalString(
  obj: Record<string, unknown>,
  key: string,
): string | undefined {
  const v = obj[key];
  if (typeof v === 'string') {
    return v;
  }
  // eslint-disable-next-line no-undefined
  return undefined;
}

/** Legge un campo opzionale numero. */
function asOptionalNumber(
  obj: Record<string, unknown>,
  key: string,
): number | undefined {
  const v = obj[key];
  if (typeof v === 'number' && Number.isFinite(v)) {
    return v;
  }
  // eslint-disable-next-line no-undefined
  return undefined;
}

/** Legge fontWeight (string | number). */
function asFontWeight(
  obj: Record<string, unknown>,
): string | number | undefined {
  const v = obj.fontWeight;
  if (typeof v === 'string' || typeof v === 'number') {
    return v;
  }
  // eslint-disable-next-line no-undefined
  return undefined;
}

/** Migra un singolo elemento CanvasElement da formato legacy a v2. */
function migrateElement(element: unknown): CanvasElement | null {
  if (!isObject(element)) {
    return null;
  }
  const el = element;
  if (typeof el.id !== 'string' || typeof el.type !== 'string') {
    return null;
  }

  const content = asString(el, 'content');
  const textLegacy = asString(el, 'text');
  const src = asString(el, 'src');
  const imageSrcLegacy = asString(el, 'imageSrc');
  const label = asString(el, 'label');

  return {
    id: el.id,
    type: el.type as CanvasElement['type'],
    x: asNumber(el, 'x', 0),
    y: asNumber(el, 'y', 0),
    width: asNumber(el, 'width', 0),
    height: asNumber(el, 'height', 0),
    rotation: asNumber(el, 'rotation', 0),
    zIndex: asNumber(el, 'zIndex', 0),
    opacity: asNumber(el, 'opacity', 1),
    locked: asBoolean(el, 'locked', false),
    visible: asBoolean(el, 'visible', true),
    parentId: asOptionalString(el, 'parentId'),
    content: content || textLegacy,
    fontFamily: asOptionalString(el, 'fontFamily'),
    fontSize: asOptionalNumber(el, 'fontSize'),
    fontWeight: asFontWeight(el),
    color: asOptionalString(el, 'color'),
    lineHeight: asOptionalNumber(el, 'lineHeight'),
    letterSpacing: asOptionalNumber(el, 'letterSpacing'),
    textAlign: asOptionalString(el, 'textAlign') as
      CanvasElement['textAlign'] | undefined,
    fill: asOptionalString(el, 'fill'),
    stroke: asOptionalString(el, 'stroke'),
    strokeWidth: asOptionalNumber(el, 'strokeWidth'),
    borderStyle: asOptionalString(el, 'borderStyle') as
      CanvasElement['borderStyle'] | undefined,
    shapeType: asOptionalString(el, 'shapeType'),
    fit: asOptionalString(el, 'fit') as CanvasElement['fit'] | undefined,
    alt: asOptionalString(el, 'alt'),
    src: src || imageSrcLegacy,
    href: asOptionalString(el, 'href'),
    // Campi legacy mantenuti per compatibilità
    scaleX: asNumber(el, 'scaleX', 1),
    scaleY: asNumber(el, 'scaleY', 1),
    text: textLegacy,
    imageSrc: imageSrcLegacy || null,
    cornerRadius: asNumber(el, 'cornerRadius', 0),
    label,
  };
}

/** Migra PageSettings da formato legacy. */
function migratePage(page: unknown): PageSettings {
  const defaultPage: PageSettings = {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
  if (!isObject(page)) {
    return defaultPage;
  }
  const p = page;
  const gridSize = p.gridSize;
  const validGrid = gridSize === 5 || gridSize === 10 || gridSize === 20;
  return {
    width: asNumber(p, 'width', defaultPage.width),
    height: asNumber(p, 'height', defaultPage.height),
    backgroundColor:
      asString(p, 'backgroundColor') || defaultPage.backgroundColor,
    gridSize: validGrid ? gridSize : defaultPage.gridSize,
    safeOutlook: asBoolean(p, 'safeOutlook', defaultPage.safeOutlook),
  };
}

/** Migra Preset array. */
function migratePresets(presets: unknown): Preset[] {
  if (!Array.isArray(presets)) {
    return [];
  }
  return presets.filter(isObject).map(p => ({
    id: asString(p, 'id') || uuidv4(),
    name: asString(p, 'name') || 'Untitled',
    type: (asString(p, 'type') as Preset['type']) || 'TextPreset',
    ...p,
  }));
}

/** Migra AssetRef array. */
function migrateAssetRefs(assets: unknown): AssetRef[] {
  if (!Array.isArray(assets)) {
    return [];
  }
  return assets.filter(isObject).map(a => ({
    id: asString(a, 'id') || uuidv4(),
    type:
      a.type === 'image' || a.type === 'svg' || a.type === 'gif'
        ? (a.type as AssetRef['type'])
        : 'image',
    name: asString(a, 'name') || 'asset',
    hash: asString(a, 'hash'),
  }));
}

/** Verifica che la forma legacy sia strutturalmente valida. */
function isLegacyShapeValid(legacy: LegacyProjectRecord): boolean {
  if (legacy.data) {
    if (!isObject(legacy.data)) {
      return false;
    }
    if (!Array.isArray(legacy.data.elements)) {
      return false;
    }
    if (!isObject(legacy.data.page)) {
      return false;
    }
  }
  if (legacy.elements && !Array.isArray(legacy.elements)) {
    return false;
  }
  return true;
}

/** Estrae e valida id da legacy. */
function extractId(legacy: LegacyProjectRecord): string {
  const obj = legacy as Record<string, unknown>;
  const id = asString(obj, 'id');
  return id.length > 0 ? id : uuidv4();
}

/** Estrae name da legacy. */
function extractName(legacy: LegacyProjectRecord): string {
  const obj = legacy as Record<string, unknown>;
  const name = asString(obj, 'name');
  return name.length > 0 ? name : 'Progetto senza nome';
}

/** Estrae timestamp da legacy. */
function extractTimestamp(legacy: LegacyProjectRecord, key: string): string {
  const obj = legacy as Record<string, unknown>;
  const v = obj[key];
  return typeof v === 'string' ? v : new Date().toISOString();
}

/** Estrae dirty flag da legacy. */
function extractDirty(legacy: LegacyProjectRecord): boolean {
  const obj = legacy as Record<string, unknown>;
  const v = obj.dirty;
  return typeof v === 'boolean' ? v : false;
}

/** Estrae il tag del progetto; i record precedenti a W15 hanno tag vuoto. */
function extractTag(legacy: LegacyProjectRecord): string {
  const obj = legacy as Record<string, unknown>;
  return asString(obj, 'tag').trim();
}

/** Estrae elements array da legacy. */
function extractElements(legacy: LegacyProjectRecord): unknown[] {
  const obj = legacy as Record<string, unknown>;
  const data = obj.data as Record<string, unknown> | undefined;
  if (Array.isArray(data?.elements)) {
    return data.elements;
  }
  if (Array.isArray(data?.elements_v1)) {
    return data.elements_v1;
  }
  if (Array.isArray(obj.elements)) {
    return obj.elements;
  }
  return [];
}

/** Estrae page da legacy. */
function extractPage(legacy: LegacyProjectRecord): unknown {
  const obj = legacy as Record<string, unknown>;
  const data = obj.data as Record<string, unknown> | undefined;
  return data?.page ?? obj.page;
}

/** Estrae assets da legacy. */
function extractAssets(legacy: LegacyProjectRecord): unknown {
  const obj = legacy as Record<string, unknown>;
  const data = obj.data as Record<string, unknown> | undefined;
  return data?.assets ?? obj.assets;
}

/** Estrae presets da legacy. */
function extractPresets(legacy: LegacyProjectRecord): unknown {
  const obj = legacy as Record<string, unknown>;
  const data = obj.data as Record<string, unknown> | undefined;
  return data?.presets ?? obj.presets;
}

/** Controlla i limiti dimensionali grezzi prima di migrare gli elementi. */
function exceedsLegacyLimits(
  rawElements: unknown[],
  rawAssets: unknown,
  rawPresets: unknown,
): boolean {
  return (
    rawElements.length > MAX_PROJECT_ELEMENTS ||
    (Array.isArray(rawAssets) && rawAssets.length > MAX_PROJECT_ASSETS) ||
    (Array.isArray(rawPresets) && rawPresets.length > MAX_PROJECT_PRESETS)
  );
}

/**
 * Migra un record progetto da qualsiasi versione legacy al formato v2 corrente.
 * @param record - Record grezzo da IndexedDB o localStorage
 * @returns Progetto migrato (v2) o null se il record non è recuperabile
 *
 * Comportamento idempotente:
 * - Se il record è già v2 e ha una struttura `data` corretta, lo restituisce così com'è.
 * - Applicare la migrazione più volte produce lo stesso risultato.
 * - Non elimina mai campi legacy (text, imageSrc, label, scaleX, scaleY).
 */
export function migrateProjectRecord(record: unknown): Project | null {
  if (isV2Project(record)) {
    return record;
  }
  if (!isObject(record)) {
    console.warn(
      '[migrateProjectRecord] Record non oggetto, scartato:',
      record,
    );
    return null;
  }
  if (record.version === CURRENT_PROJECT_VERSION) {
    console.warn(
      '[migrateProjectRecord] Record v2 con forma interna non valida, scartato',
    );
    return null;
  }
  if (
    typeof record.version === 'number' &&
    record.version > CURRENT_PROJECT_VERSION
  ) {
    console.warn(
      `[migrateProjectRecord] Versione progetto non supportata: ${record.version}`,
    );
    return null;
  }
  const legacy = record as LegacyProjectRecord;
  if (!isLegacyShapeValid(legacy)) {
    console.warn(
      '[migrateProjectRecord] Record con forma interna non valida, scartato',
    );
    return null;
  }
  const id = extractId(legacy);
  const name = extractName(legacy);
  const createdAt = extractTimestamp(legacy, 'createdAt');
  const updatedAt = extractTimestamp(legacy, 'updatedAt');
  const dirty = extractDirty(legacy);
  const rawElements = extractElements(legacy);
  const rawAssets = extractAssets(legacy);
  const rawPresets = extractPresets(legacy);
  if (exceedsLegacyLimits(rawElements, rawAssets, rawPresets)) {
    console.warn(
      '[migrateProjectRecord] Progetto oltre i limiti dimensionali, scartato',
    );
    return null;
  }
  const migratedElements = rawElements.map(migrateElement);
  if (migratedElements.some(element => element === null)) {
    console.warn(
      '[migrateProjectRecord] Elemento non recuperabile, progetto non migrato',
    );
    return null;
  }
  const elements = migratedElements.filter(
    (element): element is CanvasElement => element !== null,
  );
  const page = migratePage(extractPage(legacy));
  const assets = migrateAssetRefs(rawAssets);
  const presets = migratePresets(rawPresets);
  const projectData: ProjectData = { elements, page, assets, presets };
  return {
    id,
    name,
    version: CURRENT_PROJECT_VERSION,
    tag: extractTag(legacy),
    dirty,
    data: projectData,
    createdAt,
    updatedAt,
  };
}

/**
 * Tenta di migrare un record, loggando warning se fallisce ma senza lanciare.
 * Utile per `listProjects` dove un record corrotto non deve bloccare gli altri.
 */
export function tryMigrateProjectRecord(record: unknown): Project | null {
  try {
    return migrateProjectRecord(record);
  } catch (error) {
    console.warn(
      '[tryMigrateProjectRecord] Migrazione fallita, record scartato:',
      error,
    );
    return null;
  }
}
