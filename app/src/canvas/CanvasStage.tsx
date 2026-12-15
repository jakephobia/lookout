import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Stage } from 'react-konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { Stage as KonvaStage } from 'konva/lib/Stage';
import Konva from 'konva';
import { isEditableTarget } from '../utils/dom';
import type { CanvasDropContext } from '../hooks/useElementDrag';
import { useDesignTokens } from '../design/useDesignTokens';
import { PageHeightHandle } from './PageHeightHandle';
import { InlineTextEditor } from './InlineTextEditor';

export interface CanvasStagePointerHandlers {
  onStagePointerDown: (e: KonvaEventObject<PointerEvent>) => void;
  onStagePointerMove: (e: KonvaEventObject<PointerEvent>) => void;
  onStagePointerUp: (e: KonvaEventObject<PointerEvent>) => void;
}

export interface CanvasContextValue {
  stage: Konva.Stage | null;
  registerStagePointerHandlers: (handlers: CanvasStagePointerHandlers) => void;
  editingElementId: string | null;
  startEditingElement: (id: string) => void;
}

const CanvasContext = createContext<CanvasContextValue | null>(null);

export function useCanvasContext(): CanvasContextValue {
  const context = useContext(CanvasContext);
  if (!context) {
    throw new Error('useCanvasContext must be used within CanvasStage');
  }
  return context;
}

interface CanvasStageProps {
  width: number;
  height: number;
  zoom: number;
  children: ReactNode;
  onDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: (
    e: React.DragEvent<HTMLDivElement>,
    context: CanvasDropContext,
  ) => void;
}

interface PanStart {
  clientX: number;
  clientY: number;
  stageX: number;
  stageY: number;
}

