/* LOOKOUT — W20 (D19): geometria dell'altezza pagina.
 *
 * La maniglia in fondo alla pagina può allungare la pagina liberamente fino
 * al massimo previsto dai limiti esistenti, ma non può accorciarla sopra
 * l'ultimo pixel dell'elemento visibile più in basso: si riduce solo lo
 * spazio vuoto. Tutte le misure sono in coordinate pagina (px logici), quindi
 * indipendenti dallo zoom.
 */

import { getVisibleElements } from '../utils/elementTree';
import { PAGE_HEIGHT_MAX, PAGE_HEIGHT_MIN } from '../utils/limits';
import type { CanvasElement } from '../store/types';

export interface PageHeightLimits {
  /** Altezza minima consentita: costante di pagina o bordo dell'ultimo elemento. */
  min: number;
  /** Altezza massima consentita: costante di pagina esistente. */
  max: number;
}

/** Passo dei tasti freccia sulla maniglia (px pagina). */
export const PAGE_HEIGHT_KEY_STEP = 10;
/** Passo con Shift premuto (px pagina). */
export const PAGE_HEIGHT_KEY_STEP_LARGE = 50;

/**
 * Bordo inferiore di un elemento in coordinate pagina: `y + height * |scaleY|`.
 * Gli elementi nascosti sono esclusi dal chiamante (vedi `getContentBottom`).
 */
export function getElementBottom(element: CanvasElement): number {
  const scaleY = Number.isFinite(element.scaleY) ? Math.abs(element.scaleY) : 1;
  const height = Number.isFinite(element.height)
    ? Math.max(0, element.height)
    : 0;
  const y = Number.isFinite(element.y) ? element.y : 0;
  return y + height * scaleY;
}

/**
 * Bordo inferiore del contenuto visibile più in basso. Gli elementi nascosti
 * (o dentro un contenitore nascosto) non contano: la pagina può essere
 * accorciata fino a coprire solo ciò che si vede.
 */
export function getContentBottom(elements: CanvasElement[]): number {
  return getVisibleElements(elements).reduce(
    (bottom, element) => Math.max(bottom, getElementBottom(element)),
    0,
  );
}

/**
 * Limiti della maniglia. Il minimo è il bordo dell'ultimo elemento arrotondato
 * per eccesso (mai sotto il suo ultimo pixel), senza scendere sotto l'altezza
 * minima di pagina né superare il massimo.
 */
export function getPageHeightLimits(
  elements: CanvasElement[],
): PageHeightLimits {
  const contentBottom = Math.ceil(getContentBottom(elements));
  const min = Math.min(
    PAGE_HEIGHT_MAX,
    Math.max(PAGE_HEIGHT_MIN, contentBottom),
  );
  return { min, max: PAGE_HEIGHT_MAX };
}

/**
 * Riallinea un'altezza obiettivo ai limiti e ai px interi.
 *
 * Se l'altezza corrente è già sotto il minimo (progetto caricato con contenuto
 * oltre la pagina), il limite inferiore diventa l'altezza corrente: accorciare
 * non allunga mai la pagina, mentre allungarla resta possibile.
 */
export function clampPageHeightTarget(input: {
  target: number;
  current: number;
  elements: CanvasElement[];
}): number {
  const limits = getPageHeightLimits(input.elements);
  const lowerBound = Math.min(limits.min, input.current);
  const rounded = Number.isFinite(input.target)
    ? Math.round(input.target)
    : Math.round(input.current);
  return Math.min(limits.max, Math.max(lowerBound, rounded));
}

/**
 * Altezza dopo un trascinamento: il delta sullo schermo viene riportato in
 * px pagina dividendo per lo zoom corrente.
 */
export function getPageHeightFromPointer(input: {
  startHeight: number;
  deltaClientY: number;
  zoom: number;
  elements: CanvasElement[];
}): number {
  const zoom = Number.isFinite(input.zoom) && input.zoom > 0 ? input.zoom : 1;
  return clampPageHeightTarget({
    target: input.startHeight + input.deltaClientY / zoom,
    current: input.startHeight,
    elements: input.elements,
  });
}

/** Altezza dopo un passo da tastiera (`delta` in px pagina, positivo = più alta). */
export function getPageHeightAfterKey(input: {
  current: number;
  delta: number;
  elements: CanvasElement[];
}): number {
  return clampPageHeightTarget({
    target: input.current + input.delta,
    current: input.current,
    elements: input.elements,
  });
}
