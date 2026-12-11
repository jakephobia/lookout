import { describe, expect, it, beforeEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useProjectStore } from '../store/useProjectStore';
import type { PageSettings } from '../store/types';
import { PageSettingsPanel } from '../components/PageSettingsPanel';

function resetPage() {
  useProjectStore.getState().setProject({
    elements: [],
    page: {
      width: 600,
      height: 900,
      backgroundColor: '#ffffff',
      gridSize: 10,
      safeOutlook: false,
    },
  });
}

function mountPanel() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(<PageSettingsPanel />);
  });
  return {
    container,
    unmount: () => act(() => root!.unmount()),
  };
}

describe('Page settings (chunk D)', () => {
  beforeEach(() => {
    resetPage();
    document.body.innerHTML = '';
  });

  it('setPage aggiorna width, height, backgroundColor, gridSize e safeOutlook', () => {
    const store = useProjectStore;
    store.getState().setPage({
      width: 800,
      height: 1200,
      backgroundColor: '#ff0000',
      gridSize: 20,
      safeOutlook: true,
    });
    const page = store.getState().page;
    expect(page.width).toBe(800);
    expect(page.height).toBe(1200);
    expect(page.backgroundColor).toBe('#ff0000');
    expect(page.gridSize).toBe(20);
    expect(page.safeOutlook).toBe(true);
    expect(store.getState().dirty).toBe(true);
  });

  it('rifiuta gridSize non valido (diverso da 5/10/20)', () => {
    const store = useProjectStore;
    store
      .getState()
      .setPage({ gridSize: 7 } as unknown as Partial<PageSettings>);
    store
      .getState()
      .setPage({ gridSize: 15 } as unknown as Partial<PageSettings>);
    store
      .getState()
      .setPage({ gridSize: 0 } as unknown as Partial<PageSettings>);
    expect(store.getState().page.gridSize).toBe(10);
  });

  it('rifiuta width e height <= 0 o non finiti', () => {
    const store = useProjectStore;
    store.getState().setPage({ width: 0 });
    store.getState().setPage({ height: -5 });
    store.getState().setPage({ width: Number.NaN });
    expect(store.getState().page.width).toBe(600);
    expect(store.getState().page.height).toBe(900);
  });

  it('imposta dirty=true dopo una modifica di page', () => {
    const store = useProjectStore;
    store.getState().markClean();
    expect(store.getState().dirty).toBe(false);
    store.getState().setPage({ width: 700 });
    expect(store.getState().dirty).toBe(true);
  });

  it('non imposta dirty per un patch senza modifiche', () => {
    const store = useProjectStore;
    store.getState().markClean();
    store.getState().setPage({ width: 600 });
    store.getState().setPage({ gridSize: 10 });
    expect(store.getState().dirty).toBe(false);
  });

  it('renderizza i controlli del pannello PageSettingsPanel', () => {
    const { unmount } = mountPanel();
    expect(
      document.querySelector('[data-testid="page-settings-panel"]'),
    ).not.toBeNull();
    expect(document.getElementById('page-width')).not.toBeNull();
    expect(document.getElementById('page-height')).not.toBeNull();
    expect(document.getElementById('page-background')).not.toBeNull();
    expect(document.getElementById('page-grid')).not.toBeNull();
    expect(document.getElementById('page-safe-outlook')).not.toBeNull();
    expect(document.querySelector('label[for="page-width"]')).not.toBeNull();
    expect(
      document.querySelector('label[for="page-safe-outlook"]'),
    ).not.toBeNull();
    unmount();
  });
});
