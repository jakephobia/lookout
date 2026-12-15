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
  return Array.from({ length: count }, (_, index) => index * OUTLOOK_ROW_STEP);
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

const MIN_BOX_SIZE = 1;

export interface SnapResizeFixedEdges {
  left?: boolean;
  right?: boolean;
  top?: boolean;
  bottom?: boolean;
}

export interface SnapResizeBoxInput {
  x: number;
  y: number;
  width: number;
  height: number;
  pageWidth: number;
  pageHeight: number;
  threshold?: number;
  /** Mantiene il rapporto larghezza/altezza del box in input. */
  preserveAspectRatio?: boolean;
  /** Bordi ancorati durante il resize: non vengono agganciati. */
  fixedEdges?: SnapResizeFixedEdges;
}

export interface SnapResizeBoxResult {
  x: number;
  y: number;
  width: number;
  height: number;
  guideX: number | null;
  guideY: number | null;
  snapped: boolean;
}

interface SnapAxisInput {
  start: number;
  size: number;
  limit: number;
  lines: number[];
  threshold: number;
  fixStart: boolean;
  fixEnd: boolean;
}

interface SnapAxisResult {
  start: number;
  size: number;
  guide: number | null;
  snapped: boolean;
}

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function nearestLineWithin(
  lines: readonly number[],
  value: number,
  threshold: number,
): number | null {
  let best: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    const distance = Math.abs(line - value);
    if (distance <= threshold && distance < bestDistance) {
      best = line;
      bestDistance = distance;
    }
  }
  return best;
}

function resolveAxisLimit(limit: number): number {
  if (!Number.isFinite(limit) || limit <= 0) {
    return 0;
  }
  return Math.max(MIN_BOX_SIZE, Math.floor(limit));
}

function clampAxisToPage(
  start: number,
  end: number,
  fixStart: boolean,
  fixEnd: boolean,
  limit: number,
): { start: number; end: number } {
  if (fixStart && fixEnd) {
    const size = Math.min(
      Math.max(
        MIN_BOX_SIZE,
        Number.isFinite(end - start) ? end - start : MIN_BOX_SIZE,
      ),
      limit,
    );
    const clampedStart = clampValue(start, 0, Math.max(0, limit - size));
    return { start: clampedStart, end: clampedStart + size };
  }
  if (fixStart) {
    const clampedStart = clampValue(
      start,
      0,
      Math.max(0, limit - MIN_BOX_SIZE),
    );
    const minEnd = Math.min(limit, clampedStart + MIN_BOX_SIZE);
    return { start: clampedStart, end: clampValue(end, minEnd, limit) };
  }
  if (fixEnd) {
    const clampedEnd = clampValue(end, MIN_BOX_SIZE, limit);
    return {
      start: clampValue(start, 0, clampedEnd - MIN_BOX_SIZE),
      end: clampedEnd,
    };
  }
  const size = Math.min(
    Math.max(
      MIN_BOX_SIZE,
      Number.isFinite(end - start) ? end - start : MIN_BOX_SIZE,
    ),
    limit,
  );
  const clampedStart = clampValue(start, 0, Math.max(0, limit - size));
  return { start: clampedStart, end: clampedStart + size };
}

// eslint-disable-next-line complexity
function snapAxis(input: SnapAxisInput): SnapAxisResult {
  const { limit, lines, threshold, fixStart, fixEnd } = input;
  const rawStart = Number.isFinite(input.start) ? input.start : 0;
  const rawSize = Number.isFinite(input.size)
    ? Math.max(MIN_BOX_SIZE, input.size)
    : MIN_BOX_SIZE;
  const rawEnd = rawStart + rawSize;
  if (limit <= 0) {
    return {
      start: 0,
      size: Math.max(MIN_BOX_SIZE, Math.round(rawSize)),
      guide: null,
      snapped: false,
    };
  }

  let newStart = rawStart;
  let newEnd = rawEnd;
  let guide: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  let snapped = false;

  if (!fixStart) {
    const line = nearestLineWithin(lines, rawStart, threshold);
    if (line !== null) {
      newStart = line;
      snapped = true;
      const distance = Math.abs(line - rawStart);
      if (distance < bestDistance) {
        bestDistance = distance;
        guide = line;
      }
    }
  }
  if (!fixEnd) {
    const line = nearestLineWithin(lines, rawEnd, threshold);
    if (line !== null) {
      newEnd = line;
      snapped = true;
      const distance = Math.abs(line - rawEnd);
      if (distance < bestDistance) {
        bestDistance = distance;
        guide = line;
      }
    }
  }

  const clamped = clampAxisToPage(newStart, newEnd, fixStart, fixEnd, limit);
  let outStart = Math.round(clamped.start);
  let outEnd = Math.round(clamped.end);
  if (outEnd - outStart < MIN_BOX_SIZE) {
    if (outStart >= limit) {
      outStart = Math.max(0, limit - MIN_BOX_SIZE);
      outEnd = limit;
    } else {
      outEnd = Math.min(limit, outStart + MIN_BOX_SIZE);
    }
  }
  return { start: outStart, size: outEnd - outStart, guide, snapped };
}

function ratioAxisChoice(
  xSnapped: boolean,
  ySnapped: boolean,
  width: number,
  height: number,
  ratio: number,
): boolean {
  if (xSnapped && !ySnapped) {
    return true;
  }
  if (ySnapped && !xSnapped) {
    return false;
  }
  const heightFromWidth = width / ratio;
  const widthFromHeight = height * ratio;
  return (
    Math.abs(heightFromWidth - height) <= Math.abs(widthFromHeight - width)
  );
}

