/**
 * Genera PNG "arrotondati" per sfondi di card e pulsanti: Outlook.com/New
 * Outlook rimuove `border-radius` sui box, ma renderizza le immagini.
 * Il PNG viene creato al volo dai valori reali dell'elemento ed è usato come
 * immagine reale nell'export:
 * - BUTTON: testo disegnato dentro il PNG (immagine cliccabile);
 * - CONTAINER/GROUP box con figli visibili tutti TEXT (o overlay con soli
 *   TEXT sovrapposti): PNG composito con sfondo/bordo/angoli/barra accento e
 *   testo di ogni figlio alle sue coordinate relative;
 * - SHAPE box con testo: PNG composito con il testo centrato;
 * - box con figli non-TEXT: PNG del solo sfondo, figli gestiti dall'HTML.
 */
import {
  elementOverlayNode,
  findOverlayGroups,
} from '../compiler/overlayGroups';
import type { CanvasElement, TextRun } from '../store/types';
import { getScaledSize } from './elementCss';
import { buildElementMap, getVisibleElements } from './elementTree';
import {
  hasRichTextFormatting,
  resolveTextRuns,
  type MeasureRichText,
  type RichTextWrapStyle,
  wrapRichTextLayout,
} from './richText';

const BOX_SHAPE_TYPES = new Set([
  'rect',
  'square',
  'label',
  'spacer',
  'badge',
  'image',
  'gif',
  'svg',
]);

const NON_BOX_SHAPE_TYPES = new Set([
  'circle',
  'ellipse',
  'seal',
  'line',
  'triangle',
  'pentagon',
  'hexagon',
  'octagon',
  'star-5',
  'star-6',
  'star-8',
  'arrow-right',
  'arrow-left',
  'arrow-up',
  'arrow-down',
  'arrow-double',
  'ribbon',
  'chevron',
  'streamer',
  'balloon',
  'speech',
  'callout-rect',
  'tag',
]);

const DEFAULT_ACCENT_COLOR = '#2563eb';
const DEFAULT_FONT_FAMILY = 'Arial, sans-serif';
const DEFAULT_FONT_SIZE = 16;
const DEFAULT_TEXT_COLOR = '#ffffff';
const DEFAULT_BLOCK_TEXT_COLOR = '#1e293b';
// Konva.Text usa lineHeight default = 1: il PNG composito deve usare lo
// stesso valore, altrimenti il testo occupa più righe/altezza dell'editor
// e le ultime righe vengono tagliate dal clip del box.
const DEFAULT_LINE_HEIGHT = 1;
const BLOCK_LINE_HEIGHT = 1;

/**
 * Limite per lato del canvas: i progetti importati possono contenere
 * dimensioni/scale arbitrarie; senza un tetto `canvas` allocherebbe immagini
 * enormi (freeze/crash della tab). Oltre il limite si usa il fallback CSS/VML.
 */
const MAX_CANVAS_DIMENSION = 4096;

export interface RoundedBackgroundAccent {
  side: 'left' | 'right';
  color: string;
  width: number;
}

export interface RoundedBackgroundTextBlock {
  /** Testo del figlio TEXT. */
  text: string;
  /** Coordinata sinistra relativa al box (child.x - container.x). */
  x: number;
  /** Coordinata superiore relativa al box (child.y - container.y). */
  y: number;
  /** Larghezza disponibile per il wrapping (dimensione effettiva del figlio). */
  width: number;
  height?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string | number;
  color?: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  lineHeight?: number;
  letterSpacing?: number;
  richText?: readonly TextRun[];
}

export interface RoundedBackgroundRequest {
  width: number;
  height: number;
  radius: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  borderStyle?: string;
  accent?: RoundedBackgroundAccent;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string | number;
  color?: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  lineHeight?: number;
  letterSpacing?: number;
  /** Blocchi di testo posizionati dentro il box (figli TEXT compositi). */
  textBlocks?: readonly RoundedBackgroundTextBlock[];
}

export interface RoundedBackgroundsResult {
  backgrounds: Record<string, string>;
  compositeIds: Record<string, true>;
}

interface WrappedLine {
  readonly text: string;
  readonly justifiable: boolean;
}

