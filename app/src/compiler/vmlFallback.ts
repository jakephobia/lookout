/* eslint-disable complexity */
/**
 * Applica fallback VML per le feature che Outlook Desktop non supporta:
 * gradienti e bordi arrotondati (roundrect).
 *
 * L'HTML generato da HtmlBuilder è una sequenza di celle `<td>` anche
 * annidate: il parsing lineare con regex non-greedy spezzerebbe le tabelle
 * interne, quindi qui si costruisce l'albero delle celle e si trasforma
 * ogni cella una sola volta, dalla più interna alla più esterna.
 */
import { inlineCssString } from '../utils/elementCss';
import { escapeHtml } from '../utils/htmlEscape';

export interface VmlConfig {
  /** Se vero, aggiunge roundrect per elementi con border-radius. */
  enableRoundRect: boolean;
  /** Se vero, aggiunge VML per gradienti. */
  enableGradient: boolean;
}

export const DEFAULT_VML_CONFIG: VmlConfig = {
  enableRoundRect: true,
  enableGradient: true,
};

interface TdRange {
  openStart: number;
  openEnd: number;
  closeStart: number;
  end: number;
  children: TdRange[];
}

interface TextboxRange {
  readonly start: number;
  readonly end: number;
}

/**
 * Individua i blocchi `<v:textbox>...</v:textbox>`: il contenuto interno
 * (es. righe dell'overlay MSO) è già dentro un commento condizionale esterno
 * e non deve ricevere altri commenti condizionali annidati.
 */
function findTextboxRanges(html: string): TextboxRange[] {
  const ranges: TextboxRange[] = [];
  const stack: number[] = [];
  const tagRegex = /<v:textbox\b[^>]*>|<\/v:textbox>/gi;
  // eslint-disable-next-line init-declarations
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(html)) !== null) {
    if (match[0].startsWith('</')) {
      const start = stack.pop();
      if (typeof start === 'number') {
        ranges.push({ start, end: tagRegex.lastIndex });
      }
      continue;
    }
    stack.push(match.index);
  }
  return ranges;
}

function isInsideTextbox(
  range: TdRange,
  textboxes: readonly TextboxRange[],
): boolean {
  if (range.end < 0) {
    return false;
  }
  return textboxes.some(
    textbox => range.openStart >= textbox.start && range.end <= textbox.end,
  );
}

/**
 * Tabelle di fallback non-MSO (forme e pulsanti): le loro td annidate
 * portano già il box nativo (sfondo/bordo/radius) e non vanno avvolte in un
 * secondo VML, altrimenti comparirebbe un doppio box anche in ricezione.
 */
function findFallbackTableRanges(html: string): TextboxRange[] {
  const ranges: TextboxRange[] = [];
  const stack: { start: number; fallback: boolean }[] = [];
  const tagRegex = /<table\b[^>]*>|<\/table>/gi;
  // eslint-disable-next-line init-declarations
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(html)) !== null) {
    if (match[0].startsWith('</')) {
      const entry = stack.pop();
      if (entry?.fallback && !stack.some(item => item.fallback)) {
        ranges.push({ start: entry.start, end: tagRegex.lastIndex });
      }
      continue;
    }
    const inherited = stack.some(item => item.fallback);
    const isFallbackTable =
      inherited ||
      /class="[^"]*\blk-(?:shape|button)-table\b/i.test(match[0]);
    stack.push({ start: match.index, fallback: isFallbackTable });
  }
  return ranges;
}

function isInsideFallbackTable(
  range: TdRange,
  tables: readonly TextboxRange[],
): boolean {
  if (range.end < 0) {
    return false;
  }
  return tables.some(
    table => range.openStart >= table.start && range.end <= table.end,
  );
}

function parseTdRanges(html: string): TdRange[] {
  const ranges: TdRange[] = [];
  const stack: TdRange[] = [];
  const tagRegex = /<td\b[^>]*>|<\/td>/gi;
  // eslint-disable-next-line init-declarations
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(html)) !== null) {
    if (match[0].startsWith('</')) {
      const range = stack.pop();
      if (range) {
        range.closeStart = match.index;
        range.end = tagRegex.lastIndex;
      }
      continue;
    }
    const range: TdRange = {
      openStart: match.index,
      openEnd: tagRegex.lastIndex,
      closeStart: -1,
      end: -1,
      children: [],
    };
    if (stack.length > 0) {
      stack[stack.length - 1]!.children.push(range);
    } else {
      ranges.push(range);
    }
    stack.push(range);
  }

  return ranges;
}

