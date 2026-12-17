/* LOOKOUT — Pre-flight check (Fase 2, W14).
 *
 * Controlli leggeri e puri eseguiti prima dell'export:
 * - immagini senza descrizione (alt obbligatorio);
 * - pulsanti con link vuoto o "#";
 * - contrasto testo/sfondo insufficiente (WCAG AA);
 * - immagini pesanti (data URI o dimensione asset nota);
 * - dimensione dell'HTML generato;
 * - budget Gmail (circa 102 KB) per HTML e peso totale immagini.
 *
 * Il blocco dell'export resta demandato al chiamante: si blocca SOLO con
 * safeOutlook attivo e almeno un errore bloccante (`severity: 'error'`).
 * Gli avvisi, incluso il budget Gmail, restano informativi e non bloccano
 * mai l'export. I messaggi sono in italiano semplice (D17).
 */

import type { CanvasElement, PageSettings } from '../store/types';
import { hexToRgb, parseColorToHex, type RgbColor } from './color';
import {
  buildElementMap,
  getElementAncestors,
  getVisibleElements,
} from './elementTree';
import { analyzeVerticalGaps } from './verticalCompaction';

export type PreflightSeverity = 'error' | 'warning';

export type PreflightIssueCode =
  | 'MISSING_ALT'
  | 'EMPTY_LINK'
  | 'LOW_CONTRAST'
  | 'HEAVY_IMAGE'
  | 'HTML_TOO_LARGE'
  | 'GMAIL_HTML_BUDGET'
  | 'GMAIL_IMAGE_BUDGET'
  | 'VERTICAL_GAP';

export interface PreflightIssue {
  /** Chiave stabile per liste React e test. */
  readonly id: string;
  readonly code: PreflightIssueCode;
  readonly severity: PreflightSeverity;
  readonly title: string;
  readonly suggestion: string;
  /** Elemento da selezionare; null per problemi di pagina/progetto. */
  readonly elementId: string | null;
  /** Azione "Vai al problema": seleziona un elemento o apre il pannello pagina. */
  readonly target: 'element' | 'page';
}

export const PREFLIGHT_THRESHOLDS = {
  /** Rapporto minimo WCAG AA per testo normale. */
  minContrastRatio: 4.5,
  /** Rapporto minimo WCAG AA per testo grande. */
  minLargeTextContrastRatio: 3,
  /** Soglia testo grande in px (18pt). */
  largeTextFontSize: 24,
  /** Soglia testo grande in grassetto in px (14pt). */
  largeBoldTextFontSize: 18.5,
  /** Peso considerato grassetto. */
  boldFontWeight: 600,
  /** Peso massimo consigliato per singola immagine (300 KB). */
  maxImageBytes: 300 * 1024,
  /** Dimensione massima consigliata dell'HTML esportato (500 KB). */
  maxHtmlBytes: 500 * 1024,
  /** Limite Gmail oltre cui l'email può essere tagliata (circa 102 KB). */
  gmailBudgetBytes: 102 * 1024,
  /** Soglia oltre cui uno spazio verticale tra blocchi viene segnalato (px). */
  verticalGapThresholdPx: 64,
} as const;

export interface GmailBudgetReport {
  /** Soglia Gmail applicata (circa 102 KB). */
  readonly budgetBytes: number;
  /** Dimensione in byte dell'HTML compilato o stimato. */
  readonly htmlBytes: number;
  /** Peso totale in byte delle immagini visibili. */
  readonly imageBytes: number;
  readonly htmlOverBudget: boolean;
  readonly imagesOverBudget: boolean;
  readonly overBudget: boolean;
  /** Immagini visibili senza un peso misurabile (asset mancante o URL remoto). */
  readonly unmeasuredImageCount: number;
  /** Suggerimenti pratici in italiano semplice quando si supera il limite. */
  readonly suggestions: readonly string[];
}

export interface EvaluateGmailBudgetInput {
  readonly elements: readonly CanvasElement[];
  /** HTML appena compilato o stimato, se disponibile. */
  readonly html?: string;
  /** Peso in byte degli asset locali, indicizzato per id asset/immagine. */
  readonly assetBytesById?: Readonly<Record<string, number>>;
}

export interface RunPreflightInput {
  readonly elements: readonly CanvasElement[];
  readonly page: PageSettings;
  /** HTML appena compilato, se disponibile, per il controllo dimensione. */
  readonly html?: string;
  /** Peso in byte degli asset locali, indicizzato per id asset/immagine. */
  readonly assetBytesById?: Readonly<Record<string, number>>;
}

