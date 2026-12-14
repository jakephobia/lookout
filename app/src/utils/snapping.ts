/* LOOKOUT — Snapping griglia Outlook a 12 colonne (W5).
 *
 * Contratto congelato (REFACTOR-MASTER Sezione 4):
 * - 12 colonne proporzionali alla larghezza pagina (50 px su 600 px).
 * - Snap del bordo sinistro o destro al confine di colonna più vicino,
 *   entro la soglia (default 6 px); nessuno snap verticale.
 * - Il risultato è sempre clampato in [0, pageWidth - width].
 */

export const OUTLOOK_COLUMNS = 12;

const DEFAULT_SNAP_THRESHOLD = 6;

export interface SnapElementXInput {
  x: number;
  width: number;
  pageWidth: number;
  threshold?: number;
}

export interface SnapElementXResult {
  x: number;
  guideX: number | null;
  snapped: boolean;
}

export function getColumnWidth(pageWidth: number): number {
  if (!Number.isFinite(pageWidth) || pageWidth <= 0) {
    return 0;
  }
  return pageWidth / OUTLOOK_COLUMNS;
}

export function getColumnLines(pageWidth: number): number[] {
  const columnWidth = getColumnWidth(pageWidth);
  if (columnWidth <= 0) {
    return [];
  }
  // 13 confini: 0, una larghezza di colonna, ..., pageWidth.
  return Array.from(
    { length: OUTLOOK_COLUMNS + 1 },
    (_, index) => index * columnWidth,
  );
}

interface SnapCandidate {
  x: number;
  guideX: number;
  distance: number;
}

function resolveThreshold(threshold?: number): number {
  return typeof threshold === 'number' &&
    Number.isFinite(threshold) &&
    threshold >= 0
    ? threshold
    : DEFAULT_SNAP_THRESHOLD;
}

/**
 * Tiene il candidato migliore: entro soglia, dentro il clamp e con
 * distanza minore del migliore corrente (a parità vince il primo, cioè
 * il bordo sinistro sul confine più a sinistra).
 */
function considerCandidate(
  best: SnapCandidate | null,
  candidateX: number,
  guideX: number,
  distance: number,
  threshold: number,
  maxX: number,
): SnapCandidate | null {
  if (distance > threshold || candidateX < 0 || candidateX > maxX) {
    return best;
  }
  if (best !== null && distance >= best.distance) {
    return best;
  }
  return { x: candidateX, guideX, distance };
}

function findBestSnap(
  lines: number[],
  safeX: number,
  safeWidth: number,
  maxX: number,
  threshold: number,
): SnapCandidate | null {
  let best: SnapCandidate | null = null;
  for (const line of lines) {
    // Bordo sinistro sul confine.
    best = considerCandidate(
      best,
      line,
      line,
      Math.abs(line - safeX),
      threshold,
      maxX,
    );
    // Bordo destro sul confine.
    best = considerCandidate(
      best,
      line - safeWidth,
      line,
      Math.abs(line - (safeX + safeWidth)),
      threshold,
      maxX,
    );
  }
  return best;
}

export function snapElementX(input: SnapElementXInput): SnapElementXResult {
  const { x, width, pageWidth } = input;
  const threshold = resolveThreshold(input.threshold);

  if (!Number.isFinite(pageWidth) || pageWidth <= 0) {
    return { x: 0, guideX: null, snapped: false };
  }

  const safeWidth = Number.isFinite(width) ? Math.max(0, width) : 0;
  const maxX = Math.max(0, pageWidth - safeWidth);
  const safeX = Number.isFinite(x) ? x : 0;

  const best =
    safeWidth < pageWidth
      ? findBestSnap(
          getColumnLines(pageWidth),
          safeX,
          safeWidth,
          maxX,
          threshold,
        )
      : null;

  if (best !== null) {
    return { x: best.x, guideX: best.guideX, snapped: true };
  }

  return {
    x: Math.min(maxX, Math.max(0, safeX)),
    guideX: null,
    snapped: false,
  };
}
