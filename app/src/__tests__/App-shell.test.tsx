import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { DRAG_TYPE, type CanvasDropContext } from '../hooks/useElementDrag';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement } from '../store/types';

const { capturedDrop } = vi.hoisted(() => ({
  capturedDrop: {
    current: null as
      | null
      | ((
          event: React.DragEvent<HTMLDivElement>,
          context: CanvasDropContext,
        ) => void),
  },
}));

vi.mock('../canvas/CanvasStage', () => ({
  CanvasStage: ({
    children,
    onDrop,
  }: {
    children?: React.ReactNode;
    onDrop?: (
      event: React.DragEvent<HTMLDivElement>,
      context: CanvasDropContext,
    ) => void;
  }) => {
    capturedDrop.current = onDrop ?? null;
    return React.createElement(
      'div',
      { 'data-testid': 'canvas-stage' },
      children,
    );
  },
}));
vi.mock('../canvas/CanvasLayer', () => ({ CanvasLayer: () => null }));
vi.mock('../components/Toolbox', () => ({
  Toolbox: () => React.createElement('div', { 'data-testid': 'toolbox' }),
}));
vi.mock('../components/PropertiesPanel', () => ({
  PropertiesPanel: ({ element }: { element: CanvasElement | null }) =>
    React.createElement(
      'aside',
      { 'aria-label': 'Pannello Proprieta' },
      element
        ? React.createElement(
            React.Fragment,
            null,
            React.createElement('span', null, 'Opacità'),
            React.createElement('span', null, 'Allineamento testo'),
          )
        : null,
    ),
}));
vi.mock('../layers/LayersPanel', () => ({
  LayersPanel: () =>
    React.createElement('div', { 'data-testid': 'layers-panel' }),
}));
vi.mock('../components/ShortcutListener', () => ({
  ShortcutListener: () => null,
}));
vi.mock('../components/ExportPanel', () => ({
  ExportPanel: ({ exportSignal = 0 }: { exportSignal?: number }) =>
    React.createElement('div', {
      'data-testid': 'export-panel',
      'data-export-signal': String(exportSignal),
    }),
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

function makeElement(patch: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'el-base',
    type: 'SHAPE',
    x: 0,
    y: 0,
    width: 120,
    height: 80,
    rotation: 0,
    zIndex: 0,
    opacity: 1,
    locked: false,
    visible: true,
    scaleX: 1,
    scaleY: 1,
    text: '',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    fill: '#ffffff',
    stroke: '#cbd5e1',
    strokeWidth: 1,
    borderStyle: 'solid',
    fontSize: 16,
    color: '#1e293b',
    textAlign: 'left',
    ...patch,
  };
}

function makeDropEvent(
  data: Record<string, string>,
  clientX: number,
  clientY: number,
): React.DragEvent<HTMLDivElement> {
  return {
    preventDefault: vi.fn(),
    clientX,
    clientY,
    dataTransfer: {
      getData: (type: string) => data[type] ?? '',
      dropEffect: 'copy',
    },
  } as unknown as React.DragEvent<HTMLDivElement>;
}

function dispatchDrop(
  data: Record<string, string>,
  clientX: number,
  clientY: number,
): void {
  const drop = capturedDrop.current;
  if (!drop) {
    throw new Error('CanvasStage onDrop non cablato');
  }
  const context: CanvasDropContext = {
    left: 0,
    top: 0,
    stageX: 0,
    stageY: 0,
    scaleX: 1,
    scaleY: 1,
  };
  act(() => {
    drop(makeDropEvent(data, clientX, clientY), context);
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

  it('desktop: header, canvas e drawer Proprietà e livelli presenti, senza toolbar', () => {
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
    // La mini barra strumenti è stata rimossa: i controlli stanno nel
    // pannello Proprietà quando c'è una selezione.
    expect(
      document.querySelector('[data-testid="toolbar-contextual-controls"]'),
    ).toBeNull();
    expect(
      document.querySelector('[data-testid="canvas-stage"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="layers-panel"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('aside[aria-label="Pannello Proprieta"]'),
    ).not.toBeNull();
    expect(document.querySelector('.lookout-inspector')).toBeNull();
    expect(
      document.querySelector('aside[aria-label="Ispettore proprietà"]'),
    ).toBeNull();
    expect(document.querySelector('[data-testid="toolbox"]')).toBeNull();
    const pagesToggle = document.querySelector(
      '[data-testid="shell-toggle-pages"]',
    );
    expect(pagesToggle?.getAttribute('aria-expanded')).toBe('true');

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

  it('desktop: rail mantiene i testid e apre la Toolbox al click', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    expect(
      document.querySelector('[data-testid="shell-toggle-toolbox"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="shell-toggle-pages"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-testid="shell-toggle-assets"]'),
    ).not.toBeNull();

    click(document.querySelector('[data-testid="shell-toggle-toolbox"]')!);
    expect(document.querySelector('[data-testid="toolbox"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="layers-panel"]')).toBeNull();

    unmount();
  });

  it('stretto: pannelli nascosti in linea e toggle presenti, senza toolbar', () => {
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

    // Nessuna mini barra strumenti, né in linea né sopra il canvas.
    expect(
      document.querySelector('[data-testid="toolbar-contextual-controls"]'),
    ).toBeNull();
    expect(document.querySelector('.lookout-canvas-viewport')).not.toBeNull();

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

  it('drop dalla Toolbox crea l elemento sul canvas', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    act(() => {
      useProjectStore.setState({ elements: [], selectedIds: [], dirty: false });
    });
    dispatchDrop({ [DRAG_TYPE]: 'shape-rect' }, 50, 30);

    const elements = useProjectStore.getState().elements;
    expect(elements).toHaveLength(1);
    expect(elements[0]!.type).toBe('SHAPE');
    expect(elements[0]!.x).toBe(50);
    expect(elements[0]!.y).toBe(30);

    unmount();
  });

  it('header: azioni principali raggruppate a destra', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    const header = document.querySelector('header.lookout-topbar')!;
    const actions = header.querySelector('.lookout-topbar-actions')!;
    expect(actions).not.toBeNull();
    expect(header.lastElementChild).toBe(actions);
    const actionLabels = Array.from(actions.querySelectorAll('button')).map(
      button => button.getAttribute('aria-label'),
    );
    expect(actionLabels).toEqual([
      'Anteprima',
      'Impostazioni pagina',
      'Esporta HTML',
    ]);
    const brand = header.querySelector('.lookout-topbar-brand')!;
    expect(
      brand.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);

    unmount();
  });

  it('header: gruppi con tendine e azioni sempre visibili (D20, D23)', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    const header = document.querySelector('header.lookout-topbar')!;
    const menuTriggers = Array.from(
      header.querySelectorAll<HTMLButtonElement>(
        '.lookout-topbar-menu-trigger',
      ),
    );
    expect(menuTriggers.map(button => button.textContent?.trim())).toEqual([
      'File',
      'Modifica',
      'Vista',
      'Esporta',
    ]);

    const fileTrigger = menuTriggers[0]!;
    expect(fileTrigger.getAttribute('aria-expanded')).toBe('false');
    const filePanelId = fileTrigger.getAttribute('aria-controls')!;
    const filePanel = document.getElementById(filePanelId)!;
    expect(filePanel.hasAttribute('hidden')).toBe(true);
    expect(
      filePanel.querySelector('[role="group"][aria-label="Ciclo progetto"]'),
    ).not.toBeNull();

    const alwaysVisible = [
      'Nuovo',
      'Salva',
      'Anteprima',
      'Impostazioni pagina',
      'Esporta HTML',
    ];
    for (const label of alwaysVisible) {
      const button = Array.from(header.querySelectorAll('button')).find(
        candidate =>
          candidate.textContent?.trim() === label ||
          candidate.getAttribute('aria-label') === label,
      );
      expect(button, `pulsante sempre visibile ${label}`).toBeTruthy();
      expect(button!.closest('[hidden]')).toBeNull();
    }

    click(fileTrigger);
    expect(fileTrigger.getAttribute('aria-expanded')).toBe('true');
    expect(filePanel.hasAttribute('hidden')).toBe(false);
    pressEscape();
    expect(fileTrigger.getAttribute('aria-expanded')).toBe('false');
    expect(filePanel.hasAttribute('hidden')).toBe(true);
    expect(document.activeElement).toBe(fileTrigger);

    const viewTrigger = menuTriggers.find(
      button => button.textContent?.trim() === 'Vista',
    )!;
    click(viewTrigger);
    const gridButton = Array.from(
      header.querySelectorAll<HTMLButtonElement>('.lookout-topbar-menu-item'),
    ).find(button => button.textContent?.includes('griglia'))!;
    expect(useProjectStore.getState().view.grid).toBe(false);
    click(gridButton);
    expect(useProjectStore.getState().view.grid).toBe(true);

    unmount();
  });

  it('D21: la X di chiusura sta nell header del drawer, non nella topbar', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    const topbar = document.querySelector('header.lookout-topbar')!;
    expect(
      topbar.querySelector('button[aria-label="Chiudi pannello"]'),
    ).toBeNull();

    const drawer = document.querySelector('.lookout-drawer')!;
    expect(drawer).not.toBeNull();
    const drawerHeader = drawer.querySelector('.lookout-drawer-header')!;
    expect(drawerHeader).not.toBeNull();
    const closeButton = drawerHeader.querySelector(
      'button[aria-label="Chiudi pannello"]',
    );
    expect(closeButton).not.toBeNull();
    expect(closeButton!.parentElement).toBe(drawerHeader);

    click(closeButton!);
    expect(document.querySelector('.lookout-drawer')).toBeNull();

    unmount();
  });

  it('selezione: controlli contestuali nel pannello Proprieta, nessuna mini toolbar', () => {
    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    // La mini barra non esiste più, né con né senza selezione.
    expect(
      document.querySelector('[data-testid="toolbar-contextual-controls"]'),
    ).toBeNull();
    expect(
      document.querySelector(
        '[role="toolbar"][aria-label="Strumenti di editing"]',
      ),
    ).toBeNull();

    // Senza selezione il pannello non mostra i controlli contestuali.
    const drawerBefore = document.querySelector('.lookout-drawer');
    expect(drawerBefore).not.toBeNull();
    expect(drawerBefore!.textContent).not.toContain('Opacità');
    expect(drawerBefore!.textContent).not.toContain('Allineamento testo');

    // Elemento presente ma non selezionato: ancora nessun controllo.
    const shape = makeElement({ id: 'shape-sel', type: 'SHAPE' });
    act(() => {
      useProjectStore.setState({
        elements: [shape],
        selectedIds: [],
        dirty: false,
      });
    });
    expect(
      document.querySelector('.lookout-drawer')!.textContent,
    ).not.toContain('Opacità');

    // Selezione singola: i controlli compaiono dentro il pannello Proprietà
    // (drawer laterale), non in una barra separata.
    act(() => {
      useProjectStore.setState({ selectedIds: ['shape-sel'] });
    });
    const drawer = document.querySelector('.lookout-drawer');
    expect(drawer).not.toBeNull();
    expect(drawer!.textContent).toContain('Opacità');
    expect(drawer!.textContent).toContain('Allineamento testo');
    expect(
      document.querySelector('[data-testid="toolbar-contextual-controls"]'),
    ).toBeNull();

    unmount();
  });

  it('header senza Outlook e Anteprima salva e incrementa il segnale export', () => {
    const originalSave = useProjectStore.getState().saveProject;
    const saveSpy = vi.fn(() => Promise.resolve());
    useProjectStore.setState({ saveProject: saveSpy });

    const { root, unmount } = mountApp(false);
    act(() => {
      root.render(<App />);
    });

    const header = document.querySelector('header.lookout-topbar')!;
    expect(header.textContent).not.toContain('Outlook');
    expect(
      header.querySelector('[aria-label="Compatibilità Outlook"]'),
    ).toBeNull();

    const previewButton = header.querySelector(
      'button[aria-label="Anteprima"]',
    )!;
    expect(previewButton.getAttribute('role')).toBeNull();
    expect(previewButton.getAttribute('title')).toBeTruthy();
    expect(previewButton.textContent?.trim()).toBe('Anteprima');

    const exportPanel = document.querySelector('[data-testid="export-panel"]')!;
    expect(exportPanel.getAttribute('data-export-signal')).toBe('0');
    click(previewButton);
    expect(exportPanel.getAttribute('data-export-signal')).toBe('1');
    expect(saveSpy).toHaveBeenCalledTimes(1);

    unmount();
    useProjectStore.setState({ saveProject: originalSave });
  });
});
