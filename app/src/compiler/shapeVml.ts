/* eslint-disable complexity */
/**
 * Fallback VML per gli elementi SHAPE in Outlook Desktop.
 *
 * Replica in VML le geometrie disegnate da canvas/shapeRenderer.tsx:
 * rettangoli/roundrect, ovali, linee, poligoni regolari, stelle, frecce,
 * badge e i tracciati SVG di banner/callout. Il testo resta un div HTML
 * dentro v:textbox così Outlook Desktop mantiene tipografia e allineamento.
 */
import { inlineCssString } from '../utils/elementCss';
import { escapeHtml, escapeMultilineHtml } from '../utils/htmlEscape';

export interface ShapeVmlOptions {
  readonly shapeType?: string;
  readonly width: number;
  readonly height: number;
  readonly css: Record<string, string>;
  readonly text: string;
}

export interface ShapeBackgroundVmlOptions {
  readonly width: number;
  readonly height: number;
  readonly css: Record<string, string>;
  readonly innerHtml: string;
}

type Point = readonly [number, number];

/** Lo stesso sistema di coordinate 0..1000 usato da coordsize VML. */
const VIEW_SIZE = 1000;
const MAX_ARCSIZE_PERCENT = 50;
const ARC_PERCENT_SCALE = 100;
const CURVE_STEPS = 12;
const VML_NAMESPACES =
  'xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word"';
const DEFAULT_LINE_COLOR = '#000000';
const DEFAULT_LINE_WIDTH = '1px';

/** Copia dei tracciati 0..100 di canvas/shapeRenderer.tsx (SHAPE_PATHS). */
const SHAPE_PATHS: Record<string, string> = {
  ribbon: 'M0,0 L100,0 L100,60 L90,100 L0,100 L10,60 Z',
  chevron: 'M0,50 L80,0 L100,50 L80,100 Z',
  streamer: 'M0,0 L100,0 L70,100 L0,100 Z',
  balloon:
    'M40,0 C70,0 90,30 90,60 L110,80 C120,85 120,100 110,105 L90,115 C80,125 60,125 50,115 L30,100 C20,90 20,60 30,40 Z',
  speech: 'M0,0 L80,0 L80,70 L100,70 L50,100 L0,70 Z',
  'callout-rect': 'M0,0 L70,0 L70,80 L100,80 L50,100 L30,80 L0,80 Z',
  tag: 'M20,0 L100,0 L100,100 L0,100 L0,20 Z',
};

const POLYGON_SIDES: Record<string, number> = {
  triangle: 3,
  pentagon: 5,
  hexagon: 6,
  octagon: 8,
};

/**
 * Glifi usati nel fallback HTML non-MSO al posto del `clip-path` (rimosso
 * dalla sanitizzazione lato server di Outlook.com/Nuovo Outlook). Il VML MSO
 * per Outlook classico continua a usare le geometrie originali.
 */
const SHAPE_GLYPHS: Record<string, string> = {
  circle: '\u25cf',
  seal: '\u25cf',
  'star-5': '\u2605',
  'star-6': '\u2736',
  'star-8': '\u2737',
  triangle: '\u25b2',
  pentagon: '\u2b1f',
  hexagon: '\u2b22',
  octagon: '\u2b22',
  'arrow-right': '\u2192',
  'arrow-left': '\u2190',
  'arrow-up': '\u2191',
  'arrow-down': '\u2193',
  'arrow-double': '\u2194',
  chevron: '\u276f',
};

const HORIZONTAL_GLYPH_SHAPES = new Set([
  'arrow-right',
  'arrow-left',
  'arrow-double',
  'chevron',
]);

const GLYPH_FONT_FAMILY =
  "'Segoe UI Symbol','Apple Symbols','Noto Sans Symbols 2',Arial,sans-serif";
