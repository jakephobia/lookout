import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App, {
  buildImageElementFromAsset,
  getImageInsertDimensions,
} from '../App';
import { useProjectStore } from '../store/useProjectStore';

vi.mock('../canvas/CanvasStage', () => ({
  CanvasStage: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': 'canvas-stage' }, children),
}));
vi.mock('../canvas/CanvasLayer', () => ({ CanvasLayer: () => null }));
vi.mock('../components/Toolbox', () => ({ Toolbox: () => null }));
const { panelCalls } = vi.hoisted(() => ({
  panelCalls: [] as Array<{ element: { id: string } | null }>,
}));
vi.mock('../components/PropertiesPanel', () => ({
  PropertiesPanel: ({ element }: { element: { id: string } | null }) => {
    panelCalls.push({ element });
    return null;
  },
}));
vi.mock('../layers/LayersPanel', () => ({ LayersPanel: () => null }));
vi.mock('../components/ShortcutListener', () => ({
  ShortcutListener: () => null,
}));

const tokenStyles = new Map<string, string>([
  ['--canvas-600', '600px'],
  ['--color-neutral-0', '#ffffff'],
  ['--color-primary-200', '#cbd5e1'],
  ['--color-primary-900', '#0f172a'],
]);

function mockTokens() {
  const mockImplementation = (_element: Element) =>
    ({
      getPropertyValue: (name: string) => tokenStyles.get(name) || '',
    }) as unknown as CSSStyleDeclaration;
  vi.spyOn(window, 'getComputedStyle').mockImplementation(mockImplementation);
  (globalThis as unknown as { getComputedStyle: unknown }).getComputedStyle =
    mockImplementation;
}

describe('App initial project', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> =
    ReactDOM.createRoot(container);

  beforeEach(() => {
    panelCalls.length = 0;
    mockTokens();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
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
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
    vi.restoreAllMocks();
  });

  it('seeds once and does not repopulate after deleting every element', async () => {
    await act(() => {
      root.render(<App />);
    });
    expect(useProjectStore.getState().elements).toHaveLength(2);
    expect(useProjectStore.getState().page.safeOutlook).toBe(true);

    act(() => {
      const state = useProjectStore.getState();
      state.deleteElement('text-1');
      state.deleteElement('shape-1');
    });
    expect(useProjectStore.getState().elements).toHaveLength(0);
  });

  it('passes the selected element to the properties panel', async () => {
    await act(() => {
      root.render(<App />);
    });
    act(() => {
      useProjectStore.getState().selectElement('text-1');
    });

    expect(panelCalls[panelCalls.length - 1]?.element?.id).toBe('text-1');
  });

  it('keeps the properties panel mounted with a multiple selection', async () => {
    await act(() => {
      root.render(<App />);
    });
    act(() => {
      useProjectStore.getState().selectMulti(['text-1', 'shape-1']);
    });

    expect(panelCalls[panelCalls.length - 1]?.element).toBeNull();
    expect(container.textContent).not.toContain('Nessun elemento selezionato');
  });

  it('shows the empty inspector when nothing is selected', async () => {
    await act(() => {
      root.render(<App />);
    });
    act(() => {
      useProjectStore.getState().clearSelection();
    });

    expect(container.textContent).toContain('Nessun elemento selezionato');
  });
});

describe('inserimento immagini da asset', () => {
  beforeEach(() => {
    mockTokens();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calcola dimensioni proporzionali dentro il box massimo 360x260', () => {
    expect(getImageInsertDimensions(800, 400, 600)).toEqual({
      width: 360,
      height: 180,
    });
    expect(getImageInsertDimensions(50, 50, 600)).toEqual({
      width: 260,
      height: 260,
    });
    expect(getImageInsertDimensions(100, 1000, 600)).toEqual({
      width: 26,
      height: 260,
    });
    expect(getImageInsertDimensions(1000, 200, 480)).toEqual({
      width: 288,
      height: 58,
    });
  });

  it('imposta fit contain, alt e assetId mantenendo le dimensioni scelte', () => {
    const asset = {
      id: 'asset-1',
      type: 'image' as const,
      name: 'foto.png',
      hash: 'h',
      blob: new Blob(['x'], { type: 'image/png' }),
    };
    const element = buildImageElementFromAsset(asset, 'blob:foto', {
      width: 360,
      height: 180,
    });
    expect(element).toMatchObject({
      type: 'IMAGE',
      width: 360,
      height: 180,
      src: 'blob:foto',
      imageSrc: 'blob:foto',
      alt: 'foto.png',
      assetId: 'asset-1',
      fit: 'contain',
    });
  });
});
