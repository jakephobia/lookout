import { MAX_NESTING_LEVEL, type CanvasElement } from '../store/types';
import type { Project } from '../storage/types';
import { elementToInlineCss } from '../utils/elementCss';
import {
  buildElementMap,
  getElementDepth,
  getParentCycleIds,
  getVisibleElements,
} from '../utils/elementTree';
import { classifyImageSrc, sanitizeHref } from '../utils/urlPolicy';
import {
  EDITOR_ONLY_CSS,
  isColorCssProperty,
  isSafeCssColor,
  normalizeFontFamily,
  OUTLOOK_SAFE_CSS_PROPERTIES,
  shouldUseApproximateColor,
  VML_REQUIRED_CSS,
} from './cssRules';
import type { ValidationIssue, GlobalStatus } from './types';

/**
 * Whitelist di attributi HTML consentiti (inclusi quelli VML usati
 * nell'export). Qualsiasi attributo non in questa lista genera un ERROR.
 */
const ALLOWED_ATTRIBUTES = new Set([
  'role',
  'align',
  'valign',
  'lang',
  'width',
  'height',
  'colspan',
  'rowspan',
  'cellpadding',
  'cellspacing',
  'border',
  // Classi stabili lk-* per il responsive Outlook Mobile (chunk 3).
  'class',
  'style',
  'src',
  'alt',
  'href',
  'target',
  'title',
  'charset',
  'viewport',
  'content',
  'name',
  'http-equiv',
  // Namespace HTML/VML dichiarati sull'elemento <html>
  'xmlns:v',
  'xmlns:o',
  'xmlns:w',
  'arcsize',
  'fillcolor',
  'stroke',
  'stroked',
  'strokecolor',
  'strokeweight',
  'color',
  'color2',
  'angle',
  'type',
  'inset',
]);

const ALLOWED_TAGS = new Set([
  'html',
  'head',
  'meta',
  'title',
  'style',
  'body',
  'table',
  'tbody',
  'tr',
  'td',
  'th',
  'img',
  'div',
  'hr',
  'span',
  'p',
  'br',
  'a',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  // VML: consentito solo nell'output MSO (HtmlBuilder/VmlFallback)
  'v:roundrect',
  'v:rect',
  'v:oval',
  'v:shape',
  'v:group',
  'v:line',
  'v:path',
  'v:fill',
  'v:textbox',
  'w:anchorlock',
  // Office settings MSO: immagini a 96 DPI (dentro conditional comment).
  // `<xml>` è il wrapper canonico Microsoft/Litmus richiesto da Outlook
  // Desktop per applicare <o:PixelsPerInch>.
  'xml',
  'o:officedocumentsettings',
  'o:allowpng',
  'o:pixelsperinch',
]);

/**
 * Codici di validazione standardizzati.
 */
export const VALIDATION_CODES = {
  TAG_NOT_ALLOWED: 'TAG_NOT_ALLOWED',
  ATTRIBUTE_NOT_ALLOWED: 'ATTRIBUTE_NOT_ALLOWED',
  CSS_PROPERTY_NOT_ALLOWED: 'CSS_PROPERTY_NOT_ALLOWED',
  GRADIENT_NOT_SUPPORTED: 'GRADIENT_NOT_SUPPORTED',
  BOX_SHADOW_NOT_SUPPORTED: 'BOX_SHADOW_NOT_SUPPORTED',
  TEXT_SHADOW_NOT_SUPPORTED: 'TEXT_SHADOW_NOT_SUPPORTED',
  BORDER_RADIUS_NOT_SUPPORTED: 'BORDER_RADIUS_NOT_SUPPORTED',
  POSITION_NOT_SUPPORTED: 'POSITION_NOT_SUPPORTED',
  FLEX_GRID_NOT_SUPPORTED: 'FLEX_GRID_NOT_SUPPORTED',
  NESTING_TOO_DEEP: 'NESTING_TOO_DEEP',
  CONTAINER_LIMIT_EXCEEDED: 'CONTAINER_LIMIT_EXCEEDED',
  PROJECT_ELEMENTS_TOO_MANY: 'PROJECT_ELEMENTS_TOO_MANY',
  PARENT_CYCLE: 'PARENT_CYCLE',
  OVERLAP_NOT_SUPPORTED: 'OVERLAP_NOT_SUPPORTED',
  ASSET_URL_NOT_RESOLVABLE: 'ASSET_URL_NOT_RESOLVABLE',
  DATA_URI_IMAGE_NOT_EXPORTABLE: 'DATA_URI_IMAGE_NOT_EXPORTABLE',
  HTTP_IMAGE_NOT_SECURE: 'HTTP_IMAGE_NOT_SECURE',
  OBJECT_FIT_NOT_SUPPORTED: 'OBJECT_FIT_NOT_SUPPORTED',
  URL_NOT_ALLOWED: 'URL_NOT_ALLOWED',
  RGBA_NOT_SUPPORTED: 'RGBA_NOT_SUPPORTED',
  IMAGE_MISSING_DIMENSIONS: 'IMAGE_MISSING_DIMENSIONS',
  FONT_WITHOUT_FALLBACK: 'FONT_WITHOUT_FALLBACK',
  COMPILE_FAILED: 'COMPILE_FAILED',
} as const;

