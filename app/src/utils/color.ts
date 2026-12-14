/* LOOKOUT — Utility colore pure (workstream W3).
 *
 * Conversioni e normalizzazioni senza DOM, testabili anche in jsdom
 * (dove il canvas 2D non esiste). Il ColorPicker emette solo hex
 * `#rrggbb` minuscolo (decisione D7: niente alpha).
 *
 * - `normalizeHex` accetta `#rgb`, `#rrggbb` e le stesse forme senza `#`.
 * - `parseColorToHex` accetta anche `rgb()`/`rgba()` (alpha appianata
 *   sul bianco) per i valori già presenti nel documento.
 * - HSV usa gradi 0–360 e percentuali 0–100 per saturazione/valore.
 */

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number;
  s: number;
  v: number;
}

export interface SaturationValue {
  saturation: number;
  value: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImagePoint {
  x: number;
  y: number;
}

/** Sorgente colore minimale per la palette documento (strutturale). */
export interface DocumentColorElement {
  fill?: string;
  stroke?: string;
  color?: string;
}

const HEX_RADIX = 16;
const HEX_SHORT_LENGTH = 3;
const HEX_LONG_LENGTH = 6;
const CHANNEL_MAX = 255;
const PERCENT = 100;
const FULL_TURN = 360;
const HUE_SECTOR = 60;
const SECTOR_COUNT = 6;
const RGB_CHANNEL_COUNT = 3;
const RGB_FUNCTION_MAX_PARTS = 4;
const HEX_DIGITS = /^[0-9a-fA-F]+$/;
const RGB_FUNCTION = /^rgba?\(([^)]+)\)$/i;

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function clampChannel(value: number): number {
  return Math.round(clampNumber(value, 0, CHANNEL_MAX));
}

function clampPercent(value: number): number {
  return clampNumber(value, 0, PERCENT);
}

export function normalizeHue(hue: number): number {
  if (!Number.isFinite(hue)) {
    return 0;
  }
  return ((hue % FULL_TURN) + FULL_TURN) % FULL_TURN;
}

/** Normalizza `#rgb`/`#rrggbb` (anche senza `#`) in `#rrggbb` minuscolo. */
export function normalizeHex(value: string): string | null {
  const digits = value.trim().replace(/^#/, '');
  if (!HEX_DIGITS.test(digits)) {
    return null;
  }
  if (digits.length === HEX_SHORT_LENGTH) {
    const expanded = digits
      .split('')
      .map(char => `${char}${char}`)
      .join('');
    return `#${expanded.toLowerCase()}`;
  }
  if (digits.length === HEX_LONG_LENGTH) {
    return `#${digits.toLowerCase()}`;
  }
  return null;
}

export function isValidHex(value: string): boolean {
  return normalizeHex(value) !== null;
}

export function rgbToHex(color: RgbColor): string {
  const parts = [color.r, color.g, color.b].map(channel =>
    clampChannel(channel).toString(HEX_RADIX).padStart(2, '0'),
  );
  return `#${parts.join('')}`;
}

export function hexToRgb(value: string): RgbColor | null {
  const normalized = normalizeHex(value);
  if (!normalized) {
    return null;
  }
  const digits = normalized.slice(1);
  const channels = [0, 1, 2].map(index =>
    Number.parseInt(digits.slice(index * 2, index * 2 + 2), HEX_RADIX),
  );
  const [r = 0, g = 0, b = 0] = channels;
  return { r, g, b };
}

/** Appiana un colore con alpha 0–1 sul bianco (255, 255, 255). */
export function flattenOnWhite(
  r: number,
  g: number,
  b: number,
  alpha: number,
): RgbColor {
  const a = clampNumber(alpha, 0, 1);
  const mix = (channel: number): number =>
    clampChannel(channel * a + CHANNEL_MAX * (1 - a));
  return { r: mix(r), g: mix(g), b: mix(b) };
}

export function rgbaToHex(
  r: number,
  g: number,
  b: number,
  alpha: number,
): string {
  return rgbToHex(flattenOnWhite(r, g, b, alpha));
}

function parseChannelToken(token: string): number | null {
  const trimmed = token.trim();
  if (trimmed.endsWith('%')) {
    const percent = Number.parseFloat(trimmed.slice(0, -1));
    if (!Number.isFinite(percent)) {
      return null;
    }
    return clampChannel((clampPercent(percent) / PERCENT) * CHANNEL_MAX);
  }
  const numeric = Number(trimmed);
  return Number.isFinite(numeric) ? clampChannel(numeric) : null;
}

function parseAlphaToken(token: string | undefined): number {
  if (typeof token === 'undefined') {
    return 1;
  }
  const trimmed = token.trim();
  if (trimmed.endsWith('%')) {
    const percent = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(percent) ? clampNumber(percent / PERCENT, 0, 1) : 1;
  }
  const numeric = Number(trimmed);
  return Number.isFinite(numeric) ? clampNumber(numeric, 0, 1) : 1;
}

function parseRgbFunction(value: string): string | null {
  const match = RGB_FUNCTION.exec(value.trim());
  if (!match) {
    return null;
  }
  const parts = (match[1] ?? '')
    .replace('/', ' ')
    .split(/[\s,]+/)
    .filter(part => part.length > 0);
  if (
    parts.length < RGB_CHANNEL_COUNT ||
    parts.length > RGB_FUNCTION_MAX_PARTS
  ) {
    return null;
  }
  const channels = parts.slice(0, RGB_CHANNEL_COUNT).map(parseChannelToken);
  if (channels.some(channel => channel === null)) {
    return null;
  }
  const [r = 0, g = 0, b = 0] = channels.map(channel => channel ?? 0);
  return rgbaToHex(r, g, b, parseAlphaToken(parts[RGB_CHANNEL_COUNT]));
}

/**
 * Parsifica un valore colore già presente nel documento
 * (`#rgb`, `#rrggbb`, `rgb()`, `rgba()`). `transparent` e valori
 * non riconosciuti restituiscono `null` (da escludere dalla palette).
 */
export function parseColorToHex(
  value: string | null | undefined,
): string | null {
  if (value === null || typeof value === 'undefined') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'transparent') {
    return null;
  }
  return normalizeHex(trimmed) ?? parseRgbFunction(trimmed);
}

