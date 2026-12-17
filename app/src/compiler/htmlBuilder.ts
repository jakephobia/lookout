/* eslint-disable @typescript-eslint/no-use-before-define */
import { inlineCssString } from '../utils/elementCss';
import { escapeHtml, escapeMultilineHtml } from '../utils/htmlEscape';
import { renderRichTextHtml } from '../utils/richText';
import { sanitizeHref } from '../utils/urlPolicy';
import type { CanvasElement, LanguageBarConfig } from '../store/types';
import {
  buildLanguageBarTabImages,
  getLanguageBarLabel,
  getVisibleLanguageDefinitions,
  languageBarUsesContainerBackground,
  normalizeLanguageBarConfig,
  resolveLanguageBarActiveTextColor,
  type LanguageDefinition,
} from '../utils/languageBar';
import {
  FORBIDDEN_CSS,
  isColorCssProperty,
  normalizeFontFamily,
  OUTLOOK_SAFE_CSS_PROPERTIES,
  sanitizeCssColor,
  toOutlookCssColor,
} from './cssRules';
import { groupChildrenByRow } from './rowGrouping';
import { resolveAssetUrl } from './assetResolver';
import {
  buildOverlayShapeVml,
  buildShapeCssFallback,
  buildShapeVml,
  getShapeFallbackGlyph,
} from './shapeVml';
import type {
  EmailLayoutNode,
  EmailTableNode,
  LayoutNode,
  OverlayBackgroundBox,
} from './types';

export interface SanitizeCssForOutlookOptions {
  /**
   * Rimuove `display` dagli stili: nei contesti table/td rompe il layout
   * di Outlook Desktop (motore Word).
   */
  readonly dropDisplay?: boolean;
  /**
   * Consente le proprietà di sfondo del solo blocco overlay generato dal
   * compiler (`background-size`, `background-position`, `background-repeat`).
   * Non riguarda il CSS proveniente dagli elementi del progetto.
   */
  readonly allowOverlayBackground?: boolean;
}

const OVERLAY_BACKGROUND_CSS_PROPERTIES = new Set([
  'background-image',
  'background-size',
  'background-position',
  'background-repeat',
]);

function isAllowedCssProperty(
  property: string,
  options: SanitizeCssForOutlookOptions,
): boolean {
  if (OUTLOOK_SAFE_CSS_PROPERTIES.has(property)) {
    return true;
  }
  return (
    options.allowOverlayBackground === true &&
    OVERLAY_BACKGROUND_CSS_PROPERTIES.has(property)
  );
}

const IMAGE_ALT_MAX_LENGTH = 120;
const IMAGE_ALT_WORD_BOUNDARY_RATIO = 0.6;
const IMAGE_ALT_ELLIPSIS = '…';

/**
 * Normalizza e accorcia l'alt delle immagini generate (box/CTA).
 * Outlook/Word tronca o corrompe i tag `<img>` con alt molto lunghi
 * (es. paragrafi interi dentro un box composito): l'immagine risulta
 * "collegata e non trovata". Un alt breve resta accessibile e sicuro.
 */
export function normalizeImageAlt(
  value: string | undefined,
  fallback = '',
): string {
  const normalized = (value ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .trim();
  if (!normalized) {
    return fallback;
  }
  if (normalized.length <= IMAGE_ALT_MAX_LENGTH) {
    return normalized;
  }
  const cut = normalized.slice(0, IMAGE_ALT_MAX_LENGTH - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const minBoundary = Math.floor(
    IMAGE_ALT_MAX_LENGTH * IMAGE_ALT_WORD_BOUNDARY_RATIO,
  );
  const base = lastSpace >= minBoundary ? cut.slice(0, lastSpace) : cut;
  return `${base.trimEnd()}${IMAGE_ALT_ELLIPSIS}`;
}

/**
 * Sanitizza un oggetto CSS rimuovendo proprietà non Outlook-safe.
 * Restituisce un oggetto CSS pulito, privo di Grid/Flexbox/position fixed.
 * Normalizza anche font stack e colori per il motore Word.
 */
export function sanitizeCssForOutlook(
  css: Record<string, string>,
  options: SanitizeCssForOutlookOptions = {},
): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [prop, value] of Object.entries(css)) {
    if (options.dropDisplay && prop === 'display') {
      continue;
    }
    const rule = FORBIDDEN_CSS[prop];
    if (
      !isAllowedCssProperty(prop, options) ||
      (rule && rule.test(value.trim()))
    ) {
      continue;
    }
    if (prop === 'font-family') {
      clean[prop] = normalizeFontFamily(value);
      continue;
    }
    clean[prop] = isColorCssProperty(prop) ? toOutlookCssColor(value) : value;
  }
  return withBackgroundColorFallback(clean);
}

const BACKGROUND_HEX_PATTERN = /#[0-9a-f]{3,8}\b/i;
const DEFAULT_IMAGE_BACKGROUND_FALLBACK = '#ffffff';

/**
 * Guardrail immagini di sfondo (W14): quando un elemento usa
 * `background-image` (es. gradiente) senza un colore solido di riserva,
 * aggiunge un `background-color` esplicito derivato dal primo colore del
 * gradiente. È il fallback sicuro compatibile con la whitelist Outlook-safe
 * (l'attributo HTML `bgcolor` legacy non è ammesso dal validator).
 */
function withBackgroundColorFallback(
  css: Record<string, string>,
): Record<string, string> {
  const backgroundImage = css['background-image'];
  if (!backgroundImage || css['background-color'] || css.background) {
    return css;
  }
  const firstColor = BACKGROUND_HEX_PATTERN.exec(backgroundImage)?.[0];
  const fallback = sanitizeCssColor(
    firstColor ?? DEFAULT_IMAGE_BACKGROUND_FALLBACK,
    DEFAULT_IMAGE_BACKGROUND_FALLBACK,
  );
  return { ...css, 'background-color': fallback };
}

/**
 * Serializza uno stile inline escapando i valori per il contesto attributo
 * HTML: un valore CSS non deve poter chiudere `style="..."`.
 */
function styleAttribute(css: Record<string, string>): string {
  const serialized = inlineCssString(css);
  return serialized ? ` style="${escapeHtml(serialized)}"` : '';
}

/**
 * Proprietà visive che appartengono solo alla cella esterna (o al VML):
 * il contenuto interno non deve ridisegnarle, altrimenti si ottengono
 * doppi bordi/angoli/riquadri nel motore Word.
 */
const BOX_CSS_PROPERTIES = new Set([
  'background',
  'background-color',
  'background-image',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-width',
  'border-style',
  'border-color',
  'border-radius',
  'box-shadow',
  'text-shadow',
]);

function stripBoxCss(css: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(css).filter(([property]) => !BOX_CSS_PROPERTIES.has(property)),
  );
}

type RowSegment =
  | { readonly kind: 'cell'; readonly node: LayoutNode; readonly width: number }
  | { readonly kind: 'spacer'; readonly width: number };

interface RowLayout {
  readonly segments: RowSegment[];
  readonly top: number;
  readonly bottom: number;
}

interface RenderOptions {
  /**
   * Contenuto pensato per essere inserito dentro il commento condizionale
   * MSO esterno dell'overlay (`<!--[if mso]> ... <![endif]-->`). I commenti
   * HTML non sono annidabili: in questa modalità niente VML e niente commenti
   * condizionali interni, solo markup HTML semplice e cliccabile.
   */
  readonly plainMso?: boolean;
}

function roundedFinite(value: number, fallback: number): number {
  const rounded = Math.round(value);
  return Number.isFinite(rounded) ? rounded : fallback;
}

