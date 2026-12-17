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
  createElementFromToolboxItem,
  defaultTheme,
  toolboxCategories,
  toolboxItemsByCategory,
  type ToolboxItem,
} from '../store/elementFactory';
import type { CanvasElement, LanguageBarConfig } from '../store/types';
import { OUTLOOK_BOX_PRESETS, type OutlookBoxPreset } from '../presets/presets';
import {
  LANGUAGE_BAR_PRESETS,
  type LanguageBarPreset,
} from '../presets/languageBarPresets';
import {
  getLanguageDefinition,
  getLanguageBarLabel,
  getVisibleLanguageDefinitions,
  normalizeLanguageBarConfig,
  resolveLanguageBarActiveTextColor,
} from '../utils/languageBar';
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

/* Anteprima barra della lingua: stage a dimensioni fisse centrato nella card.
 * La barra interna viene resa con le proporzioni reali del preset e ridotta
 * con transform: scale() per non eccedere mai i bordi della card. Le bandierine
 * mantengono il rapporto paesaggio 3:2. */
const LANGUAGE_BAR_STAGE_HEIGHT = 44;
const LANGUAGE_BAR_STAGE_NOMINAL_WIDTH = 260;
const LANGUAGE_BAR_FLAG_WIDTH = 18;
const LANGUAGE_BAR_FLAG_HEIGHT = 12; // 3:2 paesaggio

interface LanguageBarPreviewProps {
  item: ToolboxItem;
}

function buildLanguageBarTabRadius(
  defaults: Partial<CanvasElement>,
  isPillLike: boolean,
): string {
  if (isPillLike) {
    return 'var(--radius-pill)';
  }
  if (typeof defaults.cornerRadius === 'number' && defaults.cornerRadius > 0) {
    return `${Math.min(defaults.cornerRadius, 6)}px`;
  }
  return '0px';
}

function buildLanguageBarBorder(
  defaults: Partial<CanvasElement>,
): string | null {
  if (
    typeof defaults.strokeWidth === 'number' &&
    defaults.strokeWidth > 0 &&
    defaults.borderStyle &&
    defaults.borderStyle !== 'none'
  ) {
    return `${defaults.strokeWidth}px ${defaults.borderStyle} ${
      defaults.stroke ?? 'transparent'
    }`;
  }
  return null;
}

function buildLanguageBarBarStyle(
  defaults: Partial<CanvasElement>,
  tabRadius: string,
): React.CSSProperties {
  const border = buildLanguageBarBorder(defaults);
  const barStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: `${LANGUAGE_BAR_STAGE_HEIGHT}px`,
    overflow: 'hidden',
    boxSizing: 'border-box',
    backgroundColor: defaults.fill ?? 'transparent',
    borderRadius: tabRadius,
  };
  if (border) {
    barStyle.border = border;
  }
  return barStyle;
}

function buildLanguageBarInnerStyle(
  preset: LanguageBarPreset,
  scale: number,
): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 'var(--space-2)',
    width: `${preset.width}px`,
    height: `${preset.height}px`,
    transform: `scale(${scale})`,
    transformOrigin: 'center center',
    flexShrink: 0,
  };
}

function resolveTabFontWeight(fontWeight: unknown): string {
  return typeof fontWeight === 'string' || typeof fontWeight === 'number'
    ? String(fontWeight)
    : 'bold';
}

function resolveTabFontFamily(fontFamily: unknown): string {
  return typeof fontFamily === 'string' && fontFamily
    ? fontFamily
    : 'Arial, Helvetica, sans-serif';
}

function buildLanguageBarTabStyle(
  config: LanguageBarConfig,
  defaults: Partial<CanvasElement>,
  active: boolean,
  isPillLike: boolean,
  isUnderline: boolean,
  fontSize: number,
  tabRadius: string,
): React.CSSProperties {
  const tabColor = active
    ? resolveLanguageBarActiveTextColor(config)
    : (defaults.color ?? '#0f172a');
  let tabBg = 'transparent';
  if (isPillLike) {
    if (active) {
      tabBg = config.activeColor;
    } else if (config.style === 'soft-buttons') {
      tabBg = '#f1f5f9';
    }
  }
  const tabStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 'var(--space-1)',
    color: tabColor,
    backgroundColor: tabBg,
    borderRadius: tabRadius,
    fontWeight: resolveTabFontWeight(defaults.fontWeight),
    fontSize: `${fontSize}px`,
    fontFamily: resolveTabFontFamily(defaults.fontFamily),
    padding: `0 ${Math.max(4, Math.round(fontSize * 0.4))}px`,
  };
  if (isUnderline && active) {
    tabStyle.borderBottom = `2px solid ${config.activeColor}`;
    tabStyle.paddingBottom = '2px';
  }
  return tabStyle;
}

