/* LOOKOUT — Barra della lingua: utilità pure e definizioni lingue (Idea 1).
 *
 * Tutti i dati sono statici e sincroni: nessuna chiamata di rete, nessuna
 * dipendenza da immagini esterne. Le bandierine sono PNG in base64 (40x28 px)
 * generate con PIL; nel renderer canvas le bandierine delle tab vengono
 * ridisegnate con primitive 2D (rettangoli e stella), mai caricate da URL.
 */

import type {
  CanvasElement,
  LanguageBarConfig,
  LanguageBarStyleId,
  LanguageCode,
} from '../store/types';
import { sanitizeCssColor } from '../compiler/cssRules';
import { languageBarStyleDefaults } from './languageBarStyle';

/* ------------------------------------------------------------------ */
/* Definizioni lingue                                                 */
/* ------------------------------------------------------------------ */

export interface LanguageDefinition {
  code: LanguageCode;
  shortCode: string;
  label: string;
  anchorId: string;
  flagDataUrl: string;
}

/* Ordine canonico: it, en, zh, fr, de, es (non modificabile a contratto). */
export const LANGUAGE_DEFINITIONS: LanguageDefinition[] = [
  {
    code: 'it',
    shortCode: 'IT',
    label: 'Italiano',
    anchorId: 'lang-it',
    flagDataUrl:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAcCAIAAACcd2qBAAAAVUlEQVR4nO3NMRGAQBAEwWX1IAAFuMHMu0HFS3riI7poCNiOp2o2jVMN67o72dyPTibJ+ogzphg7vWSMMbeqMsaYW1UZY8ytqowx5lZVxhhzK/18/AA1XgRozGSwtwAAAABJRU5ErkJggg==',
  },
  {
    code: 'en',
    shortCode: 'EN',
    label: 'English',
    anchorId: 'lang-en',
    flagDataUrl:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAcCAIAAACcd2qBAAABO0lEQVR4nO2W3RXCIAyFQw4D2BFkAPvYmWQgZ7KPLOAKbEA9hyhWflKwVR80T7WEfr23kUScdwfwMVhDF6g0lMNdTgAwdv38Ju2t2Qj3vRgWxq6nWyFjw3D31w1vLKOMsesHayiPV9CEhMQkHKwJJm8uPRVKMVgjSZazJlpbKb0kFDwVlb5ZjUo7r3ueR9eEb2JnCxCea/BRXKg0Kh3ZHvbX285Q0SPopxD7Y83OtA5aV/HZs7iqQ0b01YPtrNqiUEgppUcwtq+nAoCYpol5ViVj0YkGxe8OEc7qDwd+hQp/8AdD/NzfSZZOFr7DZINvR1WKX6BmV5nOJrNIpsMw/bHU1LMDhUypTWd9U2dzs4HiZrW7nNZT53jGdudBsnJSaY3FWUpuKDRlM2Ok3FZoFp+VHlf1eqFZdir9CsFe/WSyGeUwAAAAAElFTkSuQmCC',
  },
  {
    code: 'zh',
    shortCode: 'CN',
    label: '中文',
    anchorId: 'lang-zh',
    flagDataUrl:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAcCAIAAACcd2qBAAAAn0lEQVR4nO2UMQ6AIAxF8ccLsMvI/Q/k6I5HwEQWQpFg/CkOvLFp+trwwxI2b0YAWbLHPkBsa9ZU5C6EarVwnM7T3Wj4JKejBWKJsasvHc0UhzvVT7cWpuSmbICqoFFk3Y2epiJZlIitb62sZ0Y+varMTcRwrY2hchu5ytdU90C0ms5wyS9M9WIuIM+b4kdgBoEp1gJqpoIpVgN6qp+IL+vjRpsAlRtEAAAAAElFTkSuQmCC',
  },
  {
    code: 'fr',
    shortCode: 'FR',
    label: 'Français',
    anchorId: 'lang-fr',
    flagDataUrl:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAcCAIAAACcd2qBAAAAVElEQVR4nO3NoRGAQBAEwWWDIgByQJHeK6L7DB59qFODYFtP1Ww6hxrWfXWyeeydTJL1EWdMMXZ6yRhjblVljDG3qjLGmFtVGWPMraqMMeZW+vn4AeeCBJ0LeDkcAAAAAElFTkSuQmCC',
  },
  {
    code: 'de',
    shortCode: 'DE',
    label: 'Deutsch',
    anchorId: 'lang-de',
    flagDataUrl:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAcCAIAAACcd2qBAAAAPUlEQVR4nO3QMREAIBTD0FL/2nCAFpj/ytAueQZyFwkAPq2jDpe6IhzjXGoiHLPuVoU7WRHOcbA1EI6prX70PALPqnobOgAAAABJRU5ErkJggg==',
  },
  {
    code: 'es',
    shortCode: 'ES',
    label: 'Español',
    anchorId: 'lang-es',
    flagDataUrl:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAcCAIAAACcd2qBAAAASklEQVR4nO3WMQEAIAwDwTYemPC/1ASacMBcBCRD8wZuTLLWDkWQqGGYGMbBeY8GhoYNw7xAtFqGaYFH9QwPWKfy2SMFFvRnOFg9RgUDmvFjEjsAAAAASUVORK5CYII=',
  },
];

