/**
 * Regole CSS condivise da HtmlBuilder e Safe Outlook Validator.
 * Una sola whitelist evita divergenze tra ciò che viene esportato e ciò che
 * viene validato.
 */
export const FORBIDDEN_CSS: Record<string, RegExp> = {
  display: /^(flex|grid|inline-flex|inline-grid)$/i,
  position: /^(fixed|absolute)$/i,
};

const CSS_COLOR_PATTERN =
  /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.%,\s/]+\)|hsla?\(\s*[\d.%,\s/]+\)|[a-z]+)$/i;

const HEX_RADIX = 16;
const HUE_SECTOR = 60;
const FULL_CIRCLE = 360;

/**
 * Stack completi per i font D14 (whitelist dell'editor). Outlook Desktop non
 * eredita il fallback: ogni famiglia deve dichiarare l'intero stack, con le
 * famiglie composte quotate e un fallback generico finale.
 */
const FONT_STACKS: Record<string, string> = {
  arial: 'Arial, Helvetica, sans-serif',
  helvetica: 'Helvetica, Arial, sans-serif',
  georgia: "Georgia, 'Times New Roman', serif",
  verdana: 'Verdana, Geneva, sans-serif',
  tahoma: 'Tahoma, Verdana, sans-serif',
  'times new roman': "'Times New Roman', Times, serif",
  'trebuchet ms': "'Trebuchet MS', Tahoma, sans-serif",
  'courier new': "'Courier New', Courier, monospace",
  'segoe ui': "'Segoe UI', Tahoma, sans-serif",
  calibri: 'Calibri, Carlito, sans-serif',
};

/**
 * Normalizza un font whitelist al suo stack completo. I valori che
 * contengono già una virgola sono considerati stack e restano invariati.
 */
export function normalizeFontFamily(value: string): string {
  if (value.includes(',')) {
    return value;
  }
  const key = value
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .toLowerCase();
  return FONT_STACKS[key] ?? value;
}

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  alpha: number;
}

