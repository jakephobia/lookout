/* LOOKOUT — Simulatore approssimato di Outlook Desktop (W18, PR-18).
 *
 * Funzioni pure per:
 * - rilevare gli effetti che Outlook Desktop non supporta nell'HTML
 *   compilato, riusando codici e frasi del safeOutlookValidator;
 * - preparare una copia dell'HTML per la sola anteprima simulata:
 *   angoli squadrati, niente ombre/trasparenze/trasformazioni, colonne
 *   flex/grid linearizzate in blocchi e immagini non caricabili sostituite
 *   da un segnaposto con testo alternativo.
 *
 * L'export reale non usa queste trasformazioni: restano confinate
 * all'anteprima del modal.
 */

import {
  VALIDATION_CODES,
  getFriendlyIssue,
} from '../compiler/safeOutlookValidator';
import type { ValidationIssue } from '../compiler/types';
import { escapeHtml } from './htmlEscape';
import { classifyImageSrc } from './urlPolicy';

export const OUTLOOK_SIMULATION_WIDTH_PX = 600;

export type OutlookEffectId =
  | 'border-radius'
  | 'box-shadow'
  | 'text-shadow'
  | 'gradient'
  | 'flex-grid'
  | 'transform'
  | 'position'
  | 'object-fit'
  | 'opacity';

export interface OutlookEffectWarning {
  id: OutlookEffectId;
  /** Etichetta breve in italiano semplice (D17). */
  label: string;
  title: string;
  suggestion: string;
}

interface CssDeclaration {
  property: string;
  value: string;
}

interface TransformedDeclaration {
  property: string;
  value: string;
}

const EFFECT_ORDER: readonly OutlookEffectId[] = [
  'border-radius',
  'box-shadow',
  'text-shadow',
  'gradient',
  'flex-grid',
  'transform',
  'position',
  'object-fit',
  'opacity',
];

const EFFECT_LABELS: Record<OutlookEffectId, string> = {
  'border-radius': 'Angoli arrotondati',
  'box-shadow': 'Ombra degli elementi',
  'text-shadow': 'Ombra del testo',
  gradient: 'Sfondo sfumato',
  'flex-grid': 'Colonne affiancate',
  transform: 'Rotazione o trasformazione',
  position: 'Elementi spostati fuori posto',
  'object-fit': 'Ritaglio immagine',
  opacity: 'Trasparenza',
};

const EFFECT_CODES: Record<OutlookEffectId, string> = {
  'border-radius': VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED,
  'box-shadow': VALIDATION_CODES.BOX_SHADOW_NOT_SUPPORTED,
  'text-shadow': VALIDATION_CODES.TEXT_SHADOW_NOT_SUPPORTED,
  gradient: VALIDATION_CODES.GRADIENT_NOT_SUPPORTED,
  'flex-grid': VALIDATION_CODES.FLEX_GRID_NOT_SUPPORTED,
  transform: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
  position: VALIDATION_CODES.POSITION_NOT_SUPPORTED,
  'object-fit': VALIDATION_CODES.OBJECT_FIT_NOT_SUPPORTED,
  opacity: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
};

const EFFECT_MESSAGES: Partial<Record<OutlookEffectId, string>> = {
  transform: 'La rotazione non è esportata in Outlook Desktop.',
  opacity: 'La trasparenza non è esportata in Outlook Desktop.',
};

