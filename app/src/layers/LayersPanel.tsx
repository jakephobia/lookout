import {
  type CSSProperties,
  type DragEvent,
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useProjectStore } from '../store/useProjectStore';
import {
  buildElementMap,
  collectDescendantIds,
  getElementAncestors,
  getElementDepth,
} from '../utils/elementTree';
import { analyzeVerticalGaps } from '../utils/verticalCompaction';
import { type CanvasElement, type ElementType } from '../store/types';
import {
  Button,
  Icon,
  IconButton,
  Input,
  Swatch,
  type IconName,
} from '../components/ui';

const LAYER_CHECK_ICON_SIZE = 13;
const LAYER_CONTROL_ICON_SIZE = 14;
const LAYER_REORDER_ICON_SIZE = 13;
const LAYER_LABEL_MAX_LENGTH = 22;
const LAYER_ROW_HEIGHT = 30;

const LAYER_ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'row',
  alignItems: 'center',
  flexWrap: 'nowrap',
  gap: '2px',
  height: `${LAYER_ROW_HEIGHT}px`,
  minHeight: `${LAYER_ROW_HEIGHT}px`,
  maxHeight: `${LAYER_ROW_HEIGHT}px`,
  padding: '0 var(--space-1)',
  minWidth: 0,
  maxWidth: '100%',
  width: '100%',
  boxSizing: 'border-box',
  overflow: 'hidden',
  whiteSpace: 'nowrap',
};

const LAYER_CONTROL_STYLE: CSSProperties = {
  width: '22px',
  height: '22px',
  minWidth: '22px',
  minHeight: '22px',
  flexShrink: 0,
};

const LAYER_REORDER_CONTROL_STYLE: CSSProperties = {
  width: '18px',
  height: '18px',
  minWidth: '18px',
  minHeight: '18px',
  flexShrink: 0,
};

const LAYER_REORDER_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '1px',
  flexShrink: 0,
  flexWrap: 'nowrap',
};

const LAYERS_SCROLL_STYLE: CSSProperties = {
  flex: '1 1 auto',
  minHeight: 0,
  overflowY: 'auto',
  overflowX: 'hidden',
  paddingRight: '2px',
};

const LAYER_TYPE_LABELS: Record<ElementType, string> = {
  TEXT: 'Testo',
  IMAGE: 'Immagine',
  SHAPE: 'Forma',
  BUTTON: 'Pulsante',
  DIVIDER: 'Separatore',
  GROUP: 'Gruppo',
  CONTAINER: 'Contenitore',
};

const TYPE_PREVIEW_FALLBACK: Record<ElementType, string> = {
  TEXT: 'var(--color-primary-900)',
  IMAGE: 'var(--color-secondary-100)',
  SHAPE: 'var(--color-primary-100)',
  BUTTON: 'var(--color-accent-600)',
  DIVIDER: 'var(--color-primary-400)',
  GROUP: 'var(--color-primary-100)',
  CONTAINER: 'var(--color-primary-100)',
};

type DropPosition = 'before' | 'after';

interface DropTarget {
  id: string;
  position: DropPosition;
}

interface ReorderAvailability {
  upDisabled: boolean;
  downDisabled: boolean;
  topDisabled: boolean;
  bottomDisabled: boolean;
}

function selectValue<T>(condition: boolean, whenTrue: T, whenFalse: T): T {
  return condition ? whenTrue : whenFalse;
}

function layerName(element: {
  label?: string;
  text?: string;
  content?: string;
}): string {
  const name = element.label || element.text || element.content || '';
  return name.trim();
}

function elementLabel(element: {
  type: ElementType;
  id: string;
  label?: string;
  text?: string;
  content?: string;
}): string {
  const typeName = LAYER_TYPE_LABELS[element.type];
  const name = layerName(element);
  const preview =
    name.length > LAYER_LABEL_MAX_LENGTH
      ? `${name.slice(0, LAYER_LABEL_MAX_LENGTH)}…`
      : name;
  return preview.length > 0
    ? `${typeName} · ${preview}`
    : `${typeName} · ${element.id.slice(0, 4)}`;
}