function clampChannel(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function parseAlpha(raw: string | undefined): number {
  if (!raw) {
    return 1;
  }
  const trimmed = raw.trim();
  const parsed = Number.parseFloat(trimmed);
  if (!Number.isFinite(parsed)) {
    return 1;
  }
  return trimmed.endsWith('%') ? parsed / 100 : parsed;
}

function parseRgbComponent(raw: string): number {
  const trimmed = raw.trim();
  const parsed = Number.parseFloat(trimmed);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return trimmed.endsWith('%') ? (parsed / 100) * 255 : parsed;
}

function hslToRgb(
  hueValue: number,
  saturation: number,
  lightness: number,
): { r: number; g: number; b: number } {
  const hue = ((hueValue % FULL_CIRCLE) + FULL_CIRCLE) % FULL_CIRCLE;
  const sat = Math.min(1, Math.max(0, saturation));
  const light = Math.min(1, Math.max(0, lightness));
  const chroma = (1 - Math.abs(2 * light - 1)) * sat;
  const x = chroma * (1 - Math.abs(((hue / HUE_SECTOR) % 2) - 1));
  const m = light - chroma / 2;
  let rgb: [number, number, number] = [0, 0, 0];
  if (hue < HUE_SECTOR) {
    rgb = [chroma, x, 0];
  } else if (hue < 2 * HUE_SECTOR) {
    rgb = [x, chroma, 0];
  } else if (hue < 3 * HUE_SECTOR) {
    rgb = [0, chroma, x];
  } else if (hue < 4 * HUE_SECTOR) {
    rgb = [0, x, chroma];
  } else if (hue < 5 * HUE_SECTOR) {
    rgb = [x, 0, chroma];
  } else {
    rgb = [chroma, 0, x];
  }
  return {
    r: (rgb[0] + m) * 255,
    g: (rgb[1] + m) * 255,
    b: (rgb[2] + m) * 255,
  };
}

// eslint-disable-next-line complexity
function parseFunctionalColor(value: string): RgbaColor | null {
  const match = value.trim().match(/^(rgba?|hsla?)\((.*)\)$/i);
  if (!match) {
    return null;
  }
  const fn = (match[1] ?? '').toLowerCase();
  const body = (match[2] ?? '').replace(/\s*,\s*/g, ',').trim();
  let components: string[] = [];
  let alphaRaw: string | undefined = '';
  if (body.includes(',')) {
    components = body.split(',');
    if (components.length === 4) {
      alphaRaw = components.pop();
    }
  } else {
    const [main, alphaPart] = body.split('/').map(part => part.trim());
    components = (main ?? '').split(/\s+/).filter(Boolean);
    alphaRaw = alphaPart;
  }
  if (components.length !== 3) {
    return null;
  }
  const alpha = parseAlpha(alphaRaw);
  if (fn.startsWith('rgb')) {
    return {
      r: parseRgbComponent(components[0] ?? ''),
      g: parseRgbComponent(components[1] ?? ''),
      b: parseRgbComponent(components[2] ?? ''),
      alpha,
    };
  }
  const hue = Number.parseFloat(components[0] ?? '');
  const saturation = Number.parseFloat(components[1] ?? '') / 100;
  const lightness = Number.parseFloat(components[2] ?? '') / 100;
  if (!Number.isFinite(hue) || !Number.isFinite(saturation)) {
    return null;
  }
  if (!Number.isFinite(lightness)) {
    return null;
  }
  return { ...hslToRgb(hue, saturation, lightness), alpha };
}

function toHexChannel(value: number): string {
  return clampChannel(value).toString(HEX_RADIX).padStart(2, '0');
}

/**
 * Converte rgb()/rgba()/hsl()/hsla() in un hex solido. L'alpha viene
 * ignorato: Outlook Desktop (motore Word) non supporta la trasparenza.
 */
export function toOutlookCssColor(value: string): string {
  const color = parseFunctionalColor(value);
  if (!color) {
    return value;
  }
  return `#${toHexChannel(color.r)}${toHexChannel(color.g)}${toHexChannel(
    color.b,
  )}`;
}

/**
 * True quando l'export deve approssimare il colore a tinta solida:
 * alpha < 1 oppure sintassi HSL/HSLA.
 */
export function shouldUseApproximateColor(value: string): boolean {
  if (/^\s*hsla?\(/i.test(value)) {
    return true;
  }
  const color = parseFunctionalColor(value);
  return color !== null && color.alpha < 1;
}

export function isColorCssProperty(property: string): boolean {
  return property === 'color' || property.endsWith('-color');
}

/**
 * Accetta solo colori CSS semplici. Evita che un valore proveniente dal
 * progetto possa iniettare dichiarazioni (`;display:flex`) nel body.
 * I colori funzionali vengono convertiti in hex solido per Outlook.
 */
export function sanitizeCssColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (
    !CSS_COLOR_PATTERN.test(trimmed) ||
    /url|expression|javascript/i.test(trimmed)
  ) {
    return fallback;
  }
  return toOutlookCssColor(trimmed);
}

export function isSafeCssColor(value: string): boolean {
  return sanitizeCssColor(value, '') !== '';
}

export const OUTLOOK_SAFE_CSS_PROPERTIES = new Set([
  'color',
  'background-color',
  'background',
  'background-image',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-align',
  'text-decoration',
  'line-height',
  'letter-spacing',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-width',
  'border-style',
  'border-color',
  'border-radius',
  'border-collapse',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'width',
  'height',
  'max-width',
  'min-width',
  'max-height',
  'min-height',
  'vertical-align',
  'display',
  'overflow',
  'white-space',
  'word-wrap',
  'word-break',
  'direction',
  'text-transform',
  'text-indent',
  'box-shadow',
  'text-shadow',
]);

/** Proprietà editor-only: l'export le rimuove e non devono generare warning. */
export const EDITOR_ONLY_CSS = new Set([
  'left',
  'top',
  'z-index',
  'position',
  'transform',
  'pointer-events',
  'object-fit',
  'opacity',
]);

/** Proprietà che richiedono VML fallback in Outlook Desktop. */
export const VML_REQUIRED_CSS = new Set([
  'border-radius',
  'background-image',
  'box-shadow',
  'text-shadow',
]);