function elementHeight(node: LayoutNode): number {
  return Math.max(0, roundedFinite(node.height, 0));
}

/**
 * Converte una singola riga (già raggruppata) in segmenti che sommano
 * esattamente alla larghezza del contenitore: celle reali con width esplicito
 * intervallate da celle spaziatrici per offset e gap. Elementi oltre il bordo
 * vengono clampati alla larghezza del contenitore.
 */
function buildRowSegments(
  row: LayoutNode[],
  originX: number,
  tableWidth: number,
): RowSegment[] {
  const segments: RowSegment[] = [];
  let cursor = 0;
  const sorted = [...row].sort((a, b) => a.x - b.x);

  for (const node of sorted) {
    const rawLeft = roundedFinite(node.x - originX, 0);
    const clampedLeft = Math.min(tableWidth, Math.max(0, rawLeft));
    const cellLeft = Math.max(clampedLeft, cursor);
    const available = tableWidth - cellLeft;
    if (available <= 0) {
      continue;
    }
    const desired = Math.max(1, roundedFinite(node.width, 1));
    const cellWidth = Math.min(desired, available);
    if (cellLeft > cursor) {
      segments.push({ kind: 'spacer', width: cellLeft - cursor });
    }
    segments.push({ kind: 'cell', node, width: cellWidth });
    cursor = cellLeft + cellWidth;
  }

  if (cursor < tableWidth) {
    segments.push({ kind: 'spacer', width: tableWidth - cursor });
  }
  return segments;
}

/**
 * Prepara righe, offset superiore e gap verticali rispetto all'origine del
 * contenitore (o della pagina per le righe root).
 */
function layoutRowGroups(
  groups: LayoutNode[][],
  originX: number,
  originY: number,
  width: number,
): RowLayout[] {
  const tableWidth = Math.max(1, roundedFinite(width, 1));
  return groups.map(group => {
    const top = Math.min(
      ...group.map(child => roundedFinite(child.y - originY, 0)),
    );
    const bottom = Math.max(
      ...group.map(child =>
        roundedFinite(child.y + child.height - originY, elementHeight(child)),
      ),
    );
    return {
      segments: buildRowSegments(group, originX, tableWidth),
      top,
      bottom,
    };
  });
}

function renderVerticalGap(gap: number): string {
  const height = Math.max(0, roundedFinite(gap, 0));
  if (height <= 0) {
    return '';
  }
  return `<tr class="lk-spacer-row"><td height="${height}" style="height:${height}px;font-size:0;line-height:0;mso-line-height-rule:exactly"></td></tr>`;
}

function renderSpacerCell(width: number): string {
  const spacerWidth = Math.max(1, roundedFinite(width, 1));
  return `<td class="lk-spacer" width="${spacerWidth}" height="0" style="height:0;font-size:0;line-height:0;mso-line-height-rule:exactly"></td>`;
}

