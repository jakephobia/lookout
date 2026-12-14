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
  defaultTheme,
  toolboxCategories,
  toolboxItemsByCategory,
  type ToolboxItem,
} from '../store/elementFactory';
import type { CanvasElement } from '../store/types';
import { useProjectStore } from '../store/useProjectStore';
import { DRAG_TYPE } from '../hooks/useElementDrag';
import type { Asset } from '../storage/types';
import { AssetUploader } from './AssetUploader';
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

interface ToolboxItemProps {
  item: ToolboxItem;
  onAdd: (item: ToolboxItem) => void;
  activeId: string | null;
}

function ToolboxItemCard({ item, onAdd, activeId }: ToolboxItemProps) {
  const isActive = activeId === item.id;
  // I blocchi sono composti da più elementi annidati: si inseriscono solo
  // con un click (D16), non con il drag del singolo elemento.
  const isDraggable = !item.block;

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
      <div className="lookout-library-icon">
        <Icon name={getItemIconName(item.shapeType, item.type)} />
      </div>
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

function renderImageUploadItem(
  item: ToolboxItem,
  activeId: string | null,
  onImageUpload: (uploadItem: ToolboxItem) => void,
  uploadingItemId: string | null,
) {
  const isUploading = uploadingItemId === item.id;
  const isActive = activeId === item.id;

  return (
    <Button
      key={item.id}
      variant="secondary"
      className="ui-upload-card"
      data-active={isActive}
      onClick={() => onImageUpload(item)}
      disabled={isUploading}
      aria-label={`Carica immagine per ${item.label}`}
    >
      <span className="ui-upload-card__icon">
        <Icon name="attach" />
      </span>
      <span className="ui-upload-card__label">{item.label}</span>
      {isUploading && (
        <span className="ui-upload-card__status">Caricamento…</span>
      )}
    </Button>
  );
}

interface ToolboxCategoryProps {
  category: string;
  items: ToolboxItem[];
  onAdd: (item: ToolboxItem) => void;
  activeId: string | null;
  onImageUpload?: (item: ToolboxItem) => void;
  uploadingItemId?: string | null;
}

function ToolboxCategory({
  category,
  items,
  onAdd,
  activeId,
  onImageUpload,
  uploadingItemId,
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
            // Gli elementi immagine (IMAGE) passano attraverso l'uploader asset
            // invece di essere aggiunti direttamente: l'utente sceglie un file,
            // l'asset viene dedup per hash e l'URL oggetto viene impostato su src.
            if (
              item.type === 'IMAGE' &&
              onImageUpload &&
              ['image', 'gif', 'svg'].includes(item.shapeType ?? '')
            ) {
              return renderImageUploadItem(
                item,
                activeId,
                onImageUpload,
                uploadingItemId ?? null,
              );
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

export function Toolbox({ onAdd }: { onAdd: (item: ToolboxItem) => void }) {
  const categories = toolboxCategories();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [uploadingItem, setUploadingItem] = useState<ToolboxItem | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleAdd = useCallback(
    (item: ToolboxItem) => {
      setActiveId(item.id);
      if (item.block) {
        const store = useProjectStore.getState();
        const placement = nextBlockPosition(
          store.elements,
          store.page.width,
          item.width,
        );
        const rootId = `el-${uuidv4()}`;
        const elements = createBlockElementsFromToolboxItem(
          item,
          rootId,
          placement.x,
          placement.y,
          defaultTheme(),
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

  const handleImageUpload = useCallback((item: ToolboxItem) => {
    setActiveId(item.id);
    setUploadingItem(item);
    setUploadError(null);
  }, []);

  const handleAssetReady = useCallback(
    (_asset: Asset, objectUrl: string) => {
      if (!uploadingItem) {
        return;
      }
      const itemWithSrc: ToolboxItem = {
        ...uploadingItem,
        defaults: { ...uploadingItem.defaults, src: objectUrl },
      };
      setActiveId(uploadingItem.id);
      onAdd(itemWithSrc);
      setUploadingItem(null);
      setUploadError(null);
    },
    [onAdd, uploadingItem],
  );

  const handleUploadError = useCallback((message: string) => {
    setUploadError(message);
  }, []);

  const handleCancelUpload = useCallback(() => {
    setUploadingItem(null);
    setUploadError(null);
  }, []);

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
            onImageUpload={handleImageUpload}
            uploadingItemId={uploadingItem?.id ?? null}
          />
        );
      })}
      {uploadingItem && (
        <AssetUploader
          onAssetReady={handleAssetReady}
          onUploadError={handleUploadError}
          onCancel={handleCancelUpload}
          label="Seleziona immagine"
        />
      )}
      {uploadError && (
        <p
          role="alert"
          style={{
            margin: 0,
            padding: 'var(--space-2)',
            fontSize: 'var(--text-xs)',
            color: 'var(--safe-red-text)',
            backgroundColor: 'var(--safe-red-bg)',
            border: '1px solid var(--safe-red)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          {uploadError}
        </p>
      )}
    </aside>
  );
}
