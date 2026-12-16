/* LOOKOUT — Toolbox (Fase 6).
 *
 * Pannello laterale sinistro con tutti gli elementi trascinabili sul canvas.
 * Ogni elemento della toolbox è un HTML5 drag source: il drag inizia
 * dall'elemento della toolbox e il drop avviene sul canvas (gestito da
 * useElementDrag).
 *
 * Il layout della toolbox usa solo inline style per l'editor; l'output
 * email generato dal compiler rimane table-based (nessun CSS Grid/Flexbox/
 * Position Fixed nell'HTML di output).
 */

import React, { useCallback, useId, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  createBlockElementsFromToolboxItem,
  createBoxElementsFromToolboxItem,
  defaultTheme,
  toolboxCategories,
  toolboxItemsByCategory,
  type ToolboxItem,
} from '../store/elementFactory';
import type { CanvasElement } from '../store/types';
import { OUTLOOK_BOX_PRESETS, type OutlookBoxPreset } from '../presets/presets';
import { useProjectStore } from '../store/useProjectStore';
import { DRAG_TYPE } from '../hooks/useElementDrag';
import { Button, Icon, type IconName } from './ui';

const CATEGORY_CHEVRON_SIZE = 16;
const FALLBACK_ICON: IconName = 'rect';

const SHAPE_ICON_NAMES: Record<string, IconName> = {
  rect: 'rect',
  square: 'square',
  circle: 'circle',
  ellipse: 'ellipse',
  line: 'line',
  triangle: 'triangle',
  pentagon: 'pentagon',
  hexagon: 'hexagon',
  octagon: 'octagon',
  'arrow-right': 'arrow-right',
  'arrow-left': 'arrow-left',
  'arrow-up': 'arrow-up',
  'arrow-down': 'arrow-down',
  'arrow-double': 'arrow-double',
  ribbon: 'ribbon',
  chevron: 'chevron',
  streamer: 'streamer',
  'star-5': 'star-5',
  'star-6': 'star-6',
  'star-8': 'star-8',
  badge: 'badge',
  seal: 'seal',
  label: 'label',
  tag: 'tag',
  balloon: 'balloon',
  speech: 'speech',
  'callout-rect': 'callout',
  image: 'image',
  gif: 'gif',
  svg: 'svg',
  cta: 'cta',
  divider: 'divider',
  spacer: 'spacer',
  group: 'group',
  container: 'container',
  'block-header': 'container',
  'block-hero': 'rect',
  'block-two-columns': 'grid',
  'block-footer': 'divider',
  'box-card': 'rect',
  'box-sharp': 'square',
  'box-bordered': 'rect',
  'box-dashed': 'rect',
  'box-pill': 'badge',
  'box-banner': 'ribbon',
  'box-accent-left': 'rect',
  'cta-rounded': 'badge',
  'cta-sharp': 'rect',
  'cta-pill': 'badge',
  'cta-outline': 'cta',
  'cta-arrow': 'arrow-right',
  'cta-compact': 'cta',
};

const TYPE_ICON_NAMES: Record<string, IconName> = {
  TEXT: 'text',
  IMAGE: 'image',
  BUTTON: 'cta',
  DIVIDER: 'divider',
  GROUP: 'group',
  CONTAINER: 'container',
};

function getItemIconName(shapeType?: string, type?: string): IconName {
  if (shapeType) {
    const shapeIcon = SHAPE_ICON_NAMES[shapeType];
    if (shapeIcon) {
      return shapeIcon;
    }
  }
  if (type) {
    const typeIcon = TYPE_ICON_NAMES[type];
    if (typeIcon) {
      return typeIcon;
    }
  }
  return FALLBACK_ICON;
}

interface BoxPreviewProps {
  item: ToolboxItem;
}

interface BoxPreviewModel {
  fill: string;
  stroke: string;
  strokeWidth: number;
  borderStyle: string;
  hasBorder: boolean;
  hasAccent: boolean;
  cornerRadius: number;
  boxStyle: React.CSSProperties;
  accentColor: string;
  text: string;
  textColor: string;
  textFontWeight: string | number;
  textFontSize: string;
  textAlign: NonNullable<CanvasElement['textAlign']>;
}