function decodeCssValue(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseStyle(attrs: string): Record<string, string> {
  const css: Record<string, string> = {};
  const styleMatch = attrs.match(/style="([^"]*)"/i);
  if (!styleMatch?.[1]) {
    return css;
  }
  for (const pair of styleMatch[1].split(';')) {
    const separator = pair.indexOf(':');
    if (separator <= 0) {
      continue;
    }
    const key = pair.slice(0, separator).trim().toLowerCase();
    const value = decodeCssValue(pair.slice(separator + 1).trim());
    if (key && value) {
      css[key] = value;
    }
  }
  return css;
}

/**
 * Proprietà visive già rappresentate dal VML: vanno rimosse dal contenuto
 * HTML incapsulato per non duplicare background, bordi e angoli.
 */
const VML_REPRESENTED_CSS = new Set([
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

const MAX_ARCSIZE_PERCENT = 50;

function stripVmlRepresentedCss(
  css: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(css).filter(
      ([property]) => !VML_REPRESENTED_CSS.has(property),
    ),
  );
}

/**
 * Il VML richiede px espliciti: con percentuali o dimensioni mancanti il
 * fallback HTML resta l'unica rappresentazione affidabile.
 */
function pixelDimension(value: string | undefined): number | null {
  const match = value?.trim().match(/^(\d+(?:\.\d+)?)px$/i);
  if (!match) {
    return null;
  }
  const parsed = Number.parseFloat(match[1] ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
}

function numericValue(value: string | undefined, fallback: number): number {
  const parsed = Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function isZeroRadius(radius: string): boolean {
  return /^0(?:px)?$/i.test(radius.trim());
}

/** In Outlook mostra solo il VML; il fallback HTML è nascosto a MSO. */
function buildMsoFallback(vml: string, fallback: string): string {
  return `<!--[if mso]>${vml}<![endif]--><!--[if !mso]><!-->${fallback}<!--<![endif]-->`;
}

function wrapRoundRect(innerHtml: string, css: Record<string, string>): string {
  const radius = css['border-radius'];
  if (!radius || isZeroRadius(radius)) {
    return innerHtml;
  }

  const width = pixelDimension(css.width);
  const height = pixelDimension(css.height);
  // Word non gestisce width/height percentuali nei VML: senza px espliciti
  // si lascia il fallback HTML, che è affidabile.
  if (width === null || height === null) {
    return innerHtml;
  }

  const rawFill = css['background-color'] || css.background || '#ffffff';
  const fill = rawFill === 'transparent' ? '#ffffff' : rawFill;
  const radiusPx = numericValue(radius, 4);
  const arcsize = Math.min(
    MAX_ARCSIZE_PERCENT,
    Math.max(1, Math.round((radiusPx / Math.min(width, height)) * 100)),
  );

  const borderWidth = css['border-width'];
  const borderColor = css['border-color'];
  const borderStyle = css['border-style'];
  const hasBorder = Boolean(
    borderWidth &&
    borderColor &&
    borderWidth !== '0' &&
    borderWidth !== '0px' &&
    borderStyle &&
    borderStyle !== 'none',
  );
  const borderAttributes = hasBorder
    ? ` strokecolor="${escapeHtml(borderColor!)}" strokeweight="${escapeHtml(borderWidth!)}"`
    : '';

  // Il div del textbox non deve ridisegnare background/bordi/angoli: li
  // rappresenta il roundrect stesso.
  const innerStyle = stripVmlRepresentedCss(css);
  const vml = `<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" style="${escapeHtml(
    `width:${width}px;height:${height}px;`,
  )}" arcsize="${arcsize}%" fillcolor="${escapeHtml(
    fill,
  )}" stroked="${hasBorder ? 'true' : 'false'}"${borderAttributes}>
    <v:fill color="${escapeHtml(fill)}" />
    <v:textbox inset="0,0,0,0">
      <div style="${escapeHtml(inlineCssString(innerStyle))}">${innerHtml}</div>
    </v:textbox>
  </v:roundrect>`;

  return buildMsoFallback(vml, innerHtml);
}

function extractGradientColor(
  gradientString: string,
  index: number,
): string | null {
  const matches = gradientString.match(/#([0-9a-fA-F]{3,8})/g);
  return matches?.[index] ?? null;
}

function wrapGradient(innerHtml: string, css: Record<string, string>): string {
  const gradient = css['background-image'] || css.background;
  if (!gradient || !gradient.includes('gradient')) {
    return innerHtml;
  }

  const width = pixelDimension(css.width);
  const height = pixelDimension(css.height);
  if (width === null || height === null) {
    return innerHtml;
  }

  const color1 = extractGradientColor(gradient, 0) || '#3b82f6';
  const color2 = extractGradientColor(gradient, 1) || '#1e293b';
  const innerStyle = stripVmlRepresentedCss(css);

  const vml = `<v:rect xmlns:v="urn:schemas-microsoft-com:vml" style="${escapeHtml(
    `width:${width}px;height:${height}px;`,
  )}">
    <v:fill type="gradient" color="${escapeHtml(
      color1,
    )}" color2="${escapeHtml(color2)}" angle="45" />
    <v:textbox inset="0,0,0,0">
      <div style="${escapeHtml(inlineCssString(innerStyle))}">${innerHtml}</div>
    </v:textbox>
  </v:rect>`;

  return buildMsoFallback(vml, innerHtml);
}

function transformCell(
  html: string,
  range: TdRange,
  config: VmlConfig,
  textboxes: readonly TextboxRange[],
  fallbackTables: readonly TextboxRange[],
): string {
  let innerHtml = '';
  let ownContent = '';
  let cursor = range.openEnd;

  for (const child of range.children) {
    if (child.closeStart < 0) {
      continue;
    }
    const segment = html.slice(cursor, child.openStart);
    innerHtml += segment;
    ownContent += segment;
    innerHtml +=
      isInsideTextbox(child, textboxes) ||
      isInsideFallbackTable(child, fallbackTables)
        ? html.slice(child.openStart, child.end)
        : transformCell(html, child, config, textboxes, fallbackTables);
    cursor = child.end;
  }
  const tail = html.slice(cursor, range.closeStart);
  innerHtml += tail;
  ownContent += tail;

  const openTag = html.slice(range.openStart, range.openEnd);
  const attrs = openTag.slice(3, openTag.length - 1);
  const css = parseStyle(attrs);

  // Un pulsante bulletproof o una forma contengono già il proprio VML:
  // avvolgere anche la td produrrebbe un doppio VML. `w:anchorlock` è il
  // marker del bottone; `v:shape/rect/roundrect/oval/line` quello delle
  // forme. Il test usa il contenuto proprio della cella, non quello delle
  // td figlie.
  const hostsBulletproofButton = /<w:anchorlock\b/i.test(ownContent);
  const hostsShapeVml = /<v:(?:shape|rect|roundrect|oval|line)\b/i.test(
    ownContent,
  );
  // La cella di sfondo del blocco overlay composito emette già il proprio
  // VML nel conditional MSO: avvolgerla di nuovo duplicherebbe il box.
  const hostsOverlayBackground = /class="[^"]*\blk-overlay-bg\b/i.test(
    openTag,
  );
  const hostsInlineVml =
    hostsBulletproofButton || hostsShapeVml || hostsOverlayBackground;

  let processed = innerHtml;
  if (config.enableGradient && css['background-image'] && !hostsInlineVml) {
    processed = wrapGradient(processed, css);
  }
  if (config.enableRoundRect && css['border-radius'] && !hostsInlineVml) {
    processed = wrapRoundRect(processed, css);
  }

  return `${openTag}${processed}</td>`;
}

export function applyVmlFallback(
  html: string,
  config: VmlConfig = DEFAULT_VML_CONFIG,
): string {
  const ranges = parseTdRanges(html);
  if (ranges.length === 0) {
    return html;
  }
  const textboxes = findTextboxRanges(html);
  const fallbackTables = findFallbackTableRanges(html);

  let result = '';
  let cursor = 0;
  for (const range of ranges) {
    if (range.closeStart < 0) {
      continue;
    }
    result += html.slice(cursor, range.openStart);
    result +=
      isInsideTextbox(range, textboxes) ||
      isInsideFallbackTable(range, fallbackTables)
        ? html.slice(range.openStart, range.end)
        : transformCell(html, range, config, textboxes, fallbackTables);
    cursor = range.end;
  }
  result += html.slice(cursor);
  return result;
}
