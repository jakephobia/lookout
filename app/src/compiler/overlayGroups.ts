/* LOOKOUT — Rilevamento gruppi overlay immagine + testi/pulsanti/forme.
 *
 * Un'immagine con elementi sovrapposti (TEXT/BUTTON/SHAPE contenuti nella sua
 * area) non può essere esportata come immagine seguita dai testi in righe
 * separate: l'export li compone in un blocco unico con l'immagine di sfondo.
 *
 * La stessa logica di rilevamento è condivisa tra layoutTreeBuilder (che
 * costruisce il nodo composito) e safeOutlookValidator (che esclude le coppie
 * gestite come overlay dal warning OVERLAP_NOT_SUPPORTED).
 */
import type { CanvasElement, ElementType } from '../store/types';
import { getScaledSize } from '../utils/elementCss';
import { resolveAssetUrl } from './assetResolver';
import { toOutlookCssColor } from './cssRules';

/** Soglia di sovrapposizione: l'elemento deve essere per lo più nell'immagine. */
export const OVERLAY_OVERLAP_THRESHOLD = 0.6;

const OVERLAY_FALLBACK_DARK = '#1e293b';
const OVERLAY_FALLBACK_LIGHT = '#ffffff';
const LUMINANCE_LIGHT_THRESHOLD = 0.6;
const AVERAGE_LUMINANCE_LIGHT_THRESHOLD = 0.5;
const HEX_RADIX = 16;
const SHORT_HEX_LENGTH = 3;
const GREEN_CHANNEL_START = 2;
const BLUE_CHANNEL_START = 4;
const CHANNEL_LENGTH = 2;
const CHANNEL_MAX = 255;
const SRGB_LINEAR_THRESHOLD = 0.03928;
const SRGB_LINEAR_DIVISOR = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;
const LUMINANCE_RED = 0.2126;
const LUMINANCE_GREEN = 0.7152;
const LUMINANCE_BLUE = 0.0722;

const OVERLAY_CONTAINED_TYPES: ReadonlySet<ElementType> = new Set<ElementType>([
  'TEXT',
  'BUTTON',
  'SHAPE',
]);

const NAMED_COLORS: Record<string, string> = {
  white: OVERLAY_FALLBACK_LIGHT,
  black: '#000000',
  silver: '#c0c0c0',
  gray: '#808080',
  grey: '#808080',
};

/** Interfaccia minima comune tra LayoutNode e CanvasElement normalizzato. */
export interface OverlayNodeLike {
  readonly id: string;
  readonly type: ElementType;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly zIndex: number;
  readonly src?: string;
}

export interface OverlayGroup<T extends OverlayNodeLike> {
  readonly image: T;
  readonly contained: T[];
}

export interface OverlayColorSource {
  readonly type: ElementType;
  readonly css: Record<string, string>;
}

/** Converte un CanvasElement nella geometria usata dal rilevamento overlay. */
export function elementOverlayNode(element: CanvasElement): OverlayNodeLike {
  const size = getScaledSize(element);
  const src = element.src || element.imageSrc || '';
  const base = {
    id: element.id,
    type: element.type,
    x: element.x,
    y: element.y,
    width: size.width,
    height: size.height,
    zIndex: element.zIndex,
  };
  return src ? { ...base, src } : base;
}

/**
 * Frazione dell'area dell'elemento sovrapposta all'immagine (0..1).
 * Usata per decidere se l'elemento è "contenuto" nell'immagine.
 */
export function overlayOverlapRatio(
  image: OverlayNodeLike,
  element: OverlayNodeLike,
): number {
  const overlapWidth =
    Math.min(image.x + image.width, element.x + element.width) -
    Math.max(image.x, element.x);
  const overlapHeight =
    Math.min(image.y + image.height, element.y + element.height) -
    Math.max(image.y, element.y);
  if (overlapWidth <= 0 || overlapHeight <= 0) {
    return 0;
  }
  const elementArea = element.width * element.height;
  if (!(elementArea > 0)) {
    return 0;
  }
  return (overlapWidth * overlapHeight) / elementArea;
}

function isOverlayImage(node: OverlayNodeLike): boolean {
  return node.type === 'IMAGE' && resolveAssetUrl(node.src) !== null;
}

