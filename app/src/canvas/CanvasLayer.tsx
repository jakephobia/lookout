import { Layer, Line, Rect, Shape, Transformer } from 'react-konva';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KonvaEventObject, Node as KonvaNode } from 'konva/lib/Node';
import type { Context as KonvaContext } from 'konva/lib/Context';
import type { Shape as KonvaShape } from 'konva/lib/Shape';
import type {
  Box as TransformerBox,
  Transformer as KonvaTransformer,
} from 'konva/lib/shapes/Transformer';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement } from '../store/types';
import { collectDescendantIds, getVisibleElements } from '../utils/elementTree';
import {
  getColumnLines,
  getRowLines,
  getSnapGuideTargets,
  snapElementToGuides,
  snapResizeBox,
  snapResizeBoxToGuides,
  type SnapGuideTarget,
  type SnapResizeFixedEdges,
} from '../utils/snapping';
import { useDesignTokens } from '../design/useDesignTokens';
import {
  ElementRenderer,
  isTextElementEditable,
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

const RESIZE_DELTA_EPSILON = 0.5;

function safeScaleFactor(scale: number): number {
  return Number.isFinite(scale) && scale !== 0 ? Math.abs(scale) : 1;
}

function getEffectiveElementSize(element: CanvasElement): {
  width: number;
  height: number;
} {
  return {
    width: element.width * safeScaleFactor(element.scaleX),
    height: element.height * safeScaleFactor(element.scaleY),
  };
}

function detectFixedEdges(
  oldBox: RectBounds,
  newBox: RectBounds,
): SnapResizeFixedEdges & { widthChanged: boolean; heightChanged: boolean } {
  const widthChanged =
    Math.abs(newBox.width - oldBox.width) > RESIZE_DELTA_EPSILON;
  const heightChanged =
    Math.abs(newBox.height - oldBox.height) > RESIZE_DELTA_EPSILON;
  const leftDelta = Math.abs(newBox.x - oldBox.x);
  const rightDelta = Math.abs(
    newBox.x + newBox.width - (oldBox.x + oldBox.width),
  );
  const topDelta = Math.abs(newBox.y - oldBox.y);
  const bottomDelta = Math.abs(
    newBox.y + newBox.height - (oldBox.y + oldBox.height),
  );
  return {
    left: !widthChanged || leftDelta <= rightDelta,
    right: !widthChanged || rightDelta < leftDelta,
    top: !heightChanged || topDelta <= bottomDelta,
    bottom: !heightChanged || bottomDelta < topDelta,
    widthChanged,
    heightChanged,
  };
}

export interface TransformSnapOptions {
  snapEnabled: boolean;
  pageWidth: number;
  pageHeight: number;
  preserveAspectRatio: boolean;
  fixedEdges?: SnapResizeFixedEdges;
  /** Guide di allineamento dagli altri elementi visibili. */
  targets?: readonly SnapGuideTarget[];
}

/** Applica lo snap di resize al patch finale di un elemento. */
export function applyResizeSnapToPatch(
  patch: Partial<CanvasElement>,
  options: TransformSnapOptions,
): Partial<CanvasElement> {
  if (
    !options.snapEnabled ||
    typeof patch.x !== 'number' ||
    typeof patch.y !== 'number' ||
    typeof patch.width !== 'number' ||
    typeof patch.height !== 'number'
  ) {
    return patch;
  }
  const snapped =
    typeof options.targets !== 'undefined'
      ? snapResizeBoxToGuides({
          x: patch.x,
          y: patch.y,
          width: patch.width,
          height: patch.height,
          pageWidth: options.pageWidth,
          pageHeight: options.pageHeight,
          preserveAspectRatio: options.preserveAspectRatio,
          fixedEdges: options.fixedEdges,
          targets: options.targets,
        })
      : snapResizeBox({
          x: patch.x,
          y: patch.y,
          width: patch.width,
          height: patch.height,
          pageWidth: options.pageWidth,
          pageHeight: options.pageHeight,
          preserveAspectRatio: options.preserveAspectRatio,
          fixedEdges: options.fixedEdges,
        });
  return {
    ...patch,
    x: snapped.x,
    y: snapped.y,
    width: snapped.width,
    height: snapped.height,
  };
}

export function shouldKeepAspectRatio(
  elements: readonly CanvasElement[],
): boolean {
  return (
    elements.length > 0 &&
    elements.every(element => element.preserveAspectRatio !== false)
  );
}

// eslint-disable-next-line complexity
export function getTransformPatch(
  node: TransformableNode,
  element?: CanvasElement,
): Partial<CanvasElement> {
  const rawScaleX = node.scaleX();
  const rawScaleY = node.scaleY();
  const nodeWidth = node.width();
  const nodeHeight = node.height();
  const hasWidth = Number.isFinite(nodeWidth) && nodeWidth > 0;
  const hasHeight = Number.isFinite(nodeHeight) && nodeHeight > 0;
  // I Group Konva (BUTTON/GROUP/CONTAINER/fallback immagini) non espongono
  // width()/height(): usiamo dimensione visiva di partenza * scala del nodo.
  const fallbackWidth =
    !hasWidth && element
      ? Math.abs(element.width) *
        safeScaleFactor(element.scaleX) *
        safeScaleFactor(rawScaleX)
      : null;
  const fallbackHeight =
    !hasHeight && element
      ? Math.abs(element.height) *
        safeScaleFactor(element.scaleY) *
        safeScaleFactor(rawScaleY)
      : null;
  const width = hasWidth
    ? nodeWidth * safeScaleFactor(rawScaleX)
    : fallbackWidth;
  const height = hasHeight
    ? nodeHeight * safeScaleFactor(rawScaleY)
    : fallbackHeight;

  // circle/ellipse/poligoni/stelle espongono x,y come centro: il modello
  // usa la top-left, quindi convertiamo prima di persistere (stessa regola
  // di toTopLeft usata al drag-end in ElementRenderer).
  let x = node.x();
  let y = node.y();
  if (element && CENTER_BASED_SHAPE_TYPES.has(element.shapeType ?? '')) {
    const elementWidth =
      width !== null
        ? width
        : Math.abs(element.width) * safeScaleFactor(rawScaleX);
    const elementHeight =
      height !== null
        ? height
        : Math.abs(element.height) * safeScaleFactor(rawScaleY);
    x = node.x() - elementWidth / 2;
    y = node.y() - elementHeight / 2;
  }
  const patch: Partial<CanvasElement> = {
    x,
    y,
    rotation: node.rotation(),
  };
  if (width !== null) {
    // Il resize Konva lavora con scaleX/scaleY: il modello salva invece
    // dimensioni reali e scala unitaria (il font dei testi non cambia).
    patch.width = width;
    patch.scaleX = 1;
  } else {
    patch.scaleX = rawScaleX;
  }
  if (height !== null) {
    patch.height = height;
    patch.scaleY = 1;
  } else {
    patch.scaleY = rawScaleY;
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
  guideXs: number[];
  guideYs: number[];
}

interface ResizeGuideState {
  guideXs: number[];
  guideYs: number[];
}

function sameGuideLines(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

const NO_GUIDES: number[] = [];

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
  const {
    stage,
    registerStagePointerHandlers,
    editingElementId,
    startEditingElement,
  } = useCanvasContext();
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
    guideXs: NO_GUIDES,
    guideYs: NO_GUIDES,
  });
  const [resizeGuide, setResizeGuide] = useState<ResizeGuideState>({
    guideXs: NO_GUIDES,
    guideYs: NO_GUIDES,
  });
  const [transforming, setTransforming] = useState(false);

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
        setDragGuide({ id, guideXs: NO_GUIDES, guideYs: NO_GUIDES });
        return;
      }
      const element = elements.find(el => el.id === id);
      if (!element) {
        setDragGuide({ id, guideXs: NO_GUIDES, guideYs: NO_GUIDES });
        return;
      }
      const targets = getSnapGuideTargets(visibleElements, id);
      const result = snapElementToGuides({
        x: element.x,
        y: element.y,
        width: effectiveWidth(element),
        height: effectiveHeight(element),
        pageWidth,
        pageHeight,
        targets,
      });
      setDragGuide({
        id,
        guideXs: result.guideXs,
        guideYs: result.guideYs,
      });
    },
    [snapEnabled, elements, visibleElements, pageWidth, pageHeight],
  );

  const handleElementDragMove = useCallback(
    (id: string, x: number, y: number): number | null => {
      if (!snapEnabled) {
        setDragGuide({ id, guideXs: NO_GUIDES, guideYs: NO_GUIDES });
        return null;
      }
      const element = elements.find(el => el.id === id);
      if (!element) {
        setDragGuide({ id, guideXs: NO_GUIDES, guideYs: NO_GUIDES });
        return null;
      }
      // X e Y sono indipendenti: ognuno aggancia bordi/centro alle guide
      // degli altri elementi o della pagina, con fallback griglia.
      const targets = getSnapGuideTargets(visibleElements, id);
      const result = snapElementToGuides({
        x,
        y,
        width: effectiveWidth(element),
        height: effectiveHeight(element),
        pageWidth,
        pageHeight,
        targets,
      });
      // ElementRenderer applica live solo la X (contratto esistente che
      // ritorna un numero); la Y agganciata va quindi scritta qui sul nodo.
      const node = nodeRefs.current.get(id);
      if (node) {
        // Per le shape centro-based il nodo espone il centro: riconvertiamo
        // la top-left agganciata prima di applicarla.
        node.y(
          CENTER_BASED_SHAPE_TYPES.has(element.shapeType ?? '')
            ? result.y + element.height / 2
            : result.y,
        );
      }
      setDragGuide(previous => {
        if (
          previous.id === id &&
          sameGuideLines(previous.guideXs, result.guideXs) &&
          sameGuideLines(previous.guideYs, result.guideYs)
        ) {
          return previous;
        }
        return {
          id,
          guideXs: result.guideXs,
          guideYs: result.guideYs,
        };
      });
      return result.x;
    },
    [snapEnabled, elements, visibleElements, pageWidth, pageHeight],
  );

  const handleElementDragEnd = useCallback(
    (id: string, x: number, y: number) => {
      setDragGuide({ id: null, guideXs: NO_GUIDES, guideYs: NO_GUIDES });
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
      const targets = getSnapGuideTargets(visibleElements, id);
      const result = snapElementToGuides({
        x,
        y,
        width: effectiveWidth(element),
        height: effectiveHeight(element),
        pageWidth,
        pageHeight,
        targets,
      });
      moveElement(id, result.x, result.y);
    },
    [
      snapEnabled,
      elements,
      visibleElements,
      pageWidth,
      pageHeight,
      moveElement,
    ],
  );

  const handleElementDoubleClick = useCallback(
    (id: string) => {
      const element = elements.find(el => el.id === id);
      if (!element || !isTextElementEditable(element)) {
        return;
      }
      if (!selectedIds.includes(id) || selectedIds.length > 1) {
        selectElement(id);
      }
      startEditingElement(id);
    },
    [elements, selectedIds, selectElement, startEditingElement],
  );

  const handleTransformStart = useCallback(() => {
    setTransforming(true);
    setResizeGuide(previous => {
      if (previous.guideXs.length === 0 && previous.guideYs.length === 0) {
        return previous;
      }
      return { guideXs: NO_GUIDES, guideYs: NO_GUIDES };
    });
  }, []);

  /* eslint-disable complexity */
  const handleTransformEnd = useCallback(() => {
    // L'evento transformend arriva dal nodo trasformato, non dal Transformer:
    // i nodi vanno letti dal ref del Transformer (altrimenti runtime error).
    const nodes = transformerRef.current?.nodes() ?? [];
    const updatesById = new Map<string, Partial<CanvasElement>>();
    const currentPageWidth = useProjectStore.getState().page.width;
    const currentPageHeight = useProjectStore.getState().page.height;
    const movingIds = new Set<string>(selectedIds);
    nodes.forEach(node => {
      const id = nodeToId.current.get(node);
      if (id) {
        movingIds.add(id);
      }
    });
    const snapTargets = getSnapGuideTargets(
      visibleElements,
      Array.from(movingIds),
    );

    nodes.forEach(node => {
      const id = nodeToId.current.get(node);
      if (!id) {
        return;
      }
      const prev = elements.find(element => element.id === id);
      let patch = getTransformPatch(node, prev);
      const descendantIds = collectDescendantIds(elements, id);

      if (prev && snapEnabled) {
        const prevSize = getEffectiveElementSize(prev);
        if (
          typeof patch.x === 'number' &&
          typeof patch.y === 'number' &&
          typeof patch.width === 'number' &&
          typeof patch.height === 'number'
        ) {
          const fixed = detectFixedEdges(
            {
              x: prev.x,
              y: prev.y,
              width: prevSize.width,
              height: prevSize.height,
            },
            {
              x: patch.x,
              y: patch.y,
              width: patch.width,
              height: patch.height,
            },
          );
          patch = applyResizeSnapToPatch(patch, {
            snapEnabled: true,
            pageWidth: currentPageWidth,
            pageHeight: currentPageHeight,
            preserveAspectRatio:
              keepRatio && fixed.widthChanged && fixed.heightChanged,
            fixedEdges: fixed,
            targets: snapTargets,
          });
        }
      }

      if (prev && descendantIds.size > 0) {
        // I figli sono nodi Konva piatti: per mantenere la geometria del
        // container vanno trasformati con la stessa matrice (scala+rotazione)
        // applicata al loro offset rispetto al genitore. Dimensioni e scala
        // vengono "cotte" nei figli: i font dei testi restano invariati.
        const prevSize = getEffectiveElementSize(prev);
        const newWidth =
          typeof patch.width === 'number' ? patch.width : prevSize.width;
        const newHeight =
          typeof patch.height === 'number' ? patch.height : prevSize.height;
        const ratioX = prevSize.width > 0 ? newWidth / prevSize.width : 1;
        const ratioY = prevSize.height > 0 ? newHeight / prevSize.height : 1;
        const baseX = typeof patch.x === 'number' ? patch.x : node.x();
        const baseY = typeof patch.y === 'number' ? patch.y : node.y();
        const deltaRotation = node.rotation() - prev.rotation;
        const radians = (deltaRotation * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);

        for (const child of elements) {
          if (!descendantIds.has(child.id) || child.locked) {
            continue;
          }
          const dx = (child.x - prev.x) * ratioX;
          const dy = (child.y - prev.y) * ratioY;
          const childWidth =
            child.width * safeScaleFactor(child.scaleX) * ratioX;
          const childHeight =
            child.height * safeScaleFactor(child.scaleY) * ratioY;
          updatesById.set(child.id, {
            x: baseX + dx * cos - dy * sin,
            y: baseY + dx * sin + dy * cos,
            rotation: child.rotation + deltaRotation,
            width: Math.max(1, childWidth),
            height: Math.max(1, childHeight),
            scaleX: 1,
            scaleY: 1,
          });
        }
      }

      // Konva Transformer muta direttamente scaleX/scaleY del nodo: React
      // non riapplicherebbe scale=1 perché il prop non è cambiato rispetto al
      // render precedente. Riportiamo subito i nodi alla scala unitaria; il
      // riallineamento finale con width/height è affidato al render React.
      if (typeof patch.width === 'number') {
        node.scaleX(1);
      }
      if (typeof patch.height === 'number') {
        node.scaleY(1);
      }
      // Il patch del nodo selezionato ha la precedenza su quello da discendente.
      updatesById.set(id, patch);
    });

    const updates = Array.from(updatesById, ([id, patch]) => ({ id, patch }));
    // Un solo comando di undo per l'intera trasformazione multi-selezione.
    updateElements(updates);
    setTransforming(false);
    setResizeGuide({ guideXs: NO_GUIDES, guideYs: NO_GUIDES });
  }, [
    elements,
    selectedIds,
    visibleElements,
    updateElements,
    snapEnabled,
    keepRatio,
  ]);
  /* eslint-enable complexity */

  /* eslint-disable complexity */
  const handleBoundBox = useCallback(
    (oldBox: TransformerBox, newBox: TransformerBox): TransformerBox => {
      if (!snapEnabled) {
        return newBox;
      }
      // La rotazione non viene agganciata alla griglia.
      if (Math.abs(newBox.rotation - oldBox.rotation) > 0.0001) {
        return newBox;
      }
      const scaleX =
        stage && Number.isFinite(stage.scaleX()) && stage.scaleX() !== 0
          ? Math.abs(stage.scaleX())
          : 1;
      const scaleY =
        stage && Number.isFinite(stage.scaleY()) && stage.scaleY() !== 0
          ? Math.abs(stage.scaleY())
          : 1;
      const panX = stage?.x() ?? 0;
      const panY = stage?.y() ?? 0;
      const oldLogical = {
        x: (oldBox.x - panX) / scaleX,
        y: (oldBox.y - panY) / scaleY,
        width: oldBox.width / scaleX,
        height: oldBox.height / scaleY,
      };
      const newLogical = {
        x: (newBox.x - panX) / scaleX,
        y: (newBox.y - panY) / scaleY,
        width: newBox.width / scaleX,
        height: newBox.height / scaleY,
      };
      const fixed = detectFixedEdges(oldLogical, newLogical);
      const movingIds = new Set<string>(selectedIds);
      for (const node of transformerRef.current?.nodes() ?? []) {
        const id = nodeToId.current.get(node);
        if (id) {
          movingIds.add(id);
        }
      }
      const targets = getSnapGuideTargets(
        visibleElements,
        Array.from(movingIds),
      );
      const snapped = snapResizeBoxToGuides({
        x: newLogical.x,
        y: newLogical.y,
        width: newLogical.width,
        height: newLogical.height,
        pageWidth,
        pageHeight,
        preserveAspectRatio:
          keepRatio && fixed.widthChanged && fixed.heightChanged,
        fixedEdges: fixed,
        targets,
      });
      setResizeGuide(previous => {
        if (
          sameGuideLines(previous.guideXs, snapped.guideXs) &&
          sameGuideLines(previous.guideYs, snapped.guideYs)
        ) {
          return previous;
        }
        return { guideXs: snapped.guideXs, guideYs: snapped.guideYs };
      });
      return {
        ...newBox,
        x: panX + snapped.x * scaleX,
        y: panY + snapped.y * scaleY,
        width: snapped.width * scaleX,
        height: snapped.height * scaleY,
      };
    },
    [
      snapEnabled,
      stage,
      pageWidth,
      pageHeight,
      keepRatio,
      selectedIds,
      visibleElements,
    ],
  );
  /* eslint-enable complexity */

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

  useEffect(() => {
    // Dopo il bake di width/height (scale=1) o modifiche da Inspector la
    // cache del Transformer può restare sul box precedente: forziamo il
    // riallineamento degli anchor al commit React.
    if (transformerNodes.length > 0) {
      transformerRef.current?.forceUpdate();
    }
  }, [elements, selectedIds, editingElementId, transformerNodes.length]);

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
    const isInteracting = dragGuide.id !== null || transforming;
    // A riposo colonne e righe si vedono solo con la griglia attiva; durante
    // drag/resize (con snap attivo) compaiono come riferimento, poi spariscono.
    if ((!grid && !(isInteracting && snapEnabled)) || pageWidth <= 0) {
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
    const activeGuides = dragGuide.id !== null ? dragGuide : resizeGuide;
    const { guideXs, guideYs } = activeGuides;
    if (guideXs.length === 0 && guideYs.length === 0) {
      return null;
    }
    const width = pageWidth > 0 ? pageWidth : stage ? stage.width() : 0;
    return (
      <>
        {guideXs.map((guideX, index) => (
          <Line
            key={`snap-guide-vertical-${index}-${guideX}`}
            name="snap-guide-vertical"
            points={[guideX, 0, guideX, gridHeight]}
            stroke={selectionColor}
            strokeWidth={2}
            dash={[6, 4]}
            listening={false}
          />
        ))}
        {guideYs.map((guideY, index) => (
          <Line
            key={`snap-guide-horizontal-${index}-${guideY}`}
            name="snap-guide-horizontal"
            points={[0, guideY, width, guideY]}
            stroke={selectionColor}
            strokeWidth={2}
            dash={[6, 4]}
            listening={false}
          />
        ))}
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
        onDoubleClick={handleElementDoubleClick}
        onDragStart={handleElementDragStart}
        onDragMove={handleElementDragMove}
        onDragEnd={handleElementDragEnd}
        editing={editingElementId === element.id}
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
        enabled={transformerNodes.length > 0 && editingElementId === null}
        resizeEnabled={editingElementId === null}
        rotateEnabled={editingElementId === null}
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
        boundBoxFunc={handleBoundBox}
        onTransformStart={handleTransformStart}
        onTransformEnd={handleTransformEnd}
      />
      {renderSelection()}
    </Layer>
  );
}
