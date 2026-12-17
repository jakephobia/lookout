import {
  OUTLOOK_BLOCK_PRESETS,
  OUTLOOK_BOX_PRESETS,
  type OutlookBlockChildPreset,
  type OutlookBlockKind,
  type OutlookBlockPreset,
  type OutlookBoxKind,
  type OutlookBoxPreset,
} from '../presets/presets';
import { LANGUAGE_BAR_PRESETS } from '../presets/languageBarPresets';
import {
  createDefaultLanguageBarConfig,
  normalizeLanguageBarConfig,
} from '../utils/languageBar';
import { getRequiredDesignToken } from '../utils/designTokens';
import type {
  CanvasElement,
  ElementType,
  LanguageBarConfig,
  LanguageBarStyleId,
} from './types';

function readToken(
  styles: CSSStyleDeclaration,
  name: string,
  fallback: string,
): string {
  try {
    const value = getRequiredDesignToken(styles, name);
    return value || fallback;
  } catch {
    return fallback;
  }
}

export interface ElementTheme {
  fill: string;
  stroke: string;
  color: string;
  background: string;
  fontFamily: string;
}

const FALLBACK_FONT_FAMILY = 'Calibri, Carlito, sans-serif';

export function defaultTheme(): ElementTheme {
  if (typeof document === 'undefined') {
    return {
      fill: '#ffffff',
      stroke: '#cbd5e1',
      color: '#1e293b',
      background: '#ffffff',
      fontFamily: FALLBACK_FONT_FAMILY,
    };
  }

  const styles = getComputedStyle(document.documentElement);

  return {
    fill: readToken(styles, '--color-neutral-0', '#ffffff'),
    stroke: readToken(styles, '--color-primary-300', '#94a3b8'),
    color: readToken(styles, '--color-primary-900', '#1e293b'),
    background: readToken(styles, '--color-neutral-0', '#ffffff'),
    fontFamily: readToken(styles, '--font-email-2', FALLBACK_FONT_FAMILY),
  };
}

function baseElement(
  id: string,
  type: ElementType,
  x: number,
  y: number,
  width: number,
  height: number,
  theme: ElementTheme,
): CanvasElement {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    locked: false,
    visible: true,
    preserveAspectRatio: true,
    fill: theme.fill,
    stroke: theme.stroke,
    strokeWidth: 0,
    borderStyle: 'solid',
    opacity: 1,
    text: '',
    fontFamily: theme.fontFamily,
    fontSize: 16,
    color: theme.color,
    textAlign: 'left',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
  };
}