export type ValidationCode =
  (typeof VALIDATION_CODES)[keyof typeof VALIDATION_CODES];

/**
 * Valida un singolo elemento canvas contro le regole di compatibilità Outlook.
 * Restituisce una lista di issue per quell'elemento.
 */
/**
 * Un href è ammesso solo se passa la policy condivisa (allowlist di schemi,
 * rimozione dei caratteri di controllo). `data:` è sempre rifiutato.
 */
function isAllowedHref(value: string): boolean {
  return sanitizeHref(value) !== null;
}

/**
 * Un src immagine è ammesso nell'export solo se è un URL http/https o un
 * percorso relativo. `data:`, `blob:` e `asset:` non vengono incorporati
 * (D3): il validator li segnala e l'HTML li omette.
 */
function isAllowedImageUrl(value: string): boolean {
  const kind = classifyImageSrc(value);
  return kind === 'https' || kind === 'http' || kind === 'relative';
}

function isUnsafeStyleValue(value: string): boolean {
  return /(javascript\s*:|expression\s*\(|behavior\s*:|\burl\s*\(\s*['"]?\s*(?:javascript|vbscript)\s*:)/i.test(
    value,
  );
}

// eslint-disable-next-line complexity
export function validateElement(element: CanvasElement): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const css = elementToInlineCss(element);
  const { type, id } = element;

  for (const [prop, value] of Object.entries(css)) {
    if (prop === 'position' && (value === 'fixed' || value === 'absolute')) {
      issues.push({
        elementId: id,
        type: 'ERROR',
        code: VALIDATION_CODES.POSITION_NOT_SUPPORTED,
        message: `Proprietà CSS '${prop}: ${value}' non supportata in Outlook Desktop.`,
        fixHint: 'Usa position: relative o rimuovi il posizionamento.',
      });
    }

    if (
      prop === 'display' &&
      (value.toLowerCase().includes('flex') ||
        value.toLowerCase().includes('grid'))
    ) {
      issues.push({
        elementId: id,
        type: 'ERROR',
        code: VALIDATION_CODES.FLEX_GRID_NOT_SUPPORTED,
        message: `Display '${value}' non supportato in Outlook Desktop.`,
        fixHint: 'Usa layout a tabella (table/tr/td) invece di Flexbox/Grid.',
      });
    }

    if (VML_REQUIRED_CSS.has(prop)) {
      if (prop === 'border-radius' && (value === '0px' || value === '0')) {
        continue;
      }
      const codeMap: Record<string, ValidationCode> = {
        'border-radius': VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED,
        'background-image': VALIDATION_CODES.GRADIENT_NOT_SUPPORTED,
        'box-shadow': VALIDATION_CODES.BOX_SHADOW_NOT_SUPPORTED,
        'text-shadow': VALIDATION_CODES.TEXT_SHADOW_NOT_SUPPORTED,
      };
      issues.push({
        elementId: id,
        type: 'WARNING',
        code: codeMap[prop] || VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
        message: `Proprietà CSS '${prop}' richiede VML fallback in Outlook Desktop.`,
        fixHint:
          'Verifica che VML fallback venga applicato in export. Considera alternativa con colore solido/bordi quadrati.',
      });
      continue;
    }

    if (!OUTLOOK_SAFE_CSS_PROPERTIES.has(prop) && !EDITOR_ONLY_CSS.has(prop)) {
      issues.push({
        elementId: id,
        type: 'WARNING',
        code: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
        message: `Proprietà CSS '${prop}' potrebbe non essere supportata in Outlook.`,
        fixHint: 'Verifica la compatibilità o rimuovi la proprietà.',
      });
    }

    if (isColorCssProperty(prop) && shouldUseApproximateColor(value)) {
      issues.push({
        elementId: id,
        type: 'WARNING',
        code: VALIDATION_CODES.RGBA_NOT_SUPPORTED,
        message: `Il colore '${prop}: ${value}' usa alpha/HSL non supportati da Outlook Desktop.`,
        fixHint:
          'Usa un colore esadecimale solido: nell’export l’alpha viene ignorato.',
      });
    }

    if (prop === 'font-family' && !normalizeFontFamily(value).includes(',')) {
      issues.push({
        elementId: id,
        type: 'WARNING',
        code: VALIDATION_CODES.FONT_WITHOUT_FALLBACK,
        message: `Il font '${value}' non dichiara una famiglia di fallback.`,
        fixHint:
          'Aggiungi un fallback allo stack, es. "Arial, Helvetica, sans-serif".',
      });
    }
  }

  if (element.rotation % 360 !== 0) {
    issues.push({
      elementId: id,
      type: 'WARNING',
      code: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
      message: 'La rotazione non è esportata in Outlook Desktop.',
      fixHint: 'Riporta la rotazione a 0° o esporta con un elemento grafico.',
    });
  }

  if (typeof element.opacity === 'number' && element.opacity < 1) {
    issues.push({
      elementId: id,
      type: 'WARNING',
      code: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
      message: 'La trasparenza non è esportata in Outlook Desktop.',
      fixHint: 'Usa un colore pieno equivalente prima dell’esportazione.',
    });
  }

  if (type === 'IMAGE') {
    if (!element.alt) {
      issues.push({
        elementId: id,
        type: 'WARNING',
        code: 'MISSING_ALT_TEXT',
        message: 'Immagine senza attributo alt.',
        fixHint: 'Aggiungi testo alternativo per accessibilità.',
      });
    }
    if (
      typeof element.width !== 'number' ||
      element.width <= 0 ||
      typeof element.height !== 'number' ||
      element.height <= 0
    ) {
      issues.push({
        elementId: id,
        type: 'WARNING',
        code: VALIDATION_CODES.IMAGE_MISSING_DIMENSIONS,
        message:
          'Immagine senza width/height positivi: Outlook può alterarne le dimensioni.',
        fixHint: 'Imposta dimensioni positive all’immagine prima di esportare.',
      });
    }
    const source = element.src || element.imageSrc || '';
    if (!source) {
      if (element.assetId) {
        // QA-04/SEC-04: assetId è un riferimento locale, non pubblicabile.
        issues.push({
          elementId: id,
          type: 'WARNING',
          code: VALIDATION_CODES.ASSET_URL_NOT_RESOLVABLE,
          message:
            'L’immagine usa un asset locale (assetId): non viene incorporata nell’HTML esportato.',
          fixHint:
            'Carica l’immagine su un URL pubblico https://; lo storage locale non è esportabile (D3).',
        });
      } else {
        issues.push({
          elementId: id,
          type: 'ERROR',
          code: VALIDATION_CODES.ASSET_URL_NOT_RESOLVABLE,
          message: 'Immagine senza sorgente: non verrà renderizzata.',
          fixHint: 'Imposta un URL immagine pubblico https://.',
        });
      }
    } else {
      const kind = classifyImageSrc(source);
      if (
        kind === 'data' ||
        (kind === 'invalid' && /^\s*data:/i.test(source))
      ) {
        // D3: nessun incorporamento data URI. L'HTML omette l'<img>, quindi
        // il progetto non può essere dichiarato SAFE.
        issues.push({
          elementId: id,
          type: 'WARNING',
          code: VALIDATION_CODES.DATA_URI_IMAGE_NOT_EXPORTABLE,
          message:
            'La data URI dell’immagine non viene incorporata nell’HTML esportato (D3).',
          fixHint:
            'Carica l’immagine su un URL pubblico https:// per poterla esportare.',
        });
      } else if (kind === 'blob' || kind === 'asset') {
        issues.push({
          elementId: id,
          type: 'WARNING',
          code: VALIDATION_CODES.ASSET_URL_NOT_RESOLVABLE,
          message:
            'Il sorgente immagine è un riferimento locale non caricabile in Outlook.',
          fixHint:
            'Usa un URL pubblico https://; blob:/asset: non sono esportabili (D3).',
        });
      } else if (kind === 'http') {
        issues.push({
          elementId: id,
          type: 'WARNING',
          code: VALIDATION_CODES.HTTP_IMAGE_NOT_SECURE,
          message:
            'Immagine servita in HTTP: alcuni client bloccano i contenuti non sicuri.',
          fixHint: 'Usa un URL https:// per l’immagine.',
        });
      } else if (kind === 'invalid') {
        issues.push({
          elementId: id,
          type: 'ERROR',
          code: VALIDATION_CODES.URL_NOT_ALLOWED,
          message: 'Schema URL immagine non consentito nell’export.',
          fixHint: 'Usa un URL https:// o un percorso relativo.',
        });
      }
    }
    if (element.fit && element.fit !== 'fill') {
      issues.push({
        elementId: id,
        type: 'WARNING',
        code: VALIDATION_CODES.OBJECT_FIT_NOT_SUPPORTED,
        message: `object-fit:${element.fit} non è supportato in Outlook Desktop.`,
        fixHint:
          'Ritaglia l’immagine alla proporzione corretta o usa una dimensione esplicita.',
      });
    }
  }

  if (type === 'BUTTON' && element.shapeType === 'rounded') {
    issues.push({
      elementId: id,
      type: 'WARNING',
      code: VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED,
      message: 'Pulsante con bordi arrotondati richiede VML fallback.',
      fixHint: 'Verifica che VML roundrect venga applicato in export.',
    });
  }

  if (
    type === 'BUTTON' &&
    typeof element.href === 'string' &&
    element.href.trim() !== '' &&
    !isAllowedHref(element.href)
  ) {
    issues.push({
      elementId: id,
      type: 'ERROR',
      code: VALIDATION_CODES.URL_NOT_ALLOWED,
      message: `URL del pulsante non consentito: ${element.href.slice(0, 80)}`,
      fixHint:
        'Usa un URL http/https, mailto/tel/cid o un percorso relativo; gli schemi pericolosi vengono neutralizzati in #.',
    });
  }

  return issues;
}

/**
 * Valida l'intero progetto per compatibilità Outlook.
 * Gli elementi nascosti (o dentro container nascosti) sono esclusi: non
 * finiscono nell'export e non devono influenzare lo status.
 */
export function validateOutlookCompatibility(
  project: Project,
): ValidationIssue[] {
  const map = buildElementMap(project.data.elements);
  const visibleElements = getVisibleElements(project.data.elements, map);
  const issues: ValidationIssue[] = [];

  if (!isSafeCssColor(project.data.page.backgroundColor)) {
    issues.push({
      elementId: 'project',
      type: 'ERROR',
      code: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
      message: 'Il colore di sfondo della pagina non è un colore CSS valido.',
      fixHint: 'Usa un colore hex/rgb/hsl o un nome colore CSS.',
    });
  } else if (shouldUseApproximateColor(project.data.page.backgroundColor)) {
    issues.push({
      elementId: 'project',
      type: 'WARNING',
      code: VALIDATION_CODES.RGBA_NOT_SUPPORTED,
      message:
        'Lo sfondo pagina usa alpha/HSL non supportati da Outlook Desktop.',
      fixHint:
        'Usa un colore esadecimale solido: nell’export l’alpha viene ignorato.',
    });
  }

  const cycleIds = getParentCycleIds(project.data.elements);
  if (cycleIds.size > 0) {
    issues.push({
      elementId: 'project',
      type: 'ERROR',
      code: VALIDATION_CODES.PARENT_CYCLE,
      message: `Rilevato un ciclo di parentId (${cycleIds.size} elementi coinvolti).`,
      fixHint:
        'Rimuovi il riferimento circolare tra container prima di esportare.',
    });
  }

  for (const element of visibleElements) {
    issues.push(...validateElement(element));
  }

  // Elementi root sovrapposti: l'export tabellare non può replicare un
  // overlay assoluto, quindi va segnalato invece di produrre un layout errato.
  const roots = visibleElements.filter(element => {
    if (!element.parentId) {
      return true;
    }
    const parent = map.get(element.parentId);
    return !parent || parent.type !== 'CONTAINER';
  });
  const hasOverlap = roots.some((first, firstIndex) =>
    roots.slice(firstIndex + 1).some(second => {
      const horizontal =
        first.x < second.x + second.width && second.x < first.x + first.width;
      const vertical =
        first.y < second.y + second.height && second.y < first.y + first.height;
      return horizontal && vertical;
    }),
  );
  if (hasOverlap) {
    issues.push({
      elementId: 'project',
      type: 'WARNING',
      code: VALIDATION_CODES.OVERLAP_NOT_SUPPORTED,
      message:
        'Elementi root sovrapposti: Outlook non supporta overlay assoluti.',
      fixHint:
        'Disponi gli elementi in righe/colonne senza sovrapposizioni prima dell’export.',
    });
  }

  let maxDepth = 0;
  for (const element of visibleElements) {
    maxDepth = Math.max(maxDepth, getElementDepth(element, map));
  }

  if (maxDepth > 4) {
    issues.push({
      elementId: 'project',
      type: 'WARNING',
      code: VALIDATION_CODES.NESTING_TOO_DEEP,
      message: `Annidamento container profondo ${maxDepth} livelli (max consigliato: 4).`,
      fixHint: 'Semplifica la struttura riducendo i livelli di annidamento.',
    });
  }

  if (maxDepth > MAX_NESTING_LEVEL) {
    issues.push({
      elementId: 'project',
      type: 'ERROR',
      code: VALIDATION_CODES.CONTAINER_LIMIT_EXCEEDED,
      message: `Annidamento container oltre il limite massimo di ${MAX_NESTING_LEVEL} livelli.`,
      fixHint: `Riduci obbligatoriamente i livelli di annidamento a massimo ${MAX_NESTING_LEVEL}.`,
    });
  }

  if (visibleElements.length > 200) {
    issues.push({
      elementId: 'project',
      type: 'WARNING',
      code: VALIDATION_CODES.PROJECT_ELEMENTS_TOO_MANY,
      message: `Progetto contiene ${visibleElements.length} elementi (consigliato < 200).`,
      fixHint: 'Considera di unire elementi o usare componenti composti.',
    });
  }

  return issues;
}

/**
 * Calcola lo status globale SAFE/PARTIAL/UNSAFE basato sugli issue.
 * SAFE: zero ERROR, zero WARNING
 * PARTIAL: zero ERROR, almeno un WARNING
 * UNSAFE: almeno un ERROR
 */
export function getGlobalStatus(issues: ValidationIssue[]): GlobalStatus {
  const hasError = issues.some(issue => issue.type === 'ERROR');
  const hasWarning = issues.some(issue => issue.type === 'WARNING');

  if (hasError) {
    return 'UNSAFE';
  }
  if (hasWarning) {
    return 'PARTIAL';
  }
  return 'SAFE';
}

/**
 * Valida una stringa HTML verificando che tag e attributi siano nella
 * whitelist. Il parser ignora il contenuto delle coppie nome="valore" e
 * riconosce i tag VML (`v:*`), evitando falsi positivi su viewport/style.
 */
// eslint-disable-next-line complexity
export function validateHtmlString(html: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)((?:"[^"]*"|'[^']*'|[^>])*)>/g;
  // eslint-disable-next-line init-declarations
  let tagMatch: RegExpExecArray | null;

  while ((tagMatch = tagRegex.exec(html)) !== null) {
    const tag = tagMatch[1]?.toLowerCase();
    if (!tag) {
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      issues.push({
        elementId: 'html',
        type: 'ERROR',
        code: 'TAG_NOT_ALLOWED',
        message: `Tag '${tag}' non consentito nell'output Outlook-safe.`,
        fixHint:
          'Usa table/tr/td annidate e elementi HTML essenziali compatibili.',
      });
    }
    if (tagMatch[0].startsWith('</')) {
      continue;
    }

    // Il valore tra apici viene consumato dal regex: non produce falsi
    // attributi (es. `scale` dentro content="initial-scale=1.0").
    const attrRegex = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
    // eslint-disable-next-line init-declarations
    let attrMatch: RegExpExecArray | null;
    const attributes = new Map<string, string>();
    while ((attrMatch = attrRegex.exec(tagMatch[2] ?? '')) !== null) {
      const attrKey = attrMatch[1]?.trim().toLowerCase();
      const attrValue = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
      if (!attrKey) {
        continue;
      }
      attributes.set(attrKey, attrValue);
      if (!ALLOWED_ATTRIBUTES.has(attrKey)) {
        issues.push({
          elementId: 'html',
          type: 'ERROR',
          code: 'ATTRIBUTE_NOT_ALLOWED',
          message: `Attributo '${attrKey}' non consentito nell'output Outlook-safe.`,
          fixHint:
            'Usa solo attributi HTML/VML consentiti (role, align, width, style, src, alt, colspan, ...).',
        });
        continue;
      }
      if (attrKey === 'style' && isUnsafeStyleValue(attrValue)) {
        issues.push({
          elementId: 'html',
          type: 'ERROR',
          code: VALIDATION_CODES.CSS_PROPERTY_NOT_ALLOWED,
          message: 'Il valore style contiene espressioni CSS non sicure.',
          fixHint: 'Rimuovi javascript:/expression()/behavior dal CSS.',
        });
      }
      if (attrKey === 'href' && !isAllowedHref(attrValue)) {
        issues.push({
          elementId: 'html',
          type: 'ERROR',
          code: VALIDATION_CODES.URL_NOT_ALLOWED,
          message: `Schema URL non consentito in '${attrKey}'.`,
          fixHint:
            'Usa URL http/https, mailto/tel/cid o percorsi relativi; data: è rifiutato.',
        });
      }
      if (attrKey === 'src' && !isAllowedImageUrl(attrValue)) {
        issues.push({
          elementId: 'html',
          type: 'ERROR',
          code: VALIDATION_CODES.URL_NOT_ALLOWED,
          message: `Sorgente immagine non consentita in '${attrKey}'.`,
          fixHint:
            'Usa URL https/http o percorsi relativi; data URI e asset locali non sono esportabili (D3).',
        });
      }
    }

    if (tag === 'img') {
      const width = Number.parseFloat(attributes.get('width') ?? '');
      const height = Number.parseFloat(attributes.get('height') ?? '');
      if (
        !(Number.isFinite(width) && width > 0) ||
        !(Number.isFinite(height) && height > 0)
      ) {
        issues.push({
          elementId: 'html',
          type: 'WARNING',
          code: VALIDATION_CODES.IMAGE_MISSING_DIMENSIONS,
          message:
            'Immagine senza width/height numerici positivi: Outlook può alterarne le dimensioni.',
          fixHint:
            'Aggiungi width e height numerici all’elemento img, oltre allo stile inline.',
        });
      }
    }
  }

  return issues;
}