type CompositePlan =
  | { readonly kind: 'blocks'; readonly blocks: RoundedBackgroundTextBlock[] }
  | { readonly kind: 'ownText'; readonly text: string };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function averageScale(element: CanvasElement): number {
  const sx =
    Number.isFinite(element.scaleX) && element.scaleX !== 0
      ? Math.abs(element.scaleX)
      : 1;
  const sy =
    Number.isFinite(element.scaleY) && element.scaleY !== 0
      ? Math.abs(element.scaleY)
      : 1;
  return (sx + sy) / 2;
}

function isRenderableColor(value: string | undefined): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  return lower !== 'transparent' && !lower.includes('gradient');
}

function isGradientFill(value: string | undefined): boolean {
  return typeof value === 'string' && value.toLowerCase().includes('gradient');
}

function normalizeShapeType(shapeType: string | undefined): string {
  return (shapeType ?? '').trim().toLowerCase();
}

function containsGradient(element: CanvasElement): boolean {
  return (
    isGradientFill(element.fill) ||
    (typeof element.stroke === 'string' &&
      element.stroke.toLowerCase().includes('gradient'))
  );
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = clamp(radius, 0, Math.min(width, height) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function measureWithSpacing(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number,
): number {
  const base = ctx.measureText(text).width;
  if (!letterSpacing || text.length <= 1) {
    return base;
  }
  return base + (text.length - 1) * letterSpacing;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing = 0,
): WrappedLine[] {
  const lines: WrappedLine[] = [];
  for (const paragraph of text.replace(/\r\n|\r/g, '\n').split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push({ text: '', justifiable: false });
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (
        current &&
        measureWithSpacing(ctx, candidate, letterSpacing) > maxWidth
      ) {
        lines.push({ text: current, justifiable: true });
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) {
      lines.push({ text: current, justifiable: false });
    }
  }
  return lines;
}

function fontString(
  fontWeight: string | number,
  fontSize: number,
  fontFamily: string,
  italic = false,
): string {
  return `${italic ? 'italic ' : ''}${fontWeight} ${fontSize}px ${fontFamily}`;
}

function drawSpacedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: 'left' | 'center' | 'right',
  letterSpacing: number,
): void {
  const lineWidth = measureWithSpacing(ctx, text, letterSpacing);
  let cursor =
    align === 'center'
      ? x - lineWidth / 2
      : align === 'right'
        ? x - lineWidth
        : x;
  ctx.textAlign = 'left';
  for (const char of text) {
    const charWidth = ctx.measureText(char).width;
    ctx.fillText(char, cursor, y);
    cursor += charWidth + letterSpacing;
  }
}

function drawJustifiedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  startX: number,
  y: number,
  maxWidth: number,
  letterSpacing: number,
): void {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    if (letterSpacing === 0) {
      ctx.textAlign = 'left';
      ctx.fillText(text, startX, y, maxWidth);
    } else {
      drawSpacedLine(ctx, text, startX, y, 'left', letterSpacing);
    }
    return;
  }
  const widths = words.map(word =>
    measureWithSpacing(ctx, word, letterSpacing),
  );
  const totalWords = widths.reduce((sum, width) => sum + width, 0);
  const gapCount = words.length - 1;
  const naturalSpace = ctx.measureText(' ').width;
  const extra = maxWidth - totalWords;
  const gap =
    extra > 0 ? Math.max(naturalSpace, extra / gapCount) : naturalSpace;
  let cursor = startX;
  ctx.textAlign = 'left';
  words.forEach((word, index) => {
    const width = widths[index] ?? 0;
    if (letterSpacing === 0) {
      ctx.fillText(word, cursor, y);
    } else {
      drawSpacedLine(ctx, word, cursor, y, 'left', letterSpacing);
    }
    cursor += width + (index < words.length - 1 ? gap : 0);
  });
}

function drawPlainLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  align: 'left' | 'center' | 'right' | 'justify',
  letterSpacing: number,
  justifiable: boolean,
): void {
  if (!text) {
    return;
  }
  if (align === 'justify') {
    if (justifiable) {
      drawJustifiedLine(ctx, text, x, y, maxWidth, letterSpacing);
    } else if (letterSpacing === 0) {
      ctx.textAlign = 'left';
      ctx.fillText(text, x, y, maxWidth);
    } else {
      drawSpacedLine(ctx, text, x, y, 'left', letterSpacing);
    }
    return;
  }
  if (letterSpacing === 0) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y, maxWidth);
    return;
  }
  drawSpacedLine(ctx, text, x, y, align, letterSpacing);
}