const ZERO_LENGTH_PATTERN = /^0(?:[a-z%]+)?$/i;
const IMPORTANT_PATTERN = /\s*!important\s*$/i;
const GRADIENT_PATTERN = /gradient\(/i;
const COLOR_PATTERN = /(#[0-9a-f]{3,8}|rgba?\([^)]*\))/i;
const DISPLAY_FLEX_GRID_PATTERN = /(?:flex|grid)/i;
const DIMENSION_PATTERN = /^\d+(?:\.\d+)?$/;
const STYLE_ATTRIBUTE_PATTERN = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const STYLE_BLOCK_PATTERN = /<style\b([^>]*)>([\s\S]*?)<\/style>/gi;
const IMAGE_TAG_PATTERN = /<img\b([^>]*?)\/?>/gi;
const CSS_DECLARATION_PATTERN = /([a-zA-Z-]+)\s*:\s*([^;{}]+?)(?=\s*(?:;|}))/g;

const FALLBACK_IMAGE_BACKGROUND = '#e2e8f0';
const FALLBACK_IMAGE_BORDER = '#94a3b8';
const FALLBACK_IMAGE_TEXT = '#475569';
const FALLBACK_IMAGE_MIN_HEIGHT = '96px';
const FALLBACK_IMAGE_DEFAULT_LABEL = 'Immagine non disponibile';
const FALLBACK_IMAGE_DEFAULT_ALT = 'Immagine';

const SIMULATION_OVERRIDE_STYLE =
  '<style data-outlook-simulation="true">' +
  '* { border-radius: 0 !important; box-shadow: none !important; ' +
  'text-shadow: none !important; transform: none !important; }' +
  '</style>';

const DROPPED_LAYOUT_PROPERTIES = new Set([
  'justify-content',
  'justify-items',
  'justify-self',
  'align-items',
  'align-content',
  'gap',
  'row-gap',
  'column-gap',
]);

const DROPPED_SIMULATION_PROPERTIES = new Set([
  'border-radius',
  'box-shadow',
  'text-shadow',
  'object-fit',
]);

function normalizeCssValue(value: string): string {
  return value.replace(IMPORTANT_PATTERN, '').trim().toLowerCase();
}

function isZeroLengthList(value: string): boolean {
  const tokens = value.split(/\s+/).filter(Boolean);
  return (
    tokens.length > 0 && tokens.every(token => ZERO_LENGTH_PATTERN.test(token))
  );
}

function isLayoutProperty(property: string): boolean {
  return (
    property.startsWith('flex') ||
    property.startsWith('grid') ||
    DROPPED_LAYOUT_PROPERTIES.has(property)
  );
}

const EFFECT_PREDICATES: Record<
  OutlookEffectId,
  (property: string, value: string) => boolean
> = {
  'border-radius': (property, value) =>
    property === 'border-radius' && !isZeroLengthList(value),
  'box-shadow': (property, value) =>
    property === 'box-shadow' && value !== 'none',
  'text-shadow': (property, value) =>
    property === 'text-shadow' && value !== 'none',
  gradient: (property, value) =>
    (property === 'background' || property === 'background-image') &&
    GRADIENT_PATTERN.test(value),
  'flex-grid': (property, value) =>
    property === 'display' && DISPLAY_FLEX_GRID_PATTERN.test(value),
  transform: (property, value) => property === 'transform' && value !== 'none',
  position: (property, value) =>
    property === 'position' && (value === 'absolute' || value === 'fixed'),
  'object-fit': (property, value) =>
    property === 'object-fit' && value !== 'fill' && value !== 'none',
  opacity: (property, value) => {
    if (property !== 'opacity') {
      return false;
    }
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) && parsed < 1;
  },
};

function parseDeclaration(raw: string): CssDeclaration | null {
  const colonIndex = raw.indexOf(':');
  if (colonIndex <= 0) {
    return null;
  }
  const property = raw.slice(0, colonIndex).trim().toLowerCase();
  const value = normalizeCssValue(raw.slice(colonIndex + 1));
  if (property === '' || value === '') {
    return null;
  }
  return { property, value };
}

function parseInlineDeclarations(style: string): CssDeclaration[] {
  const declarations: CssDeclaration[] = [];
  for (const raw of style.split(';')) {
    const declaration = parseDeclaration(raw);
    if (declaration) {
      declarations.push(declaration);
    }
  }
  return declarations;
}

function parseStyleBlockDeclarations(css: string): CssDeclaration[] {
  const declarations: CssDeclaration[] = [];
  const pattern = new RegExp(CSS_DECLARATION_PATTERN.source, 'g');
  for (const match of css.matchAll(pattern)) {
    const property = (match[1] ?? '').trim().toLowerCase();
    const value = normalizeCssValue(match[2] ?? '');
    if (property !== '' && value !== '') {
      declarations.push({ property, value });
    }
  }
  return declarations;
}

