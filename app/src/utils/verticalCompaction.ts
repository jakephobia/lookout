/* LOOKOUT — Vertical compaction (Fase 3 / W15).
 *
 * Util puro per analizzare e compattare gli spazi verticali anomali tra
 * blocchi di elementi radice nella pagina.
 *
 * - analyzeVerticalGaps: raggruppa gli elementi radice visibili in righe
 *   (bande verticali) in base a y e height*scaleY; segnala i gap >
 *   soglia tra la fine di un blocco e l'inizio del successivo.
 * - compactVerticalGaps: riduce i gap > soglia a un gap target,
 *   spostando verso l'alto gli elementi sotto il gap (e i discendenti),
 *   senza toccare gli elementi sopra. Salta i gap bloccati da elementi
 *   locked. Preserva zIndex, id e stili.
 *
 * Nessuna modifica ai contratti API. Puro, nessun side effect.
 */

import type { CanvasElement, PageSettings } from '../store/types';
import { collectDescendantIds } from './elementTree';

const DEFAULT_THRESHOLD_PX = 64;
const DEFAULT_TARGET_GAP_PX = 16;

export interface VerticalGapOptions {
  /** Soglia oltre cui uno spazio verticale viene segnalato (px). Default 64. */
  readonly thresholdPx?: number;
  /** Gap target dopo la compattazione (px). Default 16. */
  readonly targetGapPx?: number;
}

export interface VerticalGap {
  /** Y di fine del blocco precedente (inizio del gap). */
  readonly startY: number;
  /** Y di inizio del blocco successivo (fine del gap). */
  readonly endY: number;
  /** Dimensione del gap in px. */
  readonly gapPx: number;
  /** ID degli elementi nel blocco prima del gap. */
  readonly beforeElementIds: readonly string[];
  /** ID degli elementi nel blocco dopo il gap. */
  readonly afterElementIds: readonly string[];
}

export interface CompactResult {
  readonly elements: CanvasElement[];
  /** Numero di gap effettivamente compattati. */
  readonly gapsFixed: number;
  /** Totale px di spostamento verso l'alto applicato. */
  readonly shiftedPx: number;
}

/** Elemento radice: senza parentId e visibile. */
function isRootElement(element: CanvasElement): boolean {
  return !element.parentId && element.visible !== false;
}

/** Bounding box verticale di un elemento (asse Y, scala applicata). */
function elementVerticalSpan(element: CanvasElement): {
  top: number;
  bottom: number;
} {
  const scaleY =
    Number.isFinite(element.scaleY) && element.scaleY > 0 ? element.scaleY : 1;
  const top = element.y;
  const bottom = element.y + element.height * scaleY;
  return { top, bottom };
}

/**
 * Raggruppa gli elementi radice in righe (bande verticali).
 * Elementi affiancati con y sovrapposte appartengono alla stessa riga.
 * Restituisce le righe ordinate per top, ciascuna con bottom massimo.
 */
function groupIntoRows(elements: CanvasElement[]): Array<{
  readonly top: number;
  readonly bottom: number;
  readonly elementIds: string[];
}> {
  const roots = elements.filter(isRootElement);
  if (roots.length === 0) {
    return [];
  }

  // Ordina per top (y), poi per bottom per stabilità.
  const sorted = [...roots].sort((a, b) => {
    const spanA = elementVerticalSpan(a);
    const spanB = elementVerticalSpan(b);
    if (spanA.top !== spanB.top) {
      return spanA.top - spanB.top;
    }
    return spanA.bottom - spanB.bottom;
  });

  const rows: Array<{
    top: number;
    bottom: number;
    elementIds: string[];
  }> = [];

  for (const element of sorted) {
    const span = elementVerticalSpan(element);
    const lastRow = rows[rows.length - 1];

    // Se l'elemento sovrappone (anche parzialmente) l'ultima riga, stessa riga.
    // Condizione: element.top <= lastRow.bottom (sovrapposizione verticale).
    if (lastRow && span.top <= lastRow.bottom) {
      lastRow.elementIds.push(element.id);
      if (span.bottom > lastRow.bottom) {
        lastRow.bottom = span.bottom;
      }
    } else {
      rows.push({
        top: span.top,
        bottom: span.bottom,
        elementIds: [element.id],
      });
    }
  }

  return rows;
}

