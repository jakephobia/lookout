import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { useProjectStore } from '../store/useProjectStore';

vi.mock('../canvas/CanvasStage', () => ({
  CanvasStage: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': 'canvas-stage' }, children),
}));
vi.mock('../canvas/CanvasLayer', () => ({ CanvasLayer: () => null }));
vi.mock('../components/Toolbox', () => ({
  Toolbox: () => React.createElement('div', { 'data-testid': 'toolbox' }),
}));
vi.mock('../components/PropertiesPanel', () => ({
  PropertiesPanel: () =>
    React.createElement('aside', { 'aria-label': 'Pannello Proprieta' }),
}));
vi.mock('../layers/LayersPanel', () => ({
  LayersPanel: () =>
    React.createElement('div', { 'data-testid': 'layers-panel' }),
}));
vi.mock('../components/ShortcutListener', () => ({
  ShortcutListener: () => null,
}));

const tokenStyles = new Map<string, string>([
  ['--canvas-600', '600px'],
  ['--color-neutral-0', '#ffffff'],
  ['--color-primary-200', '#cbd5e1'],
  ['--color-primary-900', '#0f172a'],
  ['--color-primary-300', '#94a3b8'],
  ['--color-accent-100', '#dbeafe'],
  ['--font-ui', 'Inter, sans-serif'],
  ['--text-md', '16px'],
  ['--space-4', '16px'],
  ['--radius-lg', '8px'],
  ['--shadow-lg', '0 12px 24px 0 rgba(15,23,42,.2)'],
]);

function mockTokens(): void {
  const mockImplementation = (_element: Element) =>
    ({
      getPropertyValue: (name: string) => tokenStyles.get(name) || '',
    }) as unknown as CSSStyleDeclaration;
  vi.spyOn(window, 'getComputedStyle').mockImplementation(mockImplementation);
  (globalThis as unknown as { getComputedStyle: unknown }).getComputedStyle =
    mockImplementation;
}

function matchMediaStub(matches: boolean) {
  const mql = {
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  } as unknown as MediaQueryList;
  const original = window.matchMedia;
  Object.defineProperty(window, 'matchMedia', {
    value: () => mql,
    configurable: true,
    writable: true,
  });
  return {
    mql,
    restore: () => {
      Object.defineProperty(window, 'matchMedia', {
        value: original,
        configurable: true,
        writable: true,
      });
    },
  };
}

function mountApp(matches: boolean) {
  const stub = matchMediaStub(matches);
  mockTokens();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  return {
    container,
    root,
    unmount: () => {
      act(() => root.unmount());
      document.body.removeChild(container);
      stub.restore();
      vi.restoreAllMocks();
    },
  };
}

function click(element: Element): void {
  act(() => {
    (element as HTMLElement).focus();
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

function pressEscape(): void {
  act(() => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
  });
}

describe('App shell (Step 3)', () => {
  beforeEach(() => {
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
    vi.restoreAllMocks();
  });

  it('desktop: header, export panel e tre pannelli presenti', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    expect(document.querySelector('header h1')).not.toBeNull();
    expect(
      document.querySelector('[role="group"][aria-label="Ciclo progetto"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[aria-label="Esporta HTML"]'),
    ).not.toBeNull();
    expect(document.querySelector('[data-testid="toolbox"]')).not.toBeNull();
    expect(
      document.querySelector('[data-testid="canvas-stage"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="layers-panel"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('aside[aria-label="Pannello Proprieta"]'),
    ).not.toBeNull();

    unmount();
  });

  it('desktop: Livelli prima di Proprieta nell ordine DOM', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    const layers = document.querySelector('[data-testid="layers-panel"]');
    const properties = document.querySelector(
      'aside[aria-label="Pannello Proprieta"]',
    );
    expect(layers).not.toBeNull();
    expect(properties).not.toBeNull();
    const rail = properties!.parentElement!;
    const children = Array.from(rail.children);
    expect(children.indexOf(layers!)).toBeLessThan(
      children.indexOf(properties!),
    );

    unmount();
  });

  it('stretto: pannelli nascosti in linea, toggle presenti', () => {
    const { root, unmount } = mountApp(true);
    act(() => {
      root.render(<App />);
    });

    expect(document.querySelector('[data-testid="toolbox"]')).toBeNull();
    expect(
      document.querySelector('[data-testid="canvas-stage"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('aside[aria-label="Pannello Proprieta"]'),
    ).toBeNull();

    const strumenti = document.querySelector(
      '[data-testid="shell-toggle-toolbox"]',
    );
    const proprieta = document.querySelector(
      '[data-testid="shell-toggle-pages"]',
    );
    expect(strumenti).not.toBeNull();
    expect(proprieta).not.toBeNull();
    expect(strumenti!.getAttribute('aria-expanded')).toBe('false');
    expect(proprieta!.getAttribute('aria-expanded')).toBe('false');

    unmount();
  });

  it('stretto: drawer Strumenti si apre e si chiude con Esc ripristinando il focus', () => {
    const { root, unmount } = mountApp(true);
    act(() => {
      root.render(<App />);
    });

    const trigger = document.querySelector(
      '[data-testid="shell-toggle-toolbox"]',
    )!;
    click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const drawer = document.querySelector('[role="dialog"][aria-modal="true"]');
    expect(drawer).not.toBeNull();
    expect(drawer!.textContent).toContain('Strumenti');
    expect(document.querySelector('[data-testid="toolbox"]')).not.toBeNull();
    expect(document.activeElement).toBe(drawer!.querySelector('button'));

    pressEscape();

    expect(
      document.querySelector('[role="dialog"][aria-modal="true"]'),
    ).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    unmount();
  });

  it('stretto: drawer Proprieta e Livelli si apre e si chiude con Esc', () => {
    const { root, unmount } = mountApp(true);
    act(() => {
      root.render(<App />);
    });

    const trigger = document.querySelector(
      '[data-testid="shell-toggle-pages"]',
    )!;
    click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const drawer = document.querySelector('[role="dialog"][aria-modal="true"]');
    expect(drawer).not.toBeNull();
    expect(drawer!.textContent).toContain('Propriet');

    pressEscape();

    expect(
      document.querySelector('[role="dialog"][aria-modal="true"]'),
    ).toBeNull();
    expect(document.activeElement).toBe(trigger);

    unmount();
  });

  it('dialog Impostazioni pagina: si apre, Esc chiude, focus ripristinato', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    const trigger = document.querySelector(
      'button[aria-label="Impostazioni pagina"]',
    )!;
    click(trigger);

    const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
    expect(dialog).not.toBeNull();
    expect(dialog!.getAttribute('aria-labelledby')).not.toBeNull();
    expect(document.getElementById('page-width')).not.toBeNull();
    expect(document.getElementById('page-height')).not.toBeNull();

    pressEscape();

    expect(
      document.querySelector('[role="dialog"][aria-modal="true"]'),
    ).toBeNull();
    expect(document.activeElement).toBe(trigger);

    unmount();
  });

  it('label e ARIA presenti in entrambe le modalita', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    expect(
      document.querySelector('[role="group"][aria-label="Ciclo progetto"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[aria-label="Esporta HTML"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('button[aria-label="Impostazioni pagina"]'),
    ).not.toBeNull();

    unmount();
  });
});
