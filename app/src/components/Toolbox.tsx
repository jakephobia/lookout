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

import React, { useCallback, useId, useMemo, useState } from 'react';
import {
  toolboxCategories,
  toolboxItemsByCategory,
  type ToolboxItem,
} from '../store/elementFactory';
import { DRAG_TYPE } from '../hooks/useElementDrag';
import { getRequiredDesignToken } from '../utils/designTokens';
import type { Asset } from '../storage/types';
import { AssetUploader } from './AssetUploader';

function readToolboxTokens(): {
  bg: string;
  border: string;
  text: string;
  heading: string;
  active: string;
  categoryBorder: string;
} {
  const styles = getComputedStyle(document.documentElement);
  return {
    bg: getRequiredDesignToken(styles, '--color-neutral-0'),
    border: getRequiredDesignToken(styles, '--color-primary-200'),
    text: getRequiredDesignToken(styles, '--color-primary-900'),
    heading: getRequiredDesignToken(styles, '--color-primary-900'),
    active: getRequiredDesignToken(styles, '--color-accent-100'),
    categoryBorder: getRequiredDesignToken(styles, '--color-primary-300'),
  };
}

function getItemIcon(shapeType?: string, type?: string): string {
  const iconMap: Record<string, string> = {
    /* Testo */
    'text-title': 'T',
    'text-subtitle': 'T',
    'text-paragraph': 'T',
    /* Forme */
    rect: '▭',
    square: '▭',
    circle: '○',
    ellipse: '○',
    line: '─',
    /* Poligoni */
    triangle: '△',
    pentagon: '⬟',
    hexagon: '⬠',
    octagon: '⬭',
    /* Frecce */
    'arrow-right': '→',
    'arrow-left': '←',
    'arrow-up': '↑',
    'arrow-down': '↓',
    'arrow-double': '↔',
    /* Banner */
    ribbon: '⬬',
    chevron: '›',
    streamer: '▬',
    /* Stelle */
    'star-5': '★',
    'star-6': '✦',
    'star-8': '✧',
    /* Business */
    badge: '◐',
    seal: '◎',
    label: '⬭',
    tag: '▣',
    /* Callout */
    balloon: '⬭',
    speech: '⬭',
    'callout-rect': '▭',
    /* Media */
    image: '🖼️',
    gif: '🖼️',
    svg: '🖼️',
    /* Email */
    cta: '▭',
    divider: '─',
    spacer: '▬',
  };
  const key = shapeType ?? type ?? '';
  return iconMap[key] ?? '•';
}

interface ToolboxItemProps {
  item: ToolboxItem;
  onAdd: (item: ToolboxItem) => void;
  activeId: string | null;
}

function ToolboxItemCard({ item, onAdd, activeId }: ToolboxItemProps) {
  const isActive = activeId === item.id;

  const handleDragStart = (event: React.DragEvent<HTMLDivElement>) => {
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
      draggable
      onDragStart={handleDragStart}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={`Aggiungi ${item.label} (${item.category})`}
    >
      <div className="lookout-library-icon">
        {getItemIcon(item.shapeType, item.type)}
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
    <div key={item.id}>
      <button
        type="button"
        onClick={() => onImageUpload(item)}
        disabled={isUploading}
        aria-label={`Carica immagine per ${item.label}`}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '4px',
          padding: '8px',
          border: `1px solid ${isActive ? 'var(--color-accent-600)' : 'var(--color-primary-300)'}`,
          borderRadius: '4px',
          backgroundColor: isActive
            ? 'var(--color-accent-100)'
            : 'var(--color-neutral-0)',
          cursor: isUploading ? 'not-allowed' : 'pointer',
          width: '80px',
          fontSize: '11px',
          color: 'var(--color-primary-900)',
          userSelect: 'none',
        }}
      >
        <div
          style={{
            width: '44px',
            height: '44px',
            border: '1px solid var(--color-primary-300)',
            borderRadius: '4px',
            backgroundColor: 'var(--color-neutral-0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '20px',
            opacity: isUploading ? 0.6 : 1,
          }}
        >
          📎
        </div>
        <div
          style={{
            textAlign: 'center',
            lineHeight: '1.2',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {item.label}
        </div>
        {isUploading && (
          <div style={{ fontSize: '10px', color: 'var(--color-primary-500)' }}>
            Caricamento…
          </div>
        )}
      </button>
    </div>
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
  const toolboxTokens = useMemo(readToolboxTokens, []);
  const { border, heading, categoryBorder } = toolboxTokens;
  // D6: tutte le categorie sono chiuse di default.
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const panelId = `toolbox-category-${baseId}-panel`;

  return (
    <section
      style={{
        marginBottom: '16px',
        border: `1px solid ${categoryBorder}`,
        borderRadius: '4px',
        backgroundColor: 'var(--color-neutral-0)',
      }}
    >
      <h3
        style={{
          margin: 0,
          fontSize: '12px',
          fontWeight: '600',
          color: heading,
          borderBottom: isOpen ? `1px solid ${border}` : 'none',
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
            width: '100%',
            padding: '8px 12px',
            border: 'none',
            backgroundColor: 'transparent',
            font: 'inherit',
            color: 'inherit',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <span>{category}</span>
          <span aria-hidden="true">{isOpen ? '▾' : '›'}</span>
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

export function Toolbox({ onAdd }: { onAdd: (item: ToolboxItem) => void }) {
  const categories = toolboxCategories();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [uploadingItem, setUploadingItem] = useState<ToolboxItem | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleAdd = useCallback(
    (item: ToolboxItem) => {
      setActiveId(item.id);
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