function matchesLayerQuery(element: CanvasElement, query: string): boolean {
  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedQuery.length === 0) {
    return true;
  }
  const searchable = [
    elementLabel(element),
    element.type,
    LAYER_TYPE_LABELS[element.type],
    element.id,
    element.label ?? '',
    element.text ?? '',
    element.content ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return searchable.includes(normalizedQuery);
}

function previewColorOf(element: CanvasElement): string {
  const fallback = TYPE_PREVIEW_FALLBACK[element.type];
  switch (element.type) {
    case 'TEXT':
      return element.color ?? fallback;
    case 'DIVIDER':
      return element.stroke ?? fallback;
    case 'BUTTON':
      return element.fill ?? element.color ?? fallback;
    default:
      return element.fill ?? fallback;
  }
}

function LayerPreview({ element }: { element: CanvasElement }) {
  if (element.type === 'IMAGE' && element.imageSrc) {
    return (
      <img
        src={element.imageSrc}
        alt=""
        aria-hidden="true"
        data-layer-preview="image"
        className="ui-layer-preview"
        style={{
          width: 'var(--space-4)',
          height: 'var(--space-4)',
          flexShrink: 0,
          objectFit: 'cover',
          backgroundColor: 'var(--color-neutral-0)',
          border: 'var(--border-width-1) solid var(--color-primary-300)',
          borderRadius: 'var(--radius-sm)',
        }}
      />
    );
  }
  return (
    <Swatch
      color={previewColorOf(element)}
      size="sm"
      className="ui-layer-preview"
    />
  );
}

function DropIndicator({ position }: { position: DropPosition }) {
  return (
    <span
      data-layer-drop-indicator={position}
      aria-hidden="true"
      style={{
        display: 'block',
        height: 'var(--border-width-2)',
        margin: 'var(--space-1) 0',
        backgroundColor: 'var(--color-accent-600)',
        borderRadius: 'var(--radius-pill)',
      }}
    />
  );
}

function getReorderAvailability(
  elements: CanvasElement[],
  element: CanvasElement,
): ReorderAvailability {
  const index = elements.findIndex(item => item.id === element.id);
  const previous = elements[index - 1];
  const next = elements[index + 1];
  const descendants = collectDescendantIds(elements, element.id);
  const locked = element.locked;
  return {
    upDisabled: locked || !next || descendants.has(next.id),
    downDisabled: locked || !previous || descendants.has(previous.id),
    topDisabled:
      locked || descendants.size > 0 || index === elements.length - 1,
    bottomDisabled: locked || index === 0,
  };
}

function sameElementOrder(
  current: CanvasElement[],
  ordered: CanvasElement[],
): boolean {
  if (current.length !== ordered.length) {
    return false;
  }
  return current.every((element, index) => element.id === ordered[index]?.id);
}

function findLastIndexInSet(
  elements: CanvasElement[],
  ids: Set<string>,
): number {
  let lastIndex = -1;
  for (let index = 0; index < elements.length; index += 1) {
    const element = elements[index];
    if (element && ids.has(element.id)) {
      lastIndex = index;
    }
  }
  return lastIndex;
}

function insertionIndexFor(
  elements: CanvasElement[],
  rest: CanvasElement[],
  target: CanvasElement,
  position: DropPosition,
): number {
  const targetIndex = rest.findIndex(element => element.id === target.id);
  if (targetIndex < 0) {
    return -1;
  }
  if (position === 'before') {
    return targetIndex;
  }
  const targetIds = new Set([
    target.id,
    ...collectDescendantIds(elements, target.id),
  ]);
  return findLastIndexInSet(rest, targetIds) + 1;
}

interface DragPair {
  dragged: CanvasElement;
  target: CanvasElement;
}

function findDragPair(
  elements: CanvasElement[],
  draggedId: string,
  targetId: string,
): DragPair | null {
  if (draggedId === targetId) {
    return null;
  }
  const dragged = elements.find(element => element.id === draggedId);
  if (!dragged) {
    return null;
  }
  const target = elements.find(element => element.id === targetId);
  if (!target) {
    return null;
  }
  return { dragged, target };
}

