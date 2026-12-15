/* LOOKOUT — Mapping proprietà elemento → inline CSS per l'editor.
 *
 * ATTENZIONE: questo mapping è editor-side. Non tutte le proprietà emesse
 * (transform, position/left/top, z-index, pointer-events, object-fit, ...)
 * sono supportate dal motore Word/Outlook: l'export della Fase 8 dovrà
 * applicare una whitelist separata e non usare questo modulo così com'è.
 *
 * Ogni proprietà di stile di CanvasElement ha UNA e una sola corrispondenza
 * con una proprietà CSS inline. Questo modulo è l'unica fonte di verità per
 * il mapping; il pannello Proprietà lo consuma 1:1.
 *
 * Regole:
 * - ogni entry mappa esattamente una proprietà elemento → una proprietà CSS;
 * - nessun valore "magico": i valori vengono serializzati così come sono o
 *   con suffissi di unità espliciti (px, deg, ecc.);
 * - le proprietà non stilistiche (id, type, parentId, text, imageSrc, ecc.)
 *   non hanno mapping CSS e non rientrano nel conteggio di copertura.
 */

import type { CanvasElement } from '../store/types';

type CssSerializer = (value: unknown) => string;

const px = (value: unknown): string => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? `${numeric}px` : '0px';
};

function safeScale(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, value)
    : 1;
}

/** Dimensioni effettive dopo il ridimensionamento tramite Transformer. */
export function getScaledSize(element: CanvasElement): {
  width: number;
  height: number;
} {
  return {
    width: element.width * safeScale(element.scaleX),
    height: element.height * safeScale(element.scaleY),
  };
}

export interface CssPropertyMapping {
  /** Proprietà di CanvasElement (fonte). */
  readonly elementProperty: keyof CanvasElement;
  /** Proprietà CSS inline di destinazione. */
  readonly cssProperty: string;
  /** Serializza il valore grezzo in una stringa CSS. */
  readonly serialize: CssSerializer;
  /** Se false, la proprietà non viene emessa per quell'elemento. */
  readonly appliesTo?: (element: CanvasElement) => boolean;
}

/* Tutti i mapping supportati. L'ordine è stabile per i test di snapshot. */
export const ELEMENT_CSS_MAP: readonly CssPropertyMapping[] = [
  /* --- Layout --- */
  {
    elementProperty: 'width',
    cssProperty: 'width',
    serialize: px,
  },
  {
    elementProperty: 'height',
    cssProperty: 'height',
    serialize: px,
  },
  {
    elementProperty: 'x',
    cssProperty: 'left',
    serialize: px,
  },
  {
    elementProperty: 'y',
    cssProperty: 'top',
    serialize: px,
  },
  {
    elementProperty: 'zIndex',
    cssProperty: 'z-index',
    serialize: value => `${Number(value)}`,
  },
  {
    elementProperty: 'rotation',
    cssProperty: 'transform',
    serialize: value => `rotate(${Number(value)}deg)`,
  },
  {
    elementProperty: 'visible',
    cssProperty: 'display',
    serialize: function serializeVisible(value: unknown) {
      return value ? 'block' : 'none';
    },
  },
  /* --- Design --- */
  {
    elementProperty: 'fill',
    cssProperty: 'background-color',
    serialize: value => `${value}`,
    appliesTo: element =>
      typeof element.fill !== 'undefined' &&
      element.fill !== 'transparent' &&
      element.type !== 'TEXT',
  },
  {
    elementProperty: 'stroke',
    cssProperty: 'border-color',
    serialize: value => `${value}`,
    // Il testo nell'editor non ha box/bordo: non va esportato.
    appliesTo: element => element.type !== 'TEXT',
  },
  {
    elementProperty: 'strokeWidth',
    cssProperty: 'border-width',
    serialize: px,
    appliesTo: element => element.type !== 'TEXT',
  },
  {
    elementProperty: 'borderStyle',
    cssProperty: 'border-style',
    serialize: value => `${value}`,
    appliesTo: element =>
      element.borderStyle !== 'none' && element.type !== 'TEXT',
  },
  {
    elementProperty: 'cornerRadius',
    cssProperty: 'border-radius',
    serialize: px,
    appliesTo: element => element.type !== 'TEXT',
  },
  {
    elementProperty: 'opacity',
    cssProperty: 'opacity',
    serialize: value => `${Number(value)}`,
  },
  /* --- Tipografia --- */
  {
    elementProperty: 'color',
    cssProperty: 'color',
    serialize: value => `${value}`,
  },
  {
    elementProperty: 'fontFamily',
    cssProperty: 'font-family',
    serialize: value => `${value}`,
  },
  {
    elementProperty: 'fontSize',
    cssProperty: 'font-size',
    serialize: px,
  },
  {
    elementProperty: 'fontWeight',
    cssProperty: 'font-weight',
    serialize: value => `${value}`,
  },
  {
    elementProperty: 'textAlign',
    cssProperty: 'text-align',
    serialize: value => `${value}`,
  },
  {
    elementProperty: 'lineHeight',
    cssProperty: 'line-height',
    serialize: value => `${Number(value)}`,
  },
  {
    elementProperty: 'letterSpacing',
    cssProperty: 'letter-spacing',
    serialize: px,
  },
  /* --- Stato / media --- */
  {
    elementProperty: 'locked',
    cssProperty: 'pointer-events',
    serialize: function serializeLocked(value: unknown) {
      return value ? 'none' : 'auto';
    },
  },
  {
    elementProperty: 'fit',
    cssProperty: 'object-fit',
    serialize: value => `${value}`,
    appliesTo: element =>
      typeof element.fit !== 'undefined' && element.fit !== 'none',
  },
];