interface RatioAnchorInput {
  x: number;
  y: number;
  width: number;
  height: number;
  rawX: number;
  rawY: number;
  rawWidth: number;
  rawHeight: number;
  limitX: number;
  limitY: number;
  fixed: SnapResizeFixedEdges;
  useWidth: boolean;
  ratio: number;
}

// eslint-disable-next-line complexity
function fitRatioBoxToPage(input: RatioAnchorInput): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const {
    fixed,
    limitX,
    limitY,
    rawX,
    rawY,
    rawWidth,
    rawHeight,
    ratio,
    useWidth,
  } = input;
  let { x, y, width, height } = input;
  if (useWidth) {
    height = width / ratio;
  } else {
    width = height * ratio;
  }
  const rightAnchor = clampValue(rawX + rawWidth, 0, limitX);
  const bottomAnchor = clampValue(rawY + rawHeight, 0, limitY);
  if (fixed.right) {
    x = rightAnchor - width;
  }
  if (fixed.bottom) {
    y = bottomAnchor - height;
  }
  const clampedLeft = clampValue(rawX, 0, limitX);
  const clampedTop = clampValue(rawY, 0, limitY);
  const maxWidth = fixed.right
    ? Math.max(MIN_BOX_SIZE, rightAnchor)
    : fixed.left
      ? Math.max(MIN_BOX_SIZE, limitX - clampedLeft)
      : limitX;
  const maxHeight = fixed.bottom
    ? Math.max(MIN_BOX_SIZE, bottomAnchor)
    : fixed.top
      ? Math.max(MIN_BOX_SIZE, limitY - clampedTop)
      : limitY;
  const fitScale = Math.min(
    1,
    maxWidth / Math.max(MIN_BOX_SIZE, width),
    maxHeight / Math.max(MIN_BOX_SIZE, height),
  );
  if (fitScale < 1) {
    width *= fitScale;
    height *= fitScale;
  }
  if (fixed.right) {
    x = rightAnchor - width;
  } else if (fixed.left) {
    x = clampedLeft;
  } else {
    x = clampValue(x, 0, Math.max(0, limitX - width));
  }
  if (fixed.bottom) {
    y = bottomAnchor - height;
  } else if (fixed.top) {
    y = clampedTop;
  } else {
    y = clampValue(y, 0, Math.max(0, limitY - height));
  }
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(MIN_BOX_SIZE, Math.round(width)),
    height: Math.max(MIN_BOX_SIZE, Math.round(height)),
  };
}

// eslint-disable-next-line complexity
export function snapResizeBox(input: SnapResizeBoxInput): SnapResizeBoxResult {
  const threshold = resolveThreshold(input.threshold);
  const rawX = Number.isFinite(input.x) ? input.x : 0;
  const rawY = Number.isFinite(input.y) ? input.y : 0;
  const rawWidth = Number.isFinite(input.width)
    ? Math.max(MIN_BOX_SIZE, input.width)
    : MIN_BOX_SIZE;
  const rawHeight = Number.isFinite(input.height)
    ? Math.max(MIN_BOX_SIZE, input.height)
    : MIN_BOX_SIZE;
  const limitX = resolveAxisLimit(input.pageWidth);
  const limitY = resolveAxisLimit(input.pageHeight);
  if (limitX <= 0 || limitY <= 0) {
    return {
      x: 0,
      y: 0,
      width: Math.max(MIN_BOX_SIZE, Math.round(rawWidth)),
      height: Math.max(MIN_BOX_SIZE, Math.round(rawHeight)),
      guideX: null,
      guideY: null,
      snapped: false,
    };
  }

  const fixed = input.fixedEdges ?? {};
  const xAxis = snapAxis({
    start: rawX,
    size: rawWidth,
    limit: limitX,
    lines: getColumnLines(limitX),
    threshold,
    fixStart: fixed.left === true,
    fixEnd: fixed.right === true,
  });
  const yAxis = snapAxis({
    start: rawY,
    size: rawHeight,
    limit: limitY,
    lines: getRowLines(limitY),
    threshold,
    fixStart: fixed.top === true,
    fixEnd: fixed.bottom === true,
  });

  let { start: x, size: width, guide: guideX } = xAxis;
  let { start: y, size: height, guide: guideY } = yAxis;

  const ratio = rawWidth / rawHeight;
  const bothLockedX = fixed.left === true && fixed.right === true;
  const bothLockedY = fixed.top === true && fixed.bottom === true;
  const keepRatio =
    input.preserveAspectRatio === true &&
    Number.isFinite(ratio) &&
    ratio > 0 &&
    !bothLockedX &&
    !bothLockedY;

  if (keepRatio) {
    const useWidth = ratioAxisChoice(
      xAxis.snapped,
      yAxis.snapped,
      width,
      height,
      ratio,
    );
    if (useWidth) {
      guideY = null;
    } else {
      guideX = null;
    }
    const fitted = fitRatioBoxToPage({
      x,
      y,
      width,
      height,
      rawX,
      rawY,
      rawWidth,
      rawHeight,
      limitX,
      limitY,
      fixed,
      useWidth,
      ratio,
    });
    x = fitted.x;
    y = fitted.y;
    width = fitted.width;
    height = fitted.height;
    if (fixed.right) {
      const maxX = Math.max(0, limitX - width);
      x = clampValue(Math.round(rawX + rawWidth) - width, 0, maxX);
    }
    if (fixed.bottom) {
      const maxY = Math.max(0, limitY - height);
      y = clampValue(Math.round(rawY + rawHeight) - height, 0, maxY);
    }
  }

  const snapped = guideX !== null || guideY !== null;
  return { x, y, width, height, guideX, guideY, snapped };
}