function renderRowTable(rowHtml: string, tableWidth: number): string {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="${tableWidth}" class="lk-row-table">${rowHtml}</table>`;
}

function renderRows(
  rows: RowLayout[],
  tableWidth: number,
  options: RenderOptions = {},
): string {
  let html = '';
  let previousBottom: number | null = null;
  for (const row of rows) {
    const gap = previousBottom === null ? row.top : row.top - previousBottom;
    const gapRow = renderVerticalGap(gap);
    if (gapRow) {
      html += renderRowTable(gapRow, tableWidth);
    }
    let rowHtml = '<tr class="lk-row">';
    for (const segment of row.segments) {
      rowHtml +=
        segment.kind === 'spacer'
          ? renderSpacerCell(segment.width)
          : renderNode(
              { node: segment.node, colspan: 1, rowspan: 1 },
              segment.width,
              options,
            );
    }
    rowHtml += '</tr>';
    html += renderRowTable(rowHtml, tableWidth);
    previousBottom = row.bottom;
  }
  return html;
}

/**
 * Converte un nodo tabella (EmailTableNode) in una stringa di attributi HTML
 * per `<td>`: larghezza esplicita (richiesta da Outlook) più eventuali span.
 */
function tdAttributes(node: EmailTableNode, cellWidth: number): string {
  const parts: string[] = [`width="${cellWidth}"`];
  if (node.colspan && node.colspan > 1) {
    parts.push(`colspan="${node.colspan}"`);
  }
  if (node.rowspan && node.rowspan > 1) {
    parts.push(`rowspan="${node.rowspan}"`);
  }
  return ` ${parts.join(' ')}`;
}

/**
 * Costruisce una stringa di stili inline sicuri per un nodo.
 *
 * Le celle `<td` non devono mai ricevere `display:block`: romperebbe
 * l'affiancamento delle celle affiancate in Outlook Desktop. La proprietà
 * `display` viene quindi rimossa dagli stili di cella.
 *
 * DIVIDER e BUTTON sono solo layout: il divider disegna la linea con `<hr>`,
 * il pulsante bulletproof disegna già VML/anchor. Evitare bordi/sfondo duplicati
 * sulla td impedisce riquadri e doppi contorni in Outlook.
 */
function nodeStyle(node: EmailTableNode, cellWidth: number): string {
  const type = node.node.type;
  if (
    node.node.overlay ||
    type === 'DIVIDER' ||
    type === 'BUTTON' ||
    type === 'SHAPE'
  ) {
    return styleAttribute({
      width: `${cellWidth}px`,
      height: `${elementHeight(node.node)}px`,
    });
  }
  const css = sanitizeCssForOutlook(node.node.css, { dropDisplay: true });
  css.width = `${cellWidth}px`;
  return styleAttribute(css);
}

/**
 * Converte il line-height unitless in px per il motore Word e dichiara
 * `mso-line-height-rule: exactly`. Solo testo e pulsanti: gli altri
 * elementi non hanno bisogno della metrica di riga.
 */
function applyOutlookLineHeight(css: Record<string, string>): void {
  const rawLineHeight = css['line-height']?.trim();
  if (!rawLineHeight || !/^\d*\.?\d+$/.test(rawLineHeight)) {
    return;
  }
  const fontSize = Number.parseFloat(css['font-size'] ?? '');
  if (!Number.isFinite(fontSize) || fontSize <= 0) {
    return;
  }
  const ratio = Number.parseFloat(rawLineHeight);
  if (!Number.isFinite(ratio) || ratio <= 0) {
    return;
  }
  css['line-height'] = `${Math.round(ratio * fontSize)}px`;
  css['mso-line-height-rule'] = 'exactly';
}

/**
 * Attributi HTML numerici richiesti da Outlook per le immagini. Lo stile
 * inline da solo non basta: Word/Outlook usa width/height dell'attributo.
 */
function imageDimensionAttributes(
  node: LayoutNode,
  widthOverride?: number,
): string {
  const parts: string[] = [];
  const width = Math.round(widthOverride ?? node.width);
  const height = Math.round(node.height);
  if (Number.isFinite(width) && width > 0) {
    parts.push(`width="${width}"`);
  }
  if (Number.isFinite(height) && height > 0) {
    parts.push(`height="${height}"`);
  }
  parts.push('border="0"');
  return ` ${parts.join(' ')}`;
}

const DEFAULT_BUTTON_FILL = '#ffffff';
const DEFAULT_BUTTON_FONT_FAMILY = 'Arial, Helvetica, sans-serif';
const DEFAULT_BUTTON_FONT_SIZE = '16px';
const DEFAULT_BUTTON_FONT_WEIGHT = 'normal';
const DEFAULT_BUTTON_COLOR = '#000000';
const MAX_ARCSIZE_PERCENT = 50;

interface ButtonBorder {
  readonly width: string;
  readonly style: string;
  readonly color: string;
}

/**
 * Legge una dimensione solo se è un px esplicito. Percentuali e altre unità
 * non sono affidabili nel motore Word: in quel caso il VML va saltato.
 */
function pixelDimension(value: string | undefined): number | null {
  const match = value?.trim().match(/^(\d+(?:\.\d+)?)px$/i);
  if (!match) {
    return null;
  }
  const parsed = Number.parseFloat(match[1] ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
}

function buttonDimension(
  css: Record<string, string>,
  property: 'width' | 'height',
  fallback: number,
): number {
  const fromCss = pixelDimension(css[property]);
  if (fromCss !== null) {
    return fromCss;
  }
  const rounded = Math.round(fallback);
  return Number.isFinite(rounded) && rounded > 0 ? rounded : 1;
}

/** Bordo visibile del pulsante, se dichiarato. */
function buttonBorder(css: Record<string, string>): ButtonBorder | null {
  const width = css['border-width']?.trim();
  const style = css['border-style']?.trim();
  const color = css['border-color']?.trim();
  if (!width || !style || !color) {
    return null;
  }
  if (width === '0' || width === '0px' || style === 'none') {
    return null;
  }
  return { width, style, color };
}

function buttonRadius(css: Record<string, string>): number {
  const parsed = Number.parseFloat(css['border-radius'] ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

/**
 * arcsize è la percentuale del lato corto coperta dal raggio: 50% è il
 * massimo (forma a pillola). Con raggio 0 il roundrect resta squadrato.
 */
function buttonArcsize(radius: number, width: number, height: number): number {
  const shortSide = Math.min(width, height);
  if (radius <= 0 || shortSide <= 0) {
    return 0;
  }
  return Math.min(
    MAX_ARCSIZE_PERCENT,
    Math.max(1, Math.round((radius / shortSide) * 100)),
  );
}

function cssValue(
  css: Record<string, string>,
  property: string,
  fallback: string,
): string {
  return css[property] ?? fallback;
}

/**
 * Pulsante bulletproof: in Outlook Desktop il testo di un `<a>` non viene
 * centrato verticalmente (Word ignora height/line-height). Il VML roundrect
 * con v-text-anchor:middle fa da bottone per MSO; l'`<a>` inline-block resta
 * il fallback per gli altri client.
 *
 * Quando è disponibile il PNG generato in export (`roundedBackgroundSrc`) il
 * CTA è SEMPRE un'immagine cliccabile, per tutti i client (incluso Outlook
 * classico e i contesti plainMso): niente VML condizionale né differenze di
 * forma tra Outlook desktop, Outlook.com/new Outlook e webmail. Il VML/anchor
 * CSS resta solo come fallback quando il PNG non è disponibile (es. ambiente
 * senza canvas).
 */
function renderButton(
  node: LayoutNode,
  css: Record<string, string>,
  plainMso = false,
): string {
  // SEC-01: l'href è sempre filtrato con la policy condivisa. Gli schemi
  // pericolosi vengono neutralizzati in `#`; il validator segnala l'originale.
  const href = escapeHtml(sanitizeHref(node.href) ?? '#');
  const text = escapeMultilineHtml(node.text || '');
  const width = buttonDimension(css, 'width', node.width);
  const height = buttonDimension(css, 'height', node.height);

  // CTA come immagine PNG reale: il testo è disegnato nel PNG e l'anchor
  // attorno all'img rende tutta l'immagine cliccabile. Vale per tutti i
  // client, anche in plainMso (dentro v:textbox): nessun commento MSO/VML.
  if (node.roundedBackgroundSrc) {
    const altText = normalizeImageAlt(node.text || '');
    const imgW = Math.max(1, Math.round(width));
    const imgH = Math.max(1, Math.round(height));
    const buttonImage = `<img src="${escapeHtml(
      node.roundedBackgroundSrc,
    )}" alt="${escapeHtml(altText)}" width="${imgW}" height="${imgH}" border="0" class="lk-button-img" style="display:block;width:${imgW}px;height:${imgH}px;border:0" />`;
    return `<a href="${href}" style="display:inline-block;text-decoration:none;">${buttonImage}</a>`;
  }

  const radius = buttonRadius(css);
  const border = buttonBorder(css);
  const fill = cssValue(css, 'background-color', DEFAULT_BUTTON_FILL);
  const color = cssValue(css, 'color', DEFAULT_BUTTON_COLOR);
  const fontFamily = cssValue(css, 'font-family', DEFAULT_BUTTON_FONT_FAMILY);
  const fontSize = cssValue(css, 'font-size', DEFAULT_BUTTON_FONT_SIZE);
  const fontWeight = cssValue(css, 'font-weight', DEFAULT_BUTTON_FONT_WEIGHT);

  const rectangleStyle = escapeHtml(
    inlineCssString({
      height: `${height}px`,
      'v-text-anchor': 'middle',
      width: `${width}px`,
    }),
  );
  const labelStyle = escapeHtml(
    inlineCssString({
      'text-align': 'center',
      color,
      'font-family': fontFamily,
      'font-size': fontSize,
      'font-weight': fontWeight,
      'line-height': `${height}px`,
      'mso-line-height-rule': 'exactly',
    }),
  );
  const stroke = border
    ? ` stroke="t" strokecolor="${escapeHtml(
        border.color,
      )}" strokeweight="${escapeHtml(border.width)}"`
    : ' stroke="f"';
  const arcsize = buttonArcsize(radius, width, height);
  const vml = `<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="${rectangleStyle}" arcsize="${arcsize}%"${stroke} fillcolor="${escapeHtml(fill)}"><w:anchorlock/><div style="${labelStyle}">${text}</div></v:roundrect>`;

  if (plainMso) {
    // Dentro v:textbox il pulsante resta un anchor semplice: i client MSO
    // classico non devono ricevere commenti condizionali annidati.
    const plainAnchorStyle: Record<string, string> = {
      display: 'inline-block',
      'line-height': `${height}px`,
      'mso-line-height-rule': 'exactly',
      width: `${width}px`,
      'text-align': 'center',
      'text-decoration': 'none',
      'background-color': fill,
      color,
      'font-family': fontFamily,
      'font-size': fontSize,
      'font-weight': fontWeight,
      ...(border
        ? { border: `${border.width} ${border.style} ${border.color}` }
        : {}),
      'border-radius': `${radius}px`,
    };
    return `<a href="${href}" style="${escapeHtml(
      inlineCssString(plainAnchorStyle),
    )}">${text}</a>`;
  }

  // Fallback Outlook.com/Nuovo Outlook: il box (sfondo, bordo, angoli,
  // dimensioni) vive sulla td annidata, cosÃ¬ sopravvive anche quando il
  // client rimuove display/width dall'anchor. L'anchor porta solo link,
  // testo, colore e tipografia: niente doppio bordo/sfondo.
  const buttonTdStyle: Record<string, string> = {
    width: `${width}px`,
    height: `${height}px`,
    'background-color': fill,
  };
  if (border) {
    buttonTdStyle['border-color'] = border.color;
    buttonTdStyle['border-width'] = border.width;
    buttonTdStyle['border-style'] = border.style;
  }
  buttonTdStyle['border-radius'] = `${radius}px`;
  buttonTdStyle['box-sizing'] = 'border-box';
  buttonTdStyle['text-align'] = 'center';
  buttonTdStyle['vertical-align'] = 'middle';

  const anchorStyle: Record<string, string> = {
    display: 'inline-block',
    'text-decoration': 'none',
    color,
    'font-family': fontFamily,
    'font-size': fontSize,
    'font-weight': fontWeight,
    'line-height': `${height}px`,
    'mso-line-height-rule': 'exactly',
    width: '100%',
    'text-align': 'center',
  };
  const anchor = `<a href="${href}" style="${escapeHtml(
    inlineCssString(anchorStyle),
  )}">${text}</a>`;
  const fallback = `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="${width}" class="lk-button-table"><tr><td width="${width}" height="${height}" align="center" valign="middle"${styleAttribute(
    buttonTdStyle,
  )}>${anchor}</td></tr></table>`;

  return `<!--[if mso]>${vml}<![endif]--><!--[if !mso]><!-->${fallback}<!--<![endif]-->`;
}