function collectCssDeclarations(html: string): CssDeclaration[] {
  const declarations: CssDeclaration[] = [];
  const styleAttributePattern = new RegExp(
    STYLE_ATTRIBUTE_PATTERN.source,
    'gi',
  );
  for (const match of html.matchAll(styleAttributePattern)) {
    declarations.push(...parseInlineDeclarations(match[1] ?? match[2] ?? ''));
  }
  const styleBlockPattern = new RegExp(STYLE_BLOCK_PATTERN.source, 'gi');
  for (const match of html.matchAll(styleBlockPattern)) {
    declarations.push(...parseStyleBlockDeclarations(match[2] ?? ''));
  }
  return declarations;
}

/**
 * Elenca gli effetti presenti nell'HTML che Outlook Desktop non supporta.
 * L'ordine è stabile e coincide con EFFECT_ORDER.
 */
export function detectOutlookEffects(html: string): OutlookEffectId[] {
  const declarations = collectCssDeclarations(html);
  const detected = new Set<OutlookEffectId>();
  for (const declaration of declarations) {
    for (const effectId of EFFECT_ORDER) {
      if (
        EFFECT_PREDICATES[effectId](declaration.property, declaration.value)
      ) {
        detected.add(effectId);
      }
    }
  }
  return EFFECT_ORDER.filter(effectId => detected.has(effectId));
}

function effectFromIssueCode(code: string): OutlookEffectId | null {
  switch (code) {
    case VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED:
      return 'border-radius';
    case VALIDATION_CODES.BOX_SHADOW_NOT_SUPPORTED:
      return 'box-shadow';
    case VALIDATION_CODES.TEXT_SHADOW_NOT_SUPPORTED:
      return 'text-shadow';
    case VALIDATION_CODES.GRADIENT_NOT_SUPPORTED:
      return 'gradient';
    case VALIDATION_CODES.FLEX_GRID_NOT_SUPPORTED:
      return 'flex-grid';
    case VALIDATION_CODES.POSITION_NOT_SUPPORTED:
      return 'position';
    case VALIDATION_CODES.OBJECT_FIT_NOT_SUPPORTED:
      return 'object-fit';
    default:
      return null;
  }
}

function effectFromIssue(issue: ValidationIssue): OutlookEffectId | null {
  if (issue.code === VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED) {
    const message = issue.message.toLowerCase();
    if (message.includes('rotazione')) {
      return 'transform';
    }
    if (message.includes('trasparenza')) {
      return 'opacity';
    }
    return null;
  }
  return effectFromIssueCode(issue.code);
}

function warningFromEffect(effectId: OutlookEffectId): OutlookEffectWarning {
  const friendly = getFriendlyIssue({
    elementId: 'simulation',
    type: 'WARNING',
    code: EFFECT_CODES[effectId],
    message: EFFECT_MESSAGES[effectId] ?? '',
    fixHint: '',
  });
  return {
    id: effectId,
    label: EFFECT_LABELS[effectId],
    title: friendly.title,
    suggestion: friendly.suggestion,
  };
}

/**
 * Unisce gli effetti rilevati nell'HTML con quelli segnalati dal
 * safeOutlookValidator, senza duplicati e con le stesse frasi semplici.
 */
export function collectOutlookSimulatorWarnings(
  html: string,
  issues: readonly ValidationIssue[] = [],
): OutlookEffectWarning[] {
  const detected = new Set<OutlookEffectId>(detectOutlookEffects(html));
  for (const issue of issues) {
    const effectId = effectFromIssue(issue);
    if (effectId) {
      detected.add(effectId);
    }
  }
  return EFFECT_ORDER.filter(effectId => detected.has(effectId)).map(
    warningFromEffect,
  );
}

function isLinearizedDisplay(value: string): boolean {
  return DISPLAY_FLEX_GRID_PATTERN.test(value);
}

function isAbsolutePosition(value: string): boolean {
  return value === 'absolute' || value === 'fixed';
}

function shouldDropOpacity(value: string): boolean {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed < 1;
}
interface DeclarationMatchResult {
  matched: boolean;
  declaration: TransformedDeclaration | null;
}

const NOT_MATCHED: DeclarationMatchResult = {
  matched: false,
  declaration: null,
};

function matchedDeclaration(
  declaration: TransformedDeclaration | null,
): DeclarationMatchResult {
  return { matched: true, declaration };
}

function keepOriginalDeclaration(
  property: string,
  rawValue: string,
): TransformedDeclaration {
  return { property, value: rawValue.trim() };
}

