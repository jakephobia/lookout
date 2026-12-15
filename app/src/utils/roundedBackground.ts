/**
 * Genera PNG "arrotondati" per sfondi di card e pulsanti: Outlook.com/New
 * Outlook rimuove `border-radius` sui box, ma renderizza le immagini.
 * Il PNG viene creato al volo dai valori reali dell'elemento ed è usato come
 * sfondo/immagine nell'export, mantenendo il testo HTML (per card/box) o
 * disegnandolo dentro il PNG (per i pulsanti).
 */
import type { CanvasElement } from '../store/types';
import { getScaledSize } from './elementCss';

const BOX_SHAPE_TYPES = new Set([
  'rect',
  'square',
  'label',
  'spacer',
]);

export interface RoundedBackgroundRequest {
  width: number;
  height: number;
  radius: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  borderStyle?: string;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string | number;
  color?: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function averageScale(element: CanvasElement): number {
  const sx =
    Number.isFinite(element.scaleX) && element.scaleX !== 0
      ? Math.abs(element.scaleX)
      : 1;
  const sy =
    Number.isFinite(element.scaleY) && element.scaleY !== 0
      ? Math.abs(element.scaleY)
      : 1;
  return (sx + sy) / 2;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = clamp(radius, 0, Math.min(width, height) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n|\r/g, '\n').split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && ctx.measureText(candidate).width > maxWidth) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) {
      lines.push(current);
    }
  }
  return lines;
}

export function createRoundedBackgroundDataUrl(
  request: RoundedBackgroundRequest,
): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const width = Math.max(1, Math.round(request.width));
  const height = Math.max(1, Math.round(request.height));
  const scale = 2;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.toDataURL !== 'function') {
      return null;
    }
    ctx.scale(scale, scale);
    const strokeWidth = Math.max(
      0,
      Number.isFinite(request.strokeWidth) ? (request.strokeWidth ?? 0) : 0,
    );
    const inset = strokeWidth > 0 ? strokeWidth / 2 : 0;
    const radius = Math.max(0, request.radius - inset * 0.5);
    const fill = request.fill;
    const hasFill =
      typeof fill === 'string' &&
      fill.trim() !== '' &&
      fill !== 'transparent' &&
      !fill.includes('gradient');
    const hasStroke =
      strokeWidth > 0 &&
      typeof request.stroke === 'string' &&
      request.stroke.trim() !== '' &&
      request.stroke !== 'transparent';

    roundRectPath(
      ctx,
      inset,
      inset,
      Math.max(0, width - inset * 2),
      Math.max(0, height - inset * 2),
      radius,
    );
    if (hasFill) {
      ctx.fillStyle = fill as string;
      ctx.fill();
    }
    if (hasStroke) {
      ctx.strokeStyle = request.stroke as string;
      ctx.lineWidth = strokeWidth;
      const style = (request.borderStyle || 'solid').toLowerCase();
      if (style === 'dashed') {
        ctx.setLineDash([strokeWidth * 3, strokeWidth * 2]);
      } else if (style === 'dotted') {
        ctx.setLineDash([strokeWidth, strokeWidth]);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const text = request.text?.trim();
    if (text) {
      const fontSize = request.fontSize ?? 16;
      const fontWeight = request.fontWeight ?? 'normal';
      const fontFamily = request.fontFamily ?? 'Arial, sans-serif';
      ctx.fillStyle = request.color || '#ffffff';
      ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const padding = Math.min(10, width * 0.08);
      const lines = wrapLines(ctx, text, Math.max(10, width - padding * 2));
      const lineHeight = fontSize * 1.15;
      const startY =
        height / 2 - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((line, index) => {
        ctx.fillText(line, width / 2, startY + index * lineHeight, width - padding * 2);
      });
    }
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function isBoxShape(element: CanvasElement): boolean {
  if (element.type !== 'SHAPE') {
    return false;
  }
  const shapeType = element.shapeType || '';
  return shapeType === '' || BOX_SHAPE_TYPES.has(shapeType);
}

/**
 * Costruisce la mappa elementId -> PNG data URL per gli elementi arrotondati:
 * - BUTTON con cornerRadius > 0 (testo disegnato dentro il PNG);
 * - sfondi CONTAINER/SHAPE box con cornerRadius > 0 (PNG senza testo).
 * In ambienti senza canvas (test/SSR) restituisce una mappa vuota: il compiler
 * usa il fallback CSS/VML esistente.
 */
export function buildRoundedBackgrounds(
  elements: readonly CanvasElement[],
): Record<string, string> {
  const result: Record<string, string> = {};
  if (typeof document === 'undefined') {
    return result;
  }
  const withChildren = new Set<string>();
  for (const element of elements) {
    if (element.parentId) {
      withChildren.add(element.parentId);
    }
  }
  for (const element of elements) {
    if (!element.visible || (element.cornerRadius ?? 0) <= 0) {
      continue;
    }
    const scale = averageScale(element);
    const size = getScaledSize(element);
    const width = Math.round(size.width);
    const height = Math.round(size.height);
    if (width < 1 || height < 1) {
      continue;
    }
    const radius = (element.cornerRadius ?? 0) * scale;
    const strokeWidth = (element.strokeWidth ?? 0) * scale;
    if (element.type === 'BUTTON') {
      const url = createRoundedBackgroundDataUrl({
        width,
        height,
        radius,
        fill: element.fill,
        stroke: element.stroke,
        strokeWidth,
        borderStyle: element.borderStyle,
        text: element.label || element.text || element.content || '',
        fontFamily: element.fontFamily,
        fontSize: element.fontSize,
        fontWeight: element.fontWeight,
        color: element.color,
      });
      if (url) {
        result[element.id] = url;
      }
      continue;
    }
    if (
      element.type === 'CONTAINER' ||
      isBoxShape(element)
    ) {
      if (element.type === 'CONTAINER' && withChildren.has(element.id)) {
        continue;
      }
      const url = createRoundedBackgroundDataUrl({
        width,
        height,
        radius,
        fill: element.fill,
        stroke: element.stroke,
        strokeWidth,
        borderStyle: element.borderStyle,
      });
      if (url) {
        result[element.id] = url;
      }
    }
  }
  return result;
}
