/* eslint-disable no-undefined */
/* LOOKOUT — Utility pure per il testo formattato a run.
 *
 * - I run sono dati JSON semplici (`TextRun`) salvati in `CanvasElement.richText`.
 * - `text`/`content` restano il plain text canonico: se `richText` manca o non
 *   coincide con il plain text, si ricade sul testo piatto.
 * - Le operazioni di stile lavorano su intervalli di caratteri [start, end),
 *   spezzano i run ai bordi e uniscono i run adiacenti con lo stesso stile.
 * - L'HTML prodotto usa solo escape e proprietà whitelisted Outlook-safe.
 */
import { normalizeFontFamily, sanitizeCssColor } from '../compiler/cssRules';
import type { TextRun } from '../store/types';
import { escapeHtml } from './htmlEscape';

export type TextRunStyle = Omit<TextRun, 'text'>;
export type ToggleableTextStyle = 'bold' | 'italic' | 'underline';

const MAX_FONT_SIZE = 512;
const MAX_FONT_FAMILY_LENGTH = 120;
const FONT_FAMILY_PATTERN = /^[a-zA-Z0-9\s,'"._-]+$/;
const UNSAFE_TOKEN_PATTERN = /url\s*\(|expression\s*\(|javascript:/i;
const TRAILING_BLANK_LINES = /(?:\n[ \t]*)+$/;

function isValidFontFamily(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_FONT_FAMILY_LENGTH ||
    UNSAFE_TOKEN_PATTERN.test(trimmed)
  ) {
    return false;
  }
  return FONT_FAMILY_PATTERN.test(trimmed);
}

function normalizeColor(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') {
    return undefined;
  }
  const sanitized = sanitizeCssColor(value, '');
  return sanitized === '' ? undefined : sanitized;
}

function normalizeFontSize(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }
  if (value <= 0 || value > MAX_FONT_SIZE) {
    return undefined;
  }
  return value;
}

/** Normalizza un singolo run scartando stili non validi e proprietà false. */
export function normalizeTextRun(run: TextRun): TextRun | null {
  if (!run || typeof run.text !== 'string' || run.text.length === 0) {
    return null;
  }
  const normalized: TextRun = { text: run.text };
  if (run.bold === true) {
    normalized.bold = true;
  }
  if (run.italic === true) {
    normalized.italic = true;
  }
  if (run.underline === true) {
    normalized.underline = true;
  }
  const color = normalizeColor(run.color);
  if (color) {
    normalized.color = color;
  }
  const fontSize = normalizeFontSize(run.fontSize);
  if (typeof fontSize === 'number') {
    normalized.fontSize = fontSize;
  }
  if (isValidFontFamily(run.fontFamily)) {
    normalized.fontFamily = run.fontFamily.trim();
  }
  return normalized;
}

function runStylesEqual(first: TextRun, second: TextRun): boolean {
  return (
    first.bold === second.bold &&
    first.italic === second.italic &&
    first.underline === second.underline &&
    first.color === second.color &&
    first.fontSize === second.fontSize &&
    first.fontFamily === second.fontFamily
  );
}

/** Normalizza i run, elimina quelli vuoti e unisce quelli adiacenti uguali. */
export function normalizeRichText(
  runs: readonly TextRun[] | null | undefined,
): TextRun[] {
  if (!Array.isArray(runs) || runs.length === 0) {
    return [];
  }
  const merged: TextRun[] = [];
  for (const raw of runs) {
    const run = normalizeTextRun(raw);
    if (!run) {
      continue;
    }
    const previous = merged[merged.length - 1];
    if (previous && runStylesEqual(previous, run)) {
      previous.text += run.text;
    } else {
      merged.push({ ...run });
    }
  }
  return merged;
}

export function richTextToPlainText(
  runs: readonly TextRun[] | null | undefined,
): string {
  if (!Array.isArray(runs) || runs.length === 0) {
    return '';
  }
  let plain = '';
  for (const run of runs) {
    if (run && typeof run.text === 'string') {
      plain += run.text;
    }
  }
  return plain;
}

export function plainTextToRichText(text: string): TextRun[] {
  return text.length > 0 ? [{ text }] : [];
}

/**
 * Restituisce i run effettivi per un elemento: usa `richText` solo se non
 * vuoto e se il suo plain text coincide con il testo canonico, altrimenti
 * converte il testo piatto in un unico run.
 */