export function rgbToHsv(color: RgbColor): HsvColor {
  const r = clampChannel(color.r) / CHANNEL_MAX;
  const g = clampChannel(color.g) / CHANNEL_MAX;
  const b = clampChannel(color.b) / CHANNEL_MAX;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const saturation = max === 0 ? 0 : (delta / max) * PERCENT;
  let hue = 0;
  if (delta !== 0) {
    if (max === r) {
      hue = HUE_SECTOR * (((g - b) / delta) % SECTOR_COUNT);
    } else if (max === g) {
      hue = HUE_SECTOR * ((b - r) / delta + 2);
    } else {
      hue = HUE_SECTOR * ((r - g) / delta + 4);
    }
  }
  return { h: normalizeHue(hue), s: saturation, v: max * PERCENT };
}

export function hsvToRgb(color: HsvColor): RgbColor {
  const hue = normalizeHue(color.h);
  const saturation = clampPercent(color.s) / PERCENT;
  const value = clampPercent(color.v) / PERCENT;
  const chroma = value * saturation;
  const x = chroma * (1 - Math.abs(((hue / HUE_SECTOR) % 2) - 1));
  const m = value - chroma;
  const sectors: ReadonlyArray<readonly [number, number, number]> = [
    [chroma, x, 0],
    [x, chroma, 0],
    [0, chroma, x],
    [0, x, chroma],
    [x, 0, chroma],
    [chroma, 0, x],
  ];
  const index = Math.floor(hue / HUE_SECTOR) % SECTOR_COUNT;
  const [rPrime, gPrime, bPrime] = sectors[index] ?? [0, 0, 0];
  return {
    r: clampChannel((rPrime + m) * CHANNEL_MAX),
    g: clampChannel((gPrime + m) * CHANNEL_MAX),
    b: clampChannel((bPrime + m) * CHANNEL_MAX),
  };
}

export function hexToHsv(value: string): HsvColor | null {
  const rgb = hexToRgb(value);
  return rgb ? rgbToHsv(rgb) : null;
}

export function hsvToHex(color: HsvColor): string {
  return rgbToHex(hsvToRgb(color));
}

/**
 * Palette deduplicata dai colori del documento: sfondo pagina per
 * primo, poi `fill`, `stroke` e `color` di ogni elemento, in ordine.
 * I valori non parsificabili (es. `transparent`) sono ignorati.
 */
export function collectDocumentPalette(
  elements: readonly DocumentColorElement[],
  pageBackground?: string | null,
): string[] {
  const seen = new Set<string>();
  const palette: string[] = [];
  const addCandidate = (candidate: string | null | undefined): void => {
    const hex = parseColorToHex(candidate);
    if (hex && !seen.has(hex)) {
      seen.add(hex);
      palette.push(hex);
    }
  };
  addCandidate(pageBackground);
  for (const element of elements) {
    addCandidate(element.fill);
    addCandidate(element.stroke);
    addCandidate(element.color);
  }
  return palette;
}

/** Mappa un punto (in px) sullo spettro SV in saturazione/valore %. */
export function svFromPoint(
  offsetX: number,
  offsetY: number,
  width: number,
  height: number,
): SaturationValue {
  if (width <= 0 || height <= 0) {
    return { saturation: 0, value: PERCENT };
  }
  return {
    saturation: clampPercent((offsetX / width) * PERCENT),
    value: PERCENT - clampPercent((offsetY / height) * PERCENT),
  };
}

/** Rettangolo di disegno "contain" di un'immagine dentro una box. */
export function fitRect(
  naturalWidth: number,
  naturalHeight: number,
  boxWidth: number,
  boxHeight: number,
): Rect {
  const empty: Rect = { x: 0, y: 0, width: 0, height: 0 };
  if (
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    boxWidth <= 0 ||
    boxHeight <= 0
  ) {
    return empty;
  }
  const scale = Math.min(boxWidth / naturalWidth, boxHeight / naturalHeight);
  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  return {
    x: (boxWidth - width) / 2,
    y: (boxHeight - height) / 2,
    width,
    height,
  };
}

/** Converte un punto in coordinate canvas nel pixel dell'immagine. */
export function canvasPointToImagePoint(
  point: ImagePoint,
  drawn: Rect,
  imageWidth: number,
  imageHeight: number,
): ImagePoint {
  if (
    drawn.width <= 0 ||
    drawn.height <= 0 ||
    imageWidth <= 0 ||
    imageHeight <= 0
  ) {
    return { x: 0, y: 0 };
  }
  const x = Math.floor(
    clampNumber(
      ((point.x - drawn.x) / drawn.width) * imageWidth,
      0,
      imageWidth - 1,
    ),
  );
  const y = Math.floor(
    clampNumber(
      ((point.y - drawn.y) / drawn.height) * imageHeight,
      0,
      imageHeight - 1,
    ),
  );
  return { x, y };
}