// eslint-disable-next-line complexity
function compositeBoxAlt(node: LayoutNode): string {
  const parts: string[] = [];
  if (node.children.length > 0) {
    const sorted = [...node.children].sort((a, b) => a.zIndex - b.zIndex);
    for (const child of sorted) {
      if (child.type !== 'TEXT') {
        continue;
      }
      const text = (child.text || '').replace(/\s+/g, ' ').trim();
      if (text) {
        parts.push(text);
      }
    }
  }
  if (parts.length === 0 && node.text) {
    const text = node.text.replace(/\s+/g, ' ').trim();
    if (text) {
      parts.push(text);
    }
  }
  if (parts.length === 0 && node.label) {
    const label = node.label.replace(/\s+/g, ' ').trim();
    if (label) {
      parts.push(label);
    }
  }
  if (parts.length === 0 && node.alt) {
    const alt = node.alt.replace(/\s+/g, ' ').trim();
    if (alt) {
      parts.push(alt);
    }
  }
  return normalizeImageAlt(parts.join(' ').trim(), 'Box');
}

/**
 * Box con PNG composito (testo già disegnato nell'immagine): vera `<img>`
 * per tutti i client, incluso Outlook classico, senza background-image CSS
 * né VML condizionale. Se il nodo ha un href valido l'immagine è cliccabile.
 */
// eslint-disable-next-line complexity
function renderCompositeBoxImage(
  node: LayoutNode,
  width: number,
  height: number,
): string {
  const src = node.roundedBackgroundSrc;
  if (!src) {
    return '';
  }
  const fallbackWidth = Number.isFinite(node.width) && node.width > 0 ? node.width : 1;
  const fallbackHeight =
    Number.isFinite(node.height) && node.height > 0 ? node.height : 1;
  const imgW = Math.max(
    1,
    Math.round(Number.isFinite(width) && width > 0 ? width : fallbackWidth),
  );
  const imgH = Math.max(
    1,
    Math.round(Number.isFinite(height) && height > 0 ? height : fallbackHeight),
  );
  const alt = escapeHtml(compositeBoxAlt(node));
  const img = `<img src="${escapeHtml(
    src,
  )}" alt="${alt}" width="${imgW}" height="${imgH}" border="0" class="lk-box-img" style="display:block;width:${imgW}px;height:${imgH}px;border:0" />`;
  const safeHref = node.href ? sanitizeHref(node.href) : null;
  if (safeHref) {
    return `<a href="${escapeHtml(
      safeHref,
    )}" style="display:inline-block;text-decoration:none;">${img}</a>`;
  }
  return img;
}

/**
 * Renderizza ricorsivamente un layout node (container o foglia) in HTML.
 */
// eslint-disable-next-line complexity
function renderNode(
  node: EmailTableNode,
  cellWidth: number,
  options: RenderOptions = {},
): string {
  const layoutNode = node.node;
  const isCompositeBackground =
    layoutNode.roundedBackgroundComposite === true &&
    typeof layoutNode.roundedBackgroundSrc === 'string' &&
    layoutNode.roundedBackgroundSrc.length > 0;
  if (
    isCompositeBackground &&
    (layoutNode.type === 'CONTAINER' || layoutNode.type === 'GROUP')
  ) {
    const attrs = tdAttributes(node, cellWidth);
    const tableWidth = Math.max(1, roundedFinite(cellWidth, 1));
    const height = Math.max(1, elementHeight(layoutNode));
    const outerStyle = styleAttribute({
      width: `${tableWidth}px`,
      height: `${height}px`,
    });
    const imgWidth = layoutNode.overlay ? layoutNode.width : tableWidth;
    const imgHeight = layoutNode.overlay ? layoutNode.height : height;
    const content = renderCompositeBoxImage(
      layoutNode,
      imgWidth,
      imgHeight,
    );
    return `<td class="lk-cell"${attrs}${outerStyle}>${content}</td>`;
  }
  const roundedContainer =
    (layoutNode.type === 'CONTAINER' || layoutNode.type === 'GROUP') &&
    !layoutNode.overlay &&
    typeof layoutNode.roundedBackgroundSrc === 'string' &&
    layoutNode.roundedBackgroundSrc.length > 0 &&
    options.plainMso !== true;
  if (roundedContainer) {
    return renderRoundedContainerCell(node, cellWidth, options);
  }
  const attrs = tdAttributes(node, cellWidth);
  const style = nodeStyle(node, cellWidth);
  const content = renderNodeContent(node.node, cellWidth, options);

  return `<td class="lk-cell"${attrs}${style}>${content}</td>`;
}

/**
 * Container/GROUP con sfondo PNG: il box (fill/bordo/angoli/accento) vive in
 * un'immagine reale nel ramo non-MSO, mentre i figli restano HTML sopra e
 * modificabili. Per Outlook classico resta il VML condizionale con lo stesso
 * box e le righe interne in modalità plainMso.
 */
function renderRoundedContainerCell(
  node: EmailTableNode,
  cellWidth: number,
  options: RenderOptions,
): string {
  const layoutNode = node.node;
  const src = layoutNode.roundedBackgroundSrc;
  if (!src) {
    const attrs = tdAttributes(node, cellWidth);
    const style = nodeStyle(node, cellWidth);
    return `<td class="lk-cell"${attrs}${style}>${renderNodeContent(
      layoutNode,
      cellWidth,
      options,
    )}</td>`;
  }
  const attrs = tdAttributes(node, cellWidth);
  const tableWidth = Math.max(1, roundedFinite(cellWidth, 1));
  const height = Math.max(1, elementHeight(layoutNode));
  const outerStyle = styleAttribute({
    width: `${tableWidth}px`,
    height: `${height}px`,
  });
  const innerHtml = renderContainerTable(layoutNode, tableWidth, options);
  const msoInnerHtml = neutralizeCommentEnd(
    renderContainerTable(layoutNode, tableWidth, {
      ...options,
      plainMso: true,
    }),
  );
  const msoCss = sanitizeCssForOutlook(layoutNode.css, {
    dropDisplay: true,
    allowOverlayBackground: true,
  });
  const vml = buildOverlayShapeVml({
    width: tableWidth,
    height,
    css: msoCss,
    innerHtml: msoInnerHtml,
  });
  const boxStyle: Record<string, string> = {
    width: `${tableWidth}px`,
    height: `${height}px`,
    'background-image': cssUrlValue(src),
    'background-size': '100% 100%',
    'background-repeat': 'no-repeat',
  };
  const htmlBlock = `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="${tableWidth}" class="lk-box-table"><tr><td width="${tableWidth}" height="${height}" valign="top"${overlayStyleAttribute(
    boxStyle,
  )}>${innerHtml}</td></tr></table>`;
  return `<td class="lk-cell"${attrs}${outerStyle}><!--[if mso]>${vml}<![endif]--><!--[if !mso]><!-->${htmlBlock}<!--<![endif]--></td>`;
}

/**
 * Renderizza il contenuto di una cella (se è un container annidato, tabella annidata).
 */
