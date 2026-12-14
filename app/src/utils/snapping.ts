/* LOOKOUT — Snapping griglia Outlook (W5 colonne, W20 righe).
 *
 * Contratto congelato (REFACTOR-MASTER Sezione 4):
 * - 12 colonne proporzionali alla larghezza pagina (50 px su 600 px).
 * - Snap del bordo sinistro o destro al confine di colonna più vicino,
 *   entro la soglia (default 6 px). Lo snap X è indipendente da quello Y.
 * - Il risultato è sempre clampato in [0, pageWidth - width].
 *
 * W20 — Righe orizzontali Outlook-safe:
 * - passo FISSO di 20 px interi (nessuna frazione/subpixel): i client email
 *   arrotondano le misure a pixel interi, quindi un passo intero evita derive
 *   di 1 px e rende la resa stabile in Outlook/Word renderer;
 * - le righe stanno solo sui multipli interi del passo (0, 20, 40, ...):
 *   un bordo pagina non allineato non diventa una riga fuori griglia.
 */

export const OUTLOOK_COLUMNS = 12;
export const OUTLOOK_ROW_STEP = 20;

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

export interface SnapElementYInput {
  y: number;
  height: number;
  pageHeight: number;
  threshold?: number;
}

export interface SnapElementYResult {
  y: number;
  guideY: number | null;
  snapped: boolean;
}

/**
 * Righe di griglia a passo orizzontale fisso (OUTLOOK_ROW_STEP): 0, 20, 40...
 * fino all'ultimo multiplo intero <= pageHeight. Nessuna riga fuori passo,
 * nemmeno sul bordo pagina, per restare coerenti con la resa a pixel interi.
 */
export function getRowLines(pageHeight: number): number[] {
  if (!Number.isFinite(pageHeight) || pageHeight <= 0) {
    return [];
  }
  const safeHeight = Math.floor(pageHeight);
  const count = Math.floor(safeHeight / OUTLOOK_ROW_STEP) + 1;
  return Array.from(
    { length: count },
    (_, index) => index * OUTLOOK_ROW_STEP,
  );
}

interface SnapRowCandidate {
  y: number;
  guideY: number;
  distance: number;
}

/**
 * Tiene il candidato migliore: entro soglia, dentro il clamp e con distanza
 * minore del migliore corrente (a parità vince il primo, cioè il bordo
 * superiore sulla riga più in alto).
 */
function considerRowCandidate(
  best: SnapRowCandidate | null,
  candidateY: number,
  guideY: number,
  distance: number,
  threshold: number,
  maxY: number,
): SnapRowCandidate | null {
  if (distance > threshold || candidateY < 0 || candidateY > maxY) {
    return best;
  }
  if (best !== null && distance >= best.distance) {
    return best;
  }
  return { y: candidateY, guideY, distance };
}

export function snapElementY(input: SnapElementYInput): SnapElementYResult {
  const { y, height, pageHeight } = input;
  const threshold = resolveThreshold(input.threshold);

  if (!Number.isFinite(pageHeight) || pageHeight <= 0) {
    return { y: 0, guideY: null, snapped: false };
  }

  const safeHeight = Number.isFinite(height) ? Math.max(0, height) : 0;
  const maxY = Math.max(0, pageHeight - safeHeight);
  const safeY = Number.isFinite(y) ? y : 0;

  let best: SnapRowCandidate | null = null;
  // Elemento alto quanto (o più) la pagina: nessun aggancio, resta a y=0
  // (stessa regola dello snap X per un elemento largo quanto la pagina).
  if (safeHeight < pageHeight) {
    for (const line of getRowLines(pageHeight)) {
      // Bordo superiore sulla riga.
      best = considerRowCandidate(
        best,
        line,
        line,
        Math.abs(line - safeY),
        threshold,
        maxY,
      );
      // Bordo inferiore sulla riga.
      best = considerRowCandidate(
        best,
        line - safeHeight,
        line,
        Math.abs(line - (safeY + safeHeight)),
        threshold,
        maxY,
      );
    }
  }

  const rawY = best !== null ? best.y : safeY;
  const clampedY = Math.min(maxY, Math.max(0, rawY));

  // Contratto Outlook: coordinate finali sempre intere.
  return {
    y: Math.round(clampedY),
    guideY: best !== null ? best.guideY : null,
    snapped: best !== null,
  };
}