/**
 * Anteprima visiva reale di una barra della lingua: legge i dati dai preset
 * (lingue, stile, colori, etichette short/full) e li renderizza con le
 * stesse regole di layout del componente finale (bandierine, separatori '|',
 * pillole, sottolineatura, barra scura).
 */
function LanguageBarPreview({ item }: LanguageBarPreviewProps) {
  const preset = LANGUAGE_BAR_PRESETS.find(p => p.id === item.id);
  if (!preset) {
    return null;
  }
  const config = normalizeLanguageBarConfig(preset.languageBar);
  const defaults = preset.defaults;
  const langs = getVisibleLanguageDefinitions(config);
  const designFontSize = Math.max(
    8,
    typeof defaults.fontSize === 'number' ? defaults.fontSize : 14,
  );
  const scale = Math.min(
    1,
    LANGUAGE_BAR_STAGE_NOMINAL_WIDTH / Math.max(1, preset.width),
    LANGUAGE_BAR_STAGE_HEIGHT / Math.max(1, preset.height),
  );
  const isPillLike =
    config.style === 'pills' ||
    config.style === 'dark' ||
    config.style === 'soft-buttons';
  const isUnderline = config.style === 'underline';
  const isFlagsPipes = config.style === 'flags-pipes';
  const tabRadius = buildLanguageBarTabRadius(defaults, isPillLike);

  return (
    <div
      className="lookout-language-bar-preview"
      data-testid={`language-bar-preview-${item.id}`}
      data-language-bar-preview={item.id}
      role="img"
      title={`Anteprima: ${item.label}`}
      aria-label={`Anteprima: ${item.label}`}
      style={buildLanguageBarBarStyle(defaults, tabRadius)}
    >
      <div
        className="lookout-language-bar-preview__inner"
        style={buildLanguageBarInnerStyle(preset, scale)}
      >
        {langs.map((def, index) => {
          const active = def.code === config.activeLanguage;
          const definition = getLanguageDefinition(def.code);
          const label = getLanguageBarLabel(def, config);
          const tabStyle = buildLanguageBarTabStyle(
            config,
            defaults,
            active,
            isPillLike,
            isUnderline,
            designFontSize,
            tabRadius,
          );
          return (
            <div
              key={def.code}
              className="lookout-language-bar-preview__tab"
              data-language-tab={def.code}
              data-language-active={active ? 'true' : 'false'}
              style={tabStyle}
            >
              {config.showFlags && definition && (
                <img
                  src={definition.flagDataUrl}
                  alt=""
                  aria-hidden="true"
                  data-flag={def.code}
                  width={LANGUAGE_BAR_FLAG_WIDTH}
                  height={LANGUAGE_BAR_FLAG_HEIGHT}
                  style={{
                    width: `${LANGUAGE_BAR_FLAG_WIDTH}px`,
                    height: `${LANGUAGE_BAR_FLAG_HEIGHT}px`,
                    display: 'block',
                    flexShrink: 0,
                    border: '0.5px solid var(--color-primary-200)',
                  }}
                />
              )}
              <span
                className="lookout-language-bar-preview__label"
                data-language-label={def.code}
                data-language-active={active ? 'true' : 'false'}
                style={{
                  color: tabStyle.color,
                  fontWeight: tabStyle.fontWeight,
                  fontSize: tabStyle.fontSize,
                  fontFamily: tabStyle.fontFamily,
                }}
              >
                {label}
              </span>
              {index < langs.length - 1 && isFlagsPipes && (
                <span
                  role="separator"
                  aria-label="Separatore lingua"
                  data-language-separator="true"
                  className="lookout-language-bar-preview__separator"
                  style={{ lineHeight: 1 }}
                >
                  |
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ToolboxItemCard({ item, onAdd, activeId }: ToolboxItemProps) {
  const isActive = activeId === item.id;
  // Blocchi e box sono inseriti con un click (D16): non sono trascinabili
  // singolarmente dal toolbox. La barra della lingua si puo' sia trascinare
  // nel punto desiderato della mail sia aggiungere con un click.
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
      className={
        item.languageBar
          ? 'lookout-library-card lookout-library-card--language-bar'
          : 'lookout-library-card'
      }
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
      ) : item.languageBar ? (
        <LanguageBarPreview item={item} />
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
      if (item.block || item.box || item.languageBar) {
        const store = useProjectStore.getState();
        const pageWidth =
          Number.isFinite(store.page.width) && store.page.width > 0
            ? store.page.width
            : DEFAULT_PAGE_WIDTH;
        const placement = item.languageBar
          ? {
              x: Math.max(0, Math.round((pageWidth - item.width) / 2)),
              y: BLOCK_MARGIN,
            }
          : nextBlockPosition(store.elements, pageWidth, item.width);
        const rootId = `el-${uuidv4()}`;
        const theme = defaultTheme();
        const elements = item.languageBar
          ? [
              createElementFromToolboxItem(
                item,
                rootId,
                placement.x,
                placement.y,
                theme,
              ),
            ]
          : item.box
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