function isSiblingDropAllowed({ dragged, target }: DragPair): boolean {
  return (
    !dragged.locked &&
    !target.locked &&
    (dragged.parentId ?? null) === (target.parentId ?? null)
  );
}

/**
 * Calcola l'ordine completo degli elementi per `reorderElements` spostando
 * l'elemento trascinato (con il suo sottoalbero) prima o dopo il bersaglio,
 * mantenendo invariati i legami di parentela esistenti.
 */
function buildReorderedIds(
  elements: CanvasElement[],
  draggedId: string,
  targetId: string,
  position: DropPosition,
): string[] | null {
  const pair = findDragPair(elements, draggedId, targetId);
  if (!pair || !isSiblingDropAllowed(pair)) {
    return null;
  }
  const { dragged, target } = pair;
  const subtreeIds = new Set([
    dragged.id,
    ...collectDescendantIds(elements, dragged.id),
  ]);
  if (subtreeIds.has(target.id)) {
    return null;
  }
  const block = elements.filter(element => subtreeIds.has(element.id));
  const rest = elements.filter(element => !subtreeIds.has(element.id));
  const insertionIndex = insertionIndexFor(elements, rest, target, position);
  if (insertionIndex < 0) {
    return null;
  }
  const ordered = [
    ...rest.slice(0, insertionIndex),
    ...block,
    ...rest.slice(insertionIndex),
  ];
  return sameElementOrder(elements, ordered)
    ? null
    : ordered.map(element => element.id);
}

function resolveDropPosition(event: DragEvent<HTMLDivElement>): DropPosition {
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.height <= 0) {
    return 'before';
  }
  const midpoint = rect.top + rect.height / 2;
  return event.clientY < midpoint ? 'before' : 'after';
}

interface LayerRowProps {
  element: CanvasElement;
  selectedIds: string[];
  moveElementUp: (id: string) => void;
  moveElementDown: (id: string) => void;
  moveToTop: (id: string) => void;
  moveToBottom: (id: string) => void;
  toggleLock: (id: string) => void;
  toggleVisibility: (id: string) => void;
  deleteElement: (id: string) => void;
  selectElement: (id: string) => void;
  upDisabled: boolean;
  downDisabled: boolean;
  topDisabled: boolean;
  bottomDisabled: boolean;
  deleteDisabled: boolean;
  isDragging: boolean;
  dropPosition: DropPosition | null;
  onDragStart: (
    event: DragEvent<HTMLDivElement>,
    element: CanvasElement,
  ) => void;
  onDragOver: (
    event: DragEvent<HTMLDivElement>,
    element: CanvasElement,
  ) => void;
  onDragLeave: (
    event: DragEvent<HTMLDivElement>,
    element: CanvasElement,
  ) => void;
  onDrop: (event: DragEvent<HTMLDivElement>, element: CanvasElement) => void;
  onDragEnd: () => void;
}