const GLYPH_FONT_SCALE = 0.9;
const HORIZONTAL_GLYPH_WIDTH_SCALE = 0.8;
const HORIZONTAL_GLYPH_HEIGHT_SCALE = 0.9;

/** Border-radius approssimati per le sagome non riproducibili via clip-path. */
const APPROXIMATE_BORDER_RADIUS: Record<string, string> = {
  ribbon: '0 0 18px 18px',
  streamer: '0 50% 50% 0',
  tag: '0 12px 12px 0',
  speech: '12px 12px 12px 0',
  'callout-rect': '8px 8px 8px 0',
  balloon: '50% 50% 50% 0',
};

const TEXT_CSS_PROPERTIES = [
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-decoration',
  'text-align',
  'text-transform',
  'line-height',
  'letter-spacing',
] as const;

function normalizeDimension(value: number): number {
  const rounded = Math.round(value);
  return Number.isFinite(rounded) && rounded > 0 ? rounded : 1;
}

function toCoordinate(value: number): number {
  const rounded = Math.round(value);
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Converte punti espressi in pixel del box in coordinate VML 0..1000.
 * coordsize 1000x1000 viene mappato da Outlook sull'intero width/height.
 */
function pointsToVmlPath(
  points: readonly Point[],
  width: number,
  height: number,
): string {
  const coords = points.map(
    ([x, y]): Point => [
      toCoordinate((x / width) * VIEW_SIZE),
      toCoordinate((y / height) * VIEW_SIZE),
    ],
  );
  const first = coords[0];
  if (!first) {
    return '';
  }
  const rest = coords
    .slice(1)
    .map(([x, y]) => `${x},${y}`)
    .join(',');
  return `m${first[0]},${first[1]}l${rest}x e`;
}

function regularPolygonPoints(
  sides: number,
  width: number,
  height: number,
): Point[] {
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) / 2;
  const points: Point[] = [];
  for (let index = 0; index < sides; index += 1) {
    const angle = (index * 2 * Math.PI) / sides;
    points.push([
      centerX + radius * Math.sin(angle),
      centerY - radius * Math.cos(angle),
    ]);
  }
  return points;
}

function starPoints(
  numPoints: number,
  width: number,
  height: number,
): Point[] {
  const centerX = width / 2;
  const centerY = height / 2;
  const outerRadius = Math.min(width, height) / 2;
  const innerRadius = outerRadius * 0.5;
  const points: Point[] = [];
  for (let index = 0; index < numPoints * 2; index += 1) {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const angle = (index * Math.PI) / numPoints;
    points.push([
      centerX + radius * Math.sin(angle),
      centerY - radius * Math.cos(angle),
    ]);
  }
  return points;
}

function horizontalArrowPoints(
  direction: 'right' | 'left',
  width: number,
  height: number,
): Point[] {
  const centerY = height / 2;
  const shaftHalf = height * 0.1;
  const pointerLength = width * 0.3;
  const pointerHalf = height * 0.3;
  if (direction === 'right') {
    const base = width - pointerLength;
    return [
      [0, centerY - shaftHalf],
      [base, centerY - shaftHalf],
      [base, centerY - pointerHalf],
      [width, centerY],
      [base, centerY + pointerHalf],
      [base, centerY + shaftHalf],
      [0, centerY + shaftHalf],
    ];
  }
  const base = pointerLength;
  return [
    [width, centerY - shaftHalf],
    [base, centerY - shaftHalf],
    [base, centerY - pointerHalf],
    [0, centerY],
    [base, centerY + pointerHalf],
    [base, centerY + shaftHalf],
    [width, centerY + shaftHalf],
  ];
}