function renderNodeContent(
  node: LayoutNode,
  cellWidth: number,
  options: RenderOptions = {},
): string {
  if (node.overlay) {
    if (
      node.roundedBackgroundComposite === true &&
      typeof node.roundedBackgroundSrc === 'string' &&
      node.roundedBackgroundSrc.length > 0
    ) {
      return renderCompositeBoxImage(node, node.width, elementHeight(node));
    }
    return renderOverlayContent(node, cellWidth);
  }
  if (node.isContainer && node.children.length > 0) {
    return renderContainerTable(node, cellWidth, options);
  }
  return renderLeafContent(node, cellWidth, options);
}

const SHAPE_TD_TEXT_PROPERTIES = [
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-decoration',
  'text-transform',
  'letter-spacing',
] as const;

const SHAPE_TD_BOX_PROPERTIES = [
  'background-color',
  'background',
  'background-image',
  'border-color',
  'border-width',
  'border-style',
] as const;

/**
 * Stili della td annidata per il fallback non-MSO delle forme "box":
 * Outlook.com conserva gli stili su td/table ma svuota i div con sfondo/bordo.
 * La td porta il box completo (incluso border-radius) e la tipografia del
 * testo, senza `display` (regola Outlook sulle celle).
 */
function shapeFallbackTdCss(
  css: Record<string, string>,
  shapeType: string | undefined,
  width: number,
  height: number,
  text: string,
  roundedBackgroundSrc?: string,
): Record<string, string> {
  const style: Record<string, string> = {
    width: `${width}px`,
    height: `${height}px`,
  };
  if (roundedBackgroundSrc) {
    // Il PNG generato contiene già fill, bordo, angoli e accento: nel ramo
    // non-MSO la td mostra solo l'immagine e lascia il testo HTML sopra.
    style['background-image'] = cssUrlValue(roundedBackgroundSrc);
    style['background-size'] = '100% 100%';
    style['background-repeat'] = 'no-repeat';
  } else {
    const fallback = buildShapeCssFallback(
      shapeType,
      width,
      height,
      css,
      text,
    );
    for (const property of SHAPE_TD_BOX_PROPERTIES) {
      const value = css[property];
      if (value) {
        style[property] = value;
      }
    }
    const radius = fallback['border-radius'] ?? css['border-radius'];
    if (radius) {
      style['border-radius'] = radius;
    }
  }
  style['box-sizing'] = 'border-box';
  style['text-align'] = 'center';
  style['vertical-align'] = 'middle';
  style['line-height'] = `${height}px`;
  for (const property of SHAPE_TD_TEXT_PROPERTIES) {
    const value = css[property];
    if (value) {
      style[property] = value;
    }
  }
  return style;
}

function renderShapeBoxFallback(
  shapeType: string | undefined,
  css: Record<string, string>,
  widthValue: number,
  heightValue: number,
  text: string,
  roundedBackgroundSrc?: string,
): string {
  const width = Math.max(1, Math.round(widthValue));
  const height = Math.max(1, Math.round(heightValue));
  const style = shapeFallbackTdCss(
    css,
    shapeType,
    width,
    height,
    text,
    roundedBackgroundSrc,
  );
  const styleAttr = roundedBackgroundSrc
    ? overlayStyleAttribute(style)
    : styleAttribute(style);
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="${width}" class="lk-shape-table"><tr><td width="${width}" height="${height}" align="center" valign="middle"${styleAttr}>${escapeMultilineHtml(
    text,
  )}</td></tr></table>`;
}

function renderDivider(
  css: Record<string, string>,
  cellWidth: number,
): string {
  const strokeWidth = css['border-width'] ?? '1px';
  const borderStyle = css['border-style'] ?? 'solid';
  const stroke = css['border-color'] ?? '#000000';
  const width = Math.max(1, cellWidth);
  return `<hr${styleAttribute({
    border: '0',
    'border-top': `${strokeWidth} ${borderStyle} ${stroke}`,
    height: '0',
    width: `${width}px`,
    background: 'transparent',
    margin: '0',
  })} />`;
}

/**
 * Barra della lingua (SHAPE + shapeType 'language-bar'): markup Outlook-safe
 * con un link separato per ogni lingua visibile. Nessun VML, nessun SVG, nessun
 * flex/grid. Quando il canvas è disponibile ogni tab è un'immagine PNG generata
 * da `buildLanguageBarTabImages`; altrimenti si usa il fallback testo+bandierina.
 */
function renderLanguageBar(
  node: LayoutNode,
  cellWidth: number,
  css: Record<string, string>,
): string {
  const config = normalizeLanguageBarConfig(node.languageBar);
  const langs = getVisibleLanguageDefinitions(config);
  if (langs.length === 0) {
    return '';
  }

  const height = elementHeight(node);
  const width = Math.max(1, roundedFinite(cellWidth, 1));
  const { style: tableStyle, bgcolorAttr } = languageBarTableStyle(
    css,
    width,
    height,
  );
  const useContainerBackground = languageBarUsesContainerBackground(config.style);

  const fill = css['background-color'];
  const stroke = css['border-color'];
  const color = css.color ?? '#0f172a';
  const fontSize = parseCssPx(css, 'font-size') || 14;
  const fontWeight = css['font-weight'] ?? 'bold';
  const fontFamily = css['font-family'] ?? 'Arial, Helvetica, sans-serif';
  const gap = Math.max(2, Math.round(fontSize * 0.45));
  const sepWidth = 2;

  // Vista minima dell'elemento canvas per `buildLanguageBarTabImages`.
  const canvasView: CanvasElement = languageBarCanvasView(
    node,
    css,
    fill,
    stroke,
    fontSize,
    fontWeight,
    fontFamily,
    color,
  );

  const tabImages = buildLanguageBarTabImages(canvasView);
  const hasImages = tabImages.length > 0;
  const imageByLang = new Map(tabImages.map(img => [img.lang, img]));

  let html = `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="${width}" class="lk-lang-table"${bgcolorAttr}${styleAttribute(tableStyle)}>`;
  html += '<tr>';

  for (let i = 0; i < langs.length; i++) {
    const def = langs[i]!;
    const label = getLanguageBarLabel(def, config);
    const active = def.code === config.activeLanguage;
    const href = `#${def.anchorId}`;

    const sepHtml =
      i > 0
        ? languageBarSeparator(
            config.style,
            sepWidth,
            gap,
            stroke || color || '#94a3b8',
            fontSize,
            height,
          )
        : '';
    html += languageBarLangCell(
      config,
      def,
      active,
      href,
      label,
      sepHtml,
      hasImages,
      imageByLang,
      color,
      fontSize,
      fontWeight,
      fontFamily,
      height,
      useContainerBackground,
    );
  }

  html += '</tr></table>';
  return html;
}

/** Renderizza una lingua: eventuale separatore + cella tab (immagine o link fallback). */
function languageBarLangCell(
  config: LanguageBarConfig,
  def: LanguageDefinition,
  active: boolean,
  href: string,
  label: string,
  sepHtml: string,
  hasImages: boolean,
  imageByLang: Map<
    string,
    { lang: string; dataUrl: string; width: number; height: number }
  >,
  color: string,
  fontSize: number,
  fontWeight: string,
  fontFamily: string,
  height: number,
  useContainerBackground: boolean,
): string {
  let html = sepHtml;
  if (hasImages) {
    const img = imageByLang.get(def.code);
    if (img) {
      html += languageBarTabImageCell(img, href, label);
    }
  } else {
    html += languageBarTabLinkCell(
      def,
      config,
      active,
      color,
      fontSize,
      fontWeight,
      fontFamily,
      height,
      useContainerBackground,
    );
  }
  return html;
}

