import {
  type CSSProperties,
  type DragEvent,
  type ReactElement,
  useCallback,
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
import {
  MAX_NESTING_LEVEL,
  type CanvasElement,
  type ElementType,
} from '../store/types';
import {
  Button,
  Icon,
  IconButton,
  Input,
  Select,
  Swatch,
  type IconName,
  type SelectOption,
} from '../components/ui';

const LAYER_CHECK_ICON_SIZE = 16;
const LAYER_CONTROL_ICON_SIZE = 16;
const LAYER_PARENT_ICON_SIZE = 12;
const LAYER_LABEL_MAX_LENGTH = 22;

const LAYER_ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  gap: 'var(--space-1)',
  padding: 'var(--space-1)',
  minWidth: 0,
  maxWidth: '100%',
  width: '100%',
  boxSizing: 'border-box',
};

const LAYER_INFO_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-1)',
  width: '100%',
  minWidth: 0,
  boxSizing: 'border-box',
};

const LAYER_ACTIONS_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-start',
  flexWrap: 'wrap',
  gap: 'var(--space-1)',
  width: '100%',
  minWidth: 0,
  boxSizing: 'border-box',
};

const LAYER_CONTROL_STYLE: CSSProperties = {
  width: 'var(--layer-control-size)',
  height: 'var(--layer-control-size)',
  minWidth: 'var(--layer-control-size)',
  minHeight: 'var(--layer-control-size)',
  flexShrink: 0,
};

const LAYER_REORDER_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '2px',
  flexShrink: 0,
  flexWrap: 'nowrap',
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
          width: 'var(--space-6)',
          height: 'var(--space-6)',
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
      size="md"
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

interface ParentSelectProps {
  element: CanvasElement;
  onParentChange: (id: string, parentId: string) => void;
  eligibleParents: CanvasElement[];
  locked: boolean;
}

function ParentSelect({
  element,
  onParentChange,
  eligibleParents,
  locked,
}: ParentSelectProps) {
  if (!(eligibleParents.length > 0 || Boolean(element.parentId))) {
    return null;
  }
  const options: SelectOption[] = [
    {
      value: '',
      label: element.parentId
        ? 'Sgancia (elemento di radice)'
        : '(nessuno — elemento di radice)',
    },
    ...eligibleParents.map(candidate => ({
      value: candidate.id,
      label: elementLabel(candidate),
    })),
  ];
  return (
    <span
      style={{
        display: 'inline-flex',
        flex: '1 1 96px',
        minWidth: 0,
        maxWidth: '100%',
      }}
    >
      <Select
        block
        options={options}
        selectSize="sm"
        value={element.parentId ?? ''}
        onChange={event => {
          onParentChange(element.id, event.target.value);
        }}
        disabled={locked}
        aria-label={
          element.parentId
            ? `Sgancia o cambia contenitore di ${elementLabel(element)}`
            : `Collega ${elementLabel(element)} a un contenitore`
        }
      />
    </span>
  );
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
  onParentChange: (id: string, parentId: string) => void;
  eligibleParents: CanvasElement[];
  parentLabel?: string | null;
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
  onParentChange,
  eligibleParents,
  parentLabel,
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
        style={{
          ...LAYER_ROW_STYLE,
          borderRadius: 'var(--radius-sm)',
          backgroundColor: listBackground,
          border: listBorder,
          opacity: isDragging ? 0.5 : 1,
          cursor: locked ? 'default' : 'grab',
        }}
      >
        <div style={LAYER_INFO_STYLE}>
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
            style={{
              flex: '1 1 0',
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontSize: 'var(--text-xs)',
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
        </div>
        {element.parentId && parentLabel ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-1)',
              minWidth: 0,
              maxWidth: '100%',
              fontSize: 'var(--text-xs)',
              color: 'var(--color-primary-500)',
              opacity: 0.7,
              whiteSpace: 'nowrap',
            }}
          >
            <Icon name="corner-down-right" size={LAYER_PARENT_ICON_SIZE} />
            <span
              style={{
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {parentLabel}
            </span>
          </div>
        ) : null}
        <div style={LAYER_ACTIONS_STYLE}>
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
          <ParentSelect
            element={element}
            onParentChange={onParentChange}
            eligibleParents={eligibleParents}
            locked={locked}
          />
          <div
            role="group"
            aria-label={`Riordina ${elementLabel(element)}`}
            style={LAYER_REORDER_STYLE}
          >
            <IconButton
              label="Porta in fondo"
              icon="move-bottom"
              iconSize={LAYER_CONTROL_ICON_SIZE}
              disabled={bottomDisabled}
              style={LAYER_CONTROL_STYLE}
              onClick={() => moveToBottom(element.id)}
            />
            <IconButton
              label="Sposta giù"
              icon="move-down"
              iconSize={LAYER_CONTROL_ICON_SIZE}
              disabled={downDisabled}
              style={LAYER_CONTROL_STYLE}
              onClick={() => moveElementDown(element.id)}
            />
            <IconButton
              label="Sposta su"
              icon="move-up"
              iconSize={LAYER_CONTROL_ICON_SIZE}
              disabled={upDisabled}
              style={LAYER_CONTROL_STYLE}
              onClick={() => moveElementUp(element.id)}
            />
            <IconButton
              label="Porta in cima"
              icon="move-top"
              iconSize={LAYER_CONTROL_ICON_SIZE}
              disabled={topDisabled}
              style={LAYER_CONTROL_STYLE}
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
    removeChildFromContainer,
    deleteElement,
    reorderElements,
    selectElement,
  } = useProjectStore();

  const [filterQuery, setFilterQuery] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const draggedIdRef = useRef<string | null>(null);
  const dropTargetRef = useRef<DropTarget | null>(null);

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

  const onParentChange = useCallback(
    (id: string, parentId: string) => {
      if (parentId === '') {
        removeChildFromContainer(id);
      } else {
        updateElement(id, { parentId });
      }
    },
    [removeChildFromContainer, updateElement],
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

  const maxDepthOfSubtree = useCallback(
    (id: string): number => {
      let max = depthOf(id);
      for (const descendantId of collectDescendantIds(elements, id)) {
        const descendant = map.get(descendantId);
        if (descendant) {
          max = Math.max(max, getElementDepth(descendant, map));
        }
      }
      return max;
    },
    [elements, map, depthOf],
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

  const eligibleParents = useCallback(
    (element: CanvasElement): CanvasElement[] => {
      const descendants = collectDescendantIds(elements, element.id);
      const subtreeExtra = maxDepthOfSubtree(element.id) - depthOf(element.id);
      return elements.filter(
        candidate =>
          candidate.type === 'CONTAINER' &&
          candidate.id !== element.id &&
          !descendants.has(candidate.id) &&
          !candidate.locked &&
          depthOf(candidate.id) + 1 + subtreeExtra <= MAX_NESTING_LEVEL,
      );
    },
    [elements, depthOf, maxDepthOfSubtree],
  );

  const parentOf = useCallback(
    (id: string) => {
      const element = map.get(id);
      if (!element?.parentId) {
        return;
      }
      return map.get(element.parentId);
    },
    [map],
  );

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
    const parent = parentOf(element.id);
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
          onParentChange={onParentChange}
          eligibleParents={eligibleParents(element)}
          parentLabel={parent ? elementLabel(parent) : null}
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
      {renderLayersContent()}
    </section>
  );
}