/**
 * Proprietà di stile esposte dal pannello Proprietà.
 * Dev'essere mappate 1:1: verifica di copertura in elementCss.test.ts.
 */
export const STYLE_PROPERTIES: readonly (keyof CanvasElement)[] =
  ELEMENT_CSS_MAP.map(mapping => mapping.elementProperty);

/**
 * Converte un elemento in un oggetto di stili inline CSS.
 * Le chiavi sono proprietà CSS, i valori stringhe già serializzate.
 * `position: relative` viene aggiunto quando x o y sono definiti, perché
 * left/top abbiano effetto nel flusso di posta.
 */
const UNSAFE_CSS_VALUE = /[\r\n\t;{}<>]/g;

function sanitizeCssValue(value: string): string {
  return value
    .replace(UNSAFE_CSS_VALUE, '')
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript\s*:/gi, '');
}

// eslint-disable-next-line complexity
export function elementToInlineCss(
  element: CanvasElement,
): Record<string, string> {
  const css: Record<string, string> = {};
  const scaleX = safeScale(element.scaleX);
  const scaleY = safeScale(element.scaleY);
  const averageScale = (scaleX + scaleY) / 2;
  // Konva applica il resize come scaleX/scaleY: per l'export (e per
  // l'anteprima CSS) le dimensioni e le metriche visive devono rifletterlo.
  const effective: CanvasElement = {
    ...element,
    width: element.width * scaleX,
    height: element.height * scaleY,
    // Il testo non segue mai la scala del box: niente stretch del carattere.
    fontSize: element.fontSize,
    letterSpacing: element.letterSpacing,
    strokeWidth:
      typeof element.strokeWidth === 'number'
        ? element.strokeWidth * averageScale
        : element.strokeWidth,
    cornerRadius:
      typeof element.cornerRadius === 'number'
        ? element.cornerRadius * averageScale
        : element.cornerRadius,
  };

  for (const mapping of ELEMENT_CSS_MAP) {
    if (mapping.appliesTo && !mapping.appliesTo(effective)) {
      continue;
    }
    const value = effective[mapping.elementProperty];
    if (value === null || typeof value === 'undefined') {
      continue;
    }
    if (
      mapping.elementProperty === 'fill' &&
      typeof value === 'string' &&
      value.includes('gradient')
    ) {
      // Outlook non supporta gradient in background-color: usa
      // background-image così VmlFallback può generare il v:fill.
      css['background-image'] = sanitizeCssValue(value);
      continue;
    }
    css[mapping.cssProperty] = sanitizeCssValue(mapping.serialize(value));
  }

  // Konva usa lineHeight default = 1: allineiamo l'export per evitare che il
  // testo occupi più righe/altezza dell'editor e sbordi dal box.
  if (
    (element.type === 'TEXT' ||
      element.type === 'BUTTON' ||
      element.type === 'SHAPE') &&
    typeof css['line-height'] === 'undefined'
  ) {
    css['line-height'] = '1';
  }

  if (typeof element.x !== 'undefined' || typeof element.y !== 'undefined') {
    css.position = 'relative';
  }

  return css;
}

/** Serializza un oggetto di stili in una stringa CSS inline. */
export function inlineCssString(css: Record<string, string>): string {
  return Object.entries(css)
    .map(([property, value]) => `${property}:${value}`)
    .join(';');
}

/** Verifica che una proprietà elemento abbia un mapping CSS definito. */
export function hasCssMapping(elementProperty: string): boolean {
  return ELEMENT_CSS_MAP.some(
    mapping => mapping.elementProperty === elementProperty,
  );
}
