import { MAX_NESTING_LEVEL, type CanvasElement } from '../store/types';
import type { Project } from '../storage/types';
import { elementToInlineCss, getScaledSize } from '../utils/elementCss';
import {
  buildElementMap,
  getParentCycleIds,
  getVisibleElements,
} from '../utils/elementTree';
import { resolveAssetUrl } from './assetResolver';
import {
  computeOverlayFallbackColor,
  findOverlayGroups,
} from './overlayGroups';
import type { LayoutNode } from './types';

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
export function buildLayoutTree(project: Project): LayoutNode[] {
  const elements = project.data.elements;
  if (getParentCycleIds(elements).size > 0) {
    throw new Error('Invalid project: parentId cycle detected');
  }
  const elementMap = buildElementMap(elements);
  const visibleElements = getVisibleElements(elements, elementMap);
  const visibleIdSet = new Set(visibleElements.map(element => element.id));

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
   * Sostituisce immagine + elementi contenuti con un unico nodo composito
   * (overlay) che occupa il rettangolo dell'immagine e conserva i figli
   * sovrapposti in ordine di zIndex.
   */
  function applyOverlayGroups(nodes: LayoutNode[]): LayoutNode[] {
    const groups = findOverlayGroups(nodes);
    if (groups.length === 0) {
      return nodes;
    }
    const groupByImageId = new Map(groups.map(group => [group.image.id, group]));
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
      const group = groupByImageId.get(node.id);
      const backgroundSrc = group ? resolveAssetUrl(node.src) : null;
      if (!group || !backgroundSrc) {
        result.push(node);
        continue;
      }
      const overlayChildren = [...group.contained].sort(
        (a, b) => a.zIndex - b.zIndex,
      );
      result.push({
        ...node,
        children: overlayChildren,
        overlay: {
          backgroundSrc,
          fallbackColor: computeOverlayFallbackColor(overlayChildren),
          ...(node.alt ? { backgroundAlt: node.alt } : {}),
        },
      });
    }
    return result;
  }

  function buildNode(element: CanvasElement, depth: number): LayoutNode {
    if (depth >= MAX_NESTING_LEVEL) {
      throw new Error('Layout nesting exceeds the maximum supported depth');
    }
    const size = getScaledSize(element);
    const isContainer = element.type === 'CONTAINER';
    const children: LayoutNode[] = [];

    if (isContainer) {
      const directChildren = [...(childrenByParent.get(element.id) ?? [])]
        .filter(child => visibleIdSet.has(child.id))
        .sort((a, b) => a.zIndex - b.zIndex);
      const built = directChildren.map(child => buildNode(child, depth + 1));
      children.push(...applyOverlayGroups(built));
    }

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
      text: getElementExportText(element),
      shapeType: element.shapeType || undefined,
      src: element.src || element.imageSrc || undefined,
      alt: element.alt || undefined,
      href: element.href || undefined,
    };
  }

  return applyOverlayGroups(roots.map(root => buildNode(root, 0)));
}