function verticalArrowPoints(
  direction: 'up' | 'down',
  width: number,
  height: number,
): Point[] {
  const centerX = width / 2;
  const shaftHalf = width * 0.1;
  const pointerLength = height * 0.3;
  const pointerHalf = width * 0.3;
  if (direction === 'down') {
    const base = height - pointerLength;
    return [
      [centerX - shaftHalf, 0],
      [centerX + shaftHalf, 0],
      [centerX + shaftHalf, base],
      [centerX + pointerHalf, base],
      [centerX, height],
      [centerX - pointerHalf, base],
      [centerX - shaftHalf, base],
    ];
  }
  const base = pointerLength;
  return [
    [centerX - shaftHalf, height],
    [centerX - shaftHalf, base],
    [centerX - pointerHalf, base],
    [centerX, 0],
    [centerX + pointerHalf, base],
    [centerX + shaftHalf, base],
    [centerX + shaftHalf, height],
  ];
}

function doubleArrowPoints(width: number, height: number): Point[] {
  const centerY = height / 2;
  const shaftHalf = height * 0.1;
  const pointerLength = width * 0.2;
  const pointerHalf = height * 0.3;
  return [
    [0, centerY],
    [pointerLength, centerY - pointerHalf],
    [pointerLength, centerY - shaftHalf],
    [width - pointerLength, centerY - shaftHalf],
    [width - pointerLength, centerY - pointerHalf],
    [width, centerY],
    [width - pointerLength, centerY + pointerHalf],
    [width - pointerLength, centerY + shaftHalf],
    [pointerLength, centerY + shaftHalf],
    [pointerLength, centerY + pointerHalf],
  ];
}

function arrowPointsFor(
  shapeType: string,
  width: number,
  height: number,
): Point[] | null {
  switch (shapeType) {
    case 'arrow-right':
      return horizontalArrowPoints('right', width, height);
    case 'arrow-left':
      return horizontalArrowPoints('left', width, height);
    case 'arrow-up':
      return verticalArrowPoints('up', width, height);
    case 'arrow-down':
      return verticalArrowPoints('down', width, height);
    case 'arrow-double':
      return doubleArrowPoints(width, height);
    default:
      return null;
  }
}

function sampleCubic(
  start: Point,
  control1: Point,
  control2: Point,
  end: Point,
  output: Point[],
): void {
  for (let step = 1; step <= CURVE_STEPS; step += 1) {
    const t = step / CURVE_STEPS;
    const inverse = 1 - t;
    const x =
      Math.pow(inverse, 3) * start[0] +
      3 * Math.pow(inverse, 2) * t * control1[0] +
      3 * inverse * Math.pow(t, 2) * control2[0] +
      Math.pow(t, 3) * end[0];
    const y =
      Math.pow(inverse, 3) * start[1] +
      3 * Math.pow(inverse, 2) * t * control1[1] +
      3 * inverse * Math.pow(t, 2) * control2[1] +
      Math.pow(t, 3) * end[1];
    output.push([x, y]);
  }
}

/**
 * Converte i tracciati SVG 100x100 in punti pixel del box, campionando le
 * curve cubiche (es. balloon) in segmenti lineari VML validi.
 */
function parseSvgPathPoints(
  pathData: string,
  width: number,
  height: number,
): Point[] {
  const tokens = pathData.match(/[MLCZ]|-?\d+(?:\.\d+)?/gi) ?? [];
  const scalePoint = (x: number, y: number): Point => [
    (x / 100) * width,
    (y / 100) * height,
  ];
  const points: Point[] = [];
  let index = 0;
  let current: Point = [0, 0];
  const nextNumber = (): number => {
    const raw = tokens[index];
    index += 1;
    const parsed = Number.parseFloat(raw ?? '');
    return Number.isFinite(parsed) ? parsed : 0;
  };

  while (index < tokens.length) {
    const command = (tokens[index] ?? '').toUpperCase();
    index += 1;
    if (command === 'M' || command === 'L') {
      const next = scalePoint(nextNumber(), nextNumber());
      points.push(next);
      current = next;
    } else if (command === 'C') {
      const control1 = scalePoint(nextNumber(), nextNumber());
      const control2 = scalePoint(nextNumber(), nextNumber());
      const end = scalePoint(nextNumber(), nextNumber());
      sampleCubic(current, control1, control2, end, points);
      current = end;
    }
    // Z non aggiunge punti: il path VML viene chiuso con x.
  }
  return points;
}

