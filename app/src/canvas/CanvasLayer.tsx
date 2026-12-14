import { Layer, Line, Rect, Shape, Transformer } from 'react-konva';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KonvaEventObject, Node as KonvaNode } from 'konva/lib/Node';
import type { Context as KonvaContext } from 'konva/lib/Context';
import type { Shape as KonvaShape } from 'konva/lib/Shape';
import type { Transformer as KonvaTransformer } from 'konva/lib/shapes/Transformer';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement } from '../store/types';
import { collectDescendantIds, getVisibleElements } from '../utils/elementTree';
import {
  getColumnLines,
  getRowLines,
  snapElementX,
  snapElementY,
} from '../utils/snapping';
import { useDesignTokens } from '../design/useDesignTokens';
import {
  ElementRenderer,
  toTopLeft,
  CENTER_BASED_SHAPE_TYPES,
} from './ElementRenderer';
import { useCanvasContext } from './CanvasStage';

interface Point {
  x: number;
  y: number;
}

interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const SELECTION_THRESHOLD = 2;

function rectsIntersect(a: RectBounds, b: RectBounds): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

interface TransformableNode {
  x(): number;
  y(): number;
  rotation(): number;
  scaleX(): number;
  scaleY(): number;
  width(): number;
  height(): number;
}

export function shouldKeepAspectRatio(
  elements: readonly CanvasElement[],
): boolean {
  return (
    elements.length > 0 &&
    elements.every(element => element.preserveAspectRatio !== false)
  );
}

export function getTransformPatch(
  node: TransformableNode,
  element?: CanvasElement,
): Partial<CanvasElement> {
  // circle/ellipse/poligoni/stelle espongono x,y come centro: il modello
  // usa la top-left, quindi convertiamo prima di persistere (stessa regola
  // di toTopLeft usata al drag-end in ElementRenderer).
  let x = node.x();
  let y = node.y();
  if (element && CENTER_BASED_SHAPE_TYPES.has(element.shapeType ?? '')) {
    const converted = toTopLeft(element, x, y);
    x = converted.x;
    y = converted.y;
  }
  const patch: Partial<CanvasElement> = {
    x,
    y,
    rotation: node.rotation(),
    scaleX: node.scaleX(),
    scaleY: node.scaleY(),
  };
  const width = node.width();
  const height = node.height();
  if (Number.isFinite(width) && width > 0) {
    patch.width = width;
  }
  if (Number.isFinite(height) && height > 0) {
    patch.height = height;
  }
  return patch;
}

interface GridLinesProps {
  orientation: 'vertical' | 'horizontal';
  /** Posizioni delle linee sull'asse perpendicolare (x o y). */
  lines: number[];
  /** Lunghezza della linea sull'asse parallelo (altezza o larghezza). */
  length: number;
  color: string;
}

/**
 * Disegna l'intera griglia di un orientamento con UNA sola shape Konva:
 * il `sceneFunc` traccia tutti i segmenti in un unico path, quindi il numero
 * di nodi resta 1 (niente un nodo per riga/colonna). `memo` evita redraw
 * finché linee, lunghezza e colore non cambiano.
 */
const GridLines = memo(
  ({ orientation, lines, length, color }: GridLinesProps) => {
    const sceneFunc = useCallback(
      (context: KonvaContext, shape: KonvaShape) => {
        context.beginPath();
        for (const position of lines) {
          if (orientation === 'vertical') {
            context.moveTo(position, 0);
            context.lineTo(position, length);
          } else {
            context.moveTo(0, position);
            context.lineTo(length, position);
          }
        }
        context.strokeShape(shape);
      },
      [orientation, lines, length],
    );

    return (
      <Shape
        name={`grid-${orientation}`}
        sceneFunc={sceneFunc}
        stroke={color}
        strokeWidth={1}
        dash={[6, 4]}
        opacity={0.5}
        listening={false}
      />
    );
  },
);