export function createTextElement(
  id: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement {
  return {
    ...baseElement(id, 'TEXT', x, y, 220, 56, theme),
    text: 'Nuovo testo',
    fontSize: 16,
    color: theme.color,
    textAlign: 'center',
    fill: 'transparent',
    strokeWidth: 0,
    borderStyle: 'none',
  };
}

export function createShapeElement(
  id: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement {
  return {
    ...baseElement(id, 'SHAPE', x, y, 160, 160, theme),
    cornerRadius: 8,
  };
}

export function createButtonElement(
  id: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement {
  return {
    ...baseElement(id, 'BUTTON', x, y, 200, 56, theme),
    fill: theme.stroke,
    color: '#ffffff',
    cornerRadius: 8,
    label: 'Pulsante',
    text: 'Pulsante',
    href: '#',
    textAlign: 'center',
  };
}

export function createDividerElement(
  id: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement {
  return {
    ...baseElement(id, 'DIVIDER', x, y, 200, 2, theme),
    stroke: theme.stroke,
    strokeWidth: 1,
    fill: 'transparent',
  };
}

export function createImageElement(
  id: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement {
  return {
    ...baseElement(id, 'IMAGE', x, y, 160, 120, theme),
    fill: theme.background,
    stroke: theme.stroke,
    strokeWidth: 0,
    imageSrc: null,
  };
}

export function createGroupElement(
  id: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement {
  return {
    ...baseElement(id, 'GROUP', x, y, 200, 150, theme),
    fill: 'transparent',
    stroke: theme.stroke,
    strokeWidth: 0,
    borderStyle: 'dashed',
  };
}

export function createContainerElement(
  id: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement {
  return {
    ...baseElement(id, 'CONTAINER', x, y, 200, 150, theme),
    fill: theme.background,
    stroke: theme.stroke,
    strokeWidth: 0,
    borderStyle: 'solid',
    cornerRadius: 8,
  };
}

/* ------------------------------------------------------------------ */
/* Toolbox                                                            */
/* ------------------------------------------------------------------ */

export type ToolboxCategory =
  | 'Blocchi'
  | 'Box'
  | 'Bottoni CTA'
  | 'Barra della lingua'
  | 'Testo'
  | 'Forme'
  | 'Poligoni'
  | 'Frecce'
  | 'Banner'
  | 'Stelle'
  | 'Business'
  | 'Callout'
  | 'Media'
  | 'Email'
  | 'Struttura';

export interface ToolboxItem {
  id: string;
  category: ToolboxCategory;
  label: string;
  type: ElementType;
  shapeType?: string;
  width: number;
  height: number;
  defaults: Partial<CanvasElement>;
  /** Presente solo per i modelli multi-elemento della categoria Blocchi. */
  block?: OutlookBlockKind;
  /** Presente solo per i box multi-elemento della categoria Box. */
  box?: OutlookBoxKind;
  /** Quando vero, l'elemento è una barra della lingua (shapeType 'language-bar'):
   * si inserisce con click (come blocchi/box), non con drag dalla toolbox. */
  languageBar?: boolean;
  /** Stile della barra della lingua, letto da `languageBar.style` del preset. */
  style?: LanguageBarStyleId;
}

function blockToolboxItem(preset: OutlookBlockPreset): ToolboxItem {
  return {
    id: preset.toolboxItemId,
    category: 'Blocchi',
    label: preset.name,
    type: 'CONTAINER',
    shapeType: `block-${preset.kind}`,
    width: preset.width,
    height: preset.height,
    defaults: { ...preset.rootDefaults },
    block: preset.kind,
  };
}

function boxToolboxItem(preset: OutlookBoxPreset): ToolboxItem {
  return {
    id: preset.toolboxItemId,
    category: 'Box',
    label: preset.name,
    type: 'CONTAINER',
    shapeType:
      typeof preset.rootDefaults.shapeType === 'string'
        ? preset.rootDefaults.shapeType
        : `box-${preset.kind}`,
    width: preset.width,
    height: preset.height,
    defaults: { ...preset.rootDefaults },
    box: preset.kind,
  };
}

/**
 * Toolbox items della categoria 'Barra della lingua', derivati dai preset.
 * Ogni item espone `languageBar: true` e lo stile del preset.
 */
export function languageBarToolboxItems(): ToolboxItem[] {
  return LANGUAGE_BAR_PRESETS.map((preset): ToolboxItem => ({
    id: preset.id,
    category: 'Barra della lingua',
    label: preset.label,
    type: preset.type,
    shapeType: preset.shapeType,
    width: preset.width,
    height: preset.height,
    languageBar: true,
    style: preset.languageBar.style,
    defaults: preset.defaults,
  }));
}

export const TOOLBOX_ITEMS: ToolboxItem[] = [
  /* ---------- Blocchi ---------- */
  ...OUTLOOK_BLOCK_PRESETS.map(blockToolboxItem),
  /* ---------- Box ---------- */
  ...OUTLOOK_BOX_PRESETS.map(boxToolboxItem),
  /* ---------- Bottoni CTA ---------- */
  {
    id: 'cta-rounded',
    category: 'Bottoni CTA',
    label: 'CTA arrotondato',
    type: 'BUTTON',
    shapeType: 'cta-rounded',
    width: 220,
    height: 56,
    defaults: {
      href: '',
      label: 'Scopri di più',
      text: 'Scopri di più',
      fontWeight: 'bold',
      fontSize: 16,
      fill: '#2563eb',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      color: '#ffffff',
      cornerRadius: 10,
      textAlign: 'center',
    },
  },
  {
    id: 'cta-sharp',
    category: 'Bottoni CTA',
    label: 'CTA rettangolare',
    type: 'BUTTON',
    shapeType: 'cta-sharp',
    width: 220,
    height: 56,
    defaults: {
      href: '',
      label: 'Scopri di più',
      text: 'Scopri di più',
      fontWeight: 'bold',
      fontSize: 16,
      fill: '#1e293b',
      stroke: '#1e293b',
      strokeWidth: 0,
      borderStyle: 'solid',
      color: '#ffffff',
      cornerRadius: 0,
      textAlign: 'center',
    },
  },
  {
    id: 'cta-pill',
    category: 'Bottoni CTA',
    label: 'CTA pillola',
    type: 'BUTTON',
    shapeType: 'cta-pill',
    width: 220,
    height: 56,
    defaults: {
      href: '',
      label: 'Scopri di più',
      text: 'Scopri di più',
      fontWeight: 'bold',
      fontSize: 16,
      fill: '#0f766e',
      stroke: '#0f766e',
      strokeWidth: 0,
      borderStyle: 'solid',
      color: '#ffffff',
      cornerRadius: 28,
      textAlign: 'center',
    },
  },
  {
    id: 'cta-outline',
    category: 'Bottoni CTA',
    label: 'CTA contorno',
    type: 'BUTTON',
    shapeType: 'cta-outline',
    width: 220,
    height: 56,
    defaults: {
      href: '',
      label: 'Scopri di più',
      text: 'Scopri di più',
      fontWeight: 'bold',
      fontSize: 16,
      fill: 'transparent',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
      color: '#2563eb',
      cornerRadius: 10,
      textAlign: 'center',
    },
  },
  {
    id: 'cta-arrow',
    category: 'Bottoni CTA',
    label: 'CTA con freccia',
    type: 'BUTTON',
    shapeType: 'cta-arrow',
    width: 240,
    height: 56,
    defaults: {
      href: '',
      label: 'Scopri di più →',
      text: 'Scopri di più →',
      fontWeight: 'bold',
      fontSize: 16,
      fill: '#2563eb',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      color: '#ffffff',
      cornerRadius: 28,
      textAlign: 'center',
    },
  },
  {
    id: 'cta-compact',
    category: 'Bottoni CTA',
    label: 'CTA compatto',
    type: 'BUTTON',
    shapeType: 'cta-compact',
    width: 156,
    height: 44,
    defaults: {
      href: '',
      label: 'Iscriviti ora',
      text: 'Iscriviti ora',
      fontWeight: 'bold',
      fontSize: 14,
      fill: '#be123c',
      stroke: '#be123c',
      strokeWidth: 0,
      borderStyle: 'solid',
      color: '#ffffff',
      cornerRadius: 6,
      textAlign: 'center',
    },
  },
  /* ---------- Barra della lingua ---------- */
  ...languageBarToolboxItems(),
  /* ---------- Testo ---------- */
  {
    id: 'text-title',
    category: 'Testo',
    label: 'Titolo',
    type: 'TEXT',
    width: 220,
    height: 40,
    defaults: {
      text: 'Titolo',
      fontSize: 28,
      fontWeight: 'bold',
      textAlign: 'center',
      fill: 'transparent',
    },
  },
  {
    id: 'text-subtitle',
    category: 'Testo',
    label: 'Sottotitolo',
    type: 'TEXT',
    width: 220,
    height: 32,
    defaults: {
      text: 'Sottotitolo',
      fontSize: 20,
      textAlign: 'center',
      fill: 'transparent',
    },
  },
  {
    id: 'text-paragraph',
    category: 'Testo',
    label: 'Paragrafo',
    type: 'TEXT',
    width: 220,
    height: 88,
    defaults: {
      text: 'Inserisci qui il paragrafo di testo.',
      fontSize: 16,
      textAlign: 'left',
      fill: 'transparent',
    },
  },
  /* ---------- Forme ---------- */
  {
    id: 'shape-rect',
    category: 'Forme',
    label: 'Rettangolo',
    type: 'SHAPE',
    shapeType: 'rect',
    width: 160,
    height: 120,
    defaults: { cornerRadius: 8 },
  },
  {
    id: 'shape-square',
    category: 'Forme',
    label: 'Quadrato',
    type: 'SHAPE',
    shapeType: 'square',
    width: 120,
    height: 120,
    defaults: { cornerRadius: 4 },
  },
  {
    id: 'shape-circle',
    category: 'Forme',
    label: 'Cerchio',
    type: 'SHAPE',
    shapeType: 'circle',
    width: 120,
    height: 120,
    defaults: {},
  },
  {
    id: 'shape-ellipse',
    category: 'Forme',
    label: 'Ellisse',
    type: 'SHAPE',
    shapeType: 'ellipse',
    width: 180,
    height: 100,
    defaults: {},
  },
  {
    id: 'shape-line',
    category: 'Forme',
    label: 'Linea',
    type: 'SHAPE',
    shapeType: 'line',
    width: 160,
    height: 2,
    defaults: { fill: 'transparent', strokeWidth: 2 },
  },
  /* ---------- Poligoni ---------- */
  {
    id: 'polygon-triangle',
    category: 'Poligoni',
    label: 'Triangolo',
    type: 'SHAPE',
    shapeType: 'triangle',
    width: 120,
    height: 104,
    defaults: {},
  },
  {
    id: 'polygon-pentagon',
    category: 'Poligoni',
    label: 'Pentagono',
    type: 'SHAPE',
    shapeType: 'pentagon',
    width: 140,
    height: 130,
    defaults: {},
  },
  {
    id: 'polygon-hexagon',
    category: 'Poligoni',
    label: 'Esagono',
    type: 'SHAPE',
    shapeType: 'hexagon',
    width: 140,
    height: 120,
    defaults: {},
  },
  {
    id: 'polygon-octagon',
    category: 'Poligoni',
    label: 'Ottagono',
    type: 'SHAPE',
    shapeType: 'octagon',
    width: 140,
    height: 120,
    defaults: {},
  },
  /* ---------- Frecce ---------- */
  {
    id: 'arrow-right',
    category: 'Frecce',
    label: 'Freccia Destra',
    type: 'SHAPE',
    shapeType: 'arrow-right',
    width: 100,
    height: 60,
    defaults: {},
  },
  {
    id: 'arrow-left',
    category: 'Frecce',
    label: 'Freccia Sinistra',
    type: 'SHAPE',
    shapeType: 'arrow-left',
    width: 100,
    height: 60,
    defaults: {},
  },
  {
    id: 'arrow-up',
    category: 'Frecce',
    label: 'Freccia Su',
    type: 'SHAPE',
    shapeType: 'arrow-up',
    width: 60,
    height: 100,
    defaults: {},
  },
  {
    id: 'arrow-down',
    category: 'Frecce',
    label: 'Freccia Giù',
    type: 'SHAPE',
    shapeType: 'arrow-down',
    width: 60,
    height: 100,
    defaults: {},
  },
  {
    id: 'arrow-double',
    category: 'Frecce',
    label: 'Freccia Doppia',
    type: 'SHAPE',
    shapeType: 'arrow-double',
    width: 120,
    height: 60,
    defaults: {},
  },
  /* ---------- Banner ---------- */
  {
    id: 'banner-ribbon',
    category: 'Banner',
    label: 'Ribbon',
    type: 'SHAPE',
    shapeType: 'ribbon',
    width: 220,
    height: 60,
    defaults: {},
  },
  {
    id: 'banner-chevron',
    category: 'Banner',
    label: 'Chevron',
    type: 'SHAPE',
    shapeType: 'chevron',
    width: 160,
    height: 60,
    defaults: {},
  },
  {
    id: 'banner-streamer',
    category: 'Banner',
    label: 'Nastro',
    type: 'SHAPE',
    shapeType: 'streamer',
    width: 200,
    height: 70,
    defaults: {},
  },
  /* ---------- Stelle ---------- */
  {
    id: 'star-5',
    category: 'Stelle',
    label: 'Stella 5 punte',
    type: 'SHAPE',
    shapeType: 'star-5',
    width: 120,
    height: 120,
    defaults: {},
  },
  {
    id: 'star-6',
    category: 'Stelle',
    label: 'Stella 6 punte',
    type: 'SHAPE',
    shapeType: 'star-6',
    width: 120,
    height: 120,
    defaults: {},
  },
  {
    id: 'star-8',
    category: 'Stelle',
    label: 'Stella 8 punte',
    type: 'SHAPE',
    shapeType: 'star-8',
    width: 120,
    height: 120,
    defaults: {},
  },
  /* ---------- Business ---------- */
  {
    id: 'business-badge',
    category: 'Business',
    label: 'Badge',
    type: 'SHAPE',
    shapeType: 'badge',
    width: 100,
    height: 40,
    defaults: { cornerRadius: 20 },
  },
  {
    id: 'business-seal',
    category: 'Business',
    label: 'Sigillo',
    type: 'SHAPE',
    shapeType: 'seal',
    width: 120,
    height: 120,
    defaults: {},
  },
  {
    id: 'business-label',
    category: 'Business',
    label: 'Etichetta',
    type: 'SHAPE',
    shapeType: 'label',
    width: 140,
    height: 50,
    defaults: { cornerRadius: 6 },
  },
  {
    id: 'business-tag',
    category: 'Business',
    label: 'Tag',
    type: 'SHAPE',
    shapeType: 'tag',
    width: 120,
    height: 40,
    defaults: {},
  },
  /* ---------- Callout ---------- */
  {
    id: 'callout-balloon',
    category: 'Callout',
    label: 'Balloon',
    type: 'SHAPE',
    shapeType: 'balloon',
    width: 160,
    height: 100,
    defaults: {},
  },
  {
    id: 'callout-speech',
    category: 'Callout',
    label: 'Speech Bubble',
    type: 'SHAPE',
    shapeType: 'speech',
    width: 180,
    height: 90,
    defaults: {},
  },
  {
    id: 'callout-rect',
    category: 'Callout',
    label: 'Callout Rettangolare',
    type: 'SHAPE',
    shapeType: 'callout-rect',
    width: 200,
    height: 100,
    defaults: {},
  },
  /* ---------- Media ---------- */
  {
    id: 'media-image',
    category: 'Media',
    label: 'Immagine',
    type: 'IMAGE',
    shapeType: 'image',
    width: 160,
    height: 120,
    defaults: { imageSrc: null },
  },
  {
    id: 'media-gif',
    category: 'Media',
    label: 'GIF',
    type: 'IMAGE',
    shapeType: 'gif',
    width: 160,
    height: 120,
    defaults: { imageSrc: null },
  },
  {
    id: 'media-svg',
    category: 'Media',
    label: 'SVG',
    type: 'IMAGE',
    shapeType: 'svg',
    width: 160,
    height: 120,
    defaults: { imageSrc: null },
  },
  /* ---------- Email ---------- */
  {
    id: 'email-cta',
    category: 'Email',
    label: 'Bottone CTA',
    type: 'BUTTON',
    shapeType: 'cta',
    width: 220,
    height: 56,
    defaults: {
      href: '',
      color: '#ffffff',
      cornerRadius: 8,
      label: "Chiama all'azione",
      text: "Chiama all'azione",
      textAlign: 'center',
    },
  },
  {
    id: 'email-divider',
    category: 'Email',
    label: 'Divider',
    type: 'DIVIDER',
    shapeType: 'divider',
    width: 200,
    height: 2,
    defaults: { fill: 'transparent', strokeWidth: 1 },
  },
  {
    id: 'email-spacer',
    category: 'Email',
    label: 'Spacer',
    type: 'SHAPE',
    shapeType: 'spacer',
    width: 200,
    height: 24,
    defaults: { fill: 'transparent' },
  },
  /* ---------- Struttura ---------- */
  {
    id: 'struct-group',
    category: 'Struttura',
    label: 'Gruppo',
    type: 'GROUP',
    shapeType: 'group',
    width: 200,
    height: 150,
    defaults: {
      fill: 'transparent',
      stroke: '#94a3b8',
      strokeWidth: 0,
      borderStyle: 'dashed',
    },
  },
  {
    id: 'struct-container',
    category: 'Struttura',
    label: 'Container',
    type: 'CONTAINER',
    shapeType: 'container',
    width: 200,
    height: 150,
    defaults: {
      fill: '#f8fafc',
      stroke: '#cbd5e1',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 8,
    },
  },
];

function toolboxDefaults(
  item: ToolboxItem,
  theme: ElementTheme,
): Partial<CanvasElement> {
  const baseDefaults: Partial<CanvasElement> = {
    fill: theme.fill,
    stroke: theme.stroke,
    color: theme.color,
  };
  if (item.type === 'TEXT') {
    return {
      ...baseDefaults,
      fill: 'transparent',
      strokeWidth: 0,
      borderStyle: 'none',
      ...item.defaults,
    };
  }
  if (item.id === 'email-cta') {
    return {
      ...baseDefaults,
      fill: theme.stroke,
      color: '#ffffff',
      ...item.defaults,
    };
  }
  return { ...baseDefaults, ...item.defaults };
}

function normalizeBlockFontFamily(fontFamily: string): string {
  return fontFamily.includes(',')
    ? fontFamily
    : `${fontFamily}, Arial, Helvetica, sans-serif`;
}

type BlockStructuralFields = Pick<
  CanvasElement,
  'id' | 'type' | 'x' | 'y' | 'width' | 'height'
> &
  Partial<Pick<CanvasElement, 'parentId'>>;

function withBlockDefaults(
  base: CanvasElement,
  defaults: Partial<CanvasElement>,
  structural: BlockStructuralFields,
): CanvasElement {
  return {
    ...base,
    ...defaults,
    ...structural,
    fontFamily: normalizeBlockFontFamily(
      defaults.fontFamily ?? base.fontFamily ?? FALLBACK_FONT_FAMILY,
    ),
  };
}

function createBlockBaseElement(
  type: OutlookBlockChildPreset['type'],
  id: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement {
  switch (type) {
    case 'TEXT':
      return createTextElement(id, x, y, theme);
    case 'BUTTON':
      return createButtonElement(id, x, y, theme);
    case 'DIVIDER':
      return createDividerElement(id, x, y, theme);
    default:
      return createContainerElement(id, x, y, theme);
  }
}

function buildBlockChildElements(
  children: readonly OutlookBlockChildPreset[],
  parent: { id: string; x: number; y: number },
  rootId: string,
  theme: ElementTheme,
): CanvasElement[] {
  const elements: CanvasElement[] = [];
  for (const child of children) {
    const id = `${rootId}-${child.key}`;
    const x = parent.x + child.offsetX;
    const y = parent.y + child.offsetY;
    const base = createBlockBaseElement(child.type, id, x, y, theme);
    const structural: BlockStructuralFields = {
      id,
      type: child.type,
      x,
      y,
      width: child.width,
      height: child.height,
      parentId: parent.id,
    };
    elements.push(withBlockDefaults(base, child.defaults, structural));
    if (child.children && child.children.length > 0) {
      elements.push(
        ...buildBlockChildElements(child.children, { id, x, y }, rootId, theme),
      );
    }
  }
  return elements;
}

/**
 * Crea tutti gli elementi di un blocco Outlook-safe: il container radice e i
 * figli annidati con id stabili derivati da `rootId`. Il compiler li esporta
 * come tabelle annidate ripiegabili in Outlook (nessun flex/grid/position).
 */
function createCompositeElements(
  preset: Pick<
    OutlookBlockPreset,
    'width' | 'height' | 'rootDefaults' | 'children'
  >,
  rootId: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement[] {
  const base = createContainerElement(rootId, x, y, theme);
  const root = withBlockDefaults(base, preset.rootDefaults, {
    id: rootId,
    type: 'CONTAINER',
    x,
    y,
    width: preset.width,
    height: preset.height,
  });
  return [
    root,
    ...buildBlockChildElements(
      preset.children,
      { id: rootId, x, y },
      rootId,
      theme,
    ),
  ];
}

export function createBlockElementsFromToolboxItem(
  item: ToolboxItem,
  rootId: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement[] {
  if (!item.block) {
    return [];
  }
  const preset = OUTLOOK_BLOCK_PRESETS.find(
    candidate => candidate.kind === item.block,
  );
  if (!preset) {
    return [];
  }
  return createCompositeElements(preset, rootId, x, y, theme);
}

export function createBoxElementsFromToolboxItem(
  item: ToolboxItem,
  rootId: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement[] {
  if (!item.box) {
    return [];
  }
  const preset = OUTLOOK_BOX_PRESETS.find(
    candidate => candidate.kind === item.box,
  );
  if (!preset) {
    return [];
  }
  return createCompositeElements(preset, rootId, x, y, theme);
}

export function createElementFromToolboxItem(
  item: ToolboxItem,
  id: string,
  x: number,
  y: number,
  theme: ElementTheme,
): CanvasElement {
  if (item.block) {
    const [root] = createBlockElementsFromToolboxItem(item, id, x, y, theme);
    if (root) {
      return root;
    }
  }
  if (item.box) {
    const [root] = createBoxElementsFromToolboxItem(item, id, x, y, theme);
    if (root) {
      return root;
    }
  }
  const base = baseElement(id, item.type, x, y, item.width, item.height, theme);
  let element: CanvasElement = {
    ...base,
    ...toolboxDefaults(item, theme),
    shapeType: item.shapeType ?? base.shapeType,
  };
  if (item.languageBar) {
    const config = normalizeLanguageBarConfig(
      item.defaults.languageBar ?? createDefaultLanguageBarConfig(),
    );
    element = {
      ...element,
      languageBar: JSON.parse(JSON.stringify(config)) as LanguageBarConfig,
    };
  }
  return element;
}

export function toolboxCategories(): ToolboxCategory[] {
  return [
    'Blocchi',
    'Box',
    'Bottoni CTA',
    'Barra della lingua',
    'Testo',
    'Forme',
    'Poligoni',
    'Frecce',
    'Banner',
    'Stelle',
    'Business',
    'Callout',
    'Media',
    'Email',
    'Struttura',
  ];
}

export function toolboxItemsByCategory(
  category: ToolboxCategory,
): ToolboxItem[] {
  return TOOLBOX_ITEMS.filter(item => item.category === category);
}