function clampPreview(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function previewRadius(presetHeight: number, cornerRadius: number): string {
  if (cornerRadius >= presetHeight / 2) {
    return 'var(--radius-pill)';
  }
  return `${Math.max(0, Math.round(cornerRadius * 0.4))}px`;
}

function previewJustifyContent(
  textAlign: NonNullable<CanvasElement['textAlign']>,
): React.CSSProperties['justifyContent'] {
  if (textAlign === 'center') {
    return 'center';
  }
  if (textAlign === 'right') {
    return 'flex-end';
  }
  return 'flex-start';
}

// eslint-disable-next-line complexity
function buildBoxPreviewModel(
  preset: OutlookBoxPreset,
  item: ToolboxItem,
): BoxPreviewModel {
  const root = preset.rootDefaults;
  const textDefaults =
    preset.children.find(child => child.type === 'TEXT')?.defaults ?? {};
  const shapeType = String(root.shapeType ?? item.shapeType ?? '');
  const hasAccent = shapeType.includes('box-accent');
  const strokeWidth = root.strokeWidth ?? 0;
  const borderStyle = root.borderStyle ?? 'solid';
  const hasBorder = strokeWidth > 0 && borderStyle !== 'none';
  const cornerRadius = root.cornerRadius ?? 0;
  const previewHeight = clampPreview(Math.round(preset.height * 0.32), 20, 32);
  const previewWidth = clampPreview(
    Math.round((preset.width / 520) * 100),
    58,
    100,
  );
  const rawFontSize =
    typeof textDefaults.fontSize === 'number' ? textDefaults.fontSize : 14;
  const previewFontSize = clampPreview(Math.round(rawFontSize * 0.6), 7, 11);
  const textAlign = textDefaults.textAlign ?? 'left';
  const boxStyle: React.CSSProperties = {
    width: `${previewWidth}%`,
    height: `${previewHeight}px`,
    backgroundColor: root.fill ?? 'transparent',
    border: hasBorder
      ? `${Math.max(1, Math.round(strokeWidth))}px ${borderStyle} ${root.stroke ?? 'transparent'}`
      : 'none',
    borderRadius: previewRadius(preset.height, cornerRadius),
    paddingLeft: hasAccent ? 'var(--space-3)' : 'var(--space-2)',
    paddingRight: 'var(--space-2)',
    justifyContent: previewJustifyContent(textAlign),
  };
  return {
    fill: root.fill ?? 'transparent',
    stroke: root.stroke ?? '',
    strokeWidth,
    borderStyle,
    hasBorder,
    hasAccent,
    cornerRadius,
    boxStyle,
    accentColor: root.stroke ?? '#2563eb',
    text: String(textDefaults.text ?? item.label),
    textColor: textDefaults.color ?? '#0f172a',
    textFontWeight: textDefaults.fontWeight ?? 'normal',
    textFontSize: `${previewFontSize}px`,
    textAlign,
  };
}

/**
 * Anteprima fedele di un box generato: legge i valori reali da
 * OUTLOOK_BOX_PRESETS (sfondo, bordo, angoli, barra accento e testo figlio)
 * e li riduce in una miniatura compatta per la griglia del toolbox.
 */
function BoxPreview({ item }: BoxPreviewProps) {
  const preset = OUTLOOK_BOX_PRESETS.find(
    candidate => candidate.kind === item.box,
  );
  if (!preset) {
    return null;
  }
  const model = buildBoxPreviewModel(preset, item);
  return (
    <div
      className="lookout-box-preview"
      data-testid={`box-preview-${item.id}`}
      data-box-preview={item.box}
      title={`Anteprima: ${item.label}`}
      role="img"
      aria-label={`Anteprima: ${item.label}`}
    >
      <div
        className="lookout-box-preview__box"
        data-box-preview-surface="true"
        data-preview-fill={model.fill}
        data-preview-stroke={model.stroke}
        data-preview-stroke-width={String(model.strokeWidth)}
        data-preview-border-style={model.borderStyle}
        data-preview-radius={String(model.cornerRadius)}
        style={model.boxStyle}
      >
        {model.hasAccent && (
          <span
            className="lookout-box-preview__accent"
            data-box-preview-accent="true"
            data-preview-accent-color={model.accentColor}
            style={{ backgroundColor: model.accentColor }}
          />
        )}
        <span
          className="lookout-box-preview__text"
          data-box-preview-text="true"
          data-preview-color={model.textColor}
          data-preview-text-align={model.textAlign}
          data-preview-font-weight={String(model.textFontWeight)}
          style={{
            color: model.textColor,
            fontWeight: model.textFontWeight,
            fontSize: model.textFontSize,
            textAlign: model.textAlign,
          }}
        >
          {model.text}
        </span>
      </div>
    </div>
  );
}

interface ButtonPreviewModel {
  fill: string;
  stroke: string;
  strokeWidth: number;
  borderStyle: string;
  cornerRadius: number;
  boxStyle: React.CSSProperties;
  text: string;
  textColor: string;
  textFontWeight: string | number;
  textFontSize: string;
  textAlign: NonNullable<CanvasElement['textAlign']>;
}

function previewButtonRadius(
  presetHeight: number,
  previewHeight: number,
  cornerRadius: number,
): string {
  if (cornerRadius >= presetHeight / 2) {
    return 'var(--radius-pill)';
  }
  const scale = previewHeight / Math.max(1, presetHeight);
  return `${Math.max(0, Math.round(cornerRadius * scale))}px`;
}

// eslint-disable-next-line complexity
function buildButtonPreviewModel(item: ToolboxItem): ButtonPreviewModel {
  const defaults = item.defaults;
  const strokeWidth = defaults.strokeWidth ?? 0;
  const borderStyle = defaults.borderStyle ?? 'solid';
  const hasBorder = strokeWidth > 0 && borderStyle !== 'none';
  const cornerRadius = defaults.cornerRadius ?? 0;
  const previewHeight = clampPreview(Math.round(item.height * 0.42), 20, 28);
  const previewWidth = clampPreview(
    Math.round((item.width / 240) * 100),
    62,
    100,
  );
  const scale = previewHeight / Math.max(1, item.height);
  const rawFontSize =
    typeof defaults.fontSize === 'number' ? defaults.fontSize : 16;
  const previewFontSize = clampPreview(Math.round(rawFontSize * 0.55), 7, 11);
  const textAlign = defaults.textAlign ?? 'center';
  // I bottoni legacy (es. email-cta) non dichiarano fill/stroke nel preset:
  // in anteprima usano il blu accento per restare visibili sullo stage neutro.
  const fallbackFill = '#2563eb';
  const fill = defaults.fill ?? fallbackFill;
  const stroke = defaults.stroke ?? fallbackFill;
  const boxStyle: React.CSSProperties = {
    width: `${previewWidth}%`,
    height: `${previewHeight}px`,
    backgroundColor: fill,
    border: hasBorder
      ? `${Math.max(1, Math.round(strokeWidth * scale))}px ${borderStyle} ${stroke}`
      : 'none',
    borderRadius: previewButtonRadius(item.height, previewHeight, cornerRadius),
    paddingLeft: 'var(--space-2)',
    paddingRight: 'var(--space-2)',
    justifyContent: previewJustifyContent(textAlign),
  };
  return {
    fill,
    stroke,
    strokeWidth,
    borderStyle,
    cornerRadius,
    boxStyle,
    text: String(defaults.text ?? defaults.label ?? item.label),
    textColor: defaults.color ?? '#ffffff',
    textFontWeight: defaults.fontWeight ?? 'normal',
    textFontSize: `${previewFontSize}px`,
    textAlign,
  };
}

/** Anteprima visiva dei bottoni CTA riusa lo stage delle anteprime Box. */
function ButtonPreview({ item }: BoxPreviewProps) {
  const model = buildButtonPreviewModel(item);
  return (
    <div
      className="lookout-box-preview"
      data-testid={`button-preview-${item.id}`}
      data-button-preview={item.shapeType ?? item.id}
      title={`Anteprima: ${item.label}`}
      role="img"
      aria-label={`Anteprima: ${item.label}`}
    >
      <div
        className="lookout-box-preview__box"
        data-button-preview-surface="true"
        data-preview-fill={model.fill}
        data-preview-stroke={model.stroke}
        data-preview-stroke-width={String(model.strokeWidth)}
        data-preview-border-style={model.borderStyle}
        data-preview-radius={String(model.cornerRadius)}
        style={model.boxStyle}
      >
        <span
          className="lookout-box-preview__text"
          data-button-preview-text="true"
          data-preview-color={model.textColor}
          data-preview-text-align={model.textAlign}
          data-preview-font-weight={String(model.textFontWeight)}
          style={{
            color: model.textColor,
            fontWeight: model.textFontWeight,
            fontSize: model.textFontSize,
            textAlign: model.textAlign,
          }}
        >
          {model.text}
        </span>
      </div>
    </div>
  );
}

interface ToolboxItemProps {
  item: ToolboxItem;
  onAdd: (item: ToolboxItem) => void;
  activeId: string | null;
}

function ToolboxItemCard({ item, onAdd, activeId }: ToolboxItemProps) {
  const isActive = activeId === item.id;
  // Blocchi e box sono composti da più elementi annidati (box + testo):
  // si inseriscono solo con un click (D16), non con il drag del singolo elemento.
  const isDraggable = !item.block && !item.box;

  const handleDragStart = (event: React.DragEvent<HTMLDivElement>) => {
    if (!isDraggable) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.setData(DRAG_TYPE, item.id);
    event.dataTransfer.effectAllowed = 'copy';
  };

  const handleClick = () => {
    onAdd(item);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onAdd(item);
    }
  };

  return (
    <div
      key={item.id}
      className="lookout-library-card"
      data-active={isActive}
      draggable={isDraggable}
      onDragStart={handleDragStart}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={`Aggiungi ${item.label} (${item.category})`}
    >
      {item.box ? (
        <BoxPreview item={item} />
      ) : item.type === 'BUTTON' ? (
        <ButtonPreview item={item} />
      ) : (
        <div className="lookout-library-icon">
          <Icon name={getItemIconName(item.shapeType, item.type)} />
        </div>
      )}
      <div className="lookout-library-label">{item.label}</div>
    </div>
  );
}

