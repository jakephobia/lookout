export const MAX_URL_LENGTH = 2048;

/** Limiti pagina (Fase 5): clamp conservativo, compatibile con i token canvas. */
export const PAGE_WIDTH_MIN = 240;
export const PAGE_WIDTH_MAX = 1200;
export const PAGE_HEIGHT_MIN = 200;
export const PAGE_HEIGHT_MAX = 10000;
export const MAX_ELEMENTS = 1000;
export const PAGE_GRID_SIZES = [5, 10, 20] as const;

export type PageGridSize = (typeof PAGE_GRID_SIZES)[number];

export function isPageGridSize(value: number): value is PageGridSize {
  return (PAGE_GRID_SIZES as readonly number[]).includes(value);
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampPageWidth(width: number): number {
  return clampNumber(width, PAGE_WIDTH_MIN, PAGE_WIDTH_MAX);
}

export function clampPageHeight(height: number): number {
  return clampNumber(height, PAGE_HEIGHT_MIN, PAGE_HEIGHT_MAX);
}