// eslint-disable-next-line complexity
function drawCenteredText(
  ctx: CanvasRenderingContext2D,
  request: RoundedBackgroundRequest,
  width: number,
  height: number,
): void {
  const text = request.text?.trim();
  if (!text) {
    return;
  }
  const fontSize =
    Number.isFinite(request.fontSize) && (request.fontSize ?? 0) > 0
      ? (request.fontSize as number)
      : DEFAULT_FONT_SIZE;
  const fontWeight = request.fontWeight ?? 'normal';
  const fontFamily = request.fontFamily ?? DEFAULT_FONT_FAMILY;
  const color = isRenderableColor(request.color)
    ? request.color
    : DEFAULT_TEXT_COLOR;
  const align = request.textAlign ?? 'center';
  const letterSpacing =
    Number.isFinite(request.letterSpacing) && request.letterSpacing
      ? request.letterSpacing
      : 0;
  const lineHeightRatio =
    Number.isFinite(request.lineHeight) && (request.lineHeight ?? 0) > 0
      ? (request.lineHeight as number)
      : DEFAULT_LINE_HEIGHT;
  ctx.fillStyle = color;
  ctx.font = fontString(fontWeight, fontSize, fontFamily);
  ctx.textBaseline = 'middle';
  const padding = Math.min(10, width * 0.08);
  const maxTextWidth = Math.max(10, width - padding * 2);
  const lines = wrapLines(ctx, text, maxTextWidth, letterSpacing);
  const lineHeight = fontSize * lineHeightRatio;
  const startY = height / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, index) => {
    const y = startY + index * lineHeight;
    const x =
      align === 'left' || align === 'justify'
        ? padding
        : align === 'right'
          ? width - padding
          : width / 2;
    drawPlainLine(
      ctx,
      line.text,
      x,
      y,
      maxTextWidth,
      align,
      letterSpacing,
      line.justifiable,
    );
  });
}

function richStyleFontString(style: RichTextWrapStyle): string {
  return fontString(
    style.fontWeight,
    style.fontSize,
    style.fontFamily,
    style.italic,
  );
}

function measureWithoutSpacing(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: RichTextWrapStyle,
): number {
  ctx.font = richStyleFontString(style);
  return ctx.measureText(text).width;
}

function drawSpacedChars(
  ctx: CanvasRenderingContext2D,
  text: string,
  startX: number,
  y: number,
  letterSpacing: number,
): void {
  let cursor = startX;
  for (const char of text) {
    const width = ctx.measureText(char).width;
    ctx.fillText(char, cursor, y);
    cursor += width + letterSpacing;
  }
}

function drawRichTextBlock(
  ctx: CanvasRenderingContext2D,
  runs: readonly TextRun[],
  block: RoundedBackgroundTextBlock,
  baseStyle: RichTextWrapStyle,
  align: 'left' | 'center' | 'right' | 'justify',
  lineHeightRatio: number,
  letterSpacing: number,
): void {
  const maxWidth = Math.max(1, block.width);
  const measure: MeasureRichText = (char, style) => {
    ctx.font = richStyleFontString(style);
    return ctx.measureText(char).width + letterSpacing;
  };
  const lines = wrapRichTextLayout(runs, baseStyle, maxWidth, measure);
  let cursorY = block.y;
  for (const line of lines) {
    const lineHeight = line.fontSize * lineHeightRatio;
    const lineWidth = line.segments.reduce(
      (sum, segment) => sum + segment.width,
      0,
    );
    let penX =
      align === 'center'
        ? block.x + (maxWidth - lineWidth) / 2
        : align === 'right'
          ? block.x + maxWidth - lineWidth
          : block.x;
    const lineY = cursorY + (lineHeight - line.fontSize) / 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const segment of line.segments) {
      const segmentWidth =
        measureWithoutSpacing(ctx, segment.text, segment.style) +
        (letterSpacing && segment.text.length > 0
          ? segment.text.length * letterSpacing
          : 0);
      ctx.font = richStyleFontString(segment.style);
      ctx.fillStyle = segment.style.color;
      if (letterSpacing === 0) {
        ctx.fillText(segment.text, penX, lineY);
      } else {
        drawSpacedChars(ctx, segment.text, penX, lineY, letterSpacing);
      }
      if (segment.style.underline) {
        ctx.fillRect(penX, lineY + segment.style.fontSize + 1, segmentWidth, 1);
      }
      penX += segmentWidth;
    }
    cursorY += lineHeight;
  }
}

