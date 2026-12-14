import { type ReactElement, useCallback, useMemo } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { getRequiredDesignToken } from '../utils/designTokens';
import {
  buildElementMap,
  collectDescendantIds,
  getElementDepth,
} from '../utils/elementTree';
import { MAX_NESTING_LEVEL, type CanvasElement } from '../store/types';
import {
  Button,
  Icon,
  IconButton,
  Select,
  type IconName,
  type SelectOption,
} from '../components/ui';

const LAYER_CHECK_ICON_SIZE = 16;
const LAYER_PARENT_ICON_SIZE = 12;

function readLayerTokens(): {
  selectionColor: string;
  hiddenColor: string;
} {
  const styles = getComputedStyle(document.documentElement);
  return {
    selectionColor: getRequiredDesignToken(styles, '--color-accent-600'),
    hiddenColor: getRequiredDesignToken(styles, '--state-disabled'),
  };
}

function selectValue<T>(condition: boolean, whenTrue: T, whenFalse: T): T {
  return condition ? whenTrue : whenFalse;
}

function elementLabel(element: {
  type: string;
  id: string;
  text?: string;
  label?: string;
}): string {
  const text = element.text || element.label || '';
  const preview = text.length > 22 ? `${text.slice(0, 22)}…` : text;
  return preview
    ? `${element.type} · '${preview}'`
    : `${element.type} · ${element.id.slice(0, 4)}`;
}

interface LayerRowProps {
  element: CanvasElement;
  selectedIds: string[];
  moveElementUp: (id: string) => void;
  moveElementDown: (id: string) => void;
  toggleLock: (id: string) => void;
  toggleVisibility: (id: string) => void;
  selectElement: (id: string) => void;
  onParentChange: (id: string, parentId: string) => void;
  eligibleParents: CanvasElement[];
  parentLabel?: string | null;
  upDisabled: boolean;
  downDisabled: boolean;
}