interface StrokeSpec {
  readonly color: string;
  readonly weight: string;
  readonly dashstyle: string | null;
}

function parseFill(css: Record<string, string>): string | null {
  const raw = (css['background-color'] ?? css.background ?? '').trim();
  if (!raw || raw.toLowerCase() === 'transparent' || raw.includes('gradient')) {
    return null;
  }
  return raw;
}

function normalizeStrokeWeight(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return `${trimmed}px`;
  }
  return trimmed;
}

function parseStroke(css: Record<string, string>): StrokeSpec | null {
  const rawWidth = (css['border-width'] ?? '').trim();
  const width = Number.parseFloat(rawWidth);
  if (!rawWidth || !Number.isFinite(width) || width <= 0) {
    return null;
  }
  const style = (css['border-style'] ?? 'solid').trim().toLowerCase();
  if (style === 'none') {
    return null;
  }
  const color = (css['border-color'] ?? '').trim();
  if (!color || color.toLowerCase() === 'transparent') {
    return null;
  }
  let dashstyle: string | null = null;
  if (style === 'dashed') {
    dashstyle = 'dash';
  } else if (style === 'dotted') {
    dashstyle = 'dot';
  }
  return { color, weight: normalizeStrokeWeight(rawWidth), dashstyle };
}

function paintAttributes(css: Record<string, string>): string {
  const fill = parseFill(css);
  const stroke = parseStroke(css);
  const fillAttrs = fill
    ? ` filled="true" fillcolor="${escapeHtml(fill)}"`
    : ' filled="false"';
  if (!stroke) {
    return `${fillAttrs} stroked="false"`;
  }
  const dash = stroke.dashstyle
    ? ` dashstyle="${escapeHtml(stroke.dashstyle)}"`
    : '';
  return `${fillAttrs} stroked="true" strokecolor="${escapeHtml(
    stroke.color,
  )}" strokeweight="${escapeHtml(stroke.weight)}"${dash}`;
}

function shapeTextStyle(css: Record<string, string>): Record<string, string> {
  const style: Record<string, string> = {};
  for (const property of TEXT_CSS_PROPERTIES) {
    const value = css[property];
    if (value) {
      style[property] = value;
    }
  }
  return style;
}

function renderTextbox(
  text: string,
  css: Record<string, string>,
): string {
  if (!text) {
    return '';
  }
  const style = shapeTextStyle(css);
  const serialized = inlineCssString(style);
  const styleAttr = serialized
    ? ` style="${escapeHtml(serialized)}"`
    : '';
  return `<v:textbox inset="0,0,0,0"><div${styleAttr}>${escapeMultilineHtml(
    text,
  )}</div></v:textbox>`;
}

function renderClosedShape(
  tag: 'shape' | 'rect' | 'roundrect' | 'oval',
  geometryAttributes: string,
  width: number,
  height: number,
  css: Record<string, string>,
  text: string,
): string {
  const textAnchor = text ? 'v-text-anchor:middle;' : '';
  const style = `width:${width}px;height:${height}px;${textAnchor}`;
  const opening = `<v:${tag} ${VML_NAMESPACES} style="${escapeHtml(
    style,
  )}"${geometryAttributes}${paintAttributes(css)}`;
  const textbox = renderTextbox(text, css);
  if (!textbox) {
    return `${opening} />`;
  }
  return `${opening}>${textbox}</v:${tag}>`;
}

function renderPathShape(
  points: readonly Point[],
  width: number,
  height: number,
  css: Record<string, string>,
  text: string,
): string {
  const path = pointsToVmlPath(points, width, height);
  const geometry = ` coordsize="${VIEW_SIZE},${VIEW_SIZE}" path="${escapeHtml(
    path,
  )}"`;
  return renderClosedShape('shape', geometry, width, height, css, text);
}