function transformTransformProperty(
  property: string,
  rawValue: string,
  value: string,
): DeclarationMatchResult {
  if (property !== 'transform') {
    return NOT_MATCHED;
  }
  return matchedDeclaration(
    value === 'none' ? keepOriginalDeclaration(property, rawValue) : null,
  );
}

function transformOpacityProperty(
  property: string,
  rawValue: string,
  value: string,
): DeclarationMatchResult {
  if (property !== 'opacity') {
    return NOT_MATCHED;
  }
  return matchedDeclaration(
    shouldDropOpacity(value)
      ? null
      : keepOriginalDeclaration(property, rawValue),
  );
}

function transformDisplayProperty(
  property: string,
  value: string,
): DeclarationMatchResult {
  if (property !== 'display') {
    return NOT_MATCHED;
  }
  if (!isLinearizedDisplay(value)) {
    return NOT_MATCHED;
  }
  return matchedDeclaration({ property: 'display', value: 'block' });
}

function transformPositionProperty(
  property: string,
  value: string,
): DeclarationMatchResult {
  if (property !== 'position') {
    return NOT_MATCHED;
  }
  if (!isAbsolutePosition(value)) {
    return NOT_MATCHED;
  }
  return matchedDeclaration({ property: 'position', value: 'static' });
}

function transformGradient(
  property: string,
  value: string,
): DeclarationMatchResult {
  if (property !== 'background' && property !== 'background-image') {
    return NOT_MATCHED;
  }
  if (!GRADIENT_PATTERN.test(value)) {
    return NOT_MATCHED;
  }
  if (property === 'background-image') {
    return matchedDeclaration(null);
  }
  const gradientIndex = value.indexOf('gradient(');
  const prefix = value.slice(0, Math.max(gradientIndex, 0));
  const color = COLOR_PATTERN.exec(prefix)?.[1];
  return matchedDeclaration(
    color ? { property: 'background-color', value: color } : null,
  );
}

function transformDeclaration(
  property: string,
  rawValue: string,
): TransformedDeclaration | null {
  if (DROPPED_SIMULATION_PROPERTIES.has(property)) {
    return null;
  }
  const value = normalizeCssValue(rawValue);
  const matches = [
    transformTransformProperty(property, rawValue, value),
    transformOpacityProperty(property, rawValue, value),
    transformDisplayProperty(property, value),
    transformPositionProperty(property, value),
    transformGradient(property, value),
  ];
  for (const match of matches) {
    if (match.matched) {
      return match.declaration;
    }
  }
  if (isLayoutProperty(property)) {
    return null;
  }
  return keepOriginalDeclaration(property, rawValue);
}
function transformInlineStyle(style: string): string {
  const output: string[] = [];
  for (const raw of style.split(';')) {
    const declaration = raw.trim();
    const colonIndex = declaration.indexOf(':');
    if (colonIndex <= 0) {
      if (declaration !== '') {
        output.push(declaration);
      }
      continue;
    }
    const property = declaration.slice(0, colonIndex).trim().toLowerCase();
    const value = declaration.slice(colonIndex + 1).trim();
    const transformed = transformDeclaration(property, value);
    if (transformed) {
      output.push(`${transformed.property}: ${transformed.value}`);
    }
  }
  return output.join('; ');
}

function transformCssText(css: string): string {
  const pattern = new RegExp(CSS_DECLARATION_PATTERN.source, 'g');
  return css.replace(pattern, (match, property: string, value: string) => {
    const transformed = transformDeclaration(
      property.toLowerCase(),
      value.trim(),
    );
    if (!transformed) {
      return '';
    }
    if (
      transformed.property === property.toLowerCase() &&
      transformed.value === value.trim()
    ) {
      return match;
    }
    return `${transformed.property}: ${transformed.value}`;
  });
}

function transformInlineStyles(html: string): string {
  const pattern = new RegExp(STYLE_ATTRIBUTE_PATTERN.source, 'gi');
  return html.replace(
    pattern,
    (
      _match,
      doubleQuoted: string | undefined,
      singleQuoted: string | undefined,
    ) => {
      const raw = doubleQuoted ?? singleQuoted ?? '';
      const quote = typeof doubleQuoted === 'string' ? '"' : "'";
      return `style=${quote}${transformInlineStyle(raw)}${quote}`;
    },
  );
}