function LayerRow({
  element,
  selectedIds,
  moveElementUp,
  moveElementDown,
  moveToTop,
  moveToBottom,
  toggleLock,
  toggleVisibility,
  deleteElement,
  selectElement,
  upDisabled,
  downDisabled,
  topDisabled,
  bottomDisabled,
  deleteDisabled,
  isDragging,
  dropPosition,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: LayerRowProps) {
  const zIndex = element.zIndex + 1;
  const isSelected = selectedIds.includes(element.id);
  const locked = element.locked;
  const visible = element.visible;

  const listBackground = selectValue(
    isSelected,
    'var(--color-accent-100)',
    'var(--color-neutral-0)',
  );
  const listBorder = selectValue(
    isSelected,
    'var(--border-width-2) solid var(--color-accent-600)',
    'var(--border-width-1) solid var(--color-primary-200)',
  );
  const textColor = selectValue(
    visible,
    'var(--color-primary-900)',
    'var(--state-disabled)',
  );
  const textOpacity = selectValue(visible, 1, 0.5);
  const visibilityIcon: IconName = selectValue(visible, 'eye', 'eye-off');
  const visibilityTone = selectValue<'accent' | 'muted'>(
    visible,
    'accent',
    'muted',
  );
  const visibilityLabel = selectValue(
    visible,
    'Nascondi elemento',
    'Mostra elemento',
  );
  const lockIcon: IconName = selectValue(locked, 'lock', 'lock-open');
  const lockLabel = selectValue(locked, 'Sblocca elemento', 'Blocca elemento');

  return (
    <>
      {dropPosition === 'before' ? <DropIndicator position="before" /> : null}
      <div
        data-layer-id={element.id}
        data-dragging={isDragging}
        draggable={!locked}
        onDragStart={event => onDragStart(event, element)}
        onDragOver={event => onDragOver(event, element)}
        onDragLeave={event => onDragLeave(event, element)}
        onDrop={event => onDrop(event, element)}
        onDragEnd={onDragEnd}
        className="ui-layer-row"
        style={{
          ...LAYER_ROW_STYLE,
          borderRadius: 'var(--radius-sm)',
          backgroundColor: listBackground,
          border: listBorder,
          opacity: isDragging ? 0.5 : 1,
          cursor: locked ? 'default' : 'grab',
        }}
      >
        <Button
          variant="ghost"
          className="ui-layer-select"
          data-selected={isSelected}
          aria-label={`Seleziona ${elementLabel(element)}`}
          aria-pressed={isSelected}
          style={LAYER_CONTROL_STYLE}
          onClick={() => selectElement(element.id)}
        >
          {isSelected ? (
            <Icon name="check" size={LAYER_CHECK_ICON_SIZE} />
          ) : null}
        </Button>
        <span
          style={{
            display: 'inline-flex',
            flexShrink: 0,
            opacity: textOpacity,
          }}
        >
          <LayerPreview element={element} />
        </span>
        <span
          data-layer-label
          title={elementLabel(element)}
          style={{
            flex: '1 1 0',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontSize: 'var(--text-xs)',
            lineHeight: 1.2,
            color: textColor,
            opacity: textOpacity,
          }}
        >
          {elementLabel(element)}
        </span>
        <span
          aria-hidden="true"
          title={`Ordine ${zIndex}`}
          style={{
            flexShrink: 0,
            fontSize: 'var(--text-xs)',
            fontVariantNumeric: 'tabular-nums',
            color: 'var(--color-primary-700)',
          }}
        >
          #{zIndex}
        </span>
        <IconButton
          label={visibilityLabel}
          icon={visibilityIcon}
          iconSize={LAYER_CONTROL_ICON_SIZE}
          tone={visibilityTone}
          disabled={locked}
          style={LAYER_CONTROL_STYLE}
          onClick={() => toggleVisibility(element.id)}
        />
        <IconButton
          label={lockLabel}
          icon={lockIcon}
          iconSize={LAYER_CONTROL_ICON_SIZE}
          pressed={locked}
          tone={locked ? 'danger' : 'default'}
          style={LAYER_CONTROL_STYLE}
          onClick={() => toggleLock(element.id)}
        />
        <div
          role="group"
          aria-label={`Riordina ${elementLabel(element)}`}
          style={LAYER_REORDER_STYLE}
        >
          <IconButton
            label="Porta in fondo"
            icon="move-bottom"
            iconSize={LAYER_REORDER_ICON_SIZE}
            disabled={bottomDisabled}
            style={LAYER_REORDER_CONTROL_STYLE}
            onClick={() => moveToBottom(element.id)}
          />
          <IconButton
            label="Sposta giù"
            icon="move-down"
            iconSize={LAYER_REORDER_ICON_SIZE}
            disabled={downDisabled}
            style={LAYER_REORDER_CONTROL_STYLE}
            onClick={() => moveElementDown(element.id)}
          />
          <IconButton
            label="Sposta su"
            icon="move-up"
            iconSize={LAYER_REORDER_ICON_SIZE}
            disabled={upDisabled}
            style={LAYER_REORDER_CONTROL_STYLE}
            onClick={() => moveElementUp(element.id)}
          />
          <IconButton
            label="Porta in cima"
            icon="move-top"
            iconSize={LAYER_REORDER_ICON_SIZE}
            disabled={topDisabled}
            style={LAYER_REORDER_CONTROL_STYLE}
            onClick={() => moveToTop(element.id)}
          />
        </div>
        <IconButton
          label="Elimina livello"
          icon="x-circle"
          iconSize={LAYER_CONTROL_ICON_SIZE}
          tone="danger"
          disabled={deleteDisabled}
          style={LAYER_CONTROL_STYLE}
          onClick={() => deleteElement(element.id)}
        />
      </div>
      {dropPosition === 'after' ? <DropIndicator position="after" /> : null}
    </>
  );
}

export function LayersPanel() {
  const {
    elements,
    selectedIds,
    moveElementUp,
    moveElementDown,
    moveToTop,
    moveToBottom,
    updateElement,
    deleteElement,
    reorderElements,
    selectElement,
    compactVerticalGaps,
  } = useProjectStore();

  const [filterQuery, setFilterQuery] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [compactionFeedback, setCompactionFeedback] = useState<{
    message: string;
    type: 'info' | 'success';
  } | null>(null);
  const draggedIdRef = useRef<string | null>(null);
  const dropTargetRef = useRef<DropTarget | null>(null);
  const compactionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (compactionTimerRef.current !== null) {
        clearTimeout(compactionTimerRef.current);
      }
    },
    [],
  );

  const hasGaps = useMemo(
    () =>
      analyzeVerticalGaps(elements, {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: false,
      }).length > 0,
    [elements],
  );

  const handleCompactVerticalGaps = useCallback(() => {
    const result = compactVerticalGaps();
    setCompactionFeedback({
      message:
        result.gapsFixed > 0
          ? `Compattati ${result.gapsFixed} spazio/i vuoto/i (spostati ${result.shiftedPx} px).`
          : 'Nessuno spazio vuoto rilevato.',
      type: result.gapsFixed > 0 ? 'success' : 'info',
    });
    if (compactionTimerRef.current !== null) {
      clearTimeout(compactionTimerRef.current);
    }
    compactionTimerRef.current = setTimeout(() => {
      compactionTimerRef.current = null;
      setCompactionFeedback(null);
    }, 4000);
  }, [compactVerticalGaps]);

  const toggleLock = useCallback(
    (id: string) => {
      const element = elements.find(el => el.id === id);
      if (!element) {
        return;
      }
      updateElement(id, { locked: !element.locked });
    },
    [elements, updateElement],
  );

  const toggleVisibility = useCallback(
    (id: string) => {
      const element = elements.find(el => el.id === id);
      if (!element) {
        return;
      }
      updateElement(id, { visible: !element.visible });
    },
    [elements, updateElement],
  );

  const map = useMemo(() => buildElementMap(elements), [elements]);

  const childrenByParent = useMemo(() => {
    const children = new Map<string, string[]>();
    for (const element of elements) {
      if (!element.parentId || !map.has(element.parentId)) {
        continue;
      }
      const siblings = children.get(element.parentId);
      if (siblings) {
        siblings.push(element.id);
      } else {
        children.set(element.parentId, [element.id]);
      }
    }
    return children;
  }, [elements, map]);

  const depthOf = useCallback(
    (id: string): number => {
      const element = map.get(id);
      return element ? getElementDepth(element, map) : 0;
    },
    [map],
  );

  const rootIds = useMemo(
    () =>
      elements
        .filter(element => !element.parentId || !map.has(element.parentId))
        .map(element => element.id),
    [elements, map],
  );

  const visibleIds = useMemo(() => {
    if (filterQuery.trim().length === 0) {
      return null;
    }
    const matched = new Set<string>();
    for (const element of elements) {
      if (matchesLayerQuery(element, filterQuery)) {
        matched.add(element.id);
      }
    }
    for (const id of Array.from(matched)) {
      const element = map.get(id);
      if (!element) {
        continue;
      }
      for (const ancestor of getElementAncestors(element, map)) {
        matched.add(ancestor.id);
      }
    }
    return matched;
  }, [elements, filterQuery, map]);

  function commitDropTarget(nextDropTarget: DropTarget | null): void {
    const current = dropTargetRef.current;
    const unchanged =
      current === nextDropTarget ||
      (current !== null &&
        nextDropTarget !== null &&
        current.id === nextDropTarget.id &&
        current.position === nextDropTarget.position);
    if (unchanged) {
      return;
    }
    dropTargetRef.current = nextDropTarget;
    setDropTarget(nextDropTarget);
  }

  function clearDragState(): void {
    draggedIdRef.current = null;
    dropTargetRef.current = null;
    setDraggedId(null);
    setDropTarget(null);
  }

  function handleDragStart(
    event: DragEvent<HTMLDivElement>,
    element: CanvasElement,
  ): void {
    if (element.locked) {
      event.preventDefault();
      return;
    }
    draggedIdRef.current = element.id;
    setDraggedId(element.id);
    const transfer = event.dataTransfer;
    if (transfer) {
      transfer.effectAllowed = 'move';
      transfer.setData('text/plain', element.id);
    }
  }

  function handleDragOver(
    event: DragEvent<HTMLDivElement>,
    element: CanvasElement,
  ): void {
    const activeDragId = draggedIdRef.current;
    if (!activeDragId) {
      return;
    }
    const position = resolveDropPosition(event);
    const orderedIds = buildReorderedIds(
      elements,
      activeDragId,
      element.id,
      position,
    );
    if (!orderedIds) {
      commitDropTarget(null);
      return;
    }
    event.preventDefault();
    const transfer = event.dataTransfer;
    if (transfer) {
      transfer.dropEffect = 'move';
    }
    commitDropTarget({ id: element.id, position });
  }

  function handleDragLeave(
    event: DragEvent<HTMLDivElement>,
    element: CanvasElement,
  ): void {
    const related = event.relatedTarget;
    if (related instanceof Node && event.currentTarget.contains(related)) {
      return;
    }
    const current = dropTargetRef.current;
    if (current && current.id === element.id) {
      commitDropTarget(null);
    }
  }

  function handleDrop(
    event: DragEvent<HTMLDivElement>,
    element: CanvasElement,
  ): void {
    event.preventDefault();
    const activeDragId = draggedIdRef.current;
    const storedTarget = dropTargetRef.current;
    const position =
      storedTarget && storedTarget.id === element.id
        ? storedTarget.position
        : resolveDropPosition(event);
    clearDragState();
    if (!activeDragId) {
      return;
    }
    const orderedIds = buildReorderedIds(
      elements,
      activeDragId,
      element.id,
      position,
    );
    if (!orderedIds) {
      return;
    }
    reorderElements(orderedIds);
  }

  function renderTreeItem(element: CanvasElement): ReactElement {
    const depth = depthOf(element.id) - 1;
    const childIds = (childrenByParent.get(element.id) ?? []).filter(
      id => visibleIds === null || visibleIds.has(id),
    );
    const children = childIds.flatMap(id => {
      const child = map.get(id);
      return child ? [child] : [];
    });
    const availability = getReorderAvailability(elements, element);
    const dropPosition =
      dropTarget?.id === element.id ? dropTarget.position : null;
    return (
      <li
        key={element.id}
        role="treeitem"
        aria-level={depth + 1}
        aria-selected={selectedIds.includes(element.id)}
        style={{
          margin: 0,
          padding: 0,
          listStyle: 'none',
        }}
      >
        <LayerRow
          element={element}
          selectedIds={selectedIds}
          moveElementUp={moveElementUp}
          moveElementDown={moveElementDown}
          moveToTop={moveToTop}
          moveToBottom={moveToBottom}
          toggleLock={toggleLock}
          toggleVisibility={toggleVisibility}
          deleteElement={deleteElement}
          selectElement={selectElement}
          upDisabled={availability.upDisabled}
          downDisabled={availability.downDisabled}
          topDisabled={availability.topDisabled}
          bottomDisabled={availability.bottomDisabled}
          deleteDisabled={element.locked}
          isDragging={draggedId === element.id}
          dropPosition={dropPosition}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onDragEnd={clearDragState}
        />
        {children.length > 0 && (
          <ul
            role="group"
            style={{
              margin: 0,
              paddingLeft: 'var(--space-2)',
              listStyle: 'none',
              borderLeft:
                'var(--border-width-1) solid var(--color-primary-100)',
            }}
          >
            {children.map(renderTreeItem)}
          </ul>
        )}
      </li>
    );
  }

  function renderLayersContent() {
    const emptyMessageStyle = {
      margin: 0,
      color: 'var(--color-primary-500)',
      fontSize: 'var(--text-xs)',
    };
    if (elements.length === 0) {
      return <p style={emptyMessageStyle}>Nessun elemento</p>;
    }
    const visibleRoots = rootIds.filter(
      id => visibleIds === null || visibleIds.has(id),
    );
    if (visibleRoots.length === 0) {
      return (
        <p role="status" style={emptyMessageStyle}>
          Nessun livello corrisponde alla ricerca.
        </p>
      );
    }
    return (
      <ul
        role="tree"
        aria-labelledby="layers-title"
        style={{
          margin: 0,
          padding: 0,
          listStyle: 'none',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-1)',
        }}
      >
        {visibleRoots.map(id => {
          const element = map.get(id);
          return element ? renderTreeItem(element) : null;
        })}
      </ul>
    );
  }

  return (
    <section
      aria-label="Pannello Livelli"
      style={{
        padding: 'var(--space-4)',
        fontSize: 'var(--text-sm)',
        borderRight: 'var(--border-width-1) solid var(--color-primary-200)',
        backgroundColor: 'var(--color-neutral-0)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-2)',
        minHeight: 0,
        overflow: 'hidden',
        flex: 1,
      }}
    >
      <h2
        id="layers-title"
        style={{
          margin: 0,
          fontSize: 'var(--text-md)',
          color: 'var(--color-primary-900)',
        }}
      >
        Livelli
      </h2>
      {elements.length > 0 ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
          }}
        >
          <label
            htmlFor="layers-search-field"
            className="ui-field-label"
            style={{ margin: 0 }}
          >
            Cerca livello
          </label>
          <div
            className="ui-layer-search"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-1)',
            }}
          >
            <Input
              id="layers-search-field"
              type="search"
              inputSize="sm"
              block
              value={filterQuery}
              placeholder="Nome o tipo"
              aria-label="Cerca livello per nome o tipo"
              onChange={event => setFilterQuery(event.target.value)}
            />
            {filterQuery.length > 0 ? (
              <IconButton
                label="Cancella ricerca"
                icon="close"
                iconSize={14}
                onClick={() => setFilterQuery('')}
              />
            ) : null}
          </div>
        </div>
      ) : null}
      {elements.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
          }}
        >
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCompactVerticalGaps}
            disabled={!hasGaps}
            aria-label="Compatta spazi vuoti"
            title={
              hasGaps
                ? 'Compatta spazi vuoti tra i blocchi di elementi'
                : 'Nessuno spazio vuoto rilevato'
            }
          >
            <Icon name="refresh" size={14} />
            <span>Compatta spazi vuoti</span>
          </Button>
          {compactionFeedback && (
            <p
              role="status"
              aria-live="polite"
              style={{
                margin: 0,
                padding: 'var(--space-1) var(--space-2)',
                fontSize: 'var(--text-xs)',
                lineHeight: 1.4,
                color:
                  compactionFeedback.type === 'success'
                    ? 'var(--safe-green-text)'
                    : 'var(--safe-yellow-text)',
                backgroundColor:
                  compactionFeedback.type === 'success'
                    ? 'var(--safe-green-bg)'
                    : 'var(--safe-yellow-bg)',
                border: `1px solid ${
                  compactionFeedback.type === 'success'
                    ? 'var(--safe-green)'
                    : 'var(--safe-yellow)'
                }`,
                borderRadius: 'var(--radius-md)',
              }}
            >
              {compactionFeedback.message}
            </p>
          )}
        </div>
      )}
      <div
        data-layers-scroll
        className="ui-layers-scroll lookout-scrollbar-thin"
        style={LAYERS_SCROLL_STYLE}
      >
        {renderLayersContent()}
      </div>
    </section>
  );
}
