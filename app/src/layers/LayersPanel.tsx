import { type ReactElement, type ReactNode, useCallback, useMemo } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { getRequiredDesignToken } from '../utils/designTokens';
import {
  buildElementMap,
  collectDescendantIds,
  getElementDepth,
} from '../utils/elementTree';
import { MAX_NESTING_LEVEL, type CanvasElement } from '../store/types';

function readLayerTokens(): {
  lockColor: string;
  selectionColor: string;
  visibleColor: string;
  hiddenColor: string;
} {
  const styles = getComputedStyle(document.documentElement);
  return {
    lockColor: getRequiredDesignToken(styles, '--state-error'),
    selectionColor: getRequiredDesignToken(styles, '--color-accent-600'),
    visibleColor: getRequiredDesignToken(styles, '--color-accent-600'),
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
  return (
    <select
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
      style={{
        fontSize: 'var(--text-xs)',
        padding: '0 var(--space-1)',
        minHeight: 'var(--space-8)',
        borderRadius: 'var(--radius-sm)',
        border: '1px solid var(--color-primary-200)',
        backgroundColor: locked
          ? 'var(--color-neutral-50)'
          : 'var(--color-neutral-0)',
        cursor: locked ? 'default' : 'pointer',
        opacity: locked ? 0.5 : 1,
      }}
    >
      <option value="">
        {element.parentId
          ? 'Sgancia (elemento di radice)'
          : '(nessuno — elemento di radice)'}
      </option>
      {eligibleParents.map(candidate => (
        <option key={candidate.id} value={candidate.id}>
          {elementLabel(candidate)}
        </option>
      ))}
    </select>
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

interface IconButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  color?: string;
  children: ReactNode;
}

function IconButton({
  label,
  onClick,
  disabled = false,
  pressed,
  color,
  children,
}: IconButtonProps) {
  return (
    <button
      type="button"
      className="lookout-control"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onClick={onClick}
      style={{
        background: 'none',
        border: 'none',
        cursor: disabled ? 'default' : 'pointer',
        padding: 0,
        minWidth: 'var(--space-8)',
        minHeight: 'var(--space-8)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: color ?? 'var(--color-primary-700)',
        opacity: disabled ? 0.5 : 1,
        borderRadius: 'var(--radius-sm)',
        outlineOffset: '2px',
        transition: 'color 120ms ease, opacity 120ms ease',
      }}
    >
      {children}
    </button>
  );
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
  const { lockColor, selectionColor, visibleColor, hiddenColor } = layerTokens;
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
  const selectBorder = selectValue(
    isSelected,
    `2px solid ${selectionColor}`,
    '2px solid var(--color-primary-300)',
  );
  const selectBackground = selectValue(
    locked,
    lockColor,
    'var(--color-neutral-0)',
  );
  const selectContent = selectValue(isSelected, '✔', '');
  const textColor = selectValue(
    visible,
    'var(--color-primary-900)',
    hiddenColor,
  );
  const textOpacity = selectValue(visible, 1, 0.5);
  const visibilityColor = selectValue(visible, visibleColor, hiddenColor);
  const visibilityIcon = selectValue(visible, '👁️', '🙈');
  const visibilityLabel = selectValue(
    visible,
    'Nascondi elemento',
    'Mostra elemento',
  );
  const lockColorButton = selectValue(
    locked,
    lockColor,
    'var(--color-primary-500)',
  );
  const lockIcon = selectValue(locked, '🔒', '🔓');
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
      <button
        type="button"
        className="lookout-control"
        aria-label={`Seleziona ${elementLabel(element)}`}
        aria-pressed={isSelected}
        onClick={() => selectElement(element.id)}
        style={{
          width: 'var(--space-8)',
          height: 'var(--space-8)',
          flexShrink: 0,
          borderRadius: 'var(--radius-md)',
          border: selectBorder,
          backgroundColor: selectBackground,
          cursor: 'pointer',
          padding: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          outlineOffset: '2px',
          transition: 'background-color 120ms ease, border-color 120ms ease',
        }}
      >
        {selectContent}
      </button>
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
            fontSize: 'var(--text-xs)',
            color: 'var(--color-primary-500)',
            opacity: 0.7,
            whiteSpace: 'nowrap',
          }}
        >
          ↳ {parentLabel}
        </span>
      ) : null}
      <IconButton
        label={visibilityLabel}
        disabled={locked}
        onClick={() => toggleVisibility(element.id)}
        color={visibilityColor}
      >
        {visibilityIcon}
      </IconButton>
      <IconButton
        label={lockLabel}
        pressed={locked}
        onClick={() => toggleLock(element.id)}
        color={lockColorButton}
      >
        {lockIcon}
      </IconButton>
      <ParentSelect
        element={element}
        onParentChange={onParentChange}
        eligibleParents={eligibleParents}
        locked={locked}
      />
      <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
        <IconButton
          label="Porta in fondo (dietro a tutti)"
          disabled={bottomDisabled}
          onClick={() => moveToBottom(element.id)}
        >
          ⤓
        </IconButton>
        <IconButton
          label="Porta indietro"
          disabled={downDisabled}
          onClick={() => moveElementDown(element.id)}
        >
          ↓
        </IconButton>
        <IconButton
          label="Porta avanti"
          disabled={upDisabled}
          onClick={() => moveElementUp(element.id)}
        >
          ↑
        </IconButton>
        <IconButton
          label="Porta in cima (davanti a tutti)"
          disabled={topDisabled}
          onClick={() => moveToTop(element.id)}
        >
          ⤒
        </IconButton>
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