/** Parsisce una dimensione CSS in px (es. "2px" → 2); assente o invalido → 0. */
function parseCssPx(css: Record<string, string>, key: string): number {
  const raw = css[key];
  if (!raw) {
    return 0;
  }
  const parsed = Number.parseFloat(String(raw).replace('px', ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Stile box della tabella esterna (bgcolor attribute + inline background-color, bordo, raggio). */
function languageBarTableStyle(
  css: Record<string, string>,
  width: number,
  height: number,
): { style: Record<string, string>; bgcolorAttr: string } {
  const fill = css['background-color'];
  const stroke = css['border-color'];
  const strokeWidth = parseCssPx(css, 'border-width');
  const borderStyle = css['border-style'];
  const cornerRadius = parseCssPx(css, 'border-radius');

  const style: Record<string, string> = {
    width: `${width}px`,
    height: `${height}px`,
    'border-collapse': 'collapse',
    'mso-table-lspace': '0pt',
    'mso-table-rspace': '0pt',
  };
  const hasFill = fill && fill !== 'transparent';
  if (hasFill) {
    style['background-color'] = fill;
  }
  if (strokeWidth > 0 && borderStyle && borderStyle !== 'none' && stroke) {
    style.border = `${strokeWidth}px ${borderStyle} ${stroke}`;
  }
  if (cornerRadius > 0) {
    style['border-radius'] = `${cornerRadius}px`;
  }
  const bgcolorAttr = hasFill ? ` bgcolor="${escapeHtml(fill)}"` : '';
  return { style, bgcolorAttr };
}

/** Vista minima dell'elemento canvas per `buildLanguageBarTabImages`. */
function languageBarCanvasView(
  node: LayoutNode,
  css: Record<string, string>,
  fill: string | undefined,
  stroke: string | undefined,
  fontSize: number,
  fontWeight: string,
  fontFamily: string,
  color: string,
): CanvasElement {
  const strokeWidthRaw = css['border-width'];
  const strokeWidth = strokeWidthRaw
    ? Number.parseFloat(String(strokeWidthRaw).replace('px', ''))
    : 0;
  const borderStyle = css['border-style'];
  const cornerRadiusRaw = css['border-radius'];
  const cornerRadius = cornerRadiusRaw
    ? Number.parseFloat(String(cornerRadiusRaw).replace('px', ''))
    : 0;

  return {
    id: node.id,
    type: 'SHAPE',
    x: node.x,
    y: node.y,
    width: node.width,
    height: node.height,
    rotation: 0,
    zIndex: node.zIndex,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: '',
    imageSrc: null,
    cornerRadius,
    label: '',
    fill,
    stroke,
    ...(strokeWidth > 0 ? { strokeWidth } : {}),
    ...(borderStyle
      ? { borderStyle: borderStyle as CanvasElement['borderStyle'] }
      : {}),
    fontSize,
    fontWeight,
    fontFamily,
    color,
    languageBar: node.languageBar,
  };
}

/** Cella separatore tra tab (`|` per flags-pipes, spacer altrimenti). */
function languageBarSeparator(
  style: string,
  sepWidth: number,
  gap: number,
  sepColor: string,
  fontSize: number,
  height: number,
): string {
  if (style === 'flags-pipes') {
    return `<td width="${sepWidth}" height="${height}" align="center" valign="middle"${languageBarInlineStyle({
      color: sepColor,
      'font-size': `${fontSize}px`,
      'line-height': `${height}px`,
      'mso-line-height-rule': 'exactly',
    })}>${escapeHtml('|')}</td>`;
  }
  return `<td width="${gap}" height="0" style="height:0;font-size:0;line-height:0;mso-line-height-rule:exactly"></td>`;
}

/** Piccolo helper per stile inline già escapato. */
function languageBarInlineStyle(css: Record<string, string>): string {
  return styleAttribute(css);
}

/** Cella tab con immagine PNG (canvas disponibile). */
function languageBarTabImageCell(
  img: { lang: string; dataUrl: string; width: number; height: number },
  href: string,
  label: string,
): string {
  const imgTag = `<img src="${escapeHtml(
    img.dataUrl,
  )}" alt="${escapeHtml(label)}" width="${img.width}" height="${img.height}" border="0" class="lk-lang-tab-img" style="display:block;border:0" />`;
  return `<td width="${img.width}" height="${img.height}" align="center" valign="middle"><a href="${escapeHtml(href)}" style="text-decoration:none;display:block">${imgTag}</a></td>`;
}

/** Cella tab con link testo + bandierina (fallback senza canvas). */
function languageBarTabLinkCell(
  def: LanguageDefinition,
  config: LanguageBarConfig,
  active: boolean,
  color: string,
  fontSize: number,
  fontWeight: string,
  fontFamily: string,
  height: number,
  useContainerBackground: boolean,
): string {
  const anchorStyle: Record<string, string> = {
    'text-decoration': 'none',
    display: 'inline-block',
    'vertical-align': 'middle',
    'line-height': `${height}px`,
    'mso-line-height-rule': 'exactly',
    color: active ? resolveLanguageBarActiveTextColor(config) : color,
    'font-family': fontFamily,
    'font-size': `${fontSize}px`,
    'font-weight': fontWeight,
  };
  if (!useContainerBackground && active) {
    anchorStyle['background-color'] = config.activeColor;
  }
  let inner = '';
  if (config.showFlags) {
    inner += `<img src="${escapeHtml(
      def.flagDataUrl,
    )}" alt="" width="18" height="12" border="0" style="border:0;vertical-align:middle" />`;
  }
  inner += escapeHtml(getLanguageBarLabel(def, config));
  return `<td align="center" valign="middle"><a href="${escapeHtml(
    `#${def.anchorId}`,
  )}" style="${escapeHtml(inlineCssString(anchorStyle))}">${inner}</a></td>`;
}

/**
 * Renderizza un contenuto foglia (testo, immagine, shape, pulsante, divider).
 */
// eslint-disable-next-line complexity
function renderLeafContent(
  node: LayoutNode,
  cellWidth: number,
  options: RenderOptions = {},
): string {
  const css = sanitizeCssForOutlook(node.css);
  const plainMso = options.plainMso === true;
  const type = node.type;
  if (type === 'TEXT' || type === 'BUTTON') {
    applyOutlookLineHeight(css);
  }

  switch (type) {
    case 'TEXT': {
      const innerCss = stripBoxCss(css);
      innerCss.width = `${cellWidth}px`;
      const content =
        node.richText && node.richText.length > 0
          ? renderRichTextHtml(node.richText)
          : escapeMultilineHtml(node.text || '');
      return `<div${styleAttribute(innerCss)}>${content}</div>`;
    }

    case 'IMAGE': {
      const src = resolveAssetUrl(node.src);
      // Asset locale (blob:/asset:/object URL/data URI): non renderizzato,
      // nessun src locale finisce nell'HTML esportato (decisione D3).
      if (!src) {
        return '';
      }
      const innerCss = stripBoxCss(css);
      innerCss.width = `${cellWidth}px`;
      // Il border-radius dell'elemento va applicato all'<img>: sugli stessi
      // client che usano il fallback HTML (Nuovo Outlook/Chromium) il VML non
      // esiste e senza radius gli angoli resterebbero squadrati.
      if (css['border-radius']) {
        innerCss['border-radius'] = css['border-radius'];
      }
      if (innerCss.display !== 'none') {
        innerCss.display = 'block';
      }
      return `<img src="${escapeHtml(src)}" alt="${escapeHtml(
        normalizeImageAlt(node.alt || ''),
      )}"${imageDimensionAttributes(
        node,
        cellWidth,
      )} class="lk-img"${styleAttribute(innerCss)} />`;
    }

    case 'SHAPE': {
      // Barra della lingua: markup di link separati, nessun VML/SVG.
      if (node.shapeType === 'language-bar' || Boolean(node.languageBar)) {
        return renderLanguageBar(node, cellWidth, css);
      }
      // La td è solo layout: la forma vive nel VML MSO per Outlook Desktop
      // e nel div HTML con stili box per gli altri client. Niente doppioni.
      const height = elementHeight(node);
      if (
        node.roundedBackgroundComposite === true &&
        typeof node.roundedBackgroundSrc === 'string' &&
        node.roundedBackgroundSrc.length > 0
      ) {
        return renderCompositeBoxImage(node, cellWidth, height);
      }
      const shapeText = node.text || '';
      const glyph = getShapeFallbackGlyph(node.shapeType, shapeText);
      if (glyph) {
        // Fallback a glifo: niente bordo/sfondo né clip-path, testo centrato.
        const glyphCss = buildShapeCssFallback(
          node.shapeType,
          cellWidth,
          height,
          css,
          shapeText,
        );
        const fallback = `<div${styleAttribute(
          glyphCss,
        )}>${escapeHtml(glyph)}</div>`;
        if (plainMso) {
          return fallback;
        }
        const vml = buildShapeVml({
          shapeType: node.shapeType,
          width: cellWidth,
          height,
          css,
          text: shapeText,
        });
        return `<!--[if mso]>${vml}<![endif]--><!--[if !mso]><!-->${fallback}<!--<![endif]-->`;
      }
      const fallback = renderShapeBoxFallback(
        node.shapeType,
        css,
        cellWidth,
        height,
        shapeText,
        plainMso ? '' : node.roundedBackgroundSrc,
      );
      if (plainMso) {
        return fallback;
      }
      const vml = buildShapeVml({
        shapeType: node.shapeType,
        width: cellWidth,
        height,
        css,
        text: shapeText,
      });
      return `<!--[if mso]>${vml}<![endif]--><!--[if !mso]><!-->${fallback}<!--<![endif]-->`;
    }

    case 'BUTTON':
      return renderButton(node, css, plainMso);

    case 'DIVIDER':
      return renderDivider(css, cellWidth);

    case 'CONTAINER':
    case 'GROUP':
      // Un container senza figli non deve stampare il proprio id.
      return '';

    default:
      return '';
  }
}

/**
 * Attributo style per il blocco overlay: a differenza di `styleAttribute`
 * non codifica gli apici singoli, così `url('...')` resta leggibile nel CSS
 * inline. Gli apici doppi (delimitatori dell'attributo) e `& < >` sono
 * comunque escapati.
 */
function overlayStyleAttribute(css: Record<string, string>): string {
  const serialized = inlineCssString(css)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  return ` style="${serialized}"`;
}

function cssUrlValue(src: string): string {
  const escaped = src
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/[\r\n]/g, '');
  return `url('${escaped}')`;
}