function renderToolboxItemCard(
  item: ToolboxItem,
  onAdd: (toolboxItem: ToolboxItem) => void,
  activeId: string | null,
) {
  return (
    <ToolboxItemCard
      key={item.id}
      item={item}
      onAdd={onAdd}
      activeId={activeId}
    />
  );
}

function renderAssetLibraryItem(
  item: ToolboxItem,
  activeId: string | null,
  onOpenAssetLibrary: (assetItem: ToolboxItem) => void,
) {
  return (
    <Button
      key={item.id}
      variant="secondary"
      className="ui-upload-card"
      data-active={activeId === item.id}
      onClick={() => onOpenAssetLibrary(item)}
      aria-label={`Apri libreria asset per ${item.label}`}
    >
      <span className="ui-upload-card__icon">
        <Icon name={getItemIconName(item.shapeType, item.type)} />
      </span>
      <span className="ui-upload-card__label">{item.label}</span>
    </Button>
  );
}

interface ToolboxCategoryProps {
  category: string;
  items: ToolboxItem[];
  onAdd: (item: ToolboxItem) => void;
  activeId: string | null;
  onOpenAssetLibrary: (item: ToolboxItem) => void;
}

function ToolboxCategory({
  category,
  items,
  onAdd,
  activeId,
  onOpenAssetLibrary,
}: ToolboxCategoryProps) {
  // D6: tutte le categorie sono chiuse di default.
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const panelId = `toolbox-category-${baseId}-panel`;

  return (
    <section
      style={{
        marginBottom: 'var(--space-4)',
        border: 'var(--border-width-1) solid var(--color-primary-300)',
        borderRadius: 'var(--radius-md)',
        backgroundColor: 'var(--color-neutral-0)',
      }}
    >
      <h3
        style={{
          margin: 0,
          fontSize: 'var(--text-xs)',
          fontWeight: 'var(--font-weight-semibold)',
          color: 'var(--color-primary-900)',
          borderBottom: isOpen
            ? 'var(--border-width-1) solid var(--color-primary-200)'
            : 'none',
        }}
      >
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => {
            setIsOpen(open => !open);
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
            width: '100%',
            padding: 'var(--space-2) var(--space-3)',
            border: 'none',
            backgroundColor: 'transparent',
            font: 'inherit',
            color: 'inherit',
            textAlign: 'left',
            cursor: 'pointer',
            outlineOffset: '2px',
          }}
        >
          <span>{category}</span>
          <Icon
            name={isOpen ? 'chevron-down' : 'chevron-right'}
            size={CATEGORY_CHEVRON_SIZE}
            className="ui-category-chevron"
          />
        </button>
      </h3>
      {isOpen && (
        <div
          id={panelId}
          className="lookout-library-grid"
          style={{ padding: '8px' }}
        >
          {items.map(item => {
            // Gli elementi immagine aprono la libreria Asset: l'upload avviene
            // lì (dedup per hash) e l'inserimento passa da assetId.
            if (
              item.type === 'IMAGE' &&
              ['image', 'gif', 'svg'].includes(item.shapeType ?? '')
            ) {
              return renderAssetLibraryItem(item, activeId, onOpenAssetLibrary);
            }
            return renderToolboxItemCard(item, onAdd, activeId);
          })}
        </div>
      )}
    </section>
  );
}