const DEFAULT_TEXT_COLOR = '#000000';
const DEFAULT_BUTTON_FILL = '#ffffff';
const DEFAULT_PAGE_BACKGROUND = '#ffffff';
const DEFAULT_FONT_SIZE = 16;
const DEFAULT_FONT_WEIGHT = 400;
const CHANNEL_MAX = 255;
const LUMINANCE_THRESHOLD = 0.03928;
const LUMINANCE_OFFSET = 0.055;
const LUMINANCE_DIVISOR = 1.055;
const LUMINANCE_EXPONENT = 2.4;
const LUMINANCE_LINEAR_DIVISOR = 12.92;
const RED_LUMINANCE = 0.2126;
const GREEN_LUMINANCE = 0.7152;
const BLUE_LUMINANCE = 0.0722;
const CONTRAST_BIAS = 0.05;
const BASE64_BLOCK = 3;
const BASE64_DIVISOR = 4;
const BASE64_PAD_ONE = 1;
const BASE64_PAD_TWO = 2;
const BYTES_PER_KILOBYTE = 1024;

function parseColor(value: string | undefined): RgbColor | null {
  if (!value) {
    return null;
  }
  const hex = parseColorToHex(value);
  return hex ? hexToRgb(hex) : null;
}

function nonTransparentColor(value: string | undefined): RgbColor | null {
  if (!value || value.trim().toLowerCase() === 'transparent') {
    return null;
  }
  return parseColor(value);
}

function linearChannel(channel: number): number {
  const normalized = Math.min(1, Math.max(0, channel / CHANNEL_MAX));
  return normalized <= LUMINANCE_THRESHOLD
    ? normalized / LUMINANCE_LINEAR_DIVISOR
    : Math.pow(
        (normalized + LUMINANCE_OFFSET) / LUMINANCE_DIVISOR,
        LUMINANCE_EXPONENT,
      );
}

function relativeLuminance(color: RgbColor): number {
  return (
    RED_LUMINANCE * linearChannel(color.r) +
    GREEN_LUMINANCE * linearChannel(color.g) +
    BLUE_LUMINANCE * linearChannel(color.b)
  );
}

/**
 * Rapporto di contrasto WCAG tra due colori (1–21).
 * Restituisce null se almeno un colore non è interpretabile.
 */
export function getContrastRatio(
  foreground: string | undefined,
  background: string | undefined,
): number | null {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (!fg || !bg) {
    return null;
  }
  const lumA = relativeLuminance(fg);
  const lumB = relativeLuminance(bg);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + CONTRAST_BIAS) / (darker + CONTRAST_BIAS);
}

function elementExportText(element: CanvasElement): string {
  if (element.type === 'BUTTON') {
    return element.label || element.text || element.content || '';
  }
  return element.text || element.content || '';
}

function resolveBackground(
  element: CanvasElement,
  elementMap: Map<string, CanvasElement>,
  page: PageSettings,
): RgbColor | null {
  if (element.type === 'BUTTON') {
    return (
      nonTransparentColor(element.fill) ??
      parseColor(DEFAULT_BUTTON_FILL) ??
      null
    );
  }
  const ownFill = nonTransparentColor(element.fill);
  if (ownFill && element.type === 'SHAPE') {
    return ownFill;
  }
  for (const ancestor of getElementAncestors(element, elementMap)) {
    if (ancestor.type !== 'CONTAINER') {
      continue;
    }
    const ancestorFill = nonTransparentColor(ancestor.fill);
    if (ancestorFill) {
      return ancestorFill;
    }
  }
  return (
    parseColor(page.backgroundColor) ?? parseColor(DEFAULT_PAGE_BACKGROUND)
  );
}

function isLargeText(element: CanvasElement): boolean {
  const fontSize = element.fontSize ?? DEFAULT_FONT_SIZE;
  if (fontSize >= PREFLIGHT_THRESHOLDS.largeTextFontSize) {
    return true;
  }
  const weight = element.fontWeight;
  const numericWeight =
    typeof weight === 'number'
      ? weight
      : typeof weight === 'string' && /^\d+$/.test(weight)
        ? Number.parseInt(weight, 10)
        : weight === 'bold'
          ? PREFLIGHT_THRESHOLDS.boldFontWeight
          : DEFAULT_FONT_WEIGHT;
  return (
    numericWeight >= PREFLIGHT_THRESHOLDS.boldFontWeight &&
    fontSize >= PREFLIGHT_THRESHOLDS.largeBoldTextFontSize
  );
}