export const LANGUAGE_CODES: readonly LanguageCode[] = [
  'it',
  'en',
  'zh',
  'fr',
  'de',
  'es',
];

export const LANGUAGE_BAR_STYLE_IDS: readonly LanguageBarStyleId[] = [
  'flags-pipes',
  'pills',
  'underline',
  'dark',
  'soft-buttons',
];

const DEFAULT_STYLE: LanguageBarStyleId = 'flags-pipes';
const DEFAULT_LANGUAGES: LanguageCode[] = ['it', 'en', 'zh'];
const DEFAULT_ACTIVE_LANGUAGE: LanguageCode = 'it';
const DEFAULT_SHOW_FLAGS = true;
const DEFAULT_LABEL_MODE: LanguageBarConfig['labelMode'] = 'short';
const DEFAULT_ACTIVE_COLOR = '#2563eb';
const DEFAULT_ACTIVE_TEXT_COLOR = '#ffffff';

const languageByCode = new Map(
  LANGUAGE_DEFINITIONS.map(def => [def.code, def]),
);

/** Restituisce la definizione di una lingua, o `undefined` se sconosciuta. */
export function getLanguageDefinition(
  code: LanguageCode,
): LanguageDefinition | undefined {
  return languageByCode.get(code);
}

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && languageByCode.has(value as LanguageCode);
}

export function isLanguageBarStyleId(
  value: unknown,
): value is LanguageBarStyleId {
  return (
    typeof value === 'string' &&
    (LANGUAGE_BAR_STYLE_IDS as readonly string[]).includes(value)
  );
}

/**
 * Criterio unico per riconoscere la barra della lingua: configurazione
 * presente oppure shapeType 'language-bar' (config normalizzata a default
 * dal renderer quando manca).
 */
export function isLanguageBarElement(element: {
  shapeType?: string;
  languageBar?: LanguageBarConfig;
}): boolean {
  return element.shapeType === 'language-bar' || Boolean(element.languageBar);
}

/* ------------------------------------------------------------------ */
/* Helpers di risoluzione config                                      */
/* ------------------------------------------------------------------ */

function resolveLanguageBarStyle(style: unknown): LanguageBarStyleId {
  return isLanguageBarStyleId(style) ? style : DEFAULT_STYLE;
}

function resolveLanguageBarLanguages(languages: unknown): LanguageCode[] {
  if (!Array.isArray(languages)) {
    return [...DEFAULT_LANGUAGES];
  }
  return languages.filter(isLanguageCode);
}

function resolveLanguageBarActiveLanguage(
  activeLanguage: unknown,
  languages: LanguageCode[],
): LanguageCode {
  if (isLanguageCode(activeLanguage) && languages.includes(activeLanguage)) {
    return activeLanguage;
  }
  return languages[0]!;
}

function resolveBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function resolveLabelMode(labelMode: unknown): LanguageBarConfig['labelMode'] {
  return labelMode === 'short' || labelMode === 'full'
    ? labelMode
    : DEFAULT_LABEL_MODE;
}

function resolveColor(color: unknown, fallback: string): string {
  if (typeof color !== 'string') {
    return fallback;
  }
  return sanitizeCssColor(color, fallback);
}

function resolvePositiveFontSize(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : 14;
}

function resolveFontWeight(fontWeight: unknown): string {
  return typeof fontWeight === 'string' || typeof fontWeight === 'number'
    ? String(fontWeight)
    : 'bold';
}

function resolveFontFamily(fontFamily: unknown): string {
  return typeof fontFamily === 'string' && fontFamily
    ? fontFamily
    : 'Arial, Helvetica, sans-serif';
}

/* ------------------------------------------------------------------ */
/* Config                                                             */
/* ------------------------------------------------------------------ */

const DEFAULT_CONFIG: LanguageBarConfig = {
  style: DEFAULT_STYLE,
  languages: [...DEFAULT_LANGUAGES],
  activeLanguage: DEFAULT_ACTIVE_LANGUAGE,
  showFlags: DEFAULT_SHOW_FLAGS,
  labelMode: DEFAULT_LABEL_MODE,
  activeColor: DEFAULT_ACTIVE_COLOR,
  activeTextColor: DEFAULT_ACTIVE_TEXT_COLOR,
};

/**
 * Config di default della barra della lingua. `overrides` sovrascrive
 * parzialmente i default (deep merge solo sul primo livello).
 */
export function createDefaultLanguageBarConfig(
  overrides?: Partial<LanguageBarConfig>,
): LanguageBarConfig {
  const config: LanguageBarConfig = { ...DEFAULT_CONFIG };
  if (!overrides) {
    return config;
  }
  config.style = resolveLanguageBarStyle(overrides.style);
  config.languages = resolveLanguageBarLanguages(overrides.languages);
  config.activeLanguage = resolveLanguageBarActiveLanguage(
    overrides.activeLanguage,
    config.languages,
  );
  config.showFlags = resolveBoolean(overrides.showFlags, DEFAULT_SHOW_FLAGS);
  config.labelMode = resolveLabelMode(overrides.labelMode);
  config.activeColor = resolveColor(
    overrides.activeColor,
    DEFAULT_ACTIVE_COLOR,
  );
  config.activeTextColor = resolveColor(
    overrides.activeTextColor,
    DEFAULT_ACTIVE_TEXT_COLOR,
  );
  return config;
}