/**
 * Analizza i gap verticali tra blocchi di elementi radice.
 * Restituisce i gap > soglia tra fine di un blocco e inizio del successivo.
 * Non segnala falsi positivi per elementi sovrapposti o affiancati
 * (stessa riga); ignora i figli (seguono il genitore).
 */
export function analyzeVerticalGaps(
  elements: readonly CanvasElement[],
  _page: PageSettings,
  options: VerticalGapOptions = {},
): VerticalGap[] {
  const threshold = options.thresholdPx ?? DEFAULT_THRESHOLD_PX;
  const rows = groupIntoRows(Array.from(elements));
  const gaps: VerticalGap[] = [];

  for (let i = 0; i < rows.length - 1; i += 1) {
    const current = rows[i]!;
    const next = rows[i + 1]!;
    const gapPx = next.top - current.bottom;

    if (gapPx > threshold) {
      gaps.push({
        startY: current.bottom,
        endY: next.top,
        gapPx,
        beforeElementIds: current.elementIds,
        afterElementIds: next.elementIds,
      });
    }
  }

  return gaps;
}

/**
 * Riduci i gap > soglia a un gap target.
 * Sposta verso l'alto tutti gli elementi radice sotto ogni gap (e i loro
 * discendenti, mantenendo offset relativi) senza toccare gli elementi sopra.
 * Se un elemento radice coinvolto è locked, salta quel gap.
 *
 * Restituisce { elements, gapsFixed, shiftedPx }. Nessuna modifica se nessun
 * gap.
 */
/**
 * Restituisce true se qualche elemento radice visibile sotto `gapEndY` è
 * locked: in tal caso il gap non viene compattato.
 */
function hasLockedElementBelow(
  allElements: readonly CanvasElement[],
  gapEndY: number,
): boolean {
  return allElements.some(
    element =>
      !element.parentId &&
      element.visible !== false &&
      element.y >= gapEndY &&
      element.locked,
  );
}

/**
 * Accumula lo spostamento per l'elemento radice e i suoi discendenti.
 */
function accumulateShift(
  shiftByElementId: Map<string, number>,
  allElements: CanvasElement[],
  rootId: string,
  shift: number,
): void {
  const current = shiftByElementId.get(rootId) ?? 0;
  shiftByElementId.set(rootId, current + shift);
  const descendants = collectDescendantIds(allElements, rootId);
  for (const descendantId of descendants) {
    const descendantCurrent = shiftByElementId.get(descendantId) ?? 0;
    shiftByElementId.set(descendantId, descendantCurrent + shift);
  }
}

/**
 * Calcola lo spostamento cumulativo per ogni elemento in base ai gap non
 * bloccati da elementi locked. Restituisce la mappa id → shift e il numero
 * di gap effettivamente compattati.
 */
function computeShifts(
  allElements: CanvasElement[],
  gaps: readonly VerticalGap[],
  targetGap: number,
): { shifts: Map<string, number>; gapsFixed: number } {
  const shifts = new Map<string, number>();
  let gapsFixed = 0;

  for (const gap of gaps) {
    if (hasLockedElementBelow(allElements, gap.endY)) {
      continue;
    }
    const shift = gap.gapPx - targetGap;
    if (shift <= 0) {
      continue;
    }
    gapsFixed += 1;

    for (const element of allElements) {
      if (
        !element.parentId &&
        element.visible !== false &&
        element.y >= gap.endY
      ) {
        accumulateShift(shifts, allElements, element.id, shift);
      }
    }
  }

  return { shifts, gapsFixed };
}

export function compactVerticalGaps(
  elements: readonly CanvasElement[],
  _page: PageSettings,
  options: VerticalGapOptions = {},
): CompactResult {
  const threshold = options.thresholdPx ?? DEFAULT_THRESHOLD_PX;
  const targetGap = options.targetGapPx ?? DEFAULT_TARGET_GAP_PX;
  const gaps = analyzeVerticalGaps(elements, _page, { thresholdPx: threshold });

  if (gaps.length === 0) {
    return { elements: Array.from(elements), gapsFixed: 0, shiftedPx: 0 };
  }

  const allElements = Array.from(elements);
  const { shifts, gapsFixed } = computeShifts(allElements, gaps, targetGap);

  let shiftedPx = 0;
  const nextElements = allElements.map(element => {
    const shift = shifts.get(element.id) ?? 0;
    if (shift === 0) {
      return element;
    }
    shiftedPx += shift;
    return { ...element, y: element.y - shift };
  });

  return { elements: nextElements, gapsFixed, shiftedPx };
}