/**
 * Individua i gruppi overlay tra fratelli (root o figli dello stesso
 * container). Un'immagine con src esportabile raggruppa i TEXT/BUTTON/SHAPE
 * non ancora assegnati la cui area è coperta almeno al 60% dall'immagine.
 */
export function findOverlayGroups<T extends OverlayNodeLike>(
  siblings: readonly T[],
): OverlayGroup<T>[] {
  const groups: OverlayGroup<T>[] = [];
  const claimed = new Set<string>();
  for (const image of siblings) {
    if (claimed.has(image.id) || !isOverlayImage(image)) {
      continue;
    }
    const contained = siblings.filter(candidate => {
      if (candidate.id === image.id || claimed.has(candidate.id)) {
        return false;
      }
      if (!OVERLAY_CONTAINED_TYPES.has(candidate.type)) {
        return false;
      }
      return (
        overlayOverlapRatio(image, candidate) >= OVERLAY_OVERLAP_THRESHOLD
      );
    });
    if (contained.length === 0) {
      continue;
    }
    claimed.add(image.id);
    for (const item of contained) {
      claimed.add(item.id);
    }
    groups.push({ image, contained });
  }
  return groups;
}

function linearChannel(channel: number): number {
  const normalized = channel / CHANNEL_MAX;
  if (normalized <= SRGB_LINEAR_THRESHOLD) {
    return normalized / SRGB_LINEAR_DIVISOR;
  }
  return ((normalized + SRGB_OFFSET) / SRGB_SCALE) ** SRGB_GAMMA;
}

function parseHexLuminance(value: string): number | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match?.[1]) {
    return null;
  }
  const raw = match[1];
  const hex =
    raw.length === SHORT_HEX_LENGTH
      ? raw
          .split('')
          .map(char => `${char}${char}`)
          .join('')
      : raw;
  const red = Number.parseInt(hex.substring(0, CHANNEL_LENGTH), HEX_RADIX);
  const green = Number.parseInt(
    hex.substring(GREEN_CHANNEL_START, BLUE_CHANNEL_START),
    HEX_RADIX,
  );
  const blue = Number.parseInt(
    hex.substring(BLUE_CHANNEL_START, BLUE_CHANNEL_START + CHANNEL_LENGTH),
    HEX_RADIX,
  );
  return (
    LUMINANCE_RED * linearChannel(red) +
    LUMINANCE_GREEN * linearChannel(green) +
    LUMINANCE_BLUE * linearChannel(blue)
  );
}

function relativeLuminance(value: string): number | null {
  const normalized = toOutlookCssColor(value.trim()).toLowerCase();
  const hex = NAMED_COLORS[normalized] ?? normalized;
  return parseHexLuminance(hex);
}

function collectLuminance(
  sources: readonly OverlayColorSource[],
  property: 'color' | 'background-color',
  types: ReadonlySet<ElementType> | null,
): number[] {
  const values: number[] = [];
  for (const source of sources) {
    if (types && !types.has(source.type)) {
      continue;
    }
    const color = source.css[property];
    if (!color) {
      continue;
    }
    const luminance = relativeLuminance(color);
    if (luminance !== null) {
      values.push(luminance);
    }
  }
  return values;
}

const BUTTON_TYPE: ReadonlySet<ElementType> = new Set<ElementType>(['BUTTON']);

/**
 * Sceglie il colore di riserva del blocco overlay in base alla luminanza dei
 * testi contenuti: se almeno un testo è chiaro o la media è alta usa un fondo
 * scuro, altrimenti (testi tutti scuri) usa il bianco. Se non ci sono colori
 * testo utilizzabili, guarda il fill dei pulsanti.
 */
export function computeOverlayFallbackColor(
  sources: readonly OverlayColorSource[],
): string {
  let luminances = collectLuminance(sources, 'color', null);
  if (luminances.length === 0) {
    luminances = collectLuminance(sources, 'background-color', BUTTON_TYPE);
  }
  if (luminances.length === 0) {
    return OVERLAY_FALLBACK_DARK;
  }
  const hasLightSource = luminances.some(
    value => value >= LUMINANCE_LIGHT_THRESHOLD,
  );
  const average =
    luminances.reduce((total, value) => total + value, 0) / luminances.length;
  return hasLightSource || average >= AVERAGE_LUMINANCE_LIGHT_THRESHOLD
    ? OVERLAY_FALLBACK_DARK
    : OVERLAY_FALLBACK_LIGHT;
}