function computeStartX(safeWidth: number, total: number): number {
  return safeWidth > 0 && total < safeWidth
    ? Math.round((safeWidth - total) / 2)
    : 0;
}

/**
 * Normalizza una configurazione: stile sconosciuto -> default, lingue
 * filtrate/deduplicate (almeno una, fallback `['it']`), activeLanguage
 * tra le visibili altrimenti la prima visibile, booleani e colori
 * con default di sicurezza.
 */
export function normalizeLanguageBarConfig(
  config?: Partial<LanguageBarConfig> | null,
): LanguageBarConfig {
  if (!config) {
    return createDefaultLanguageBarConfig();
  }
  const normalized = createDefaultLanguageBarConfig(config);

  const languages = resolveLanguageBarLanguages(config.languages);
  const uniqueLanguages: LanguageCode[] = [];
  for (const code of languages) {
    if (!uniqueLanguages.includes(code)) {
      uniqueLanguages.push(code);
    }
  }
  if (uniqueLanguages.length === 0) {
    uniqueLanguages.push('it');
  }
  normalized.languages = uniqueLanguages;

  const active = isLanguageCode(config.activeLanguage)
    ? config.activeLanguage
    : null;
  normalized.activeLanguage = resolveLanguageBarActiveLanguage(
    active,
    uniqueLanguages,
  );

  normalized.showFlags = resolveBoolean(config.showFlags, DEFAULT_SHOW_FLAGS);
  normalized.labelMode = resolveLabelMode(config.labelMode);
  normalized.activeColor = resolveColor(
    config.activeColor,
    DEFAULT_ACTIVE_COLOR,
  );
  normalized.activeTextColor = resolveColor(
    config.activeTextColor,
    DEFAULT_ACTIVE_TEXT_COLOR,
  );

  return normalized;
}

/* ------------------------------------------------------------------ */
/* Varie                                                              */
/* ------------------------------------------------------------------ */

/** Definizioni delle lingue selezionate, in ordine canonico. */
export function getVisibleLanguageDefinitions(
  config: Partial<LanguageBarConfig>,
): LanguageDefinition[] {
  const normalized = normalizeLanguageBarConfig(config);
  const selected = new Set(normalized.languages);
  return LANGUAGE_DEFINITIONS.filter(def => selected.has(def.code));
}

/** Etichetta visualizzata per una lingua: shortCode se `short`, altrimenti label. */
export function getLanguageBarLabel(
  def: LanguageDefinition,
  config: Partial<LanguageBarConfig>,
): string {
  const normalized = normalizeLanguageBarConfig(config);
  return normalized.labelMode === 'short' ? def.shortCode : def.label;
}

/**
 * Gli stili che usano lo sfondo del container (fill trasparente) invece
 * di un rettangolo di fondo proprio.
 */
export function languageBarUsesContainerBackground(
  style: LanguageBarStyleId,
): boolean {
  return style === 'flags-pipes' || style === 'underline';
}

/**
 * Colore testo della lingua attiva: con gli stili senza sfondo attivo
 * (flags-pipes, underline) activeTextColor sarebbe bianco su trasparente,
 * quindi si usa activeColor; con pillole/barra scura/bottoni si usa
 * activeTextColor sopra lo sfondo activeColor.
 */
export function resolveLanguageBarActiveTextColor(
  config: LanguageBarConfig,
): string {
  return languageBarUsesContainerBackground(config.style)
    ? config.activeColor
    : config.activeTextColor;
}

/* ------------------------------------------------------------------ */
/* Layout puro (canvas/export)                                        */
/* ------------------------------------------------------------------ */

export interface LanguageBarLayoutItem {
  lang: LanguageCode;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  active: boolean;
  showFlag: boolean;
  shortLabel: string;
  /** Font size effettivo della tab (ridotto quando la barra è stretta). */
  fontSize: number;
  /** Padding orizzontale effettivo prima di bandierina/testo. */
  paddingX: number;
  /** Spazio effettivo tra bandierina e testo. */
  flagGap: number;
}

