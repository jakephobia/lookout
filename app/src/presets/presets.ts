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