function effectiveWidth(element: CanvasElement): number {
  if (Number.isFinite(element.scaleX) && element.scaleX !== 0) {
    return Math.abs(element.width * element.scaleX);
  }
  return Math.abs(element.width);
}

function effectiveHeight(element: CanvasElement): number {
  if (Number.isFinite(element.scaleY) && element.scaleY !== 0) {
    return Math.abs(element.height * element.scaleY);
  }
  return Math.abs(element.height);
}

interface DragGuideState {
  id: string | null;
  guideX: number | null;
  guideY: number | null;
}

export function CanvasLayer() {
  const {
    elements,
    selectedIds,
    view,
    selectElement,
    selectMulti,
    clearSelection,
    updateElements,
    moveElement,
  } = useProjectStore();
  const pageWidth = useProjectStore(state => state.page.width);
  const pageHeight = useProjectStore(state => state.page.height);
  const { grid, snapEnabled, wireframe } = view;
  const { stage, registerStagePointerHandlers } = useCanvasContext();
  const tokens = useDesignTokens();
  const { selectionColor, selectionBg, gridColor, canvasBackground } = tokens;

  // Altezza logica della griglia: la pagina, con fallback allo stage solo se
  // la pagina non è ancora dimensionata.
  const gridHeight = pageHeight > 0 ? pageHeight : (stage?.height() ?? 0);
  const columnLines = useMemo(() => getColumnLines(pageWidth), [pageWidth]);
  const rowLines = useMemo(() => getRowLines(gridHeight), [gridHeight]);

  const nodeRefs = useRef<Map<string, KonvaNode>>(new Map());
  const nodeToId = useRef<Map<KonvaNode, string>>(new Map());
  const transformerRef = useRef<KonvaTransformer | null>(null);

  const [selecting, setSelecting] = useState<{
    active: boolean;
    start: Point | null;
    current: Point | null;
  }>({ active: false, start: null, current: null });
  const [nodesVersion, setNodesVersion] = useState(0);
  const [dragGuide, setDragGuide] = useState<DragGuideState>({
    id: null,
    guideX: null,
    guideY: null,
  });

  const registerNode = useCallback((id: string, node: KonvaNode) => {
    nodeRefs.current.set(id, node);
    nodeToId.current.set(node, id);
    setNodesVersion(version => version + 1);
  }, []);

  const unregisterNode = useCallback((id: string) => {
    const node = nodeRefs.current.get(id);
    if (node) {
      nodeToId.current.delete(node);
    }
    nodeRefs.current.delete(id);
    setNodesVersion(version => version + 1);
  }, []);

  const visibleElements = useMemo(
    () => getVisibleElements(elements),
    [elements],
  );
  const visibleIdSet = useMemo(
    () => new Set(visibleElements.map(element => element.id)),
    [visibleElements],
  );

  const selectedElements = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return elements.filter(element => selectedSet.has(element.id));
  }, [elements, selectedIds]);

  const transformerNodes = useMemo(
    () =>
      selectedElements
        .filter(element => visibleIdSet.has(element.id) && !element.locked)
        .map(element => nodeRefs.current.get(element.id))
        .filter((node): node is KonvaNode => Boolean(node)),
    // Registrar un nodo muta le ref: nodesVersion forza il ricalcolo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedElements, visibleIdSet, nodesVersion],
  );

  // Vincolo attivo in selezione singola se il flag non è false; in selezione
  // multipla solo se tutte le selezionate hanno il vincolo attivo.
  const keepRatio = useMemo(
    () => shouldKeepAspectRatio(selectedElements),
    [selectedElements],
  );

  const handleElementSelect = useCallback(
    (id: string, multi: boolean) => {
      const element = elements.find(el => el.id === id);
      if (!element || element.locked) {
        return;
      }
      if (multi && selectedIds.includes(id)) {
        selectMulti(selectedIds.filter(selectedId => selectedId !== id));
      } else {
        selectElement(id, { multi });
      }
    },
    [elements, selectedIds, selectElement, selectMulti],
  );

  const handleElementDragStart = useCallback(
    (id: string) => {
      if (!snapEnabled) {
        setDragGuide({ id, guideX: null, guideY: null });
        return;
      }
      const element = elements.find(el => el.id === id);
      if (!element) {
        setDragGuide({ id, guideX: null, guideY: null });
        return;
      }
      const xResult = snapElementX({
        x: element.x,
        width: effectiveWidth(element),
        pageWidth,
      });
      const yResult = snapElementY({
        y: element.y,
        height: effectiveHeight(element),
        pageHeight,
      });
      setDragGuide({
        id,
        guideX: xResult.guideX,
        guideY: yResult.guideY,
      });
    },
    [snapEnabled, elements, pageWidth, pageHeight],
  );

  const handleElementDragMove = useCallback(
    (id: string, x: number, y: number): number | null => {
      if (!snapEnabled) {
        setDragGuide({ id, guideX: null, guideY: null });
        return null;
      }
      const element = elements.find(el => el.id === id);
      if (!element) {
        setDragGuide({ id, guideX: null, guideY: null });
        return null;
      }
      // X e Y sono indipendenti: ognuno aggancia al proprio bordo più vicino.
      const xResult = snapElementX({
        x,
        width: effectiveWidth(element),
        pageWidth,
      });
      const yResult = snapElementY({
        y,
        height: effectiveHeight(element),
        pageHeight,
      });
      // ElementRenderer applica live solo la X (contratto esistente che
      // ritorna un numero); la Y agganciata va quindi scritta qui sul nodo.
      const node = nodeRefs.current.get(id);
      if (node) {
        // Per le shape centro-based il nodo espone il centro: riconvertiamo
        // la top-left agganciata prima di applicarla.
        node.y(
          CENTER_BASED_SHAPE_TYPES.has(element.shapeType ?? '')
            ? yResult.y + element.height / 2
            : yResult.y,
        );
      }
      setDragGuide({
        id,
        guideX: xResult.guideX,
        guideY: yResult.guideY,
      });
      return xResult.x;
    },
    [snapEnabled, elements, pageWidth, pageHeight],
  );

  const handleElementDragEnd = useCallback(
    (id: string, x: number, y: number) => {
      setDragGuide({ id: null, guideX: null, guideY: null });
      if (!snapEnabled) {
        moveElement(id, x, y);
        return;
      }
      const element = elements.find(el => el.id === id);
      if (!element) {
        moveElement(id, x, y);
        return;
      }
      // Salva entrambe le coordinate agganciate/clampate.
      const xResult = snapElementX({
        x,
        width: effectiveWidth(element),
        pageWidth,
      });
      const yResult = snapElementY({
        y,
        height: effectiveHeight(element),
        pageHeight,
      });
      moveElement(id, xResult.x, yResult.y);
    },
    [snapEnabled, elements, pageWidth, pageHeight, moveElement],
  );

  const handleTransformEnd = useCallback(() => {
    // L'evento transformend arriva dal nodo trasformato, non dal Transformer:
    // i nodi vanno letti dal ref del Transformer (altrimenti runtime error).
    const nodes = transformerRef.current?.nodes() ?? [];
    const updatesById = new Map<string, Partial<CanvasElement>>();

    nodes.forEach(node => {
      const id = nodeToId.current.get(node);
      if (!id) {
        return;
      }
      const prev = elements.find(element => element.id === id);
      const patch = getTransformPatch(node, prev);
      const descendantIds = collectDescendantIds(elements, id);

      if (prev && descendantIds.size > 0) {
        // I figli sono nodi Konva piatti: per mantenere la geometria del
        // container vanno trasformati con la stessa matrice (scala+rotazione)
        // applicata al loro offset rispetto al genitore.
        const deltaRotation = node.rotation() - prev.rotation;
        const radians = (deltaRotation * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);
        const ratioX = node.scaleX() / (prev.scaleX || 1);
        const ratioY = node.scaleY() / (prev.scaleY || 1);

        for (const child of elements) {
          if (!descendantIds.has(child.id) || child.locked) {
            continue;
          }
          const dx = (child.x - prev.x) * ratioX;
          const dy = (child.y - prev.y) * ratioY;
          updatesById.set(child.id, {
            x: node.x() + dx * cos - dy * sin,
            y: node.y() + dx * sin + dy * cos,
            rotation: child.rotation + deltaRotation,
            scaleX: Math.abs(child.scaleX * ratioX),
            scaleY: Math.abs(child.scaleY * ratioY),
          });
        }
      }

      // Il patch del nodo selezionato ha la precedenza su quello da discendente.
      updatesById.set(id, patch);
    });

    const updates = Array.from(updatesById, ([id, patch]) => ({ id, patch }));
    // Un solo comando di undo per l'intera trasformazione multi-selezione.
    updateElements(updates);
  }, [elements, updateElements]);

  const handleStagePointerDown = useCallback(
    (e: KonvaEventObject<PointerEvent>) => {
      if (!stage || e.target !== stage) {
        return;
      }
      const pos = stage.getPointerPosition();
      if (pos) {
        setSelecting({ active: true, start: pos, current: pos });
      }
    },
    [stage],
  );

  const handleStagePointerMove = useCallback(
    (_e: KonvaEventObject<PointerEvent>) => {
      if (!selecting.active || !stage) {
        return;
      }
      const pos = stage.getPointerPosition();
      if (pos) {
        setSelecting(current => ({ ...current, current: pos }));
      }
    },
    [selecting.active, stage],
  );

  const handleStagePointerUp = useCallback(
    (e: KonvaEventObject<PointerEvent>) => {
      if (!selecting.active || !selecting.start || !stage) {
        return;
      }
      const start = selecting.start;
      setSelecting({ active: false, start: null, current: null });

      const pos = stage.getPointerPosition();
      if (!pos) {
        return;
      }

      const dx = Math.abs(pos.x - start.x);
      const dy = Math.abs(pos.y - start.y);

      if (dx > SELECTION_THRESHOLD || dy > SELECTION_THRESHOLD) {
        const selectionRect: RectBounds = {
          x: Math.min(start.x, pos.x),
          y: Math.min(start.y, pos.y),
          width: dx,
          height: dy,
        };
        const ids = elements
          .filter(element => visibleIdSet.has(element.id) && !element.locked)
          .filter(element => {
            const node = nodeRefs.current.get(element.id);
            if (!node) {
              return false;
            }
            // Pointer e getClientRect vivono nello stesso spazio schermo
            // (container dello Stage): lo zoom è già in entrambi, quindi la
            // selezione resta coerente alla scala.
            return rectsIntersect(selectionRect, node.getClientRect());
          })
          .map(element => element.id);

        if (e.evt.shiftKey) {
          const merged = new Set(selectedIds);
          ids.forEach(id => merged.add(id));
          selectMulti(Array.from(merged));
        } else {
          selectMulti(ids);
        }
      } else {
        clearSelection();
      }
    },
    [
      selecting,
      stage,
      elements,
      selectedIds,
      visibleIdSet,
      selectMulti,
      clearSelection,
    ],
  );

  useEffect(() => {
    registerStagePointerHandlers({
      onStagePointerDown: handleStagePointerDown,
      onStagePointerMove: handleStagePointerMove,
      onStagePointerUp: handleStagePointerUp,
    });
  }, [
    registerStagePointerHandlers,
    handleStagePointerDown,
    handleStagePointerMove,
    handleStagePointerUp,
  ]);

  function renderBackground() {
    // W20 (D18) — Lo sfondo pagina usa le dimensioni logiche del foglio: il
    // canvas è già scalato dallo zoom e non va scalato una seconda volta.
    if (pageWidth <= 0 || pageHeight <= 0) {
      return null;
    }
    return (
      <Rect
        name="canvas-background"
        x={0}
        y={0}
        width={pageWidth}
        height={pageHeight}
        fill={canvasBackground}
        listening={false}
      />
    );
  }

  function toLayerPoint(point: { x: number; y: number }): {
    x: number;
    y: number;
  } {
    if (!stage) {
      return point;
    }
    const scaleX = stage.scaleX() || 1;
    const scaleY = stage.scaleY() || 1;
    return {
      x: (point.x - stage.x()) / scaleX,
      y: (point.y - stage.y()) / scaleY,
    };
  }

  function renderGrid() {
    const isDragging = dragGuide.id !== null;
    // A riposo colonne e righe si vedono solo con la griglia attiva; durante
    // il drag (con snap attivo) compaiono come riferimento, poi spariscono.
    if ((!grid && !(isDragging && snapEnabled)) || pageWidth <= 0) {
      return null;
    }
    return (
      <>
        <GridLines
          orientation="vertical"
          lines={columnLines}
          length={gridHeight}
          color={gridColor}
        />
        <GridLines
          orientation="horizontal"
          lines={rowLines}
          length={pageWidth}
          color={gridColor}
        />
      </>
    );
  }

  function renderSnapGuides() {
    if (dragGuide.id === null) {
      return null;
    }
    const width = pageWidth > 0 ? pageWidth : stage ? stage.width() : 0;
    return (
      <>
        {dragGuide.guideX !== null && (
          <Line
            name="snap-guide-vertical"
            points={[dragGuide.guideX, 0, dragGuide.guideX, gridHeight]}
            stroke={selectionColor}
            strokeWidth={2}
            listening={false}
          />
        )}
        {dragGuide.guideY !== null && (
          <Line
            name="snap-guide-horizontal"
            points={[0, dragGuide.guideY, width, dragGuide.guideY]}
            stroke={selectionColor}
            strokeWidth={2}
            listening={false}
          />
        )}
      </>
    );
  }

  function renderSelection() {
    if (!selecting.active || !selecting.start || !selecting.current) {
      return null;
    }
    const start = toLayerPoint(selecting.start);
    const current = toLayerPoint(selecting.current);
    return (
      <Rect
        x={Math.min(start.x, current.x)}
        y={Math.min(start.y, current.y)}
        width={Math.abs(current.x - start.x)}
        height={Math.abs(current.y - start.y)}
        fill={selectionBg}
        opacity={0.35}
        stroke={selectionColor}
        strokeWidth={1}
        dash={[4, 4]}
        listening={false}
      />
    );
  }

  function renderElement(element: CanvasElement) {
    return (
      <ElementRenderer
        key={element.id}
        element={element}
        registerNode={registerNode}
        unregisterNode={unregisterNode}
        onSelect={handleElementSelect}
        onDragStart={handleElementDragStart}
        onDragMove={handleElementDragMove}
        onDragEnd={handleElementDragEnd}
      />
    );
  }

  return (
    <Layer>
      {renderBackground()}
      {renderGrid()}
      {visibleElements.map(renderElement)}
      {renderSnapGuides()}
      <Transformer
        ref={transformerRef}
        nodes={transformerNodes}
        enabled={transformerNodes.length > 0}
        anchorStroke={selectionColor}
        anchorFill={selectionBg}
        anchorStrokeWidth={2}
        anchorSize={tokens.anchorSize}
        borderStroke={tokens.selectionColor}
        borderStrokeWidth={2}
        borderDash={wireframe ? [4, 4] : []}
        rotateAnchorOffset={40}
        flipEnabled={false}
        keepRatio={keepRatio}
        onTransformEnd={handleTransformEnd}
      />
      {renderSelection()}
    </Layer>
  );
}