const BLOCK_MARGIN = 20;
const DEFAULT_PAGE_WIDTH = 600;

function nextBlockPosition(
  elements: readonly CanvasElement[],
  pageWidth: number,
  blockWidth: number,
): { x: number; y: number } {
  const rootElements = elements.filter(
    element => !element.parentId && element.visible !== false,
  );
  const safePageWidth =
    Number.isFinite(pageWidth) && pageWidth > 0
      ? pageWidth
      : DEFAULT_PAGE_WIDTH;
  const x = Math.max(0, Math.round((safePageWidth - blockWidth) / 2));
  if (rootElements.length === 0) {
    return { x, y: BLOCK_MARGIN };
  }
  const lowestBottom = rootElements.reduce((lowest, element) => {
    const scaleY =
      Number.isFinite(element.scaleY) && element.scaleY > 0
        ? element.scaleY
        : 1;
    return Math.max(lowest, element.y + element.height * scaleY);
  }, 0);
  return { x, y: Math.round(lowestBottom + BLOCK_MARGIN) };
}

interface ToolboxProps {
  onAdd: (item: ToolboxItem) => void;
  /** Apre la libreria Asset condivisa (upload + inserimento con assetId). */
  onOpenAssetLibrary?: () => void;
}

export function Toolbox({ onAdd, onOpenAssetLibrary }: ToolboxProps) {
  const categories = toolboxCategories();
  const [activeId, setActiveId] = useState<string | null>(null);

  const handleAdd = useCallback(
    (item: ToolboxItem) => {
      setActiveId(item.id);
      if (item.block || item.box) {
        const store = useProjectStore.getState();
        const placement = nextBlockPosition(
          store.elements,
          store.page.width,
          item.width,
        );
        const rootId = `el-${uuidv4()}`;
        const theme = defaultTheme();
        const elements = item.box
          ? createBoxElementsFromToolboxItem(
              item,
              rootId,
              placement.x,
              placement.y,
              theme,
            )
          : createBlockElementsFromToolboxItem(
              item,
              rootId,
              placement.x,
              placement.y,
              theme,
            );
        for (const element of elements) {
          store.addElement(element);
        }
        store.selectElement(rootId);
        return;
      }
      onAdd(item);
    },
    [onAdd],
  );

  const handleOpenAssetLibrary = useCallback(
    (item: ToolboxItem) => {
      setActiveId(item.id);
      if (onOpenAssetLibrary) {
        onOpenAssetLibrary();
        return;
      }
      onAdd(item);
    },
    [onAdd, onOpenAssetLibrary],
  );

  return (
    <aside
      aria-label="Toolbox elementi"
      style={{
        width: '280px',
        flexShrink: 0,
        padding: '16px',
        backgroundColor: 'var(--color-primary-50)',
        borderRight: '1px solid var(--color-primary-200)',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        overflowY: 'auto',
      }}
    >
      <h2
        style={{
          margin: 0,
          fontSize: '16px',
          fontWeight: '600',
          color: 'var(--color-primary-900)',
        }}
      >
        Elementi
      </h2>
      {categories.map(category => {
        const items = toolboxItemsByCategory(category);
        return (
          <ToolboxCategory
            key={category}
            category={category}
            items={items}
            onAdd={handleAdd}
            activeId={activeId}
            onOpenAssetLibrary={handleOpenAssetLibrary}
          />
        );
      })}
    </aside>
  );
}