function contrastIssue(
  element: CanvasElement,
  elementMap: Map<string, CanvasElement>,
  page: PageSettings,
): PreflightIssue | null {
  if (
    element.type !== 'TEXT' &&
    element.type !== 'SHAPE' &&
    element.type !== 'BUTTON'
  ) {
    return null;
  }
  if (elementExportText(element).trim() === '') {
    return null;
  }
  const textColor = element.color ?? DEFAULT_TEXT_COLOR;
  const background = resolveBackground(element, elementMap, page);
  if (!background) {
    return null;
  }
  const hexBackground = `#${[background.r, background.g, background.b]
    .map(channel => channel.toString(16).padStart(2, '0'))
    .join('')}`;
  const ratio = getContrastRatio(textColor, hexBackground);
  if (ratio === null) {
    return null;
  }
  const minimum = isLargeText(element)
    ? PREFLIGHT_THRESHOLDS.minLargeTextContrastRatio
    : PREFLIGHT_THRESHOLDS.minContrastRatio;
  if (ratio >= minimum) {
    return null;
  }
  return {
    id: `LOW_CONTRAST:${element.id}`,
    code: 'LOW_CONTRAST',
    severity: 'warning',
    title: 'Un testo potrebbe essere difficile da leggere.',
    suggestion:
      'Scegli un colore più scuro per il testo o uno sfondo più chiaro.',
    elementId: element.id,
    target: 'element',
  };
}

function missingAltIssue(element: CanvasElement): PreflightIssue | null {
  if (element.type !== 'IMAGE') {
    return null;
  }
  if (element.alt && element.alt.trim() !== '') {
    return null;
  }
  return {
    id: `MISSING_ALT:${element.id}`,
    code: 'MISSING_ALT',
    severity: 'error',
    title: 'Un’immagine non ha una descrizione.',
    suggestion:
      'Aggiungi una breve descrizione dell’immagine: serve a chi non può vederla.',
    elementId: element.id,
    target: 'element',
  };
}

function emptyLinkIssue(element: CanvasElement): PreflightIssue | null {
  if (element.type !== 'BUTTON') {
    return null;
  }
  const href = (element.href ?? '').trim();
  if (href !== '' && href !== '#') {
    return null;
  }
  return {
    id: `EMPTY_LINK:${element.id}`,
    code: 'EMPTY_LINK',
    severity: 'error',
    title: 'Un pulsante non porta da nessuna parte.',
    suggestion:
      'Aggiungi un indirizzo che inizi con https:// oppure togli il pulsante.',
    elementId: element.id,
    target: 'element',
  };
}

/**
 * Stima i byte di una data URI (base64 o percent-encoded).
 * Per URL remoti non è possibile conoscere il peso: restituisce null.
 */
export function estimateImageBytes(source: string): number | null {
  if (!source.startsWith('data:')) {
    return null;
  }
  const comma = source.indexOf(',');
  if (comma < 0) {
    return source.length;
  }
  const metadata = source.slice(0, comma);
  const payload = source.slice(comma + 1);
  if (!/;base64/i.test(metadata)) {
    try {
      return decodeURIComponent(payload).length;
    } catch {
      return payload.length;
    }
  }
  const clean = payload.replace(/\s+/g, '');
  if (clean === '') {
    return 0;
  }
  const padding = clean.endsWith('==')
    ? BASE64_PAD_TWO
    : clean.endsWith('=')
      ? BASE64_PAD_ONE
      : 0;
  return Math.max(
    0,
    Math.floor((clean.length * BASE64_BLOCK) / BASE64_DIVISOR) - padding,
  );
}

function imageBytes(
  element: CanvasElement,
  assetBytesById: Readonly<Record<string, number>>,
): number | null {
  if (element.assetId) {
    const assetBytes = assetBytesById[element.assetId];
    if (
      typeof assetBytes === 'number' &&
      Number.isFinite(assetBytes) &&
      assetBytes >= 0
    ) {
      return assetBytes;
    }
  }
  const source = element.src || element.imageSrc || '';
  if (!source) {
    return null;
  }
  return estimateImageBytes(source);
}

