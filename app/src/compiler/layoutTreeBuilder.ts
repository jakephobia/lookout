import { MAX_NESTING_LEVEL, type CanvasElement } from '../store/types';
import type { Project } from '../storage/types';
import { elementToInlineCss, getScaledSize } from '../utils/elementCss';
import {
  buildElementMap,
  getParentCycleIds,
  getVisibleElements,
} from '../utils/elementTree';
import {
  hasRichTextFormatting,
  resolveTextRuns,
} from '../utils/richText';
import {
  buildRoundedBackgroundsWithContent,
  getCompositeBackgroundIds,
} from '../utils/roundedBackground';
import { resolveAssetUrl } from './assetResolver';
import {
  computeOverlayFallbackColor,
  findOverlayGroups,
  overlayBackgroundBox,
} from './overlayGroups';
import type { LayoutNode, OverlayMeta } from './types';

/* eslint-disable no-undefined */

function getElementExportText(element: CanvasElement): string | undefined {
  if (element.type === 'BUTTON') {
    return element.label || element.text || element.content || undefined;
  }
  return element.text || element.content || undefined;
}

/**
 * Costruisce l'albero di layout a partire dal progetto.
 * Esclude gli elementi nascosti (e i loro discendenti), risolve i container
 * e produce CSS inline già scalato per il resize del canvas.
 */
export interface BuildLayoutTreeOptions {
  roundedBackgrounds?: Readonly<Record<string, string>>;
  /**
   * Id degli elementi il cui PNG in `roundedBackgrounds` include già il testo
   * (PNG composito). Se assente, l'albero lo deduce dalla stessa struttura
   * usata da `roundedBackground` (container con soli figli TEXT / SHAPE box
   * con testo).
   */
  compositeBackgroundIds?: Readonly<Record<string, true>>;
}