export function resolveTextRuns(
  plainText: string,
  richText?: readonly TextRun[] | null,
): TextRun[] {
  if (Array.isArray(richText) && richText.length > 0) {
    const normalized = normalizeRichText(richText);
    if (
      normalized.length > 0 &&
      richTextToPlainText(normalized) === plainText
    ) {
      return normalized;
    }
  }
  return plainTextToRichText(plainText);
}

export function hasRichTextFormatting(
  runs: readonly TextRun[] | null | undefined,
): boolean {
  if (!Array.isArray(runs)) {
    return false;
  }
  return runs.some(
    run =>
      run.bold === true ||
      run.italic === true ||
      run.underline === true ||
      typeof run.color === 'string' ||
      typeof run.fontSize === 'number' ||
      typeof run.fontFamily === 'string',
  );
}

function clampRange(
  total: number,
  start: number,
  end: number,
): [number, number] {
  const safeStart = Number.isFinite(start) ? Math.trunc(start) : 0;
  const safeEnd = Number.isFinite(end) ? Math.trunc(end) : 0;
  const from = Math.min(total, Math.max(0, safeStart));
  const to = Math.min(total, Math.max(from, safeEnd));
  return [from, to];
}

function sliceRun(run: TextRun, from: number, to: number): TextRun | null {
  const text = run.text.slice(from, to);
  if (text.length === 0) {
    return null;
  }
  return { ...run, text };
}

// eslint-disable-next-line complexity
function applyStyleToRun(
  run: TextRun,
  patch: Partial<TextRunStyle>,
): TextRun | null {
  const next: TextRun = { ...run };
  if (Object.prototype.hasOwnProperty.call(patch, 'bold')) {
    if (patch.bold === true) {
      next.bold = true;
    } else {
      delete next.bold;
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'italic')) {
    if (patch.italic === true) {
      next.italic = true;
    } else {
      delete next.italic;
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'underline')) {
    if (patch.underline === true) {
      next.underline = true;
    } else {
      delete next.underline;
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'color')) {
    if (typeof patch.color === 'string') {
      next.color = patch.color;
    } else {
      delete next.color;
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'fontSize')) {
    if (typeof patch.fontSize === 'number') {
      next.fontSize = patch.fontSize;
    } else {
      delete next.fontSize;
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'fontFamily')) {
    if (typeof patch.fontFamily === 'string') {
      next.fontFamily = patch.fontFamily;
    } else {
      delete next.fontFamily;
    }
  }
  return normalizeTextRun(next);
}

/**
 * Applica (o rimuove, con valore undefined/false) uno stile all'intervallo
 * [start, end) spezzando i run ai bordi e ricompattando gli adiacenti.
 */
// eslint-disable-next-line complexity
export function applyTextStyle(
  runs: readonly TextRun[],
  start: number,
  end: number,
  patch: Partial<TextRunStyle>,
): TextRun[] {
  const normalized = normalizeRichText(runs);
  const total = richTextToPlainText(normalized).length;
  const [from, to] = clampRange(total, start, end);
  if (to <= from) {
    return normalized;
  }
  const result: TextRun[] = [];
  let position = 0;
  for (const run of normalized) {
    const runStart = position;
    const runEnd = position + run.text.length;
    position = runEnd;
    if (runEnd <= from || runStart >= to) {
      result.push({ ...run });
      continue;
    }
    if (runStart < from) {
      const left = sliceRun(run, 0, from - runStart);
      if (left) {
        result.push(left);
      }
    }
    const overlapStart = Math.max(from, runStart);
    const overlapEnd = Math.min(to, runEnd);
    const middle = sliceRun(
      run,
      overlapStart - runStart,
      overlapEnd - runStart,
    );
    if (middle) {
      const styled = applyStyleToRun(middle, patch);
      if (styled) {
        result.push(styled);
      }
    }
    if (runEnd > to) {
      const right = sliceRun(run, to - runStart, run.text.length);
      if (right) {
        result.push(right);
      }
    }
  }
  return normalizeRichText(result);
}

