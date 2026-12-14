import type { LayoutNode } from './types';

/** Tolleranza verticale (px) per considerare due elementi sulla stessa riga. */
export const ROW_THRESHOLD = 20;

/** Tolleranza orizzontale (px): un bordo condiviso non è una sovrapposizione. */
const HORIZONTAL_OVERLAP_TOLERANCE = 1;

/**
 * Due elementi si sovrappongono orizzontalmente se l'intersezione dei loro
 * intervalli [x, x + width] è più ampia della tolleranza: in tal caso non
 * possono stare nella stessa riga (vanno impilati, es. divider + testo legale).
 */
function overlapsHorizontally(a: LayoutNode, b: LayoutNode): boolean {
  const overlap =
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  return overlap > HORIZONTAL_OVERLAP_TOLERANCE;
}

/**
 * Raggruppa i figli di un container in righe basate sulla coordinata Y.
 * Regola unica condivisa da EmailLayoutTreeBuilder e HtmlBuilder.
 *
 * Elementi sulla stessa riga devono avere Y simile (|Δy| <= ROW_THRESHOLD) E
 * intervalli orizzontali non sovrapposti: due blocchi con la stessa X ma Y
 * distanza entro soglia (es. divider e testo legale del footer) restano su
 * righe distinte. Le righe risultanti sono ordinate per X.
 */
export function groupChildrenByRow(children: LayoutNode[]): LayoutNode[][] {
  const rows: LayoutNode[][] = [];
  const sorted = [...children].sort((a, b) => a.y - b.y || a.x - b.x);

  // Con l'ordinamento per Y solo l'ultima riga può accogliere il figlio
  // corrente: il confronto con tutte le righe precedenti sarebbe O(n²).
  let lastRowSum = 0;
  for (const child of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow) {
      const averageY = lastRowSum / lastRow.length;
      const sameVerticalBand = Math.abs(child.y - averageY) <= ROW_THRESHOLD;
      const noHorizontalOverlap = !lastRow.some(existing =>
        overlapsHorizontally(existing, child),
      );
      if (sameVerticalBand && noHorizontalOverlap) {
        lastRow.push(child);
        lastRowSum += child.y;
        continue;
      }
    }
    rows.push([child]);
    lastRowSum = child.y;
  }

  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
  }

  return rows;
}
