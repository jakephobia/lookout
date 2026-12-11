import type { LayoutNode } from './types';

/** Tolleranza verticale (px) per considerare due elementi sulla stessa riga. */
export const ROW_THRESHOLD = 20;

/**
 * Raggruppa i figli di un container in righe basate sulla coordinata Y.
 * Regola unica condivisa da EmailLayoutTreeBuilder e HtmlBuilder.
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
      if (Math.abs(child.y - averageY) <= ROW_THRESHOLD) {
        lastRow.push(child);
        lastRowSum += child.y;
        continue;
      }
    }
    rows.push([child]);
    lastRowSum = child.y;
  }

  return rows;
}