// eslint-disable-next-line complexity
function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  block: RoundedBackgroundTextBlock,
): void {
  const text = block.text;
  if (!text.trim()) {
    return;
  }
  const fontSize =
    Number.isFinite(block.fontSize) && (block.fontSize ?? 0) > 0
      ? (block.fontSize as number)
      : DEFAULT_FONT_SIZE;
  const fontWeight = block.fontWeight ?? 'normal';
  const fontFamily = block.fontFamily ?? DEFAULT_FONT_FAMILY;
  const color = isRenderableColor(block.color)
    ? block.color
    : DEFAULT_BLOCK_TEXT_COLOR;
  const align = block.textAlign ?? 'left';
  const letterSpacing =
    Number.isFinite(block.letterSpacing) && block.letterSpacing
      ? block.letterSpacing
      : 0;
  const lineHeightRatio =
    Number.isFinite(block.lineHeight) && (block.lineHeight ?? 0) > 0
      ? (block.lineHeight as number)
      : BLOCK_LINE_HEIGHT;
  const maxWidth = Math.max(1, block.width);
  const baseStyle: RichTextWrapStyle = {
    fontWeight: String(fontWeight),
    italic: false,
    underline: false,
    color,
    fontSize,
    fontFamily,
  };
  const resolvedRuns =
    Array.isArray(block.richText) && block.richText.length > 0
      ? resolveTextRuns(text, block.richText)
      : [];
  if (resolvedRuns.length > 0 && hasRichTextFormatting(resolvedRuns)) {
    drawRichTextBlock(
      ctx,
      resolvedRuns,
      block,
      baseStyle,
      align,
      lineHeightRatio,
      letterSpacing,
    );
    return;
  }
  ctx.fillStyle = color;
  ctx.font = fontString(fontWeight, fontSize, fontFamily);
  ctx.textBaseline = 'top';
  const lines = wrapLines(ctx, text, maxWidth, letterSpacing);
  const lineHeight = fontSize * lineHeightRatio;
  lines.forEach((line, index) => {
    const y = block.y + index * lineHeight + (lineHeight - fontSize) / 2;
    const x =
      align === 'center'
        ? block.x + maxWidth / 2
        : align === 'right'
          ? block.x + maxWidth
          : block.x;
    drawPlainLine(
      ctx,
      line.text,
      x,
      y,
      maxWidth,
      align,
      letterSpacing,
      line.justifiable,
    );
  });
}

function drawTextBlocks(
  ctx: CanvasRenderingContext2D,
  blocks: readonly RoundedBackgroundTextBlock[] | undefined,
  width: number,
  height: number,
  inset: number,
  radius: number,
): void {
  if (!blocks || blocks.length === 0) {
    return;
  }
  ctx.save();
  roundRectPath(
    ctx,
    inset,
    inset,
    Math.max(0, width - inset * 2),
    Math.max(0, height - inset * 2),
    radius,
  );
  ctx.clip();
  for (const block of blocks) {
    drawTextBlock(ctx, block);
  }
  ctx.restore();
}