export interface LanguageBarLayoutSeparator {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LanguageBarLayoutResult {
  items: LanguageBarLayoutItem[];
  separators: LanguageBarLayoutSeparator[];
}

/**
 * Dimensioni paesaggio della bandierina (proporzione 3:2), coerenti tra
 * layout, canvas Konva e PNG esportato. Prima erano quadrate/verticali e
 * risultavano schiacciate.
 */
export function getLanguageBarFlagSize(
  fontSize: number,
  tabHeight: number,
): { width: number; height: number } {
  const safeFont = Number.isFinite(fontSize) && fontSize > 0 ? fontSize : 14;
  const safeTab = Number.isFinite(tabHeight) && tabHeight > 0 ? tabHeight : 26;
  const maxHeight = Math.max(8, Math.min(16, Math.round(safeTab * 0.62)));
  const height = Math.max(8, Math.min(maxHeight, Math.round(safeFont * 0.9)));
  const width = Math.max(10, Math.round(height * 1.5));
  return { width, height };
}

interface MeasuredItem {
  def: LanguageDefinition;
  label: string;
  textWidth: number;
  contentWidth: number;
  showFlag: boolean;
  fontSize: number;
  paddingX: number;
  flagGap: number;
}

interface MeasureItemOptions {
  fontSize: number;
  widthPadX: number;
  paddingX: number;
  flagGap: number;
  showFlag: boolean;
  label?: string;
}

function measureItem(
  def: LanguageDefinition,
  config: LanguageBarConfig,
  tabHeight: number,
  options: MeasureItemOptions,
): MeasuredItem {
  const label = options.label ?? getLanguageBarLabel(def, config);
  const charWidth = options.fontSize * 0.58;
  const textWidth = Math.max(
    4,
    Math.round(charWidth * label.length) + options.widthPadX * 2,
  );
  const flag = getLanguageBarFlagSize(options.fontSize, tabHeight);
  const contentWidth = options.showFlag
    ? flag.width + options.flagGap + textWidth
    : textWidth;
  return {
    def,
    label,
    textWidth,
    contentWidth,
    showFlag: options.showFlag,
    fontSize: options.fontSize,
    paddingX: options.paddingX,
    flagGap: options.flagGap,
  };
}

const MIN_FIT_FONT_SIZE = 6;
const COMPACT_GAP = 1;
const COMPACT_SEP_WIDTH = 1;
const COMPACT_PAD_X = 1;
const COMPACT_FLAG_GAP = 1;

function truncateLabel(label: string, maxChars: number): string {
  if (maxChars >= label.length) {
    return label;
  }
  if (maxChars <= 1) {
    return '…';
  }
  return `${label.slice(0, maxChars - 1).trimEnd()}…`;
}

function measureNormalItems(
  langs: readonly LanguageDefinition[],
  config: LanguageBarConfig,
  fontSize: number,
  tabHeight: number,
  showFlags: boolean,
  labels?: readonly string[],
): MeasuredItem[] {
  const widthPadX = Math.max(2, Math.round(fontSize * 0.45));
  const paddingX = Math.max(4, Math.round(fontSize * 0.5));
  const flagGap = Math.max(2, Math.round(fontSize * 0.35));
  return langs.map((def, index) =>
    measureItem(def, config, tabHeight, {
      fontSize,
      widthPadX,
      paddingX,
      flagGap,
      showFlag: showFlags && Boolean(def.shortCode),
      ...(labels ? { label: labels[index] } : {}),
    }),
  );
}

function measureCompactItems(
  langs: readonly LanguageDefinition[],
  config: LanguageBarConfig,
  fontSize: number,
  tabHeight: number,
  showFlags: boolean,
  labels: readonly string[],
): MeasuredItem[] {
  return langs.map((def, index) =>
    measureItem(def, config, tabHeight, {
      fontSize,
      widthPadX: COMPACT_PAD_X,
      paddingX: COMPACT_PAD_X,
      flagGap: COMPACT_FLAG_GAP,
      showFlag: showFlags && Boolean(def.shortCode),
      label: labels[index],
    }),
  );
}

function blockWidth(
  measured: readonly MeasuredItem[],
  style: LanguageBarStyleId,
  gap: number,
  sepWidth: number,
): number {
  let total = 0;
  for (let i = 0; i < measured.length; i++) {
    const m = measured[i]!;
    total += m.contentWidth;
    if (i < measured.length - 1) {
      total += gap;
      if (style === 'flags-pipes') {
        total += sepWidth;
      }
    }
  }
  return total;
}

function buildLayoutItems(
  measured: readonly MeasuredItem[],
  normalized: LanguageBarConfig,
  startX: number,
  tabY: number,
  tabHeight: number,
  gap: number,
  sepWidth: number,
  sepHeight: number,
  safeHeight: number,
): {
  items: LanguageBarLayoutItem[];
  separators: LanguageBarLayoutSeparator[];
} {
  const items: LanguageBarLayoutItem[] = [];
  const separators: LanguageBarLayoutSeparator[] = [];
  let cx = startX;
  for (let i = 0; i < measured.length; i++) {
    const m = measured[i]!;
    const active = m.def.code === normalized.activeLanguage;
    items.push({
      lang: m.def.code,
      label: m.label,
      x: cx,
      y: tabY,
      width: Math.max(0, m.contentWidth),
      height: tabHeight,
      active,
      showFlag: m.showFlag && m.contentWidth > 0,
      shortLabel: m.def.shortCode,
      fontSize: m.fontSize,
      paddingX: m.paddingX,
      flagGap: m.flagGap,
    });
    cx += m.contentWidth;
    if (i < measured.length - 1) {
      cx += gap;
      if (normalized.style === 'flags-pipes') {
        separators.push({
          x: cx,
          y: Math.round((safeHeight - sepHeight) / 2),
          width: sepWidth,
          height: sepHeight,
        });
        cx += sepWidth;
      }
    }
  }
  return { items, separators };
}

interface LayoutAttempt {
  measured: MeasuredItem[];
  gap: number;
  total: number;
}

function measureNormalAttempt(
  langs: readonly LanguageDefinition[],
  config: LanguageBarConfig,
  fontSize: number,
  tabHeight: number,
  sepWidth: number,
): LayoutAttempt {
  const gap = Math.max(2, Math.round(fontSize * 0.45));
  const measured = measureNormalItems(
    langs,
    config,
    fontSize,
    tabHeight,
    config.showFlags,
  );
  return {
    measured,
    gap,
    total: blockWidth(measured, config.style, gap, sepWidth),
  };
}

function fitFontToWidth(
  langs: readonly LanguageDefinition[],
  config: LanguageBarConfig,
  safeWidth: number,
  tabHeight: number,
  maxFont: number,
  minFont: number,
  sepWidth: number,
): LayoutAttempt | null {
  const minAttempt = measureNormalAttempt(
    langs,
    config,
    minFont,
    tabHeight,
    sepWidth,
  );
  if (minAttempt.total > safeWidth) {
    return null;
  }
  let best = minAttempt;
  let low = minFont;
  let high = maxFont;
  for (let iteration = 0; iteration < 18; iteration += 1) {
    if (high - low < 0.01) {
      break;
    }
    const mid = (low + high) / 2;
    const attempt = measureNormalAttempt(
      langs,
      config,
      mid,
      tabHeight,
      sepWidth,
    );
    if (attempt.total <= safeWidth) {
      best = attempt;
      low = mid;
    } else {
      high = mid;
    }
  }
  return best;
}

function measureCompactAttempt(
  langs: readonly LanguageDefinition[],
  config: LanguageBarConfig,
  fontSize: number,
  tabHeight: number,
  showFlags: boolean,
  labels: readonly string[],
  sepWidth: number,
): LayoutAttempt {
  const measured = measureCompactItems(
    langs,
    config,
    fontSize,
    tabHeight,
    showFlags,
    labels,
  );
  return {
    measured,
    gap: COMPACT_GAP,
    total: blockWidth(measured, config.style, COMPACT_GAP, sepWidth),
  };
}

function truncateCompactAttempt(
  langs: readonly LanguageDefinition[],
  config: LanguageBarConfig,
  fontSize: number,
  tabHeight: number,
  showFlags: boolean,
  labels: readonly string[],
  sepWidth: number,
  safeWidth: number,
): LayoutAttempt {
  const limits = labels.map(label => label.length);
  const buildAttempt = (): LayoutAttempt =>
    measureCompactAttempt(
      langs,
      config,
      fontSize,
      tabHeight,
      showFlags,
      labels.map((label, index) =>
        truncateLabel(label, limits[index] ?? label.length),
      ),
      sepWidth,
    );
  let attempt = buildAttempt();
  let guard = limits.reduce((sum, limit) => sum + limit, 0) + 1;
  while (attempt.total > safeWidth && guard > 0) {
    let targetIndex = -1;
    let widest = -1;
    for (let index = 0; index < attempt.measured.length; index += 1) {
      const item = attempt.measured[index]!;
      if ((limits[index] ?? 0) > 1 && item.contentWidth > widest) {
        widest = item.contentWidth;
        targetIndex = index;
      }
    }
    if (targetIndex < 0) {
      break;
    }
    limits[targetIndex] = (limits[targetIndex] ?? 1) - 1;
    attempt = buildAttempt();
    guard -= 1;
  }
  return attempt;
}

function scaleCompactAttempt(
  attempt: LayoutAttempt,
  config: LanguageBarConfig,
  sepWidth: number,
  safeWidth: number,
): LayoutAttempt {
  if (attempt.total <= safeWidth) {
    return attempt;
  }
  const count = attempt.measured.length;
  const gapsTotal =
    COMPACT_GAP * Math.max(0, count - 1) +
    (config.style === 'flags-pipes' ? sepWidth * Math.max(0, count - 1) : 0);
  const available = Math.max(0, safeWidth - gapsTotal);
  const scale = attempt.total > 0 ? available / attempt.total : 0;
  const measured = attempt.measured.map(item => ({
    ...item,
    contentWidth: Math.max(0, Math.floor(item.contentWidth * scale)),
  }));
  return {
    measured,
    gap: attempt.gap,
    total: blockWidth(measured, config.style, attempt.gap, sepWidth),
  };
}

function computeCompactAttempt(
  langs: readonly LanguageDefinition[],
  config: LanguageBarConfig,
  fontSize: number,
  tabHeight: number,
  labels: readonly string[],
  sepWidth: number,
  safeWidth: number,
): LayoutAttempt {
  let showFlags = config.showFlags;
  let attempt = measureCompactAttempt(
    langs,
    config,
    fontSize,
    tabHeight,
    showFlags,
    labels,
    sepWidth,
  );
  if (attempt.total > safeWidth && showFlags) {
    showFlags = false;
    attempt = measureCompactAttempt(
      langs,
      config,
      fontSize,
      tabHeight,
      showFlags,
      labels,
      sepWidth,
    );
  }
  if (attempt.total > safeWidth) {
    attempt = truncateCompactAttempt(
      langs,
      config,
      fontSize,
      tabHeight,
      showFlags,
      labels,
      sepWidth,
      safeWidth,
    );
  }
  return scaleCompactAttempt(attempt, config, sepWidth, safeWidth);
}

function safePositive(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function compactSeparationWidth(
  style: LanguageBarStyleId,
  fallback: number,
): number {
  return style === 'flags-pipes' ? COMPACT_SEP_WIDTH : fallback;
}

export function computeLanguageBarLayout(
  config: Partial<LanguageBarConfig>,
  width: number,
  height: number,
  fontSize: number,
): LanguageBarLayoutResult {
  const normalized = normalizeLanguageBarConfig(config);
  const langs = getVisibleLanguageDefinitions(normalized);
  if (langs.length === 0) {
    return { items: [], separators: [] };
  }

  const safeWidth = safePositive(width);
  const safeHeight = safePositive(height);
  const fs = resolvePositiveFontSize(fontSize);
  const tabHeight = Math.max(2, Math.round(safeHeight * 0.72));
  const tabY = Math.round((safeHeight - tabHeight) / 2);
  const sepWidth = 2;
  const sepHeight = Math.max(2, Math.round(tabHeight * 0.9));

  const normalAttempt = measureNormalAttempt(
    langs,
    normalized,
    fs,
    tabHeight,
    sepWidth,
  );
  if (safeWidth <= 0 || normalAttempt.total <= safeWidth) {
    const startX = computeStartX(safeWidth, normalAttempt.total);
    return buildLayoutItems(
      normalAttempt.measured,
      normalized,
      startX,
      tabY,
      tabHeight,
      normalAttempt.gap,
      sepWidth,
      sepHeight,
      safeHeight,
    );
  }

  // La barra è più stretta del contenuto: prima si riduce il font in modo
  // deterministico, poi si compatta il padding e infine si tronca con ellissi.
  const minFont = Math.min(fs, MIN_FIT_FONT_SIZE);
  const scaledAttempt = fitFontToWidth(
    langs,
    normalized,
    safeWidth,
    tabHeight,
    fs,
    minFont,
    sepWidth,
  );
  if (scaledAttempt) {
    const startX = computeStartX(safeWidth, scaledAttempt.total);
    return buildLayoutItems(
      scaledAttempt.measured,
      normalized,
      startX,
      tabY,
      tabHeight,
      scaledAttempt.gap,
      sepWidth,
      sepHeight,
      safeHeight,
    );
  }

  const compactSepWidth = compactSeparationWidth(normalized.style, sepWidth);
  const baseLabels = langs.map(def => getLanguageBarLabel(def, normalized));
  const compactAttempt = computeCompactAttempt(
    langs,
    normalized,
    minFont,
    tabHeight,
    baseLabels,
    compactSepWidth,
    safeWidth,
  );
  const startX = computeStartX(safeWidth, compactAttempt.total);
  return buildLayoutItems(
    compactAttempt.measured,
    normalized,
    startX,
    tabY,
    tabHeight,
    compactAttempt.gap,
    compactSepWidth,
    sepHeight,
    safeHeight,
  );
}

/* ------------------------------------------------------------------ */
/* Immagini tab (renderer canvas 2D)                                  */
/* ------------------------------------------------------------------ */

export interface LanguageBarTabImage {
  lang: LanguageCode;
  label: string;
  anchorId: string;
  width: number;
  height: number;
  dataUrl: string;
}

const IMAGE_SCALE = 2;

function createCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !document.createElement) {
    return null;
  }
  return document.createElement('canvas');
}

