/* LOOKOUT — Preset JSON versionato (Fase 6).
 *
 * I preset catturano le proprietà di un elemento (es. testo, forma, bottone)
 * con un campo `version` per gestire le migrazioni future. Lo storage
 * persistente (IndexedDB) è di Fase 7: qui il registro vive in memoria con
 * serializzazione JSON per salvataggio/ricaricamento e test.
 */

import type { CanvasElement } from '../store/types';

export const PRESET_VERSION = 1;

export type PresetCategory = 'text' | 'shape' | 'button';

export interface PresetBase {
  id: string;
  name: string;
  category: PresetCategory;
  version: number;
  createdAt: number;
  updatedAt: number;
}

export interface TextPreset extends PresetBase {
  category: 'text';
  data: Partial<CanvasElement> & { type: 'TEXT' };
}

export interface ShapePreset extends PresetBase {
  category: 'shape';
  data: Partial<CanvasElement> & { type: 'SHAPE' };
}

export interface ButtonPreset extends PresetBase {
  category: 'button';
  data: Partial<CanvasElement> & { type: 'BUTTON' };
}

export type AnyPreset = TextPreset | ShapePreset | ButtonPreset;

export interface PresetLoadResult {
  preset: AnyPreset;
  compatible: boolean; // true se la versione del preset è supportata
}

let lastTimestamp = 0;

function now(): number {
  const current = Date.now();
  lastTimestamp = current > lastTimestamp ? current : lastTimestamp + 1;
  return lastTimestamp;
}

export function createTextPreset(
  id: string,
  name: string,
  data: Partial<CanvasElement> & { type: 'TEXT' },
): TextPreset {
  const timestamp = now();
  return {
    id,
    name,
    category: 'text',
    version: PRESET_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
    data,
  };
}

export function createShapePreset(
  id: string,
  name: string,
  data: Partial<CanvasElement> & { type: 'SHAPE' },
): ShapePreset {
  const timestamp = now();
  return {
    id,
    name,
    category: 'shape',
    version: PRESET_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
    data,
  };
}

export function createButtonPreset(
  id: string,
  name: string,
  data: Partial<CanvasElement> & { type: 'BUTTON' },
): ButtonPreset {
  const timestamp = now();
  return {
    id,
    name,
    category: 'button',
    version: PRESET_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
    data,
  };
}

