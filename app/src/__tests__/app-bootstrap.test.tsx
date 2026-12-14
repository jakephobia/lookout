import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { useProjectStore } from '../store/useProjectStore';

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

vi.mock('../canvas/CanvasStage', () => ({
  CanvasStage: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': 'canvas-stage' }, children),
}));
vi.mock('../canvas/CanvasLayer', () => ({ CanvasLayer: () => null }));
vi.mock('../components/Toolbox', () => ({ Toolbox: () => null }));
const { panelCalls } = vi.hoisted(() => ({
  panelCalls: [] as Array<{ element: { id: string | null } | null }>,
}));
vi.mock('../components/PropertiesPanel', () => ({
  PropertiesPanel: ({ element }: { element: { id: string | null } | null }) => {
    panelCalls.push({ element });
    return null;
  },
}));
vi.mock('../layers/LayersPanel', () => ({ LayersPanel: () => null }));
vi.mock('../components/ShortcutListener', () => ({
  ShortcutListener: () => null,
}));
vi.mock('../components/ExportPanel', () => ({
  ExportPanel: () => null,
}));

function makeLocalStorage(mockItems: Record<string, string>) {
  const keys = Object.keys(mockItems);
  return {
    length: keys.length,
    key: (index: number) => keys[index] ?? null,
    getItem: (key: string) => mockItems[key] ?? null,
    setItem: (key: string, value: string) => {
      mockItems[key] = String(value);
    },
    removeItem: (key: string) => {
      delete mockItems[key];
    },
  };
}

function setLocalStorageForProject(project: unknown) {
  const mockItems: Record<string, string> = {};
  if (project) {
    const key = `lookout-projects-v1-${(project as any).id ?? 'stored'}`;
    mockItems[key] = JSON.stringify(project);
  }
  Object.defineProperty(window, 'localStorage', {
    value: makeLocalStorage(mockItems),
    configurable: true,
  });
}

describe('App bootstrap (async)', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> =
    ReactDOM.createRoot(container);
  let originalLocalStorage: PropertyDescriptor | null = null;

  beforeEach(() => {
    panelCalls.length = 0;
    mockTokens();
    originalLocalStorage =
      Object.getOwnPropertyDescriptor(window, 'localStorage') ?? null;
    setLocalStorageForProject(null);
    useProjectStore.setState({
      elements: [],
      selectedIds: [],
      dirty: false,
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: false,
      },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    if (originalLocalStorage) {
      Object.defineProperty(window, 'localStorage', originalLocalStorage);
    } else {
      delete (window as any).localStorage;
    }
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
    vi.restoreAllMocks();
  });

  it('loads an existing project from localStorage when present', async () => {
    const stored = {
      id: 'stored-project-id',
      name: 'Stored Project',
      version: 1,
      data: {
        elements: [
          {
            id: 'stored-text',
            type: 'TEXT',
            x: 10,
            y: 20,
            width: 100,
            height: 40,
            rotation: 0,
            zIndex: 0,
            opacity: 1,
            locked: false,
            visible: true,
            content: 'Hello',
            fontFamily: 'sans-serif',
            fontSize: 16,
            fontWeight: 'normal',
            color: '#000000',
            lineHeight: 1.2,
            letterSpacing: 0,
            textAlign: 'left',
            fill: '#ffffff',
            stroke: '#000000',
            strokeWidth: 1,
            borderStyle: 'solid',
            scaleX: 1,
            scaleY: 1,
            text: 'Hello',
            imageSrc: null,
            cornerRadius: 0,
            label: '',
          },
        ],
        page: {
          width: 800,
          height: 900,
          backgroundColor: '#ffffff',
          gridSize: 10,
          safeOutlook: false,
        },
        assets: [],
        presets: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    setLocalStorageForProject(stored);

    await act(async () => {
      root.render(<App />);
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const state = useProjectStore.getState();
    expect(state.elements.some((e: any) => e.id === 'stored-text')).toBe(true);
    expect(state.page.width).toBeGreaterThan(0);
  });

  it('migrates a legacy project during bootstrap and does not reload it on edits', async () => {
    const stored = {
      id: 'legacy-project',
      name: 'Legacy',
      version: 1,
      data: {
        elements: [
          {
            id: 'legacy-text',
            type: 'TEXT',
            x: 0,
            y: 0,
            width: 100,
            height: 30,
            text: 'Preserved',
            imageSrc: null,
            scaleX: 1,
            scaleY: 1,
          },
        ],
        page: {
          width: 600,
          height: 900,
          backgroundColor: '#ffffff',
          gridSize: 10,
          safeOutlook: false,
        },
        assets: [],
        presets: [],
      },
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
    };
    setLocalStorageForProject(stored);

    await act(async () => {
      root.render(<App />);
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const state = useProjectStore.getState();
    expect(state.elements[0]?.content).toBe('Preserved');

    act(() => {
      state.addElement({
        ...state.elements[0]!,
        id: 'new-element',
      });
    });

    expect(
      useProjectStore.getState().elements.map(element => element.id),
    ).toContain('new-element');
  });

  it('seeds the demo project when nothing exists in localStorage', async () => {
    await act(async () => {
      root.render(<App />);
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const state = useProjectStore.getState();
    expect(state.elements.length).toBeGreaterThanOrEqual(2);
    expect(state.page.width).toBeGreaterThan(0);
    expect(state.page.safeOutlook).toBe(true);
  });

  it('creates a new project with safeOutlook enabled by default', async () => {
    await act(async () => {
      root.render(<App />);
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const newButton = Array.from(document.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Nuovo',
    );
    expect(newButton).toBeTruthy();
    act(() => {
      newButton!.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });

    const state = useProjectStore.getState();
    expect(state.elements).toHaveLength(0);
    expect(state.page.safeOutlook).toBe(true);
  });

  it('does not seed a demo project when stored data is unreadable', async () => {
    Object.defineProperty(window, 'localStorage', {
      value: makeLocalStorage({
        'lookout-projects-v1-corrupt': '{corrotto',
      }),
      configurable: true,
    });
    vi.spyOn(console, 'warn').mockImplementation(vi.fn());

    await act(async () => {
      root.render(<App />);
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(useProjectStore.getState().elements).toEqual([]);
  });
});