function heavyImageIssue(
  element: CanvasElement,
  assetBytesById: Readonly<Record<string, number>>,
): PreflightIssue | null {
  if (element.type !== 'IMAGE') {
    return null;
  }
  const bytes = imageBytes(element, assetBytesById);
  if (bytes === null || bytes <= PREFLIGHT_THRESHOLDS.maxImageBytes) {
    return null;
  }
  const kilobytes = Math.round(bytes / BYTES_PER_KILOBYTE);
  return {
    id: `HEAVY_IMAGE:${element.id}`,
    code: 'HEAVY_IMAGE',
    severity: 'warning',
    title: `Un’immagine è molto pesante (circa ${kilobytes} KB).`,
    suggestion:
      'Usa un’immagine più leggera o rimpiccioliscila prima di inserirla.',
    elementId: element.id,
    target: 'element',
  };
}

export function getHtmlByteSize(html: string): number {
  return new TextEncoder().encode(html).length;
}

const ROUNDING_FACTOR = 10;
const BYTES_PER_MEGABYTE = BYTES_PER_KILOBYTE * BYTES_PER_KILOBYTE;
const MAX_WHOLE_KILOBYTE = 100;

/** Formatta una dimensione in byte con unità leggibili (es. "102 KB"). */
export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 KB';
  }
  if (bytes < BYTES_PER_KILOBYTE) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < BYTES_PER_MEGABYTE) {
    const kilobytes = bytes / BYTES_PER_KILOBYTE;
    const rounded =
      kilobytes >= MAX_WHOLE_KILOBYTE
        ? Math.round(kilobytes)
        : Math.round(kilobytes * ROUNDING_FACTOR) / ROUNDING_FACTOR;
    return `${String(rounded).replace('.', ',')} KB`;
  }
  const megabytes = bytes / BYTES_PER_MEGABYTE;
  const rounded = Math.round(megabytes * ROUNDING_FACTOR) / ROUNDING_FACTOR;
  return `${String(rounded).replace('.', ',')} MB`;
}

function buildGmailBudgetReport(
  visibleElements: readonly CanvasElement[],
  html: string | undefined,
  assetBytesById: Readonly<Record<string, number>>,
): GmailBudgetReport {
  const budgetBytes = PREFLIGHT_THRESHOLDS.gmailBudgetBytes;
  const htmlBytes =
    typeof html === 'string' && html.length > 0 ? getHtmlByteSize(html) : 0;
  let imageBytesTotal = 0;
  let unmeasuredImageCount = 0;

  for (const element of visibleElements) {
    if (element.type !== 'IMAGE') {
      continue;
    }
    const bytes = imageBytes(element, assetBytesById);
    if (bytes === null) {
      unmeasuredImageCount += 1;
      continue;
    }
    imageBytesTotal += bytes;
  }

  const htmlOverBudget = htmlBytes > budgetBytes;
  const imagesOverBudget = imageBytesTotal > budgetBytes;
  const suggestions: string[] = [];
  if (htmlOverBudget) {
    suggestions.push('Riduci il numero di elementi o accorcia i testi.');
  }
  if (imagesOverBudget) {
    suggestions.push(
      'Comprimi o rimpicciolisci le immagini, oppure usane meno.',
    );
  }

  return {
    budgetBytes,
    htmlBytes,
    imageBytes: imageBytesTotal,
    htmlOverBudget,
    imagesOverBudget,
    overBudget: htmlOverBudget || imagesOverBudget,
    unmeasuredImageCount,
    suggestions,
  };
}

/**
 * Valuta il budget Gmail (circa 102 KB) per HTML e peso totale immagini.
 * È sempre e solo informativo: gli eventuali superamenti producono avvisi.
 */
export function evaluateGmailBudget({
  elements,
  html,
  assetBytesById = {},
}: EvaluateGmailBudgetInput): GmailBudgetReport {
  const elementList = Array.from(elements);
  const elementMap = buildElementMap(elementList);
  const visibleElements = getVisibleElements(elementList, elementMap);
  return buildGmailBudgetReport(visibleElements, html, assetBytesById);
}

function gmailHtmlBudgetIssue(report: GmailBudgetReport): PreflightIssue {
  return {
    id: 'GMAIL_HTML_BUDGET:page',
    code: 'GMAIL_HTML_BUDGET',
    severity: 'warning',
    title: `L’HTML supera il limite di Gmail (${formatByteSize(
      report.htmlBytes,
    )} su ${formatByteSize(report.budgetBytes)}).`,
    suggestion:
      'Riduci il numero di elementi o accorcia i testi: Gmail può tagliare le email troppo grandi.',
    elementId: null,
    target: 'page',
  };
}

