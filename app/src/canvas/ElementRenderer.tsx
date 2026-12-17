import { Group, Image, Line, Rect, Star, Text } from 'react-konva';
import {
  cloneElement,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from 'react';
import type { KonvaEventObject, Node as KonvaNode } from 'konva/lib/Node';
import type {
  CanvasElement,
  LanguageBarConfig,
  LanguageCode,
  TextRun,
} from '../store/types';
import {
  getAssetImageRevision,
  getAssetImageUrl,
  subscribeAssetImageUpdates,
} from '../utils/assetImageResolver';
import {
  hasRichTextFormatting,
  resolveTextRuns,
  wrapRichTextLayout,
  type RichTextWrapLine,
  type RichTextWrapStyle,
} from '../utils/richText';
import {
  computeLanguageBarLayout,
  getLanguageBarFlagSize,
  getLanguageDefinition,
  isLanguageBarElement,
  languageBarUsesContainerBackground,
  normalizeLanguageBarConfig,
  resolveLanguageBarActiveTextColor,
  type LanguageBarLayoutItem,
} from '../utils/languageBar';
import {
  languageBarStyleDefaults,
  type LanguageBarStyleDefaults,
} from '../utils/languageBarStyle';
import { renderShapeElement } from './shapeRenderer';

interface ElementRendererProps {
  element: CanvasElement;
  registerNode: (id: string, node: KonvaNode) => void;
  unregisterNode: (id: string) => void;
  onSelect: (id: string, multi: boolean) => void;
  onDoubleClick?: (id: string) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
  onDragStart?: (id: string) => void;
  /**
   * Drag live (snapping): riceve la top-left corrente e può restituire la
   * x corretta (agganciata/clampata) da applicare subito al nodo.
   */
  onDragMove?: (id: string, x: number, y: number) => number | null | undefined;
  /** Nasconde il testo Konva mentre l'editor inline è attivo sull'elemento. */
  editing?: boolean;
}

interface CommonProps {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  visible: boolean;
  draggable: boolean;
  listening: boolean;
  onDragStart: (e: KonvaEventObject<DragEvent>) => void;
  onDragMove: (e: KonvaEventObject<DragEvent>) => void;
  onDragEnd: (e: KonvaEventObject<DragEvent>) => void;
  onClick: (e: KonvaEventObject<MouseEvent>) => void;
  onDblClick: (e: KonvaEventObject<MouseEvent>) => void;
}

type SetNode = (node: KonvaNode | null) => void;

function textOf(element: CanvasElement): string {
  return element.text || element.content || '';
}

function scaleAbs(value: number): number {
  return Number.isFinite(value) && value !== 0 ? Math.abs(value) : 1;
}

let measureContext: CanvasRenderingContext2D | null = null;
let measureContextResolved = false;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (measureContextResolved) {
    return measureContext;
  }
  measureContextResolved = true;
  if (
    typeof document === 'undefined' ||
    (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
  ) {
    measureContext = null;
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    measureContext =
      typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  } catch {
    measureContext = null;
  }
  return measureContext;
}

function estimateTextWidth(
  text: string,
  style: RichTextWrapStyle,
  letterSpacing: number,
): number {
  const weight = style.fontWeight.trim().toLowerCase();
  const bold =
    weight === 'bold' ||
    (Number.isFinite(Number(weight)) && Number(weight) >= 600);
  const boldFactor = bold ? 1.06 : 1;
  const italicFactor = style.italic ? 1.02 : 1;
  return (
    text.length * style.fontSize * 0.56 * boldFactor * italicFactor +
    letterSpacing * text.length
  );
}

function measureTextWidth(
  text: string,
  style: RichTextWrapStyle,
  letterSpacing: number,
): number {
  const context = getMeasureContext();
  if (context) {
    const fontStyle = style.italic ? 'italic ' : '';
    context.font = `${fontStyle}${style.fontWeight || 'normal'} ${style.fontSize}px ${style.fontFamily}`;
    const measured = context.measureText(text).width;
    if (Number.isFinite(measured) && measured >= 0) {
      return measured + letterSpacing * text.length;
    }
  }
  return estimateTextWidth(text, style, letterSpacing);
}

function konvaFontStyle(style: RichTextWrapStyle): string {
  const weight = style.fontWeight.trim() === '' ? 'normal' : style.fontWeight;
  if (!style.italic) {
    return weight;
  }
  return weight === 'normal' ? 'italic' : `italic ${weight}`;
}

interface JustifiedPiece {
  text: string;
  style: RichTextWrapStyle;
  x: number;
  width: number;
}

interface LineToken {
  text: string;
  style: RichTextWrapStyle;
  width: number;
  whitespace: boolean;
}

/**
 * Distribuisce lo spazio extra di una riga giustificata tra gli spazi tra le
 * parole. Ogni parola resta un segmento con il proprio stile; gli spazi
 * vengono allargati in modo uniforme fino a riempire `boxWidth`.
 * Restituisce null quando la riga non è giustificabile o non ha spazi interni.
 */
// eslint-disable-next-line complexity
function justifyLinePieces(
  line: RichTextWrapLine,
  boxWidth: number,
  measure: (text: string, style: RichTextWrapStyle) => number,
): JustifiedPiece[] | null {
  if (!line.justifiable || line.segments.length === 0) {
    return null;
  }
  const tokens: LineToken[] = [];
  for (const segment of line.segments) {
    const parts = segment.text.match(/\s+|\S+/g) ?? [];
    for (const part of parts) {
      tokens.push({
        text: part,
        style: segment.style,
        width: measure(part, segment.style),
        whitespace: /^\s+$/.test(part),
      });
    }
  }
  let firstWord = -1;
  let lastWord = -1;
  for (let index = 0; index < tokens.length; index += 1) {
    if (!tokens[index]!.whitespace) {
      if (firstWord === -1) {
        firstWord = index;
      }
      lastWord = index;
    }
  }
  if (firstWord === -1 || lastWord <= firstWord) {
    return null;
  }
  let totalWidth = 0;
  let gapUnits = 0;
  tokens.forEach((token, index) => {
    totalWidth += token.width;
    if (index > firstWord && index < lastWord && token.whitespace) {
      gapUnits += token.text.length;
    }
  });
  if (gapUnits <= 0) {
    return null;
  }
  const extra = boxWidth - totalWidth;
  if (!Number.isFinite(extra) || extra <= 0) {
    return null;
  }
  const extraPerUnit = extra / gapUnits;
  const pieces: JustifiedPiece[] = [];
  let cursor = 0;
  tokens.forEach((token, index) => {
    if (token.whitespace) {
      const expandable = index > firstWord && index < lastWord;
      cursor +=
        token.width + (expandable ? extraPerUnit * token.text.length : 0);
      return;
    }
    pieces.push({
      text: token.text,
      style: token.style,
      x: cursor,
      width: token.width,
    });
    cursor += token.width;
  });
  return pieces;
}

function renderTextSegment(
  key: string,
  x: number,
  y: number,
  text: string,
  style: RichTextWrapStyle,
  letterSpacing: number,
  lineHeight: number,
): ReactElement {
  return (
    <Text
      key={key}
      x={x}
      y={y}
      text={text}
      fontFamily={style.fontFamily}
      fontSize={style.fontSize}
      fontStyle={konvaFontStyle(style)}
      {...(style.underline ? { textDecoration: 'underline' } : {})}
      fill={style.color}
      letterSpacing={letterSpacing}
      lineHeight={lineHeight}
      wrap="none"
    />
  );
}

interface RichTextElementProps {
  element: CanvasElement;
  runs: TextRun[];
  textCommon: CommonProps;
  boxWidth: number;
  editing: boolean;
  setNode: SetNode;
}

/**
 * Rendering TEXT con run misti: calcola il wrapping per parola/run e disegna
 * un Konva.Text per segmento (riga + stile) dentro un Group posizionato come
 * l'elemento. I testi senza `richText` continuano a usare il nodo Text unico.
 */
// eslint-disable-next-line complexity
function RichTextElement({
  element,
  runs,
  textCommon,
  boxWidth,
  editing,
  setNode,
}: RichTextElementProps) {
  const baseFontSize =
    typeof element.fontSize === 'number' &&
    Number.isFinite(element.fontSize) &&
    element.fontSize > 0
      ? element.fontSize
      : 16;
  const baseFontFamily =
    element.fontFamily && element.fontFamily.trim() !== ''
      ? element.fontFamily
      : 'Arial';
  const baseFontWeight =
    typeof element.fontWeight === 'undefined'
      ? 'normal'
      : String(element.fontWeight);
  const baseColor = element.color || '#1e293b';
  const lineHeight =
    typeof element.lineHeight === 'number' &&
    Number.isFinite(element.lineHeight) &&
    element.lineHeight > 0
      ? element.lineHeight
      : 1;
  const letterSpacing =
    typeof element.letterSpacing === 'number' &&
    Number.isFinite(element.letterSpacing)
      ? element.letterSpacing
      : 0;
  const align = element.textAlign ?? 'left';
  const measure = useCallback(
    (text: string, style: RichTextWrapStyle): number =>
      measureTextWidth(text, style, letterSpacing),
    [letterSpacing],
  );
  const lines = useMemo(
    () =>
      wrapRichTextLayout(
        runs,
        {
          fontWeight: baseFontWeight,
          italic: false,
          underline: false,
          color: baseColor,
          fontSize: baseFontSize,
          fontFamily: baseFontFamily,
        },
        boxWidth,
        measure,
      ),
    [
      runs,
      baseFontWeight,
      baseColor,
      baseFontSize,
      baseFontFamily,
      boxWidth,
      measure,
    ],
  );

  const children: ReactElement[] = [];
  if (!editing) {
    let lineTop = 0;
    lines.forEach((line, lineIndex) => {
      const lineBoxHeight = line.fontSize * lineHeight;
      if (align === 'justify') {
        const pieces = justifyLinePieces(line, boxWidth, measure);
        if (pieces) {
          pieces.forEach((piece, pieceIndex) => {
            children.push(
              renderTextSegment(
                `${lineIndex}-j-${pieceIndex}`,
                piece.x,
                lineTop,
                piece.text,
                piece.style,
                letterSpacing,
                lineHeight,
              ),
            );
          });
          lineTop += lineBoxHeight;
          return;
        }
      }
      const offset =
        align === 'center'
          ? (boxWidth - line.width) / 2
          : align === 'right'
            ? boxWidth - line.width
            : 0;
      let cursor = offset;
      line.segments.forEach((segment, segmentIndex) => {
        children.push(
          renderTextSegment(
            `${lineIndex}-${segmentIndex}`,
            cursor,
            lineTop,
            segment.text,
            segment.style,
            letterSpacing,
            lineHeight,
          ),
        );
        cursor += segment.width;
      });
      lineTop += lineBoxHeight;
    });
  }

  return (
    <Group ref={setNode} {...textCommon}>
      {children}
    </Group>
  );
}

function labelOf(element: CanvasElement): string {
  return element.label || textOf(element);
}

export function isTextElementEditable(element: CanvasElement): boolean {
  if (element.locked) {
    return false;
  }
  if (element.type === 'TEXT' || element.type === 'BUTTON') {
    return true;
  }
  if (element.type === 'SHAPE') {
    return Boolean(element.text || element.content || element.label);
  }
  return false;
}

/**
 * Shape il cui nodo Konva espone `x`,`y` come CENTRO del nodo, mentre il
 * modello `CanvasElement.x/y` è l'origine top-left (senza conversione il
 * drag-end salverebbe il centro e al ricaricamento la shape apparirebbe
 * spostata).
 */
export const CENTER_BASED_SHAPE_TYPES = new Set([
  'circle',
  'ellipse',
  'seal',
  'triangle',
  'pentagon',
  'hexagon',
  'octagon',
  'star-5',
  'star-6',
  'star-8',
]);

/**
 * Converte le coordinate di un nodo Konva da centro a top-left per le shape
 * il cui nodo espone il centro. Per tutte le altre shape (Rect, Group, Text,
 * Image, Line, ...) il nodo espone già la top-left: le coordinate restano
 * inalterate.
 */
export function toTopLeft(
  element: CanvasElement,
  nodeX: number,
  nodeY: number,
): { x: number; y: number } {
  if (CENTER_BASED_SHAPE_TYPES.has(element.shapeType ?? '')) {
    return {
      x: nodeX - element.width / 2,
      y: nodeY - element.height / 2,
    };
  }
  return { x: nodeX, y: nodeY };
}

interface ImageElementProps {
  element: CanvasElement;
  common: CommonProps;
  setNode: SetNode;
}

function ImageElement({ element, common, setNode }: ImageElementProps) {
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [resolvedAssetUrl, setResolvedAssetUrl] = useState<string | null>(null);
  const imageRevision = useSyncExternalStore(
    subscribeAssetImageUpdates,
    getAssetImageRevision,
    getAssetImageRevision,
  );
  const storedSource = element.src || element.imageSrc || null;
  const assetId = element.assetId;

  useEffect(() => {
    let cancelled = false;
    setResolvedAssetUrl(null);
    if (!assetId) {
      return () => {
        cancelled = true;
      };
    }
    getAssetImageUrl(assetId)
      .then(url => {
        if (!cancelled && url) {
          setResolvedAssetUrl(url);
        }
        return null;
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [assetId, imageRevision]);

  const imageSource = assetId ? resolvedAssetUrl : storedSource;
  const activeImage = imageSource ? loadedImage : null;

  useEffect(() => {
    setLoadedImage(null);
    if (!imageSource) {
      return () => null;
    }
    let cancelled = false;
    const image = new window.Image();
    image.onload = () => {
      if (!cancelled) {
        setLoadedImage(image);
      }
    };
    image.onerror = () => {
      if (!cancelled) {
        setLoadedImage(null);
      }
    };
    image.src = imageSource;
    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, [imageSource]);

  if (activeImage) {
    return (
      <Image
        ref={setNode}
        {...common}
        image={activeImage}
        width={element.width}
        height={element.height}
      />
    );
  }

  return (
    <Group ref={setNode} {...common}>
      <Rect
        width={element.width}
        height={element.height}
        fill={element.fill}
        stroke={element.stroke}
        strokeWidth={element.strokeWidth}
        cornerRadius={element.cornerRadius}
        dash={[4, 4]}
      />
      <Text
        width={element.width}
        height={element.height}
        text={element.alt || 'Immagine'}
        fontFamily={element.fontFamily}
        fontSize={element.fontSize}
        fill={element.color}
        align="center"
        verticalAlign="middle"
      />
    </Group>
  );
}

interface ShapeElementProps {
  element: CanvasElement;
  common: CommonProps;
  setNode: SetNode;
}

function ShapeElement({ element, common, setNode }: ShapeElementProps) {
  const shape = renderShapeElement({ element });
  if (!shape) {
    return null;
  }
  return cloneElement(
    shape as ReactElement<Record<string, unknown>>,
    {
      ref: setNode,
      draggable: common.draggable,
      listening: common.listening,
      onDragStart: common.onDragStart,
      onDragMove: common.onDragMove,
      onDragEnd: common.onDragEnd,
      onClick: common.onClick,
      onDblClick: common.onDblClick,
    } as Partial<Record<string, unknown>>,
  );
}

/* ------------------------------------------------------------------ */
/* Barra della lingua (SHAPE + shapeType 'language-bar')              */
/* Renderizza una barra lingua Konva al posto della forma generica.   */
/* ------------------------------------------------------------------ */

const SEPARATOR_FILL = '#94a3b8';

interface LanguageBarElementProps {
  element: CanvasElement;
  common: CommonProps;
  setNode: SetNode;
}

function dashFor(strokeWidth: number, borderStyle: string): number[] {
  if (strokeWidth <= 0 || borderStyle === 'none') {
    return [];
  }
  if (borderStyle === 'dashed') {
    return [strokeWidth * 2, strokeWidth * 2];
  }
  if (borderStyle === 'dotted') {
    return [Math.max(1, strokeWidth), Math.max(1, strokeWidth)];
  }
  return [];
}

function fontWeightValue(fontWeight: unknown): string {
  return typeof fontWeight === 'string' || typeof fontWeight === 'number'
    ? String(fontWeight)
    : 'bold';
}

function languageBarTabFontFamily(fontFamily: unknown, label: string): string {
  const base =
    typeof fontFamily === 'string' && fontFamily.trim() !== ''
      ? fontFamily
      : 'Arial, Helvetica, sans-serif';
  if (/[\u4e00-\u9fff]/.test(label) && !base.includes('Microsoft YaHei')) {
    return `${base}, 'Microsoft YaHei', sans-serif`;
  }
  return base;
}

/**
 * Bandierina disegnata con primitive Konva (Rect/Line/Star): nessun
 * caricamento di immagini async, funziona anche in test/jsdom.
 * Dimensioni piccole, attorno a 18x12 px per un'altezza di barra 36 px.
 */
function LanguageBarFlag({
  lang,
  x,
  y,
  width,
  height,
}: {
  lang: LanguageCode;
  x: number;
  y: number;
  width: number;
  height: number;
}): ReactElement | null {
  const def = getLanguageDefinition(lang);
  if (!def) {
    return null;
  }
  const third = width / 3;
  const rowH = height / 3;
  // Coordinate locali al Group (che è già traslato di x/y).
  const cx = width / 2;
  const cy = height / 2;
  const thick = height * 0.22;
  const thin = height * 0.11;

  switch (def.code) {
    case 'it':
    case 'fr': {
      const a = def.code === 'it' ? '#009246' : '#0055a4';
      const c = def.code === 'it' ? '#ce2b37' : '#ef4135';
      return (
        <Group x={x} y={y} listening={false}>
          <Rect width={third} height={height} fill={a} />
          <Rect x={third} width={third} height={height} fill="#ffffff" />
          <Rect
            x={2 * third}
            width={Math.max(0, width - 2 * third)}
            height={height}
            fill={c}
          />
        </Group>
      );
    }
    case 'de':
      return (
        <Group x={x} y={y} listening={false}>
          <Rect width={width} height={rowH} fill="#000000" />
          <Rect y={rowH} width={width} height={rowH} fill="#dd0000" />
          <Rect
            y={2 * rowH}
            width={width}
            height={Math.max(0, height - 2 * rowH)}
            fill="#ffce00"
          />
        </Group>
      );
    case 'es': {
      const top = Math.round(height * 0.25);
      const mid = Math.round(height * 0.5);
      return (
        <Group x={x} y={y} listening={false}>
          <Rect width={width} height={top} fill="#aa151b" />
          <Rect y={top} width={width} height={mid} fill="#f1bf00" />
          <Rect
            y={top + mid}
            width={width}
            height={Math.max(0, height - top - mid)}
            fill="#aa151b"
          />
        </Group>
      );
    }
    case 'zh': {
      const starOuter = width * 0.17;
      const starInner = width * 0.085;
      // Coordinate locali al Group (che è già traslato di x/y): niente doppia traslazione.
      const starX = width * 0.16;
      const starY = height * 0.26;
      const smallStar = width * 0.075;
      const smallStarInner = width * 0.0375;
      const starPositions: [number, number][] = [
        [0.35, 0.08],
        [0.42, 0.3],
        [0.39, 0.52],
        [0.32, 0.37],
      ];
      return (
        <Group x={x} y={y} listening={false}>
          <Rect width={width} height={height} fill="#ee1c25" />
          <Star
            x={starX}
            y={starY}
            numPoints={5}
            outerRadius={starOuter}
            innerRadius={starInner}
            fill="#ffff00"
            rotation={0}
          />
          {starPositions.map(([dx, dy], index) => {
            const angle =
              (Math.atan2(starY - dy * height, starX - dx * width) * 180) /
                Math.PI || 0;
            return (
              <Star
                key={index}
                x={dx * width}
                y={dy * height}
                numPoints={5}
                outerRadius={smallStar}
                innerRadius={smallStarInner}
                fill="#ffff00"
                rotation={angle}
              />
            );
          })}
        </Group>
      );
    }
    case 'en': {
      return (
        <Group x={x} y={y} listening={false}>
          <Rect width={width} height={height} fill="#012169" />
          <Line
            points={[0, 0, width, height, 0, height, width, 0]}
            stroke="#ffffff"
            strokeWidth={thick}
            lineCap="round"
          />
          <Rect
            x={cx - thick / 2}
            y={0}
            width={thick}
            height={height}
            fill="#ffffff"
          />
          <Rect
            x={0}
            y={cy - thick / 2}
            width={width}
            height={thick}
            fill="#ffffff"
          />
          <Line
            points={[0, 0, width, height, 0, height, width, 0]}
            stroke="#c8102e"
            strokeWidth={thin}
            lineCap="round"
          />
          <Rect
            x={cx - thin / 2}
            y={0}
            width={thin}
            height={height}
            fill="#c8102e"
          />
          <Rect
            x={0}
            y={cy - thin / 2}
            width={width}
            height={thin}
            fill="#c8102e"
          />
        </Group>
      );
    }
    default:
      return null;
  }
}

interface LanguageBarTabProps {
  item: LanguageBarLayoutItem;
  config: LanguageBarConfig;
  element: CanvasElement;
  defaults: LanguageBarStyleDefaults;
  tabHeight: number;
}

interface TabBackgroundProps {
  active: boolean;
  config: LanguageBarConfig;
  element: CanvasElement;
  defaults: LanguageBarStyleDefaults;
  strokeWidth: number;
  borderStyle: string;
  cornerRadius: number;
  width: number;
  height: number;
}

function tabBackground({
  active,
  config,
  element,
  defaults,
  strokeWidth,
  borderStyle,
  cornerRadius,
  width,
  height,
}: TabBackgroundProps): ReactElement | null {
  const stroke = element.stroke ?? 'transparent';
  const dash = dashFor(strokeWidth, borderStyle);
  if (
    active &&
    (config.style === 'pills' ||
      config.style === 'dark' ||
      config.style === 'soft-buttons')
  ) {
    return (
      <Rect
        width={width}
        height={height}
        fill={config.activeColor}
        cornerRadius={cornerRadius}
      />
    );
  }
  if (!active && config.style === 'soft-buttons' && defaults.inactiveTabBg) {
    return (
      <Rect
        width={width}
        height={height}
        fill={defaults.inactiveTabBg}
        stroke={stroke}
        strokeWidth={strokeWidth}
        cornerRadius={cornerRadius}
        {...(dash.length > 0 ? { dash } : {})}
      />
    );
  }
  return null;
}

interface ContainerBackgroundProps {
  element: CanvasElement;
  strokeWidth: number;
  borderStyle: string;
  cornerRadius: number;
  useContainerBackground: boolean;
}

function containerBackground({
  element,
  strokeWidth,
  borderStyle,
  cornerRadius,
  useContainerBackground,
}: ContainerBackgroundProps): ReactElement | null {
  const fill = element.fill ?? 'transparent';
  if (fill === 'transparent' && !useContainerBackground && strokeWidth === 0) {
    return null;
  }
  const stroke = element.stroke ?? 'transparent';
  const dash = dashFor(strokeWidth, borderStyle);
  return (
    <Rect
      width={element.width}
      height={element.height}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      cornerRadius={cornerRadius}
      {...(dash.length > 0 ? { dash } : {})}
      listening={false}
    />
  );
}

function LanguageBarTab({
  item,
  config,
  element,
  defaults,
  tabHeight,
}: LanguageBarTabProps): ReactElement {
  const active = item.active;
  const label = item.label;
  const showFlag = item.showFlag;
  const effectiveFontSize = item.fontSize;
  const strokeWidth =
    typeof element.strokeWidth === 'number' ? element.strokeWidth : 0;
  const borderStyle = element.borderStyle ?? 'none';
  const cornerRadius =
    typeof element.cornerRadius === 'number' ? element.cornerRadius : 0;
  const fontFamily = languageBarTabFontFamily(element.fontFamily, label);
  const fontWeight = fontWeightValue(element.fontWeight);
  const textColor = active
    ? resolveLanguageBarActiveTextColor(config)
    : (element.color ?? '#0f172a');
  const padX = item.paddingX;
  const flag = getLanguageBarFlagSize(effectiveFontSize, tabHeight);
  const cursorX = showFlag ? padX + flag.width + item.flagGap : padX;

  const underlineHeight = Math.max(1, Math.round(effectiveFontSize * 0.2));
  const underlineWidth = Math.max(
    0,
    Math.round(effectiveFontSize * 0.58 * label.length),
  );

  return (
    <Group x={item.x} y={item.y} listening={false}>
      {tabBackground({
        active,
        config,
        element,
        defaults,
        strokeWidth,
        borderStyle,
        cornerRadius,
        width: item.width,
        height: tabHeight,
      })}
      {showFlag && (
        <LanguageBarFlag
          lang={item.lang}
          x={padX}
          y={Math.round((tabHeight - flag.height) / 2)}
          width={flag.width}
          height={flag.height}
        />
      )}
      <Text
        x={cursorX}
        y={0}
        width={Math.max(0, item.width - cursorX)}
        height={tabHeight}
        text={label}
        fontFamily={fontFamily}
        fontSize={effectiveFontSize}
        fontStyle={fontWeight}
        fill={textColor}
        align="left"
        verticalAlign="middle"
        wrap="none"
      />
      {config.style === 'underline' && active && (
        <Rect
          x={cursorX}
          y={tabHeight - underlineHeight}
          width={underlineWidth}
          height={underlineHeight}
          fill={config.activeColor}
        />
      )}
    </Group>
  );
}

function LanguageBarElement({
  element,
  common,
  setNode,
}: LanguageBarElementProps): ReactElement {
  const config = useMemo(
    () => normalizeLanguageBarConfig(element.languageBar),
    [element.languageBar],
  );
  const fontSize =
    typeof element.fontSize === 'number' &&
    Number.isFinite(element.fontSize) &&
    element.fontSize > 0
      ? element.fontSize
      : 14;
  const tabHeight = Math.max(2, Math.round(element.height * 0.72));
  const layout = useMemo(
    () =>
      computeLanguageBarLayout(config, element.width, element.height, fontSize),
    [config, element.width, element.height, fontSize],
  );
  const defaults = useMemo(
    () => languageBarStyleDefaults(config.style),
    [config.style],
  );
  const useContainerBackground = languageBarUsesContainerBackground(
    config.style,
  );
  const strokeWidth =
    typeof element.strokeWidth === 'number' ? element.strokeWidth : 0;
  const borderStyle = element.borderStyle ?? 'none';
  const cornerRadius =
    typeof element.cornerRadius === 'number' ? element.cornerRadius : 0;

  return (
    <Group ref={setNode} {...common}>
      {/* Area di hit invisibile su tutta la barra: senza di essa, con sfondo
          trasparente e figli non listening, la barra era difficilissima da
          selezionare/trascinare/portare in primo piano. */}
      <Rect
        name="language-bar-hit-area"
        width={Math.max(1, element.width)}
        height={Math.max(1, element.height)}
        fill="rgba(0,0,0,0.001)"
      />
      {containerBackground({
        element,
        strokeWidth,
        borderStyle,
        cornerRadius,
        useContainerBackground,
      })}
      {layout.items.map(item => (
        <LanguageBarTab
          key={item.lang}
          item={item}
          config={config}
          element={element}
          defaults={defaults}
          tabHeight={tabHeight}
        />
      ))}
      {layout.separators.map((sep, index) => (
        <Rect
          key={index}
          x={sep.x}
          y={sep.y}
          width={sep.width}
          height={sep.height}
          fill={SEPARATOR_FILL}
          listening={false}
        />
      ))}
    </Group>
  );
}

// eslint-disable-next-line complexity
function ElementRendererBase({
  element,
  registerNode,
  unregisterNode,
  onSelect,
  onDoubleClick,
  onDragEnd,
  onDragStart,
  onDragMove,
  editing = false,
}: ElementRendererProps) {
  const { id, type, width, height, fill, stroke, strokeWidth } = element;
  // Dimensioni visive reali: eventuali scale legacy vengono "cotte" nel box,
  // così il testo (TEXT/BUTTON) non viene mai stirato.
  const boxWidth = width * scaleAbs(element.scaleX);
  const boxHeight = height * scaleAbs(element.scaleY);
  const nodeRef = useRef<KonvaNode | null>(null);

  useEffect(
    () => () => {
      unregisterNode(id);
    },
    [id, unregisterNode],
  );

  const setNode = useCallback(
    (node: KonvaNode | null) => {
      const previous = nodeRef.current;
      if (previous && previous !== node) {
        unregisterNode(id);
      }
      nodeRef.current = node;
      if (node) {
        registerNode(id, node);
      }
    },
    [id, registerNode, unregisterNode],
  );

  const handleDragStart = useCallback(() => {
    onDragStart?.(id);
  }, [id, onDragStart]);

  const handleDragMove = useCallback(
    (e: KonvaEventObject<DragEvent>) => {
      if (!onDragMove) {
        return;
      }
      const node = e.target;
      const { x, y } = toTopLeft(element, node.x(), node.y());
      const correctedX = onDragMove(id, x, y);
      if (typeof correctedX === 'number' && Number.isFinite(correctedX)) {
        // Per le shape centro-based il nodo espone il centro: la x
        // corretta va riconvertita prima di applicarla al nodo.
        const nodeX = CENTER_BASED_SHAPE_TYPES.has(element.shapeType ?? '')
          ? correctedX + element.width / 2
          : correctedX;
        node.x(nodeX);
      }
    },
    [id, element, onDragMove],
  );

  const handleDragEnd = useCallback(
    (e: KonvaEventObject<DragEvent>) => {
      const node = e.target;
      const { x, y } = toTopLeft(element, node.x(), node.y());
      onDragEnd(id, x, y);
    },
    [id, element, onDragEnd],
  );

  const handleClick = useCallback(
    (e: KonvaEventObject<MouseEvent>) => {
      e.cancelBubble = true;
      onSelect(id, Boolean(e.evt.shiftKey));
    },
    [id, onSelect],
  );

  const handleDoubleClick = useCallback(
    (e: KonvaEventObject<MouseEvent>) => {
      e.cancelBubble = true;
      // Konva può emettere dblclick anche su un click singolo ravvicinato a
      // una coppia precedente (terzo click): il DOM segna detail=2 solo sul
      // vero secondo click del doppio clic.
      const detail = typeof e.evt?.detail === 'number' ? e.evt.detail : 2;
      if (detail !== 2) {
        return;
      }
      onDoubleClick?.(id);
    },
    [id, onDoubleClick],
  );

  const common: CommonProps = useMemo(
    () => ({
      x: element.x,
      y: element.y,
      rotation: element.rotation,
      scaleX: element.scaleX,
      scaleY: element.scaleY,
      opacity: element.opacity,
      visible: element.visible,
      draggable: !element.locked && !editing,
      listening: element.visible,
      onDragStart: handleDragStart,
      onDragMove: handleDragMove,
      onDragEnd: handleDragEnd,
      onClick: handleClick,
      onDblClick: handleDoubleClick,
    }),
    [
      element.x,
      element.y,
      element.rotation,
      element.scaleX,
      element.scaleY,
      element.opacity,
      element.visible,
      element.locked,
      editing,
      handleDragStart,
      handleDragMove,
      handleDragEnd,
      handleClick,
      handleDoubleClick,
    ],
  );
  // Testo e pulsanti non devono mai ereditare scaleX/scaleY: il resize cambia
  // solo il box, il carattere resta della dimensione impostata.
  const textCommon: CommonProps = useMemo(
    () => ({ ...common, scaleX: 1, scaleY: 1 }),
    [common],
  );

  // Tutti gli elementi vengono disegnati con scala 1 e dimensioni reali:
  // il ridimensionamento salva width/height e non deve mai deformare i testi.
  const normalizedElement: CanvasElement = useMemo(() => {
    if (
      boxWidth === width &&
      boxHeight === height &&
      element.scaleX === 1 &&
      element.scaleY === 1
    ) {
      return element;
    }
    return {
      ...element,
      width: boxWidth,
      height: boxHeight,
      scaleX: 1,
      scaleY: 1,
    };
  }, [element, boxWidth, boxHeight, width, height]);
  const richRuns = useMemo(() => {
    if (type !== 'TEXT' || !Array.isArray(element.richText)) {
      return [];
    }
    return resolveTextRuns(textOf(element), element.richText);
  }, [type, element]);

  if (type === 'TEXT') {
    const plainText = textOf(element);
    if (hasRichTextFormatting(richRuns)) {
      return (
        <RichTextElement
          element={element}
          runs={richRuns}
          textCommon={textCommon}
          boxWidth={boxWidth}
          editing={editing}
          setNode={setNode}
        />
      );
    }
    return (
      <Text
        ref={setNode}
        {...textCommon}
        width={boxWidth}
        height={boxHeight}
        text={editing ? '' : plainText}
        fontFamily={element.fontFamily}
        fontSize={element.fontSize}
        fontStyle={String(element.fontWeight || 'normal')}
        lineHeight={element.lineHeight}
        letterSpacing={element.letterSpacing}
        fill={element.color}
        align={element.textAlign}
      />
    );
  }

  if (type === 'BUTTON') {
    return (
      <Group ref={setNode} {...textCommon}>
        <Rect
          width={boxWidth}
          height={boxHeight}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          cornerRadius={element.cornerRadius}
        />
        {!editing && (
          <Text
            width={boxWidth}
            height={boxHeight}
            text={labelOf(element)}
            fontFamily={element.fontFamily}
            fontSize={element.fontSize}
            fontStyle={String(element.fontWeight || 'normal')}
            lineHeight={element.lineHeight}
            letterSpacing={element.letterSpacing}
            fill={element.color}
            align="center"
            verticalAlign="middle"
          />
        )}
      </Group>
    );
  }

  if (type === 'GROUP' || type === 'CONTAINER') {
    const borderStyle = element.borderStyle;
    const dashWidth = Math.max(1, strokeWidth ?? 0);
    let dashProps: { dash?: number[] } = {};
    if (borderStyle === 'dashed') {
      dashProps = { dash: [dashWidth * 3, dashWidth * 2] };
    } else if (borderStyle === 'dotted') {
      dashProps = { dash: [dashWidth, dashWidth] };
    } else if (type === 'GROUP' && typeof borderStyle === 'undefined') {
      // Compatibilità: i gruppi legacy senza borderStyle restano tratteggiati.
      dashProps = { dash: [4, 4] };
    }
    const shapeType = (element.shapeType ?? '').toLowerCase();
    const hasAccentLeft =
      shapeType === 'box-accent-left' || shapeType === 'box-accent';
    const accentWidth = Math.max(1, Math.min(5, boxWidth));
    const accentRadius =
      element.cornerRadius > 0
        ? [element.cornerRadius, 0, 0, element.cornerRadius]
        : 0;
    return (
      <Group ref={setNode} {...textCommon}>
        <Rect
          width={boxWidth}
          height={boxHeight}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          cornerRadius={element.cornerRadius}
          {...dashProps}
        />
        {hasAccentLeft && (
          <Rect
            width={accentWidth}
            height={boxHeight}
            fill={stroke || '#2563eb'}
            cornerRadius={accentRadius}
            listening={false}
          />
        )}
      </Group>
    );
  }

  if (type === 'IMAGE') {
    return (
      <ImageElement
        element={normalizedElement}
        common={textCommon}
        setNode={setNode}
      />
    );
  }

  if (type === 'SHAPE') {
    if (isLanguageBarElement(element)) {
      return (
        <LanguageBarElement
          element={normalizedElement}
          common={common}
          setNode={setNode}
        />
      );
    }
    return (
      <ShapeElement
        element={normalizedElement}
        common={textCommon}
        setNode={setNode}
      />
    );
  }

  // Default: DIVIDER and unknown types render as rectangles.
  return (
    <Rect
      ref={setNode}
      {...textCommon}
      width={boxWidth}
      height={boxHeight}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

export const ElementRenderer = memo(ElementRendererBase);
