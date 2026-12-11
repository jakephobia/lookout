import type { CanvasElement } from '../store/types';

export function buildElementMap(
  elements: CanvasElement[],
): Map<string, CanvasElement> {
  const map = new Map<string, CanvasElement>();
  for (const element of elements) {
    map.set(element.id, element);
  }
  return map;
}

/**
 * Antenati dell'elemento, dal genitore più vicino alla radice.
 * Il Set `seen` interrompe eventuali cicli di `parentId` in dati caricati.
 */
export function getElementAncestors(
  element: CanvasElement | undefined,
  map: Map<string, CanvasElement>,
): CanvasElement[] {
  const ancestors: CanvasElement[] = [];
  if (!element) {
    return ancestors;
  }
  const seen = new Set<string>();
  let parentId = element.parentId;
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = map.get(parentId);
    if (!parent) {
      break;
    }
    ancestors.push(parent);
    parentId = parent.parentId;
  }
  return ancestors;
}

/** Profondità 1-based (radice = 1). */
export function getElementDepth(
  element: CanvasElement | undefined,
  map: Map<string, CanvasElement>,
): number {
  return element ? getElementAncestors(element, map).length + 1 : 0;
}

/**
 * Un elemento è esportato/visibile solo se lo sono anche tutti i suoi
 * antenati: nascondere un container deve nascondere l'intero sottoalbero.
 */
export function isEffectivelyVisible(
  element: CanvasElement | undefined,
  map: Map<string, CanvasElement>,
): boolean {
  if (!element || element.visible === false) {
    return false;
  }
  return getElementAncestors(element, map).every(
    ancestor => ancestor.visible !== false,
  );
}

export function getVisibleElements(
  elements: CanvasElement[],
  map: Map<string, CanvasElement> = buildElementMap(elements),
): CanvasElement[] {
  return elements.filter(element => isEffectivelyVisible(element, map));
}

/**
 * Id degli elementi coinvolti in un ciclo di parentId (anche self-parent).
 * Serve a non esportare silenziosamente un progetto invalido.
 */
export function getParentCycleIds(elements: CanvasElement[]): Set<string> {
  const map = buildElementMap(elements);
  const cycleIds = new Set<string>();
  for (const element of elements) {
    const path: string[] = [];
    const position = new Map<string, number>();
    let current: CanvasElement | null = element;
    while (current && !position.has(current.id)) {
      position.set(current.id, path.length);
      path.push(current.id);
      current = current.parentId ? (map.get(current.parentId) ?? null) : null;
    }
    if (current) {
      const start = position.get(current.id) ?? 0;
      for (const id of path.slice(start)) {
        cycleIds.add(id);
      }
    }
  }
  return cycleIds;
}

/** Discendenti (BFS) con protezione dai cicli di `parentId`. */
export function collectDescendantIds(
  elements: CanvasElement[],
  id: string,
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const element of elements) {
    if (!element.parentId) {
      continue;
    }
    const children = childrenByParent.get(element.parentId);
    if (children) {
      children.push(element.id);
    } else {
      childrenByParent.set(element.parentId, [element.id]);
    }
  }

  const descendants = new Set<string>();
  const queue = [...(childrenByParent.get(id) ?? [])];
  for (let index = 0; index < queue.length; index += 1) {
    const descendantId = queue[index]!;
    if (descendants.has(descendantId)) {
      continue;
    }
    descendants.add(descendantId);
    queue.push(...(childrenByParent.get(descendantId) ?? []));
  }
  return descendants;
}