export function buildLayoutTree(
  project: Project,
  options: BuildLayoutTreeOptions = {},
): LayoutNode[] {
  const elements = project.data.elements;
  if (getParentCycleIds(elements).size > 0) {
    throw new Error('Invalid project: parentId cycle detected');
  }
  const elementMap = buildElementMap(elements);
  const visibleElements = getVisibleElements(elements, elementMap);
  const visibleIdSet = new Set(visibleElements.map(element => element.id));
  const generatedBackgrounds = options.roundedBackgrounds
    ? undefined
    : buildRoundedBackgroundsWithContent(elements);
  const roundedBackgrounds =
    options.roundedBackgrounds ?? generatedBackgrounds?.backgrounds;
  const compositeBackgroundIds =
    options.compositeBackgroundIds ??
    generatedBackgrounds?.compositeIds ??
    getCompositeBackgroundIds(elements);

  const childrenByParent = new Map<string, CanvasElement[]>();
  for (const element of elements) {
    if (!element.parentId) {
      continue;
    }
    const children = childrenByParent.get(element.parentId);
    if (children) {
      children.push(element);
    } else {
      childrenByParent.set(element.parentId, [element]);
    }
  }

  const roots = visibleElements
    .filter(element => {
      if (!element.parentId) {
        return true;
      }
      const parent = elementMap.get(element.parentId);
      // Un figlio di un non-container non può stare nell'albero: lo si
      // esporta come radice invece di perderlo.
      return !parent || parent.type !== 'CONTAINER';
    })
    .sort((a, b) => a.zIndex - b.zIndex);

  /**
   * Costruisce i metadati overlay per lo sfondo del gruppo: IMAGE mantiene
   * il contratto storico (backgroundSrc/backgroundAlt/fallbackColor); SHAPE e
   * CONTAINER/GROUP vuoti portano gli stili box del proprio CSS.
   */
  function buildOverlayMeta(
    node: LayoutNode,
    overlayChildren: LayoutNode[],
  ): OverlayMeta | null {
    if (node.type === 'IMAGE') {
      const backgroundSrc = resolveAssetUrl(node.src);
      if (!backgroundSrc) {
        return null;
      }
      return {
        backgroundSrc,
        fallbackColor: computeOverlayFallbackColor(overlayChildren),
        ...(node.alt ? { backgroundAlt: node.alt } : {}),
      };
    }
    if (
      node.type !== 'SHAPE' &&
      node.type !== 'CONTAINER' &&
      node.type !== 'GROUP'
    ) {
      return null;
    }
    const background = overlayBackgroundBox(node);
    return {
      backgroundType: node.type === 'SHAPE' ? 'shape' : 'container',
      background,
      fallbackColor:
        background.backgroundColor ??
        computeOverlayFallbackColor(overlayChildren),
    };
  }

  /**
   * Sostituisce sfondo (immagine, forma box o container vuoto) + elementi
   * contenuti con un unico nodo composito che occupa il rettangolo dello
   * sfondo e conserva i figli sovrapposti in ordine di zIndex.
   */
  function applyOverlayGroups(nodes: LayoutNode[]): LayoutNode[] {
    const groups = findOverlayGroups(nodes);
    if (groups.length === 0) {
      return nodes;
    }
    const groupByBackgroundId = new Map(
      groups.map(group => [group.image.id, group]),
    );
    const consumed = new Set<string>();
    for (const group of groups) {
      for (const item of group.contained) {
        consumed.add(item.id);
      }
    }
    const result: LayoutNode[] = [];
    for (const node of nodes) {
      if (consumed.has(node.id)) {
        continue;
      }
      const group = groupByBackgroundId.get(node.id);
      if (!group) {
        result.push(node);
        continue;
      }
      const overlayChildren = [...group.contained].sort(
        (a, b) => a.zIndex - b.zIndex,
      );
      const overlay = buildOverlayMeta(node, overlayChildren);
      if (!overlay) {
        result.push(node);
        continue;
      }
      result.push({
        ...node,
        children: overlayChildren,
        overlay,
      });
    }
    return result;
  }

  // eslint-disable-next-line complexity
  function buildNode(element: CanvasElement, depth: number): LayoutNode {
    if (depth >= MAX_NESTING_LEVEL) {
      throw new Error('Layout nesting exceeds the maximum supported depth');
    }
    const size = getScaledSize(element);
    const isContainer = element.type === 'CONTAINER';
    const children: LayoutNode[] = [];
    const hasVisibleChildren = (childrenByParent.get(element.id) ?? []).some(
      child => visibleIdSet.has(child.id),
    );

    if (isContainer) {
      const directChildren = [...(childrenByParent.get(element.id) ?? [])]
        .filter(child => visibleIdSet.has(child.id))
        .sort((a, b) => a.zIndex - b.zIndex);
      const built = directChildren.map(child => buildNode(child, depth + 1));
      children.push(...applyOverlayGroups(built));
    }

    const exportText = getElementExportText(element);
    const resolvedRuns =
      element.type === 'TEXT' &&
      Array.isArray(element.richText) &&
      element.richText.length > 0
        ? resolveTextRuns(exportText ?? '', element.richText)
        : [];
    const richText = hasRichTextFormatting(resolvedRuns)
      ? resolvedRuns
      : undefined;

    const roundedBackgroundSrc = roundedBackgrounds?.[element.id];
    const roundedBackgroundComposite = Boolean(
      roundedBackgroundSrc && compositeBackgroundIds[element.id],
    );

    return {
      id: element.id,
      type: element.type,
      x: element.x,
      y: element.y,
      width: size.width,
      height: size.height,
      zIndex: element.zIndex,
      css: elementToInlineCss(element),
      children,
      depth,
      isContainer,
      hasChildren: hasVisibleChildren,
      text: exportText,
      ...(richText ? { richText } : {}),
      shapeType: element.shapeType || undefined,
      src: element.src || element.imageSrc || undefined,
      alt: element.alt || undefined,
      href: element.href || undefined,
      ...(element.label ? { label: element.label } : {}),
      ...(element.languageBar ? { languageBar: element.languageBar } : {}),
      roundedBackgroundSrc,
      ...(roundedBackgroundComposite
        ? { roundedBackgroundComposite: true }
        : {}),
    };
  }

  return applyOverlayGroups(roots.map(root => buildNode(root, 0)));
}