export function isStyleActiveOnRange(
  runs: readonly TextRun[],
  start: number,
  end: number,
  property: ToggleableTextStyle,
): boolean {
  const normalized = normalizeRichText(runs);
  const total = richTextToPlainText(normalized).length;
  const [from, to] = clampRange(total, start, end);
  if (to <= from) {
    return false;
  }
  let covered = 0;
  let position = 0;
  for (const run of normalized) {
    const runStart = position;
    const runEnd = position + run.text.length;
    position = runEnd;
    const overlapStart = Math.max(from, runStart);
    const overlapEnd = Math.min(to, runEnd);
    if (overlapEnd > overlapStart) {
      if (run[property] !== true) {
        return false;
      }
      covered += overlapEnd - overlapStart;
    }
  }
  return covered === to - from;
}

function styleOfRun(run: TextRun): TextRunStyle {
  const style: TextRunStyle = {};
  if (run.bold === true) {
    style.bold = true;
  }
  if (run.italic === true) {
    style.italic = true;
  }
  if (run.underline === true) {
    style.underline = true;
  }
  if (run.color) {
    style.color = run.color;
  }
  if (typeof run.fontSize === 'number') {
    style.fontSize = run.fontSize;
  }
  if (run.fontFamily) {
    style.fontFamily = run.fontFamily;
  }
  return style;
}

/**
 * Stile efficace al caret: guarda il carattere subito prima del caret
 * (oppure il primo carattere se il caret è all'inizio).
 */
export function getEffectiveStyleAtOffset(
  runs: readonly TextRun[],
  offset: number,
): TextRunStyle {
  const normalized = normalizeRichText(runs);
  const total = richTextToPlainText(normalized).length;
  if (total === 0) {
    return {};
  }
  const clamped = Math.min(total, Math.max(0, Math.trunc(offset)));
  const target = clamped > 0 ? clamped - 1 : 0;
  let position = 0;
  for (const run of normalized) {
    const runEnd = position + run.text.length;
    if (target >= position && target < runEnd) {
      return styleOfRun(run);
    }
    position = runEnd;
  }
  return {};
}

/**
 * Stile per una selezione: flag booleani attivi solo se uniformi su tutta
 * la selezione; colore/font dal primo carattere selezionato. Per un caret
 * collassato restituisce lo stile efficace al caret.
 */
export function getEffectiveStyleForRange(
  runs: readonly TextRun[],
  start: number,
  end: number,
): TextRunStyle {
  const normalized = normalizeRichText(runs);
  const total = richTextToPlainText(normalized).length;
  const [from, to] = clampRange(total, start, end);
  if (to <= from) {
    return getEffectiveStyleAtOffset(normalized, from);
  }
  const style: TextRunStyle = {};
  if (isStyleActiveOnRange(normalized, from, to, 'bold')) {
    style.bold = true;
  }
  if (isStyleActiveOnRange(normalized, from, to, 'italic')) {
    style.italic = true;
  }
  if (isStyleActiveOnRange(normalized, from, to, 'underline')) {
    style.underline = true;
  }
  const firstStyle = getEffectiveStyleAtOffset(normalized, from + 1);
  if (firstStyle.color) {
    style.color = firstStyle.color;
  }
  if (typeof firstStyle.fontSize === 'number') {
    style.fontSize = firstStyle.fontSize;
  }
  if (firstStyle.fontFamily) {
    style.fontFamily = firstStyle.fontFamily;
  }
  return style;
}

export function toggleTextStyle(
  runs: readonly TextRun[],
  start: number,
  end: number,
  property: ToggleableTextStyle,
): TextRun[] {
  const normalized = normalizeRichText(runs);
  const total = richTextToPlainText(normalized).length;
  const [from, to] = clampRange(total, start, end);
  if (to <= from) {
    return normalized;
  }
  const active = isStyleActiveOnRange(normalized, from, to, property);
  const patch: Partial<TextRunStyle> = {};
  if (property === 'bold') {
    patch.bold = !active;
  } else if (property === 'italic') {
    patch.italic = !active;
  } else {
    patch.underline = !active;
  }
  return applyTextStyle(normalized, from, to, patch);
}

/** Rimuove tutti gli stili dall'intervallo indicato. */
export function clearTextStyle(
  runs: readonly TextRun[],
  start: number,
  end: number,
): TextRun[] {
  return applyTextStyle(runs, start, end, {
    bold: undefined,
    italic: undefined,
    underline: undefined,
    color: undefined,
    fontSize: undefined,
    fontFamily: undefined,
  });
}