// eslint-disable-next-line complexity
export function createRoundedBackgroundDataUrl(
  request: RoundedBackgroundRequest,
): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const width = Math.round(request.width);
  const height = Math.round(request.height);
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_CANVAS_DIMENSION ||
    height > MAX_CANVAS_DIMENSION
  ) {
    return null;
  }
  const scale = 2;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.toDataURL !== 'function') {
      return null;
    }
    ctx.scale(scale, scale);
    const borderStyle = (request.borderStyle || 'solid').toLowerCase();
    const strokeWidth = Math.max(
      0,
      Number.isFinite(request.strokeWidth) ? (request.strokeWidth ?? 0) : 0,
    );
    const inset = strokeWidth > 0 ? strokeWidth / 2 : 0;
    const radius = Math.max(0, request.radius - inset * 0.5);
    const fill = request.fill;
    const hasFill = isRenderableColor(fill);
    const hasStroke =
      strokeWidth > 0 &&
      borderStyle !== 'none' &&
      isRenderableColor(request.stroke);
    const innerWidth = Math.max(0, width - inset * 2);
    const innerHeight = Math.max(0, height - inset * 2);

    roundRectPath(ctx, inset, inset, innerWidth, innerHeight, radius);
    if (hasFill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    const accent = request.accent;
    if (accent && isRenderableColor(accent.color) && accent.width > 0) {
      ctx.save();
      roundRectPath(ctx, inset, inset, innerWidth, innerHeight, radius);
      ctx.clip();
      ctx.fillStyle = accent.color;
      const accentWidth = Math.max(1, Math.min(innerWidth, accent.width));
      const accentX =
        accent.side === 'right' ? inset + innerWidth - accentWidth : inset;
      ctx.fillRect(accentX, inset, accentWidth, innerHeight);
      ctx.restore();
    }
    if (hasStroke) {
      ctx.strokeStyle = request.stroke as string;
      ctx.lineWidth = strokeWidth;
      if (borderStyle === 'dashed') {
        ctx.setLineDash([strokeWidth * 3, strokeWidth * 2]);
      } else if (borderStyle === 'dotted') {
        ctx.setLineDash([strokeWidth, strokeWidth]);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (request.text?.trim()) {
      ctx.save();
      roundRectPath(ctx, inset, inset, innerWidth, innerHeight, radius);
      ctx.clip();
      drawCenteredText(ctx, request, width, height);
      ctx.restore();
    }
    drawTextBlocks(ctx, request.textBlocks, width, height, inset, radius);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function isBoxShape(element: CanvasElement): boolean {
  if (element.type !== 'SHAPE') {
    return false;
  }
  const shapeType = normalizeShapeType(element.shapeType);
  if (!shapeType) {
    return true;
  }
  if (BOX_SHAPE_TYPES.has(shapeType)) {
    return true;
  }
  // I tipi sconosciuti ricadono sul rettangolo VML/HTML (fallback box).
  return !NON_BOX_SHAPE_TYPES.has(shapeType);
}

function isPillShape(element: CanvasElement): boolean {
  const shapeType = normalizeShapeType(element.shapeType);
  return shapeType === 'badge' || shapeType.includes('pill');
}

/**
 * La barra della lingua non deve generare un PNG di sfondo né un box
 * composito: i link per-lingua andrebbero persi. L'htmlBuilder la renderizza
 * come tabella di link e immagini separate.
 */
function isLanguageBarElement(element: CanvasElement): boolean {
  return Boolean(element.languageBar) || element.shapeType === 'language-bar';
}

function boxAccent(
  element: CanvasElement,
  width: number,
  height: number,
): RoundedBackgroundAccent | null {
  const shapeType = normalizeShapeType(element.shapeType);
  if (!shapeType.includes('box-accent')) {
    return null;
  }
  const side: RoundedBackgroundAccent['side'] = shapeType.includes('right')
    ? 'right'
    : 'left';
  const color = isRenderableColor(element.stroke)
    ? element.stroke
    : DEFAULT_ACCENT_COLOR;
  const accentWidth = Math.max(
    4,
    Math.min(12, Math.round(Math.min(width, height) * 0.1)),
  );
  return { side, color, width: accentWidth };
}

function getElementText(element: CanvasElement): string {
  return element.text || element.content || '';
}

function getShapeBoxText(element: CanvasElement): string {
  return element.text || element.content || element.label || '';
}

function sortByZIndex(elements: readonly CanvasElement[]): CanvasElement[] {
  return [...elements].sort((a, b) => a.zIndex - b.zIndex);
}

// eslint-disable-next-line complexity
function buildTextBlocks(
  container: CanvasElement,
  children: readonly CanvasElement[],
): RoundedBackgroundTextBlock[] {
  const blocks: RoundedBackgroundTextBlock[] = [];
  for (const child of sortByZIndex(children)) {
    const text = getElementText(child);
    if (!text.trim()) {
      continue;
    }
    const size = getScaledSize(child);
    blocks.push({
      text,
      x: child.x - container.x,
      y: child.y - container.y,
      width: Math.max(1, size.width),
      height: Math.max(1, size.height),
      ...(child.fontFamily ? { fontFamily: child.fontFamily } : {}),
      ...(typeof child.fontSize === 'number'
        ? { fontSize: child.fontSize }
        : {}),
      ...(typeof child.fontWeight !== 'undefined'
        ? { fontWeight: child.fontWeight }
        : {}),
      ...(child.color ? { color: child.color } : {}),
      ...(child.textAlign ? { textAlign: child.textAlign } : {}),
      ...(typeof child.lineHeight === 'number'
        ? { lineHeight: child.lineHeight }
        : {}),
      ...(typeof child.letterSpacing === 'number'
        ? { letterSpacing: child.letterSpacing }
        : {}),
      ...(Array.isArray(child.richText) && child.richText.length > 0
        ? { richText: child.richText }
        : {}),
    });
  }
  return blocks;
}

function overlayScopeKey(
  element: CanvasElement,
  map: Map<string, CanvasElement>,
): string {
  if (!element.parentId) {
    return '';
  }
  const parent = map.get(element.parentId);
  return parent && parent.type === 'CONTAINER' ? parent.id : '';
}

function buildOverlayContainedMap(
  visible: readonly CanvasElement[],
  allElements: readonly CanvasElement[],
  elementMap: Map<string, CanvasElement>,
): Map<string, CanvasElement[]> {
  const scopes = new Map<string, CanvasElement[]>();
  for (const element of visible) {
    const key = overlayScopeKey(element, elementMap);
    const list = scopes.get(key);
    if (list) {
      list.push(element);
    } else {
      scopes.set(key, [element]);
    }
  }
  const containedByBackground = new Map<string, CanvasElement[]>();
  for (const scoped of scopes.values()) {
    const idToElement = new Map(scoped.map(el => [el.id, el]));
    const overlayNodes = scoped.map(el => elementOverlayNode(el, allElements));
    const groups = findOverlayGroups(overlayNodes);
    for (const group of groups) {
      const contained = group.contained
        .map(node => idToElement.get(node.id))
        .filter((item): item is CanvasElement => Boolean(item));
      containedByBackground.set(group.image.id, contained);
    }
  }
  return containedByBackground;
}

// eslint-disable-next-line complexity
function getCompositePlans(
  elements: readonly CanvasElement[],
): Map<string, CompositePlan> {
  const plans = new Map<string, CompositePlan>();
  const list = [...elements];
  const elementMap = buildElementMap(list);
  const visible = getVisibleElements(list, elementMap);
  const childrenByParent = new Map<string, CanvasElement[]>();
  for (const element of visible) {
    if (!element.parentId) {
      continue;
    }
    const children = childrenByParent.get(element.parentId);
    if (children) {
      children.push(element);
    } else {
      childrenByParent.set(element.parentId, [element]);
    }
  }
  const overlayContained = buildOverlayContainedMap(visible, list, elementMap);
  for (const element of visible) {
    if (isLanguageBarElement(element)) {
      continue;
    }
    if (element.type === 'CONTAINER' || element.type === 'GROUP') {
      if (containsGradient(element)) {
        continue;
      }
      const parented = childrenByParent.get(element.id) ?? [];
      if (parented.length > 0) {
        if (parented.every(child => child.type === 'TEXT')) {
          plans.set(element.id, {
            kind: 'blocks',
            blocks: buildTextBlocks(element, parented),
          });
        }
        continue;
      }
      const contained = overlayContained.get(element.id) ?? [];
      if (
        contained.length > 0 &&
        contained.every(child => child.type === 'TEXT')
      ) {
        plans.set(element.id, {
          kind: 'blocks',
          blocks: buildTextBlocks(element, contained),
        });
      }
      continue;
    }
    if (!isBoxShape(element) || containsGradient(element)) {
      continue;
    }
    const contained = overlayContained.get(element.id) ?? [];
    if (contained.length > 0) {
      if (contained.every(child => child.type === 'TEXT')) {
        plans.set(element.id, {
          kind: 'blocks',
          blocks: buildTextBlocks(element, contained),
        });
      }
      continue;
    }
    const ownText = getShapeBoxText(element).trim();
    if (ownText) {
      plans.set(element.id, { kind: 'ownText', text: ownText });
    }
  }
  return plans;
}

/**
 * Id degli elementi per cui il PNG generato include anche il testo (container
 * con figli TEXT o SHAPE box con testo). Utile a `buildLayoutTree` per
 * determinare il composito anche senza mappa esplicita.
 */
export function getCompositeBackgroundIds(
  elements: readonly CanvasElement[],
): Record<string, true> {
  const ids: Record<string, true> = {};
  for (const id of getCompositePlans(elements).keys()) {
    ids[id] = true;
  }
  return ids;
}

/**
 * Costruisce i PNG e indica quali sono compositi (contengono già il testo).
 * In ambienti senza canvas (test/SSR) restituisce mappe vuote: il compiler
 * usa il fallback CSS/VML esistente.
 */
// eslint-disable-next-line complexity
export function buildRoundedBackgroundsWithContent(
  elements: readonly CanvasElement[],
): RoundedBackgroundsResult {
  const result: RoundedBackgroundsResult = {
    backgrounds: {},
    compositeIds: {},
  };
  if (typeof document === 'undefined') {
    return result;
  }
  const plans = getCompositePlans(elements);
  for (const element of elements) {
    if (!element.visible) {
      continue;
    }
    if (isLanguageBarElement(element)) {
      continue;
    }
    const scale = averageScale(element);
    const size = getScaledSize(element);
    const width = Math.round(size.width);
    const height = Math.round(size.height);
    if (width < 1 || height < 1) {
      continue;
    }

    if (element.type === 'BUTTON') {
      const scaledRadius = (element.cornerRadius ?? 0) * scale;
      const radius =
        scaledRadius <= 0 && isPillShape(element)
          ? Math.min(width, height) / 2
          : scaledRadius;
      const url = createRoundedBackgroundDataUrl({
        width,
        height,
        radius,
        fill: element.fill,
        stroke: element.stroke,
        strokeWidth: (element.strokeWidth ?? 0) * scale,
        borderStyle: element.borderStyle,
        text: element.label || element.text || element.content || '',
        fontFamily: element.fontFamily,
        fontSize: element.fontSize,
        fontWeight: element.fontWeight,
        color: element.color,
      });
      if (url) {
        result.backgrounds[element.id] = url;
      }
      continue;
    }

    const isContainer =
      element.type === 'CONTAINER' || element.type === 'GROUP';
    const isBox = isBoxShape(element);
    if (!isContainer && !isBox) {
      continue;
    }
    // Un gradiente non è riproducibile in PNG semplice: resta sul fallback
    // CSS/VML che lo gestisce già.
    if (containsGradient(element)) {
      continue;
    }
    const strokeWidth = (element.strokeWidth ?? 0) * scale;
    const borderStyle = (element.borderStyle ?? 'solid').toLowerCase();
    const hasFill = isRenderableColor(element.fill);
    const hasStroke =
      strokeWidth > 0 &&
      borderStyle !== 'none' &&
      isRenderableColor(element.stroke);
    const accent = boxAccent(element, width, height);
    if (!hasFill && !hasStroke && !accent) {
      continue;
    }
    let radius = (element.cornerRadius ?? 0) * scale;
    if (radius <= 0 && isPillShape(element)) {
      radius = Math.min(width, height) / 2;
    }
    const plan = plans.get(element.id);
    const textOptions =
      plan?.kind === 'blocks'
        ? { textBlocks: plan.blocks }
        : plan?.kind === 'ownText'
          ? {
              text: plan.text,
              fontFamily: element.fontFamily,
              fontSize: element.fontSize,
              fontWeight: element.fontWeight,
              color: element.color,
              textAlign: 'center' as const,
              lineHeight: element.lineHeight,
              letterSpacing: element.letterSpacing,
            }
          : {};
    const url = createRoundedBackgroundDataUrl({
      width,
      height,
      radius,
      fill: element.fill,
      stroke: element.stroke,
      strokeWidth: hasStroke ? strokeWidth : 0,
      borderStyle,
      ...(accent ? { accent } : {}),
      ...textOptions,
    });
    if (url) {
      result.backgrounds[element.id] = url;
      if (plan) {
        result.compositeIds[element.id] = true;
      }
    }
  }
  return result;
}

/**
 * Retrocompatibile: restituisce la mappa elementId -> PNG data URL.
 * Include anche i PNG compositi (il layout tree riconosce automaticamente
 * quali elementi hanno il testo incorporato).
 */
export function buildRoundedBackgrounds(
  elements: readonly CanvasElement[],
): Record<string, string> {
  return buildRoundedBackgroundsWithContent(elements).backgrounds;
}