/**
 * Fallback composito per immagine + testi/pulsanti sovrapposti.
 *
 * - Non-MSO (Nuovo Outlook/Chromium/Gmail): div con immagine di sfondo CSS
 *   `background-size:cover` + colore solido di riserva per contrasto.
 * - MSO (Outlook classico): v:rect con v:fill `type="tile"` e textbox
 *   contenente le stesse righe interne posizionate.
 *
 * Le righe interne usano lo stesso layout a tabelle-riga/spacer del
 * container, con origine nell'angolo dell'immagine.
 */
/**
 * Neutralizza eventuali sequenze di chiusura commento HTML nel contenuto
 * inserito dentro il commento condizionale MSO esterno. I commenti HTML non
 * sono annidabili: un `-->` interno chiuderebbe il commento esterno e
 * farebbe trapelare markup in Nuovo Outlook/Chromium.
 */
function neutralizeCommentEnd(html: string): string {
  return html.replace(/--!?>/g, match => `${match.slice(0, -1)}&gt;`);
}

const ALLOWED_BORDER_STYLES = new Set(['solid', 'dashed', 'dotted']);

function overlayBorderCss(
  background: OverlayBackgroundBox,
  fallbackColor: string,
): Record<string, string> {
  const borderWidth = background.borderWidth?.trim() ?? '';
  const borderStyle = background.borderStyle?.trim().toLowerCase() ?? '';
  const borderColor = background.borderColor?.trim() ?? '';
  const parsedBorderWidth = Number.parseFloat(borderWidth);
  if (
    borderColor === '' ||
    !ALLOWED_BORDER_STYLES.has(borderStyle) ||
    !Number.isFinite(parsedBorderWidth) ||
    parsedBorderWidth <= 0
  ) {
    return {};
  }
  return {
    'border-color': sanitizeCssColor(borderColor, fallbackColor),
    'border-width': borderWidth,
    'border-style': borderStyle,
  };
}

/**
 * Stili box del blocco overlay per sfondi SHAPE/CONTAINER: colore,
 * eventually gradiente, bordo, raggio e box-sizing. Il valore di fallback
 * resta il colore solido per i client senza gradienti.
 */
function overlayBackgroundCss(
  overlay: NonNullable<LayoutNode['overlay']>,
  tableWidth: number,
  height: number,
): Record<string, string> {
  const background = overlay.background ?? {};
  const fallbackColor = sanitizeCssColor(overlay.fallbackColor, '#ffffff');
  const css: Record<string, string> = {
    width: `${tableWidth}px`,
    height: `${height}px`,
  };
  if (background.backgroundColor) {
    css['background-color'] = sanitizeCssColor(
      background.backgroundColor,
      fallbackColor,
    );
  } else if (!background.backgroundImage) {
    css['background-color'] = fallbackColor;
  }
  if (background.backgroundImage) {
    css['background-image'] = background.backgroundImage;
  }
  Object.assign(css, overlayBorderCss(background, fallbackColor));
  if (background.cornerRadius) {
    css['border-radius'] = background.cornerRadius;
  }
  const clean = sanitizeCssForOutlook(css, {
    dropDisplay: true,
    allowOverlayBackground: true,
  });
  clean['box-sizing'] = 'border-box';
  return clean;
}