function parseBorderRadius(css: Record<string, string>): number {
  const parsed = Number.parseFloat(css['border-radius'] ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function arcsizeFor(
  radius: number,
  width: number,
  height: number,
): number {
  const shortSide = Math.min(width, height);
  if (radius <= 0 || shortSide <= 0) {
    return 0;
  }
  return Math.min(
    MAX_ARCSIZE_PERCENT,
    Math.max(1, Math.round((radius / shortSide) * ARC_PERCENT_SCALE)),
  );
}

function renderBoxShape(
  width: number,
  height: number,
  css: Record<string, string>,
  text: string,
  forcedArcsize: number | null,
): string {
  const radius = parseBorderRadius(css);
  const arcsize =
    forcedArcsize === null ? arcsizeFor(radius, width, height) : forcedArcsize;
  if (arcsize > 0) {
    return renderClosedShape(
      'roundrect',
      ` arcsize="${arcsize}%"`,
      width,
      height,
      css,
      text,
    );
  }
  return renderClosedShape('rect', '', width, height, css, text);
}

function renderOval(
  width: number,
  height: number,
  css: Record<string, string>,
  text: string,
): string {
  return renderClosedShape('oval', '', width, height, css, text);
}

function renderLine(
  width: number,
  height: number,
  css: Record<string, string>,
): string {
  const stroke = parseStroke(css);
  const color = stroke?.color ?? parseFill(css) ?? DEFAULT_LINE_COLOR;
  const weight = stroke?.weight ?? DEFAULT_LINE_WIDTH;
  const dash = stroke?.dashstyle
    ? ` dashstyle="${escapeHtml(stroke.dashstyle)}"`
    : '';
  const style = `width:${width}px;height:${height}px;`;
  return `<v:line ${VML_NAMESPACES} from="0,0" to="${width},0" style="${escapeHtml(
    style,
  )}" stroked="true" strokecolor="${escapeHtml(
    color,
  )}" strokeweight="${escapeHtml(weight)}"${dash} />`;
}

function renderNamedPathShape(
  shapeType: string,
  width: number,
  height: number,
  css: Record<string, string>,
  text: string,
): string | null {
  const pathData = SHAPE_PATHS[shapeType];
  if (!pathData) {
    return null;
  }
  const points = parseSvgPathPoints(pathData, width, height);
  return renderPathShape(points, width, height, css, text);
}

function renderStarShape(
  shapeType: string,
  width: number,
  height: number,
  css: Record<string, string>,
  text: string,
): string | null {
  const match = /^star-(\d+)$/.exec(shapeType);
  if (!match) {
    return null;
  }
  const numPoints = Number.parseInt(match[1] ?? '', 10);
  if (!Number.isFinite(numPoints) || numPoints < 3) {
    return null;
  }
  const points = starPoints(numPoints, width, height);
  return renderPathShape(points, width, height, css, text);
}

function glyphFontSize(
  shapeType: string,
  width: number,
  height: number,
): number {
  if (HORIZONTAL_GLYPH_SHAPES.has(shapeType)) {
    return Math.max(
      1,
      Math.round(
        Math.min(
          width * HORIZONTAL_GLYPH_WIDTH_SCALE,
          height * HORIZONTAL_GLYPH_HEIGHT_SCALE,
        ),
      ),
    );
  }
  return Math.max(
    1,
    Math.round(Math.min(width, height) * GLYPH_FONT_SCALE),
  );
}

function glyphColor(css: Record<string, string>): string {
  const fill = parseFill(css);
  if (fill) {
    return fill;
  }
  const stroke = (css['border-color'] ?? '').trim();
  if (stroke && stroke.toLowerCase() !== 'transparent') {
    return stroke;
  }
  return css.color?.trim() || DEFAULT_LINE_COLOR;
}

/**
 * Restituisce il glifo da mostrare nel fallback non-MSO per le forme senza
 * testo. Se la forma contiene testo, il testo resta protagonista e si usa un
 * box arrotondato approssimato.
 */
export function getShapeFallbackGlyph(
  shapeType: string | undefined,
  text = '',
): string | null {
  const type = shapeType ?? '';
  const glyph = SHAPE_GLYPHS[type];
  if (!glyph || text.trim().length > 0) {
    return null;
  }
  return glyph;
}

function glyphFallbackCss(
  shapeType: string,
  width: number,
  height: number,
  css: Record<string, string>,
): Record<string, string> {
  const normalizedWidth = normalizeDimension(width);
  const normalizedHeight = normalizeDimension(height);
  const style: Record<string, string> = {
    width: `${normalizedWidth}px`,
    height: `${normalizedHeight}px`,
    'text-align': 'center',
    'line-height': `${normalizedHeight}px`,
    'font-size': `${glyphFontSize(
      shapeType,
      normalizedWidth,
      normalizedHeight,
    )}px`,
    'font-family': GLYPH_FONT_FAMILY,
    color: glyphColor(css),
    'background-color': 'transparent',
    border: '0',
  };
  if (HORIZONTAL_GLYPH_SHAPES.has(shapeType)) {
    style['font-weight'] = 'bold';
  }
  return style;
}

function glyphTextBorderRadius(shapeType: string): string {
  return HORIZONTAL_GLYPH_SHAPES.has(shapeType) ? '999px' : '50%';
}

/**
 * Proprietà CSS aggiuntive per il fallback HTML non-MSO delle forme
 * (Nuovo Outlook/Chromium/Gmail, che ignorano i commenti condizionali VML).
 *
 * Niente `clip-path`: Outlook.com lo rimuove lato server lasciando quadrati
 * colorati. Le forme a glifo diventano testo (con font di simboli), le altre
 * usano `border-radius` approssimati o il cornerRadius già presente.
 * Il VML MSO per Outlook classico resta invariato.
 */
export function buildShapeCssFallback(
  shapeType: string | undefined,
  width: number,
  height: number,
  css: Record<string, string>,
  text = '',
): Record<string, string> {
  const type = shapeType ?? '';
  const glyph = getShapeFallbackGlyph(type, text);
  if (glyph) {
    return glyphFallbackCss(type, width, height, css);
  }
  if (type === 'circle' || type === 'ellipse' || type === 'seal') {
    return { 'border-radius': '50%' };
  }
  if (type === 'badge') {
    return { 'border-radius': '999px' };
  }

  if (Object.prototype.hasOwnProperty.call(SHAPE_GLYPHS, type)) {
    return { 'border-radius': glyphTextBorderRadius(type) };
  }

  const approximateRadius = APPROXIMATE_BORDER_RADIUS[type];
  if (approximateRadius) {
    return { 'border-radius': approximateRadius };
  }

  // Tipi rettangolari (rect/square/label/spacer/image/gif/svg/line e
  // sconosciuti): conserva il cornerRadius già mappato in border-radius.
  const radius = parseBorderRadius(css);
  if (radius > 0) {
    return { 'border-radius': `${radius}px` };
  }
  return {};
}

const GRADIENT_COLOR_PATTERN = /#([0-9a-f]{3,8})\b/gi;

function gradientPair(value: string): [string, string] | null {
  if (!value.includes('gradient')) {
    return null;
  }
  const colors = value.match(GRADIENT_COLOR_PATTERN) ?? [];
  const first = colors[0] ?? '#ffffff';
  return [first, colors[1] ?? first];
}

function backgroundImageUrl(value: string): string | null {
  const match = /url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(value);
  return match?.[1]?.trim() || null;
}

/**
 * VML per lo sfondo composito di un blocco overlay (forma/container):
 * v:rect o v:roundrect con fill solido/gradiente/immagine, bordo e un
 * v:textbox con le righe HTML dei contenuti (già in modalità plainMso).
 */
export function buildOverlayShapeVml(
  options: ShapeBackgroundVmlOptions,
): string {
  const width = normalizeDimension(options.width);
  const height = normalizeDimension(options.height);
  const { css } = options;
  const fill = parseFill(css);
  const stroke = parseStroke(css);
  const radius = parseBorderRadius(css);
  const arcsize = arcsizeFor(radius, width, height);
  const tag = arcsize > 0 ? 'roundrect' : 'rect';
  const geometry = arcsize > 0 ? ` arcsize="${arcsize}%"` : '';
  const backgroundImage = css['background-image'] ?? '';
  const gradient = gradientPair(backgroundImage);
  const tileSrc = gradient ? null : backgroundImageUrl(backgroundImage);
  let fillAttributes = ' filled="false"';
  let fillChild = '';
  if (gradient) {
    fillAttributes = ` filled="true" fillcolor="${escapeHtml(gradient[0])}"`;
    fillChild = `<v:fill type="gradient" color="${escapeHtml(
      gradient[0],
    )}" color2="${escapeHtml(gradient[1])}" angle="45" />`;
  } else if (tileSrc) {
    const fallback = fill ?? '#ffffff';
    fillAttributes = ` filled="true" fillcolor="${escapeHtml(fallback)}"`;
    fillChild = `<v:fill type="tile" src="${escapeHtml(tileSrc)}" />`;
  } else if (fill) {
    fillAttributes = ` filled="true" fillcolor="${escapeHtml(fill)}"`;
  }
  const strokeAttributes = stroke
    ? ` stroked="true" strokecolor="${escapeHtml(
        stroke.color,
      )}" strokeweight="${escapeHtml(stroke.weight)}"${
        stroke.dashstyle
          ? ` dashstyle="${escapeHtml(stroke.dashstyle)}"`
          : ''
      }`
    : ' stroked="false"';
  const style = `width:${width}px;height:${height}px;`;
  return `<v:${tag} ${VML_NAMESPACES} style="${escapeHtml(
    style,
  )}"${geometry}${fillAttributes}${strokeAttributes}>${fillChild}<v:textbox inset="0,0,0,0">${options.innerHtml}</v:textbox></v:${tag}>`;
}

/**
 * Costruisce il frammento VML MSO per un elemento SHAPE. I tipi non
 * rappresentabili (o sconosciuti) ricadono su un rettangolo valido.
 */
export function buildShapeVml(options: ShapeVmlOptions): string {
  const width = normalizeDimension(options.width);
  const height = normalizeDimension(options.height);
  const { css, text } = options;
  const shapeType = options.shapeType ?? '';

  if (shapeType === 'line') {
    return renderLine(width, height, css);
  }
  if (
    shapeType === 'circle' ||
    shapeType === 'ellipse' ||
    shapeType === 'seal'
  ) {
    return renderOval(width, height, css, text);
  }
  if (shapeType === 'badge') {
    return renderBoxShape(width, height, css, text, MAX_ARCSIZE_PERCENT);
  }

  const sides = POLYGON_SIDES[shapeType];
  if (sides) {
    const points = regularPolygonPoints(sides, width, height);
    return renderPathShape(points, width, height, css, text);
  }

  const star = renderStarShape(shapeType, width, height, css, text);
  if (star) {
    return star;
  }

  const arrow = arrowPointsFor(shapeType, width, height);
  if (arrow) {
    return renderPathShape(arrow, width, height, css, text);
  }

  const namedPath = renderNamedPathShape(
    shapeType,
    width,
    height,
    css,
    text,
  );
  if (namedPath) {
    return namedPath;
  }

  return renderBoxShape(width, height, css, text, null);
}