export function presetCategoryLabel(category: PresetCategory): string {
  const labels: Record<PresetCategory, string> = {
    text: 'Testo',
    shape: 'Forma',
    button: 'Bottone',
  };
  return labels[category];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function presetElementType(
  category: unknown,
): AnyPreset['data']['type'] | null {
  switch (category) {
    case 'text':
      return 'TEXT';
    case 'shape':
      return 'SHAPE';
    case 'button':
      return 'BUTTON';
    default:
      return null;
  }
}

const NUMERIC_PRESET_DATA_KEYS = [
  'x',
  'y',
  'width',
  'height',
  'rotation',
  'zIndex',
  'opacity',
  'strokeWidth',
  'cornerRadius',
  'fontSize',
  'lineHeight',
  'letterSpacing',
  'scaleX',
  'scaleY',
] as const;

function hasValidPresetData(data: Record<string, unknown>): boolean {
  return NUMERIC_PRESET_DATA_KEYS.every(key => {
    const value = data[key];
    return typeof value === 'undefined' || isFiniteNumber(value);
  });
}

function isValidPreset(raw: unknown): raw is AnyPreset {
  if (!isRecord(raw)) {
    return false;
  }
  const expectedType = presetElementType(raw.category);
  return (
    isNonEmptyString(raw.id) &&
    isNonEmptyString(raw.name) &&
    isFiniteNumber(raw.version) &&
    isFiniteNumber(raw.createdAt) &&
    isFiniteNumber(raw.updatedAt) &&
    expectedType !== null &&
    isRecord(raw.data) &&
    raw.data.type === expectedType &&
    hasValidPresetData(raw.data)
  );
}

/** Registro preset in memoria con salvataggio/ricaricamento versionato. */
export class PresetRegistry {
  private presets = new Map<string, AnyPreset>();

  /** Salva (o aggiorna) un preset. Ritorna il preset salvato. */
  save(preset: AnyPreset): AnyPreset {
    const existing = this.presets.get(preset.id);
    const timestamp = now();
    const next: AnyPreset = {
      ...preset,
      version: PRESET_VERSION,
      createdAt: existing?.createdAt ?? preset.createdAt,
      updatedAt: timestamp,
    };
    this.presets.set(next.id, next);
    return next;
  }

  /** Carica un preset per id. `compatible` è false se la versione non è supportata. */
  load(id: string): PresetLoadResult | null {
    const preset = this.presets.get(id);
    if (!preset) {
      return null;
    }
    return {
      preset,
      compatible: preset.version === PRESET_VERSION,
    };
  }

  /** Rimuove un preset. Ritorna true se era presente. */
  remove(id: string): boolean {
    return this.presets.delete(id);
  }

  /** Elenca tutti i preset. */
  list(): readonly AnyPreset[] {
    return Array.from(this.presets.values()).sort(
      (a, b) => b.updatedAt - a.updatedAt,
    );
  }

  /** Conta i preset per categoria. */
  countByCategory(category: PresetCategory): number {
    return this.list().filter(p => p.category === category).length;
  }

  /** Serializza l'intero registro in JSON (include il campo versione di ogni preset). */
  toJSON(): string {
    return JSON.stringify(
      {
        format: 'lookout-presets',
        version: PRESET_VERSION,
        presets: this.list(),
      },
      null,
      2,
    );
  }

  /** Ricarica il registro da JSON prodotto da `toJSON`. */
  fromJSON(json: string): { imported: number; skipped: number } {
    let imported = 0;
    let skipped = 0;
    const payload: unknown = JSON.parse(json);
    if (
      !isRecord(payload) ||
      payload.format !== 'lookout-presets' ||
      typeof payload.version !== 'number' ||
      !Array.isArray(payload.presets)
    ) {
      throw new TypeError('Invalid LOOKOUT preset file');
    }

    const presets: unknown[] = payload.presets;
    for (const raw of presets) {
      if (!isValidPreset(raw)) {
        skipped++;
        continue;
      }
      this.presets.set(raw.id, raw);
      imported++;
    }
    return { imported, skipped };
  }
}

export const defaultPresetRegistry = new PresetRegistry();

/** Applica i dati di un preset a un elemento esistente (senza toccare id/type/posizione). */
const STRUCTURAL_PRESET_KEYS = [
  'type',
  'id',
  'x',
  'y',
  'width',
  'height',
  'parentId',
  'zIndex',
  'scaleX',
  'scaleY',
  'locked',
  'visible',
  'imageSrc',
  'src',
] as const;

export function applyPresetToElement(
  element: CanvasElement,
  preset: AnyPreset,
): CanvasElement {
  if (preset.data.type !== element.type) {
    return element;
  }
  const styleData: Partial<CanvasElement> = { ...preset.data };
  const mutableStyleData = styleData as Record<string, unknown>;
  for (const key of STRUCTURAL_PRESET_KEYS) {
    delete mutableStyleData[key];
  }
  return {
    ...element,
    ...styleData,
  };
}

export type PresetElementType = 'TEXT' | 'SHAPE' | 'BUTTON';

/* ------------------------------------------------------------------ */
/* Blocchi Outlook-safe (W17)                                         */
/* Modelli table-based: un container radice con figli annidati.        */
/* ------------------------------------------------------------------ */

export type OutlookBlockKind = 'header' | 'hero' | 'two-columns' | 'footer';

export type OutlookBoxKind =
  'card' | 'sharp' | 'bordered' | 'dashed' | 'pill' | 'banner' | 'accent';

export interface OutlookBlockChildPreset {
  /** Suffisso stabile: l'id generato è `${rootId}-${key}`. */
  key: string;
  type: 'TEXT' | 'BUTTON' | 'DIVIDER' | 'CONTAINER';
  /** Offset relativo alla top-left del genitore. */
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  defaults: Partial<CanvasElement>;
  children?: readonly OutlookBlockChildPreset[];
}

export interface OutlookBlockPreset {
  kind: OutlookBlockKind;
  toolboxItemId: string;
  name: string;
  width: number;
  height: number;
  rootDefaults: Partial<CanvasElement>;
  children: readonly OutlookBlockChildPreset[];
}

export interface OutlookBoxPreset {
  kind: OutlookBoxKind;
  toolboxItemId: string;
  name: string;
  width: number;
  height: number;
  rootDefaults: Partial<CanvasElement>;
  children: readonly OutlookBlockChildPreset[];
}

const BLOCK_BORDER = '#e2e8f0';
const BLOCK_INK = '#0f172a';
const BLOCK_MUTED = '#475569';

export const OUTLOOK_BLOCK_PRESETS: readonly OutlookBlockPreset[] = [
  {
    kind: 'header',
    toolboxItemId: 'block-header',
    name: 'Intestazione',
    width: 560,
    height: 100,
    rootDefaults: {
      label: 'Intestazione',
      shapeType: 'block-header',
      fill: '#1e293b',
      stroke: '#1e293b',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 0,
    },
    children: [
      {
        key: 'title',
        type: 'TEXT',
        offsetX: 24,
        offsetY: 20,
        width: 512,
        height: 32,
        defaults: {
          label: 'Titolo intestazione',
          text: 'Nome azienda',
          fontSize: 22,
          fontWeight: 'bold',
          color: '#ffffff',
          textAlign: 'left',
          fill: 'transparent',
          strokeWidth: 0,
          borderStyle: 'none',
          cornerRadius: 0,
        },
      },
      {
        key: 'subtitle',
        type: 'TEXT',
        offsetX: 24,
        offsetY: 56,
        width: 420,
        height: 22,
        defaults: {
          label: 'Sottotitolo intestazione',
          text: 'Newsletter e aggiornamenti',
          fontSize: 13,
          color: '#cbd5e1',
          textAlign: 'left',
          fill: 'transparent',
          strokeWidth: 0,
          borderStyle: 'none',
          cornerRadius: 0,
        },
      },
    ],
  },
  {
    kind: 'hero',
    toolboxItemId: 'block-hero',
    name: 'Apertura',
    width: 560,
    height: 220,
    rootDefaults: {
      label: 'Apertura',
      shapeType: 'block-hero',
      fill: '#eff6ff',
      stroke: '#bfdbfe',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 0,
    },
    children: [
      {
        key: 'title',
        type: 'TEXT',
        offsetX: 32,
        offsetY: 28,
        width: 496,
        height: 44,
        defaults: {
          label: 'Titolo apertura',
          text: 'Benvenuto nella nostra newsletter',
          fontSize: 28,
          fontWeight: 'bold',
          color: BLOCK_INK,
          textAlign: 'center',
          fill: 'transparent',
          strokeWidth: 0,
          borderStyle: 'none',
          cornerRadius: 0,
        },
      },
      {
        key: 'body',
        type: 'TEXT',
        offsetX: 48,
        offsetY: 84,
        width: 464,
        height: 48,
        defaults: {
          label: 'Testo apertura',
          text: 'Scopri le novità, le offerte e gli appuntamenti del mese.',
          fontSize: 16,
          lineHeight: 1.4,
          color: '#334155',
          textAlign: 'center',
          fill: 'transparent',
          strokeWidth: 0,
          borderStyle: 'none',
          cornerRadius: 0,
        },
      },
      {
        key: 'cta',
        type: 'BUTTON',
        offsetX: 180,
        offsetY: 150,
        width: 200,
        height: 48,
        defaults: {
          label: 'Scopri di più',
          text: 'Scopri di più',
          href: '#',
          shapeType: 'cta',
          fill: '#2563eb',
          stroke: '#2563eb',
          strokeWidth: 0,
          borderStyle: 'none',
          color: '#ffffff',
          fontSize: 16,
          fontWeight: 'bold',
          textAlign: 'center',
          cornerRadius: 0,
        },
      },
    ],
  },
  {
    kind: 'two-columns',
    toolboxItemId: 'block-two-columns',
    name: 'Due colonne',
    width: 560,
    height: 190,
    rootDefaults: {
      label: 'Due colonne',
      shapeType: 'block-two-columns',
      fill: '#ffffff',
      stroke: BLOCK_BORDER,
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 0,
    },
    children: [
      {
        key: 'left',
        type: 'CONTAINER',
        offsetX: 20,
        offsetY: 20,
        width: 250,
        height: 150,
        defaults: {
          label: 'Colonna sinistra',
          shapeType: 'block-column',
          fill: '#f8fafc',
          stroke: BLOCK_BORDER,
          strokeWidth: 0,
          borderStyle: 'solid',
          cornerRadius: 0,
        },
        children: [
          {
            key: 'left-title',
            type: 'TEXT',
            offsetX: 16,
            offsetY: 18,
            width: 218,
            height: 26,
            defaults: {
              label: 'Titolo colonna sinistra',
              text: 'Novità',
              fontSize: 18,
              fontWeight: 'bold',
              color: BLOCK_INK,
              textAlign: 'left',
              fill: 'transparent',
              strokeWidth: 0,
              borderStyle: 'none',
              cornerRadius: 0,
            },
          },
          {
            key: 'left-body',
            type: 'TEXT',
            offsetX: 16,
            offsetY: 54,
            width: 218,
            height: 74,
            defaults: {
              label: 'Testo colonna sinistra',
              text: 'Scrivi qui il contenuto della colonna sinistra.',
              fontSize: 14,
              lineHeight: 1.4,
              color: BLOCK_MUTED,
              textAlign: 'left',
              fill: 'transparent',
              strokeWidth: 0,
              borderStyle: 'none',
              cornerRadius: 0,
            },
          },
        ],
      },
      {
        key: 'right',
        type: 'CONTAINER',
        offsetX: 290,
        offsetY: 20,
        width: 250,
        height: 150,
        defaults: {
          label: 'Colonna destra',
          shapeType: 'block-column',
          fill: '#f8fafc',
          stroke: BLOCK_BORDER,
          strokeWidth: 0,
          borderStyle: 'solid',
          cornerRadius: 0,
        },
        children: [
          {
            key: 'right-title',
            type: 'TEXT',
            offsetX: 16,
            offsetY: 18,
            width: 218,
            height: 26,
            defaults: {
              label: 'Titolo colonna destra',
              text: 'Approfondimenti',
              fontSize: 18,
              fontWeight: 'bold',
              color: BLOCK_INK,
              textAlign: 'left',
              fill: 'transparent',
              strokeWidth: 0,
              borderStyle: 'none',
              cornerRadius: 0,
            },
          },
          {
            key: 'right-body',
            type: 'TEXT',
            offsetX: 16,
            offsetY: 54,
            width: 218,
            height: 74,
            defaults: {
              label: 'Testo colonna destra',
              text: 'Scrivi qui il contenuto della colonna destra.',
              fontSize: 14,
              lineHeight: 1.4,
              color: BLOCK_MUTED,
              textAlign: 'left',
              fill: 'transparent',
              strokeWidth: 0,
              borderStyle: 'none',
              cornerRadius: 0,
            },
          },
        ],
      },
    ],
  },
  {
    kind: 'footer',
    toolboxItemId: 'block-footer',
    name: 'Piè di pagina',
    width: 560,
    height: 110,
    rootDefaults: {
      label: 'Piè di pagina',
      shapeType: 'block-footer',
      fill: '#f1f5f9',
      stroke: BLOCK_BORDER,
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 0,
    },
    children: [
      {
        key: 'divider',
        type: 'DIVIDER',
        offsetX: 24,
        offsetY: 18,
        width: 512,
        height: 2,
        defaults: {
          label: 'Separatore piè di pagina',
          fill: 'transparent',
          stroke: '#cbd5e1',
          strokeWidth: 1,
          borderStyle: 'solid',
          cornerRadius: 0,
        },
      },
      {
        key: 'legal',
        type: 'TEXT',
        offsetX: 24,
        offsetY: 38,
        width: 512,
        height: 20,
        defaults: {
          label: 'Testo legale',
          text: '© 2026 La tua azienda - Tutti i diritti riservati',
          fontSize: 12,
          color: '#64748b',
          textAlign: 'center',
          fill: 'transparent',
          strokeWidth: 0,
          borderStyle: 'none',
          cornerRadius: 0,
        },
      },
      {
        key: 'reason',
        type: 'TEXT',
        offsetX: 24,
        offsetY: 66,
        width: 512,
        height: 18,
        defaults: {
          label: 'Motivo ricezione',
          text: 'Hai ricevuto questa email perché sei iscritto alla nostra newsletter.',
          fontSize: 11,
          color: '#64748b',
          textAlign: 'center',
          fill: 'transparent',
          strokeWidth: 0,
          borderStyle: 'none',
          cornerRadius: 0,
        },
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Box generati come PNG (card, banner, badge, barra accento)          */
/* Tutti i box sono CONTAINER modificabili (fill, stroke, borderStyle, */
/* strokeWidth, cornerRadius) con un figlio TEXT già posizionato con    */
/* padding. Il PNG viene generato in export da utils/roundedBackground. */
/* ------------------------------------------------------------------ */

const BOX_INK = '#0f172a';
const BOX_MUTED = '#475569';
const BOX_DARK = '#1e293b';
const BOX_BLUE = '#2563eb';
const BOX_BLUE_DARK = '#1e3a8a';
const BOX_BLUE_BG = '#eff6ff';
const BOX_WHITE = '#ffffff';
const BOX_SOFT = '#f8fafc';
const BOX_BORDER = '#cbd5e1';

function boxTextChild(
  overrides: Partial<CanvasElement> & { label: string; text: string },
  layout: { offsetX: number; offsetY: number; width: number; height: number },
): OutlookBlockChildPreset {
  return {
    key: 'text',
    type: 'TEXT',
    offsetX: layout.offsetX,
    offsetY: layout.offsetY,
    width: layout.width,
    height: layout.height,
    defaults: {
      fontSize: 16,
      lineHeight: 1.4,
      color: BOX_INK,
      textAlign: 'left',
      fill: 'transparent',
      strokeWidth: 0,
      borderStyle: 'none',
      cornerRadius: 0,
      ...overrides,
    },
  };
}

export const OUTLOOK_BOX_PRESETS: readonly OutlookBoxPreset[] = [
  {
    kind: 'card',
    toolboxItemId: 'box-card',
    name: 'Card arrotondata',
    width: 520,
    height: 100,
    rootDefaults: {
      label: 'Card arrotondata',
      shapeType: 'box-card',
      // Tinta neutra leggera: una card bianca con bordo 0 sparirebbe su pagina bianca.
      fill: '#f1f5f9',
      stroke: BOX_BORDER,
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 12,
    },
    children: [
      boxTextChild(
        { label: 'Testo card', text: 'Titolo della card' },
        { offsetX: 20, offsetY: 22, width: 480, height: 56 },
      ),
    ],
  },
  {
    kind: 'sharp',
    toolboxItemId: 'box-sharp',
    name: 'Box netto',
    width: 520,
    height: 100,
    rootDefaults: {
      label: 'Box netto',
      shapeType: 'box-sharp',
      fill: BOX_SOFT,
      stroke: BOX_BORDER,
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 0,
    },
    children: [
      boxTextChild(
        { label: 'Testo box', text: 'Contenuto del box' },
        { offsetX: 20, offsetY: 22, width: 480, height: 56 },
      ),
    ],
  },
  {
    kind: 'bordered',
    toolboxItemId: 'box-bordered',
    name: 'Box con bordo',
    width: 520,
    height: 100,
    rootDefaults: {
      label: 'Box con bordo',
      shapeType: 'box-bordered',
      fill: BOX_WHITE,
      stroke: BOX_BLUE,
      // Il bordo è parte dichiarata del tipo: spessore 1 visibile da subito.
      // Gli altri box e gli elementi generici restano a bordo 0 di default.
      strokeWidth: 1,
      borderStyle: 'solid',
      cornerRadius: 8,
    },
    children: [
      boxTextChild(
        { label: 'Testo box bordo', text: 'Contenuto con bordo' },
        { offsetX: 20, offsetY: 22, width: 480, height: 56 },
      ),
    ],
  },
  {
    kind: 'dashed',
    toolboxItemId: 'box-dashed',
    name: 'Box tratteggiato',
    width: 520,
    height: 100,
    rootDefaults: {
      label: 'Box tratteggiato',
      shapeType: 'box-dashed',
      fill: BOX_WHITE,
      stroke: BOX_MUTED,
      // Il tratteggio è parte dichiarata del tipo: spessore 1 visibile da subito.
      strokeWidth: 1,
      borderStyle: 'dashed',
      cornerRadius: 8,
    },
    children: [
      boxTextChild(
        {
          label: 'Testo box tratteggiato',
          text: 'Contenuto con bordo tratteggiato',
        },
        { offsetX: 20, offsetY: 22, width: 480, height: 56 },
      ),
    ],
  },
  {
    kind: 'pill',
    toolboxItemId: 'box-pill',
    name: 'Pillola / Badge',
    width: 220,
    height: 48,
    rootDefaults: {
      label: 'Pillola',
      shapeType: 'box-pill',
      fill: BOX_BLUE,
      stroke: BOX_BLUE,
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 24,
    },
    children: [
      boxTextChild(
        {
          label: 'Testo pillola',
          text: 'Novità',
          fontSize: 14,
          fontWeight: 'bold',
          color: BOX_WHITE,
          textAlign: 'center',
        },
        { offsetX: 16, offsetY: 12, width: 188, height: 24 },
      ),
    ],
  },
  {
    kind: 'banner',
    toolboxItemId: 'box-banner',
    name: 'Banner / Striscia',
    width: 520,
    height: 56,
    rootDefaults: {
      label: 'Banner',
      shapeType: 'box-banner',
      fill: BOX_DARK,
      stroke: BOX_DARK,
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 4,
    },
    children: [
      boxTextChild(
        {
          label: 'Testo banner',
          text: 'Banner informativo',
          fontSize: 14,
          fontWeight: 'bold',
          color: BOX_WHITE,
          textAlign: 'center',
        },
        { offsetX: 20, offsetY: 16, width: 480, height: 24 },
      ),
    ],
  },
  {
    kind: 'accent',
    toolboxItemId: 'box-accent',
    name: 'Box con barra accento',
    width: 520,
    height: 96,
    rootDefaults: {
      label: 'Box con barra accento',
      shapeType: 'box-accent-left',
      fill: BOX_BLUE_BG,
      // Il colore del contorno definisce anche la barra accento laterale.
      stroke: BOX_BLUE,
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 8,
    },
    children: [
      boxTextChild(
        {
          label: 'Testo box accento',
          text: 'Box con barra laterale',
          color: BOX_BLUE_DARK,
        },
        // Padding sinistro maggiorato per lasciare spazio alla barra.
        { offsetX: 28, offsetY: 22, width: 472, height: 52 },
      ),
    ],
  },
];