function normalizeLineEndings(runs: readonly TextRun[]): TextRun[] {
  return normalizeRichText(
    runs.map(run => ({
      ...run,
      text: run.text.replace(/\r\n|\r/g, '\n'),
    })),
  );
}

function sliceRichText(runs: readonly TextRun[], end: number): TextRun[] {
  const sliced: TextRun[] = [];
  let remaining = Math.max(0, end);
  for (const run of runs) {
    if (remaining <= 0) {
      break;
    }
    if (run.text.length <= remaining) {
      sliced.push({ ...run });
      remaining -= run.text.length;
    } else {
      sliced.push({ ...run, text: run.text.slice(0, remaining) });
      remaining = 0;
    }
  }
  return normalizeRichText(sliced);
}

function formatCssNumber(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : String(Number(value.toFixed(2)));
}

function runStyleDeclarations(run: TextRun): string {
  const declarations: string[] = [];
  if (run.bold === true) {
    declarations.push('font-weight:700');
  }
  if (run.italic === true) {
    declarations.push('font-style:italic');
  }
  if (run.underline === true) {
    declarations.push('text-decoration:underline');
  }
  if (run.color) {
    const color = normalizeColor(run.color);
    if (color) {
      declarations.push(`color:${color}`);
    }
  }
  const fontSize = normalizeFontSize(run.fontSize);
  if (typeof fontSize === 'number') {
    declarations.push(`font-size:${formatCssNumber(fontSize)}px`);
  }
  if (isValidFontFamily(run.fontFamily)) {
    declarations.push(`font-family:${normalizeFontFamily(run.fontFamily)}`);
  }
  return declarations.join(';');
}

/**
 * Converte i run in HTML inline sicuro: testo escapato, newline in `<br>`
 * (con la stessa pulizia delle righe vuote finali di `escapeMultilineHtml`)
 * e solo `span` con stili whitelisted Outlook-safe.
 */
export function renderRichTextHtml(
  runs: readonly TextRun[] | null | undefined,
): string {
  if (!Array.isArray(runs) || runs.length === 0) {
    return '';
  }
  const lineNormalized = normalizeLineEndings(runs);
  const plain = richTextToPlainText(lineNormalized);
  if (plain.length === 0) {
    return '';
  }
  const trimmed = plain.replace(TRAILING_BLANK_LINES, '');
  const visibleRuns =
    trimmed.length === plain.length
      ? lineNormalized
      : sliceRichText(lineNormalized, trimmed.length);
  return visibleRuns
    .map(run => {
      const escaped = escapeHtml(run.text).replace(/\n/g, '<br>');
      const css = runStyleDeclarations(run);
      return css
        ? `<span style="${escapeHtml(css)}">${escaped}</span>`
        : escaped;
    })
    .join('');
}

/* ------------------------------------------------------------------ */
/* Wrapping puro per il rendering canvas a run misti                   */
/* ------------------------------------------------------------------ */

export interface RichTextWrapStyle {
  fontWeight: string;
  italic: boolean;
  underline: boolean;
  color: string;
  fontSize: number;
  fontFamily: string;
}

export interface RichTextWrapSegment {
  text: string;
  style: RichTextWrapStyle;
  width: number;
}

export interface RichTextWrapLine {
  segments: RichTextWrapSegment[];
  width: number;
  fontSize: number;
  /**
   * True solo per le righe mandate a capo dal wrapping (soft-wrap) che non
   * chiudono un paragrafo. False per l'ultima riga del testo, per le righe
   * vuote e per le righe terminate da un `\n` esplicito: sono le righe che
   * `text-align: justify` deve lasciare allineate a sinistra.
   */
  justifiable: boolean;
}

export type MeasureRichText = (
  text: string,
  style: RichTextWrapStyle,
) => number;

function resolveWrapStyle(
  run: TextRun,
  base: RichTextWrapStyle,
): RichTextWrapStyle {
  return {
    fontWeight: run.bold === true ? 'bold' : base.fontWeight,
    italic: run.italic === true ? true : base.italic,
    underline: run.underline === true ? true : base.underline,
    color: run.color ?? base.color,
    fontSize: typeof run.fontSize === 'number' ? run.fontSize : base.fontSize,
    fontFamily: run.fontFamily ?? base.fontFamily,
  };
}