function getCanvasContext(
  canvas: HTMLCanvasElement,
): CanvasRenderingContext2D | null {
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  if (w <= 0 || h <= 0) {
    return;
  }
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points: number,
  rot: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = -Math.PI / 2 + rot + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outer : inner;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
  ctx.fill();
}

function drawFlag(
  ctx: CanvasRenderingContext2D,
  def: LanguageDefinition,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const w = width;
  const h = height;
  const third = w / 3;
  switch (def.code) {
    case 'it':
      ctx.fillStyle = '#009246';
      ctx.fillRect(x, y, third, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + third, y, third, h);
      ctx.fillStyle = '#ce2b37';
      ctx.fillRect(x + 2 * third, y, w - 2 * third, h);
      break;
    case 'fr':
      ctx.fillStyle = '#0055a4';
      ctx.fillRect(x, y, third, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + third, y, third, h);
      ctx.fillStyle = '#ef4135';
      ctx.fillRect(x + 2 * third, y, w - 2 * third, h);
      break;
    case 'de': {
      const th = h / 3;
      ctx.fillStyle = '#000000';
      ctx.fillRect(x, y, w, th);
      ctx.fillStyle = '#dd0000';
      ctx.fillRect(x, y + th, w, th);
      ctx.fillStyle = '#ffce00';
      ctx.fillRect(x, y + 2 * th, w, h - 2 * th);
      break;
    }
    case 'es': {
      const top = Math.round(h * 0.25);
      const mid = Math.round(h * 0.5);
      ctx.fillStyle = '#aa151b';
      ctx.fillRect(x, y, w, top);
      ctx.fillStyle = '#f1bf00';
      ctx.fillRect(x, y + top, w, mid);
      ctx.fillRect(x, y + top + mid, w, h - top - mid);
      break;
    }
    case 'zh': {
      ctx.fillStyle = '#ee1c25';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#ffff00';
      drawStar(ctx, x + w * 0.16, y + h * 0.26, w * 0.17, w * 0.085, 5, 0);
      const starPositions: [number, number][] = [
        [0.35, 0.08],
        [0.42, 0.3],
        [0.39, 0.52],
        [0.32, 0.37],
      ];
      for (const [dx, dy] of starPositions) {
        const angle = Math.atan2(
          y + h * 0.26 - (y + dy * h),
          x + w * 0.16 - (x + dx * w),
        );
        drawStar(ctx, x + dx * w, y + dy * h, w * 0.075, w * 0.0375, 5, angle);
      }
      break;
    }
    case 'en': {
      // Union Jack semplificata: campo blu, croci e saltiri bianchi/rossi.
      ctx.fillStyle = '#012169';
      ctx.fillRect(x, y, w, h);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const thick = h * 0.22;
      const thin = h * 0.11;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = thick;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y);
      ctx.stroke();
      ctx.fillRect(cx - thick / 2, y, thick, h);
      ctx.fillRect(x, cy - thick / 2, w, thick);
      ctx.strokeStyle = '#c8102e';
      ctx.lineWidth = thin;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y);
      ctx.stroke();
      ctx.fillStyle = '#c8102e';
      ctx.fillRect(cx - thin / 2, y, thin, h);
      ctx.fillRect(x, cy - thin / 2, w, thin);
      break;
    }
    default: {
      // Nessuna bandiera definita per questo codice: area vuota.
      break;
    }
  }
}