function renderOverlayContent(node: LayoutNode, cellWidth: number): string {
  const overlay = node.overlay;
  if (!overlay) {
    return '';
  }
  const tableWidth = Math.max(1, roundedFinite(cellWidth, 1));
  const height = elementHeight(node);
  const fallbackColor = sanitizeCssColor(overlay.fallbackColor, '#1e293b');
  if (overlay.backgroundSrc) {
    const rows = layoutRowGroups(
      groupChildrenByRow(node.children),
      node.x,
      node.y,
      tableWidth,
    );
    const innerHtml = renderRows(rows, tableWidth);
    const msoInnerHtml = neutralizeCommentEnd(
      renderRows(rows, tableWidth, { plainMso: true }),
    );
    const backgroundCss = sanitizeCssForOutlook(
      {
        width: `${tableWidth}px`,
        height: `${height}px`,
        'background-color': fallbackColor,
        'background-image': cssUrlValue(overlay.backgroundSrc),
        'background-size': 'cover',
        'background-position': 'center',
        'background-repeat': 'no-repeat',
      },
      { dropDisplay: true, allowOverlayBackground: true },
    );
    const titleAttr = overlay.backgroundAlt
      ? ` title="${escapeHtml(overlay.backgroundAlt)}"`
      : '';
    const htmlBlock = `<div class="lk-overlay"${titleAttr}${overlayStyleAttribute(
      backgroundCss,
    )}>${innerHtml}</div>`;
    const vml = `<v:rect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" style="width:${tableWidth}px;height:${height}px" filled="true" fillcolor="${escapeHtml(
      fallbackColor,
    )}"><v:fill type="tile" src="${escapeHtml(
      overlay.backgroundSrc,
    )}" /><v:textbox inset="0,0,0,0">${msoInnerHtml}</v:textbox></v:rect>`;
    return `<!--[if mso]>${vml}<![endif]--><!--[if !mso]><!-->${htmlBlock}<!--<![endif]-->`;
  }
  const backgroundCss = overlayBackgroundCss(overlay, tableWidth, height);
  // Proposta 1: sfondo arrotondato come PNG reale (trasparente fuori dagli
  // angoli); il VML MSO resta col CSS originale per Outlook classico.
  const htmlBackgroundCss = node.roundedBackgroundSrc
    ? {
        width: `${tableWidth}px`,
        height: `${height}px`,
        'background-image': cssUrlValue(node.roundedBackgroundSrc),
        'background-size': '100% 100%',
        'background-repeat': 'no-repeat',
      }
    : backgroundCss;
  const borderWidth = Number.parseFloat(backgroundCss['border-width'] ?? '');
  const border = Number.isFinite(borderWidth) && borderWidth > 0 ? borderWidth : 0;
  const contentWidth = Math.max(1, tableWidth - border * 2);
  const rows = layoutRowGroups(
    groupChildrenByRow(node.children),
    node.x + border,
    node.y + border,
    contentWidth,
  );
  const innerHtml = renderRows(rows, contentWidth);
  const msoInnerHtml = neutralizeCommentEnd(
    renderRows(rows, contentWidth, { plainMso: true }),
  );
  const htmlBlock = `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="${tableWidth}" class="lk-overlay"><tr><td class="lk-overlay-bg" width="${tableWidth}" height="${height}" valign="top"${overlayStyleAttribute(
    htmlBackgroundCss,
  )}>${innerHtml}</td></tr></table>`;
  const vml = buildOverlayShapeVml({
    width: tableWidth,
    height,
    css: backgroundCss,
    innerHtml: msoInnerHtml,
  });
  return `<!--[if mso]>${vml}<![endif]--><!--[if !mso]><!-->${htmlBlock}<!--<![endif]-->`;
}

/**
 * Renderizza un container annidato come sequenza di tabelle-riga (una per
 * riga, con larghezza esplicita pari al container) così che Outlook e i
 * browser non allineino le colonne tra righe con struttura diversa. Le
 * proprietà visive del container restano sulla <td> esterna del nodo.
 */
function renderContainerTable(
  container: LayoutNode,
  effectiveWidth: number,
  options: RenderOptions = {},
): string {
  const tableWidth = Math.max(1, roundedFinite(effectiveWidth, 1));
  const rows = layoutRowGroups(
    groupChildrenByRow(container.children),
    container.x,
    container.y,
    tableWidth,
  );
  return renderRows(rows, tableWidth, options);
}

const FORCE_LIGHT_BODY_CLASS = 'lk-force-light';
const LIGHT_TEXT_COLOR = '#000000';

interface HtmlPageOptions {
  width: number;
  backgroundColor: string;
  forceLightTheme?: boolean;
}

function colorSchemeMeta(forceLightTheme: boolean): string {
  if (!forceLightTheme) {
    return '';
  }
  return '  <meta name="color-scheme" content="light only" />\n  <meta name="supported-color-schemes" content="light only" />\n';
}

function lightThemeStyle(
  forceLightTheme: boolean,
  backgroundColor: string,
): string {
  if (!forceLightTheme) {
    return '';
  }
  const safeBackground = escapeHtml(backgroundColor);
  return `    :root { color-scheme: only light; }
    body.${FORCE_LIGHT_BODY_CLASS} { background-color: ${safeBackground} !important; color: ${LIGHT_TEXT_COLOR} !important; }
    [data-ogsc] body.${FORCE_LIGHT_BODY_CLASS}, [data-ogsb] body.${FORCE_LIGHT_BODY_CLASS} { background-color: ${safeBackground} !important; color: ${LIGHT_TEXT_COLOR} !important; }
    u + .${FORCE_LIGHT_BODY_CLASS}, #MessageViewBody .${FORCE_LIGHT_BODY_CLASS} { background-color: ${safeBackground} !important; }
`;
}

function forceLightBodyAttribute(forceLightTheme: boolean): string {
  return forceLightTheme ? ` class="${FORCE_LIGHT_BODY_CLASS}"` : '';
}

/**
 * Costruisce l'HTML completo dell'email Outlook-safe a partire dall'albero di layout email.
 * Include doctype HTML5 e conditional comments MSO per VML.
 *
 * `forceLightTheme` (default true, W14) aggiunge meta color-scheme,
 * colori espliciti e fallback stile per Outlook.com (`[data-ogsc]`/`[data-ogsb]`)
 * e Gmail (`u + .lk-force-light`, `#MessageViewBody`). È un best effort:
 * Outlook desktop di solito rispetta i colori espliciti, Gmail/Apple possono
 * comunque invertirli.
 */
export function buildHtml(
  emailTree: EmailLayoutNode[],
  page?: HtmlPageOptions,
): string {
  const width =
    Number.isFinite(page?.width) && (page?.width ?? 0) > 0
      ? Math.round(page!.width)
      : 600;
  const tablesHtml = emailTree
    .map(node => renderEmailLayoutNode(node, width))
    .join('');
  const backgroundColor = sanitizeCssColor(
    page?.backgroundColor || '#ffffff',
    '#ffffff',
  );
  const safeBackgroundColor = escapeHtml(backgroundColor);
  const forceLightTheme = page?.forceLightTheme ?? true;

  const html = `<!DOCTYPE html>
<html lang="it" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
${colorSchemeMeta(forceLightTheme)}  <title>Lookout Export</title>
  <!--[if mso]>
  <style>
    table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    td { font-family: Arial, Helvetica, sans-serif; }
  </style>
  <xml>
    <o:OfficeDocumentSettings>
      <o:AllowPNG/>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <style>
    body { width: 100%; }
    img { border: 0; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    table { border-collapse: collapse; }
    hr { margin: 0; border: 0; }
${lightThemeStyle(forceLightTheme, backgroundColor)}  </style>
  <!--[if !mso]><!-->
  <style>
    @media only screen and (max-width: 620px) {
      .lk-container { width: 100% !important; }
      .lk-row-table { width: 100% !important; }
      .lk-spacer, .lk-spacer-row { display: none !important; }
      .lk-row > td:not(.lk-spacer), .lk-cell { display: block !important; width: 100% !important; box-sizing: border-box; }
      .lk-img { width: 100% !important; height: auto !important; }
    }
  </style>
  <!--<![endif]-->
</head>
<body${forceLightBodyAttribute(forceLightTheme)} style="margin:0;padding:0;background:${safeBackgroundColor};width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${safeBackgroundColor};">
    <tr>
      <td align="center" valign="top" style="background-color:${safeBackgroundColor};">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="${width}" class="lk-container">
          <tr>
            <td>
              ${tablesHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return html;
}

/**
 * Renderizza un singolo nodo EmailLayoutNode in una sequenza di tabelle-riga
 * (una per riga/riga spaziatrice) con larghezza esplicita pari alla larghezza
 * pagina e celle posizionate con spacer.
 */
function renderEmailLayoutNode(
  node: EmailLayoutNode,
  pageWidth: number,
): string {
  const tableWidth = Math.max(1, roundedFinite(pageWidth, 600));
  const groups = node.rows.map(row => row.nodes.map(cell => cell.node));
  const rows = layoutRowGroups(groups, 0, 0, tableWidth);
  return renderRows(rows, tableWidth);
}