function ParentSelect({
  element,
  onParentChange,
  eligibleParents,
  locked,
}: {
  element: CanvasElement;
  onParentChange: (id: string, parentId: string) => void;
  eligibleParents: CanvasElement[];
  locked: boolean;
}) {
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
    <Select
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
  selectElement: (id: string) => void;
  onParentChange: (id: string, parentId: string) => void;
  eligibleParents: CanvasElement[];
  parentLabel?: string | null;
  upDisabled: boolean;
  downDisabled: boolean;
  topDisabled: boolean;
  bottomDisabled: boolean;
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
  selectElement,
  onParentChange,
  eligibleParents,
  parentLabel,
  upDisabled,
  downDisabled,
  topDisabled,
  bottomDisabled,
}: LayerRowProps) {
  const layerTokens = useMemo(readLayerTokens, []);
  const { selectionColor, hiddenColor } = layerTokens;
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
    `2px solid ${selectionColor}`,
    '1px solid var(--color-primary-200)',
  );
  const textColor = selectValue(
    visible,
    'var(--color-primary-900)',
    hiddenColor,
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
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        padding: 'var(--space-1) var(--space-2)',
        borderRadius: 'var(--radius-sm)',
        backgroundColor: listBackground,
        border: listBorder,
      }}
    >
      <Button
        variant="ghost"
        className="ui-layer-select"
        data-selected={isSelected}
        aria-label={`Seleziona ${elementLabel(element)}`}
        aria-pressed={isSelected}
        onClick={() => selectElement(element.id)}
      >
        {isSelected ? <Icon name="check" size={LAYER_CHECK_ICON_SIZE} /> : null}
      </Button>
      <span
        title={`z-index ${zIndex}`}
        style={{
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          fontSize: 'var(--text-xs)',
          color: textColor,
          opacity: textOpacity,
        }}
      >
        #{zIndex} {elementLabel(element)}
      </span>
      <span
        aria-hidden="true"
        title={`z-index ${zIndex}`}
        style={{
          flexShrink: 0,
          fontSize: 'var(--text-xs)',
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--color-primary-700)',
        }}
      >
        z{zIndex}
      </span>
      {element.parentId && parentLabel ? (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 'var(--space-1)',
            fontSize: 'var(--text-xs)',
            color: 'var(--color-primary-500)',
            opacity: 0.7,
            whiteSpace: 'nowrap',
          }}
        >
          <Icon name="corner-down-right" size={LAYER_PARENT_ICON_SIZE} />
          {parentLabel}
        </span>
      ) : null}
      <IconButton
        label={visibilityLabel}
        icon={visibilityIcon}
        tone={visibilityTone}
        disabled={locked}
        onClick={() => toggleVisibility(element.id)}
      />
      <IconButton
        label={lockLabel}
        icon={lockIcon}
        pressed={locked}
        tone={locked ? 'danger' : 'default'}
        onClick={() => toggleLock(element.id)}
      />
      <ParentSelect
        element={element}
        onParentChange={onParentChange}
        eligibleParents={eligibleParents}
        locked={locked}
      />
      <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
        <IconButton
          label="Porta in fondo (dietro a tutti)"
          icon="move-bottom"
          disabled={bottomDisabled}
          onClick={() => moveToBottom(element.id)}
        />
        <IconButton
          label="Porta indietro"
          icon="move-down"
          disabled={downDisabled}
          onClick={() => moveElementDown(element.id)}
        />
        <IconButton
          label="Porta avanti"
          icon="move-up"
          disabled={upDisabled}
          onClick={() => moveElementUp(element.id)}
        />
        <IconButton
          label="Porta in cima (davanti a tutti)"
          icon="move-top"
          disabled={topDisabled}
          onClick={() => moveToTop(element.id)}
        />
      </div>
    </div>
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
    selectElement,
  } = useProjectStore();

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

  // Rami di visibilità/lock/nesting alzano la complessità del render.
  // eslint-disable-next-line complexity
  function renderTreeItem(element: CanvasElement): ReactElement {
    const depth = depthOf(element.id) - 1;
    const index = elements.findIndex(el => el.id === element.id);
    const childIds = childrenByParent.get(element.id) ?? [];
    const children = childIds.map(id => map.get(id)!);
    const parent = parentOf(element.id);
    const descendants = collectDescendantIds(elements, element.id);
    const locked = element.locked;
    const previous = elements[index - 1];
    const next = elements[index + 1];
    const upDisabled = locked || !next || descendants.has(next.id);
    const downDisabled = locked || !previous || descendants.has(previous.id);
    const topDisabled =
      locked || descendants.size > 0 || index === elements.length - 1;
    const bottomDisabled = locked || index === 0;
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
          selectElement={selectElement}
          onParentChange={onParentChange}
          eligibleParents={eligibleParents(element)}
          parentLabel={parent ? elementLabel(parent) : null}
          upDisabled={upDisabled}
          downDisabled={downDisabled}
          topDisabled={topDisabled}
          bottomDisabled={bottomDisabled}
        />
        {children.length > 0 && (
          <ul
            role="group"
            style={{
              margin: 0,
              paddingLeft: 'var(--space-2)',
              listStyle: 'none',
              borderLeft: '1px solid var(--color-primary-100)',
            }}
          >
            {children.map(renderTreeItem)}
          </ul>
        )}
      </li>
    );
  }

  function renderLayersContent() {
    if (elements.length === 0) {
      return (
        <p
          style={{
            margin: 0,
            color: 'var(--color-primary-500)',
            fontSize: 'var(--text-xs)',
          }}
        >
          Nessun elemento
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
        {rootIds.map(id => renderTreeItem(map.get(id)!))}
      </ul>
    );
  }

  return (
    <section
      aria-label="Pannello Livelli"
      style={{
        padding: 'var(--space-4)',
        fontSize: 'var(--text-sm)',
        borderRight: '1px solid var(--color-primary-200)',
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
      {renderLayersContent()}
    </section>
  );
}