export function CanvasStage({
  width,
  height,
  zoom,
  children,
  onDragOver,
  onDrop,
}: CanvasStageProps) {
  // W20 (D18) — Lo zoom scala insieme contenuto e foglio: il canvas cresce
  // con la pagina, la scala resta lo zoom e le coordinate degli elementi
  // restano logiche (nessun clipping a destra o in basso).
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  // ceil: il canvas non deve mai essere più piccolo del contenuto scalato
  // (un arrotondamento per difetto taglierebbe una frazione di pixel).
  const stageWidth = Math.max(1, Math.ceil(width * safeZoom));
  const stageHeight = Math.max(1, Math.ceil(height * safeZoom));

  const stageRef = useRef<KonvaStage | null>(null);
  const [stage, setStage] = useState<Konva.Stage | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<PanStart | null>(null);
  const [isSpaceDown, setIsSpaceDown] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [handlers, setHandlers] = useState<CanvasStagePointerHandlers | null>(
    null,
  );
  const [editingElementId, setEditingElementId] = useState<string | null>(null);

  const startEditingElement = useCallback((id: string) => {
    setEditingElementId(id);
  }, []);

  const stopEditingElement = useCallback(() => {
    setEditingElementId(null);
  }, []);

  const registerStagePointerHandlers = useCallback(
    (next: CanvasStagePointerHandlers) => {
      setHandlers(next);
    },
    [],
  );

  const handleDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      setIsDragOver(true);
      onDragOver?.(event);
    },
    [onDragOver],
  );

  const handleDragLeave = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      const relatedTarget = event.relatedTarget;
      if (
        relatedTarget instanceof Node &&
        event.currentTarget.contains(relatedTarget)
      ) {
        return;
      }
      setIsDragOver(false);
    },
    [],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      setIsDragOver(false);
      const currentStage = stageRef.current;
      const rect =
        currentStage?.container().getBoundingClientRect() ??
        event.currentTarget.getBoundingClientRect();
      onDrop?.(event, {
        left: rect.left,
        top: rect.top,
        stageX: currentStage?.x() ?? 0,
        stageY: currentStage?.y() ?? 0,
        scaleX: currentStage?.scaleX() ?? safeZoom,
        scaleY: currentStage?.scaleY() ?? safeZoom,
      });
    },
    [onDrop, safeZoom],
  );

  const contextValue = useMemo(
    () => ({
      stage,
      registerStagePointerHandlers,
      editingElementId,
      startEditingElement,
    }),
    [
      stage,
      registerStagePointerHandlers,
      editingElementId,
      startEditingElement,
    ],
  );

  const tokens = useDesignTokens();
  const { canvasBackground, shadow: canvasShadow } = tokens;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.code === 'Space' &&
        !isSpaceDown &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        setIsSpaceDown(true);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        setIsSpaceDown(false);
      }
    };
    const resetPanState = () => {
      setIsSpaceDown(false);
      setIsPanning(false);
      setPanStart(null);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', resetPanState);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', resetPanState);
    };
  }, [isSpaceDown]);

  // Se il rilascio del puntatore avviene fuori dallo stage, il pan non deve
  // restare agganciato al mouse.
  useEffect(() => {
    if (!isPanning) {
      return;
    }
    const stopPanning = () => {
      setIsPanning(false);
      setPanStart(null);
    };
    window.addEventListener('pointerup', stopPanning);
    window.addEventListener('pointercancel', stopPanning);
    return () => {
      window.removeEventListener('pointerup', stopPanning);
      window.removeEventListener('pointercancel', stopPanning);
    };
  }, [isPanning]);

  const handlePointerDown = useCallback(
    (e: KonvaEventObject<PointerEvent>) => {
      if (isSpaceDown && e.target === stageRef.current) {
        const currentStage = stageRef.current;
        if (!currentStage) {
          return;
        }
        setIsPanning(true);
        setPanStart({
          clientX: e.evt.clientX,
          clientY: e.evt.clientY,
          stageX: currentStage.x(),
          stageY: currentStage.y(),
        });
        return;
      }
      handlers?.onStagePointerDown?.(e);
    },
    [isSpaceDown, handlers],
  );

  const handlePointerMove = useCallback(
    (e: KonvaEventObject<PointerEvent>) => {
      if (isPanning && panStart && stageRef.current) {
        const currentStage = stageRef.current;
        const dx = e.evt.clientX - panStart.clientX;
        const dy = e.evt.clientY - panStart.clientY;
        currentStage.x(panStart.stageX + dx);
        currentStage.y(panStart.stageY + dy);
        currentStage.batchDraw();
        return;
      }
      handlers?.onStagePointerMove?.(e);
    },
    [isPanning, panStart, handlers],
  );

  const handlePointerUp = useCallback(
    (e: KonvaEventObject<PointerEvent>) => {
      if (isPanning) {
        setIsPanning(false);
        setPanStart(null);
        return;
      }
      handlers?.onStagePointerUp?.(e);
    },
    [isPanning, handlers],
  );

  return (
    <CanvasContext.Provider value={contextValue}>
      <div
        data-testid="canvas-dropzone"
        data-drag-over={String(isDragOver)}
        className="lookout-canvas-dropzone"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{ position: 'relative', display: 'inline-block' }}
      >
        <Stage
          ref={ref => {
            stageRef.current = ref;
            setStage(ref ?? null);
          }}
          width={stageWidth}
          height={stageHeight}
          scaleX={safeZoom}
          scaleY={safeZoom}
          pixelRatio={Math.min(Math.max(window.devicePixelRatio ?? 1, 1), 2)}
          style={{
            backgroundColor: canvasBackground,
            boxShadow: canvasShadow,
            display: 'block',
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          {children}
        </Stage>
        <InlineTextEditor
          editingElementId={editingElementId}
          onDone={stopEditingElement}
          stage={stage}
          zoom={safeZoom}
        />
        <PageHeightHandle zoom={safeZoom} bottomOffsetPx={stageHeight} />
      </div>
    </CanvasContext.Provider>
  );
}