function wrapStylesEqual(a: RichTextWrapStyle, b: RichTextWrapStyle): boolean {
  return (
    a.fontWeight === b.fontWeight &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.color === b.color &&
    a.fontSize === b.fontSize &&
    a.fontFamily === b.fontFamily
  );
}

function isWhitespace(char: string): boolean {
  return char === ' ' || char === '\t';
}

interface StyledChar {
  char: string;
  style: RichTextWrapStyle;
  width: number;
}

function charsWidth(chars: readonly StyledChar[]): number {
  let width = 0;
  for (const item of chars) {
    width += item.width;
  }
  return width;
}

function charsToLine(
  chars: readonly StyledChar[],
  fallbackFontSize: number,
  justifiable: boolean,
): RichTextWrapLine {
  const segments: RichTextWrapSegment[] = [];
  let maxFontSize = 0;
  let position = 0;
  for (const item of chars) {
    maxFontSize = Math.max(maxFontSize, item.style.fontSize);
    const previous = segments[segments.length - 1];
    if (previous && wrapStylesEqual(previous.style, item.style)) {
      previous.text += item.char;
      previous.width += item.width;
    } else {
      segments.push({
        text: item.char,
        style: item.style,
        width: item.width,
      });
    }
    position += item.width;
  }
  return {
    segments,
    width: position,
    fontSize: maxFontSize || fallbackFontSize || 1,
    justifiable: justifiable && segments.length > 0,
  };
}

/**
 * Converte i run in righe visive con wrapping greedy a livello di parola,
 * spezzando solo quando una parola supera la larghezza disponibile.
 * La misura del testo è iniettata dal chiamante (canvas 2D o fallback).
 */
// eslint-disable-next-line complexity
export function wrapRichTextLayout(
  runs: readonly TextRun[],
  baseStyle: RichTextWrapStyle,
  maxWidth: number,
  measure: MeasureRichText,
): RichTextWrapLine[] {
  const normalized = normalizeLineEndings(runs);
  const limit =
    Number.isFinite(maxWidth) && maxWidth > 0
      ? maxWidth
      : Number.POSITIVE_INFINITY;
  const lines: RichTextWrapLine[] = [];
  let current: StyledChar[] = [];
  let currentWidth = 0;

  const pushLine = (justifiable: boolean): void => {
    lines.push(charsToLine(current, baseStyle.fontSize, justifiable));
    current = [];
    currentWidth = 0;
  };

  for (const run of normalized) {
    const style = resolveWrapStyle(run, baseStyle);
    for (const char of run.text) {
      if (char === '\n') {
        // La riga chiusa da un a capo esplicito non va giustificata.
        pushLine(false);
        continue;
      }
      const width = measure(char, style);
      const item: StyledChar = { char, style, width };
      if (isWhitespace(char)) {
        current.push(item);
        currentWidth += width;
        continue;
      }
      if (current.length === 0 || currentWidth + width <= limit) {
        current.push(item);
        currentWidth += width;
        continue;
      }
      // Overflow su un carattere non spazio: cerca l'ultimo spazio utile.
      let breakIndex = -1;
      for (let index = current.length - 1; index >= 0; index -= 1) {
        if (isWhitespace(current[index]!.char)) {
          breakIndex = index;
          break;
        }
      }
      if (breakIndex >= 0) {
        const before = current.slice(0, breakIndex);
        while (
          before.length > 0 &&
          isWhitespace(before[before.length - 1]!.char)
        ) {
          before.pop();
        }
        const after = current.slice(breakIndex + 1);
        if (before.length > 0) {
          // Riga mandata a capo dal wrapping: giustificabile.
          lines.push(charsToLine(before, baseStyle.fontSize, true));
        }
        current = [...after, item];
        currentWidth = charsWidth(current);
      } else {
        // Parola più larga del box: riga spezzata dall'overflow.
        pushLine(true);
        current.push(item);
        currentWidth = width;
      }
    }
  }

  if (current.length > 0 || lines.length === 0) {
    // Ultima riga del testo/paragrafo: mai giustificata.
    lines.push(charsToLine(current, baseStyle.fontSize, false));
  }
  return lines;
}