function fillStyle(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color;
}

function drawTabFill(
  ctx: CanvasRenderingContext2D,
  active: boolean,
  config: LanguageBarConfig,
  fill: string,
  tabWidth: number,
  tabHeight: number,
  cornerRadius: number,
): void {
  const tabActive = active && !languageBarUsesContainerBackground(config.style);
  if (tabActive) {
    fillStyle(ctx, config.activeColor);
    drawRoundRect(ctx, 0, 0, tabWidth, tabHeight, cornerRadius);
    ctx.fill();
  } else if (fill !== 'transparent' && fill !== '') {
    fillStyle(ctx, fill);
    drawRoundRect(ctx, 0, 0, tabWidth, tabHeight, cornerRadius);
    ctx.fill();
  }
}

function drawTabStroke(
  ctx: CanvasRenderingContext2D,
  stroke: string,
  strokeWidth: number,
  borderStyle: string,
  tabWidth: number,
  tabHeight: number,
  cornerRadius: number,
): void {
  if (strokeWidth <= 0 || borderStyle === 'none') {
    return;
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = strokeWidth;
  if (borderStyle === 'dashed') {
    ctx.setLineDash([strokeWidth * 2, strokeWidth * 2]);
  } else if (borderStyle === 'dotted') {
    ctx.setLineDash([Math.max(1, strokeWidth), Math.max(1, strokeWidth)]);
  } else {
    ctx.setLineDash([]);
  }
  drawRoundRect(
    ctx,
    strokeWidth / 2,
    strokeWidth / 2,
    tabWidth - strokeWidth,
    tabHeight - strokeWidth,
    Math.max(0, cornerRadius - strokeWidth / 2),
  );
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawTabUnderline(
  ctx: CanvasRenderingContext2D,
  active: boolean,
  config: LanguageBarConfig,
  label: string,
  textX: number,
  tabHeight: number,
  fontSize: number,
): void {
  if (config.style !== 'underline' || !active) {
    return;
  }
  const underlineY = tabHeight - Math.max(1, Math.round(fontSize * 0.2));
  fillStyle(ctx, config.activeColor);
  ctx.fillRect(
    textX,
    underlineY,
    Math.max(0, ctx.measureText(label).width),
    Math.max(1, Math.round(fontSize * 0.2)),
  );
}

interface TabDrawParams {
  fill: string;
  stroke: string;
  strokeWidth: number;
  borderStyle: string;
  cornerRadius: number;
  fontSize: number;
  fontWeight: string;
  fontFamily: string;
  textColor: string;
  padX: number;
  flagWidth: number;
  flagHeight: number;
  flagTextGap: number;
}

function resolveTabDrawParams(
  element: CanvasElement,
  active: boolean,
  config: LanguageBarConfig,
  tabHeight: number,
  item: LanguageBarLayoutItem,
): TabDrawParams {
  const fill = element.fill ?? 'transparent';
  const stroke = element.stroke ?? 'transparent';
  const strokeWidth =
    typeof element.strokeWidth === 'number' ? element.strokeWidth : 0;
  const borderStyle = element.borderStyle ?? 'none';
  const cornerRadius =
    typeof element.cornerRadius === 'number' ? element.cornerRadius : 0;
  const fontSize = item.fontSize;
  const fontWeight = resolveFontWeight(element.fontWeight);
  const fontFamily = resolveFontFamily(element.fontFamily);
  const textColor = active
    ? resolveLanguageBarActiveTextColor(config)
    : (element.color ?? '#0f172a');
  const padX = item.paddingX;
  const flag = getLanguageBarFlagSize(fontSize, tabHeight);
  const flagTextGap = item.flagGap;
  return {
    fill,
    stroke,
    strokeWidth,
    borderStyle,
    cornerRadius,
    fontSize,
    fontWeight,
    fontFamily,
    textColor,
    padX,
    flagWidth: flag.width,
    flagHeight: flag.height,
    flagTextGap,
  };
}

function drawSingleTab(
  ctx: CanvasRenderingContext2D,
  def: LanguageDefinition,
  config: LanguageBarConfig,
  element: CanvasElement,
  tabWidth: number,
  tabHeight: number,
  item: LanguageBarLayoutItem,
): void {
  const active = def.code === config.activeLanguage;
  const label = item.label;
  const params = resolveTabDrawParams(element, active, config, tabHeight, item);
  const defaults = languageBarStyleDefaults(config.style);
  const inactiveFill =
    !active && config.style === 'soft-buttons' && defaults.inactiveTabBg
      ? defaults.inactiveTabBg
      : params.fill;

  drawTabFill(
    ctx,
    active,
    config,
    inactiveFill,
    tabWidth,
    tabHeight,
    params.cornerRadius,
  );
  drawTabStroke(
    ctx,
    params.stroke,
    params.strokeWidth,
    params.borderStyle,
    tabWidth,
    tabHeight,
    params.cornerRadius,
  );

  // Imposta il font prima di misurare/disegnare (underline e fillText).
  ctx.font = `${params.fontWeight} ${params.fontSize}px ${params.fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  // Bandierina (primitive canvas, nessun caricamento immagine)
  let cursorX = params.padX;
  if (config.showFlags) {
    drawFlag(
      ctx,
      def,
      cursorX,
      Math.round((tabHeight - params.flagHeight) / 2),
      params.flagWidth,
      params.flagHeight,
    );
    cursorX += params.flagWidth + params.flagTextGap;
  }

  drawTabUnderline(
    ctx,
    active,
    config,
    label,
    cursorX,
    tabHeight,
    params.fontSize,
  );

  // Etichetta
  fillStyle(ctx, params.textColor);
  ctx.fillText(label, cursorX, Math.round(tabHeight / 2));
}

const MAX_LANGUAGE_BAR_DIMENSION = 4096;
const FALLBACK_LANGUAGE_BAR_WIDTH = 250;
const FALLBACK_LANGUAGE_BAR_HEIGHT = 36;

function safeLanguageBarDimension(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(value, MAX_LANGUAGE_BAR_DIMENSION);
}

export function buildLanguageBarTabImages(
  element: CanvasElement,
): LanguageBarTabImage[] {
  const canvas = createCanvas();
  if (!canvas) {
    return [];
  }
  const ctx = getCanvasContext(canvas);
  if (!ctx) {
    return [];
  }

  const config = normalizeLanguageBarConfig(element.languageBar);
  const safeWidth = safeLanguageBarDimension(
    element.width,
    FALLBACK_LANGUAGE_BAR_WIDTH,
  );
  const safeHeight = safeLanguageBarDimension(
    element.height,
    FALLBACK_LANGUAGE_BAR_HEIGHT,
  );
  const fontSize = resolvePositiveFontSize(element.fontSize);
  const layout = computeLanguageBarLayout(
    config,
    safeWidth,
    safeHeight,
    fontSize,
  );
  if (layout.items.length === 0) {
    return [];
  }

  const results: LanguageBarTabImage[] = [];
  for (const item of layout.items) {
    const def = getLanguageDefinition(item.lang);
    const tabWidth = Math.max(
      1,
      Math.round(
        safeLanguageBarDimension(item.width, FALLBACK_LANGUAGE_BAR_WIDTH),
      ),
    );
    const tabHeight = Math.max(
      1,
      Math.round(
        safeLanguageBarDimension(item.height, FALLBACK_LANGUAGE_BAR_HEIGHT),
      ),
    );
    canvas.width = tabWidth * IMAGE_SCALE;
    canvas.height = tabHeight * IMAGE_SCALE;
    ctx.save();
    ctx.scale(IMAGE_SCALE, IMAGE_SCALE);
    ctx.clearRect(0, 0, tabWidth, tabHeight);
    if (def) {
      drawSingleTab(ctx, def, config, element, tabWidth, tabHeight, item);
    }
    ctx.restore();
    results.push({
      lang: item.lang,
      label: item.label,
      anchorId: def?.anchorId ?? `lang-${item.lang}`,
      width: tabWidth,
      height: tabHeight,
      dataUrl: canvas.toDataURL('image/png'),
    });
  }
  return results;
}
