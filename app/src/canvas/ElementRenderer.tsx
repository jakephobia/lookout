import { Group, Image, Rect, Text } from 'react-konva';
import {
  cloneElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from 'react';
import type { KonvaEventObject, Node as KonvaNode } from 'konva/lib/Node';
import type { CanvasElement } from '../store/types';
import { getAssetImageUrl } from '../utils/assetImageResolver';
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
  }, [assetId]);

  const imageSource = assetId
    ? resolvedAssetUrl
    : storedSource;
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

// eslint-disable-next-line complexity
export function ElementRenderer({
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
  const scaleAbs = (value: number): number =>
    (Number.isFinite(value) && value !== 0 ? Math.abs(value) : 1);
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

  const common: CommonProps = {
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
  };
  // Testo e pulsanti non devono mai ereditare scaleX/scaleY: il resize cambia
  // solo il box, il carattere resta della dimensione impostata.
  const textCommon: CommonProps = { ...common, scaleX: 1, scaleY: 1 };

  // Tutti gli elementi vengono disegnati con scala 1 e dimensioni reali:
  // il ridimensionamento salva width/height e non deve mai deformare i testi.
  const normalizedElement: CanvasElement =
    boxWidth === width && boxHeight === height && element.scaleX === 1 && element.scaleY === 1
      ? element
      : { ...element, width: boxWidth, height: boxHeight, scaleX: 1, scaleY: 1 };

  if (type === 'TEXT') {
    return (
      <Text
        ref={setNode}
        {...textCommon}
        width={boxWidth}
        height={boxHeight}
        text={editing ? '' : textOf(element)}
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
    const dashProps = type === 'GROUP' ? { dash: [4, 4] as number[] } : {};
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