function transformStyleBlocks(html: string): string {
  const pattern = new RegExp(STYLE_BLOCK_PATTERN.source, 'gi');
  return html.replace(
    pattern,
    (_match, attributes: string, css: string) =>
      `<style${attributes}>${transformCssText(css)}</style>`,
  );
}

function readHtmlAttribute(attributes: string, name: string): string | null {
  const pattern = new RegExp(
    `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    'i',
  );
  const match = pattern.exec(attributes);
  if (!match) {
    return null;
  }
  return match[1] ?? match[2] ?? match[3] ?? null;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function cssDimension(value: string | null, fallback: string): string {
  if (value === null || !DIMENSION_PATTERN.test(value.trim())) {
    return fallback;
  }
  return `${value.trim()}px`;
}

function buildImagePlaceholder(attributes: string): string {
  const rawAlt = readHtmlAttribute(attributes, 'alt') ?? '';
  const alt = decodeHtmlEntities(rawAlt).trim();
  const label = alt === '' ? FALLBACK_IMAGE_DEFAULT_LABEL : alt;
  const width = cssDimension(readHtmlAttribute(attributes, 'width'), '100%');
  const height = cssDimension(
    readHtmlAttribute(attributes, 'height'),
    FALLBACK_IMAGE_MIN_HEIGHT,
  );
  const safeLabel = escapeHtml(label);
  return (
    '<div role="img" ' +
    `aria-label="${safeLabel}" ` +
    'style="display:block;box-sizing:border-box;' +
    `width:${width};min-height:${height};padding:16px;` +
    `background-color:${FALLBACK_IMAGE_BACKGROUND};` +
    `border:1px dashed ${FALLBACK_IMAGE_BORDER};` +
    `color:${FALLBACK_IMAGE_TEXT};` +
    'font-family:Arial,Helvetica,sans-serif;font-size:13px;' +
    'line-height:1.4;text-align:center;">' +
    `${safeLabel}</div>`
  );
}

function ensureAltAttribute(attributes: string): string {
  if (/\balt\s*=/i.test(attributes)) {
    return attributes;
  }
  return `${attributes} alt="${FALLBACK_IMAGE_DEFAULT_ALT}"`;
}

function addImageFallbackStyle(attributes: string): string {
  const fallback =
    `background-color:${FALLBACK_IMAGE_BACKGROUND};` +
    `color:${FALLBACK_IMAGE_TEXT}`;
  const stylePattern = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
  const match = stylePattern.exec(attributes);
  if (!match) {
    return `${attributes} style="${fallback}"`;
  }
  const existing = match[1] ?? match[2] ?? '';
  const merged = existing.trim() === '' ? fallback : `${fallback};${existing}`;
  const safeMerged = merged.replace(/"/g, '&quot;');
  return attributes.replace(stylePattern, `style="${safeMerged}"`);
}

function transformImages(html: string): string {
  const pattern = new RegExp(IMAGE_TAG_PATTERN.source, 'gi');
  return html.replace(pattern, (_match, attributes: string) => {
    const src = readHtmlAttribute(attributes, 'src');
    const kind = classifyImageSrc(src);
    const loadable = kind === 'https' || kind === 'http' || kind === 'relative';
    if (!loadable) {
      return buildImagePlaceholder(attributes);
    }
    const withAlt = ensureAltAttribute(attributes);
    return `<img${addImageFallbackStyle(withAlt)} />`;
  });
}

function injectSimulationStyle(html: string): string {
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${SIMULATION_OVERRIDE_STYLE}</head>`);
  }
  return `${SIMULATION_OVERRIDE_STYLE}${html}`;
}

/**
 * Prepara l'HTML da mostrare nell'anteprima simulata di Outlook Desktop.
 * Non modifica l'HTML esportato: restituisce una copia trasformata solo
 * per l'anteprima.
 */
export function buildOutlookSimulationHtml(html: string): string {
  const withoutStyleConstraints = transformStyleBlocks(html);
  const withoutInlineConstraints = transformInlineStyles(
    withoutStyleConstraints,
  );
  const withImageFallbacks = transformImages(withoutInlineConstraints);
  return injectSimulationStyle(withImageFallbacks);
}