function gmailImageBudgetIssue(report: GmailBudgetReport): PreflightIssue {
  return {
    id: 'GMAIL_IMAGE_BUDGET:page',
    code: 'GMAIL_IMAGE_BUDGET',
    severity: 'warning',
    title: `Le immagini insieme superano il limite di Gmail (${formatByteSize(
      report.imageBytes,
    )} su ${formatByteSize(report.budgetBytes)}).`,
    suggestion: 'Comprimi o rimpicciolisci le immagini, oppure usane meno.',
    elementId: null,
    target: 'page',
  };
}

function htmlSizeIssue(html: string): PreflightIssue | null {
  const bytes = getHtmlByteSize(html);
  if (bytes <= PREFLIGHT_THRESHOLDS.maxHtmlBytes) {
    return null;
  }
  const kilobytes = Math.round(bytes / BYTES_PER_KILOBYTE);
  return {
    id: 'HTML_TOO_LARGE:page',
    code: 'HTML_TOO_LARGE',
    severity: 'warning',
    title: `L’email è molto grande (circa ${kilobytes} KB).`,
    suggestion:
      'Riduci il numero o il peso delle immagini e degli elementi, poi riprova.',
    elementId: null,
    target: 'page',
  };
}

/**
 * Costruisce un issue di tipo VERTICAL_GAP (avviso non bloccante) per uno
 * spazio verticale anomalo tra due blocchi di elementi.
 */
function verticalGapIssue(gap: { gapPx: number }): PreflightIssue {
  return {
    id: 'VERTICAL_GAP:page',
    code: 'VERTICAL_GAP',
    severity: 'warning',
    title: `Spazio vuoto di ${gap.gapPx} px tra due blocchi: controlla se c'è un separatore o elemento dimenticato. Puoi usare 'Compatta spazi vuoti' dalla barra Livelli.`,
    suggestion:
      'Riduci lo spazio tra i blocchi oppure usa "Compatta spazi vuoti" dal pannello Livelli.',
    elementId: null,
    target: 'page',
  };
}

function appendPageSizeIssues(
  issues: PreflightIssue[],
  visibleElements: readonly CanvasElement[],
  html: string | undefined,
  assetBytesById: Readonly<Record<string, number>>,
): void {
  if (typeof html === 'string' && html.length > 0) {
    const sizeIssue = htmlSizeIssue(html);
    if (sizeIssue) {
      issues.push(sizeIssue);
    }
  }

  const budget = buildGmailBudgetReport(visibleElements, html, assetBytesById);
  if (budget.htmlOverBudget) {
    issues.push(gmailHtmlBudgetIssue(budget));
  }
  if (budget.imagesOverBudget) {
    issues.push(gmailImageBudgetIssue(budget));
  }
}

/**
 * Esegue tutti i controlli pre-flight sugli elementi visibili.
 * L'ordine è stabile: elementi nell'ordine del documento, poi dimensione HTML
 * e budget Gmail.
 */
export function runPreflight({
  elements,
  page,
  html,
  assetBytesById = {},
}: RunPreflightInput): PreflightIssue[] {
  const elementList = Array.from(elements);
  const elementMap = buildElementMap(elementList);
  const visibleElements = getVisibleElements(elementList, elementMap);
  const issues: PreflightIssue[] = [];

  for (const element of visibleElements) {
    const altIssue = missingAltIssue(element);
    if (altIssue) {
      issues.push(altIssue);
    }
    const linkIssue = emptyLinkIssue(element);
    if (linkIssue) {
      issues.push(linkIssue);
    }
    const textContrast = contrastIssue(element, elementMap, page);
    if (textContrast) {
      issues.push(textContrast);
    }
    const heaviness = heavyImageIssue(element, assetBytesById);
    if (heaviness) {
      issues.push(heaviness);
    }
  }

  // Avviso non bloccante: spazi verticali anomali tra blocchi di elementi.
  const verticalGaps = analyzeVerticalGaps(elementList, page, {
    thresholdPx: PREFLIGHT_THRESHOLDS.verticalGapThresholdPx,
  });
  for (const gap of verticalGaps) {
    issues.push(verticalGapIssue(gap));
  }

  appendPageSizeIssues(issues, visibleElements, html, assetBytesById);

  return issues;
}

/**
 * L'export è bloccato SOLO quando safeOutlook è attivo e la pre-flight
 * contiene almeno un errore bloccante. Gli avvisi non bloccano mai.
 */
export function isPreflightExportBlocked(
  issues: readonly PreflightIssue[],
  safeOutlook: boolean,
): boolean {
  return safeOutlook && issues.some(issue => issue.severity === 'error');
}

export function hasBlockingPreflightIssues(
  issues: readonly PreflightIssue[],
): boolean {
  return issues.some(issue => issue.severity === 'error');
}
