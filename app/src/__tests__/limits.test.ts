import { beforeEach, describe, expect, it } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement, PageSettings } from '../store/types';
import {
  MAX_ELEMENTS,
  clampPageHeight,
  clampPageWidth,
  isPageGridSize,
} from '../utils/limits';

const BASE_PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: false,
};

describe('limits (Fase 5)', () => {
  beforeEach(() => {
    useProjectStore.setState({
      elements: [],
      selectedIds: [],
      page: { ...BASE_PAGE },
      dirty: false,
      currentProject: null,
    });
  });

  it('clampa larghezza e altezza pagina', () => {
    expect(clampPageWidth(50)).toBe(240);
    expect(clampPageWidth(99999)).toBe(1200);
    expect(clampPageHeight(10)).toBe(200);
    expect(clampPageHeight(99999)).toBe(10000);
  });

  it('accetta solo griglie 5/10/20', () => {
    expect(isPageGridSize(5)).toBe(true);
    expect(isPageGridSize(10)).toBe(true);
    expect(isPageGridSize(20)).toBe(true);
    expect(isPageGridSize(7)).toBe(false);
  });

  it('setPage applica il clamp e marca dirty solo su cambio reale', () => {
    useProjectStore.getState().setPage({ width: 99999, height: 1 });
    const page = useProjectStore.getState().page;
    expect(page.width).toBe(1200);
    expect(page.height).toBe(200);
    expect(useProjectStore.getState().dirty).toBe(true);
  });

  it('setPage rifiuta griglia non valida senza sporcare', () => {
    useProjectStore
      .getState()
      .setPage({ gridSize: 7 as PageSettings['gridSize'] });
    expect(useProjectStore.getState().page.gridSize).toBe(10);
    expect(useProjectStore.getState().dirty).toBe(false);
  });

  it('addElement si ferma al cap MAX_ELEMENTS', () => {
    const filler = Array.from({ length: MAX_ELEMENTS }, (_, index) => ({
      id: `filler-${index}`,
    })) as unknown as CanvasElement[];
    useProjectStore.setState({ elements: filler });

    useProjectStore.getState().addElement({
      id: 'oltre-cap',
    } as unknown as CanvasElement);

    const ids = useProjectStore.getState().elements.map(el => el.id);
    expect(ids).toHaveLength(MAX_ELEMENTS);
    expect(ids).not.toContain('oltre-cap');
  });
});
