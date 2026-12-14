import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ProjectManagerModal } from '../components/ProjectManagerModal';
import { useProjectStore } from '../store/useProjectStore';
import type { Project } from '../storage/types';

vi.mock('../canvas/CanvasStage', () => ({
  CanvasStage: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': 'canvas-stage' }, children),
}));
vi.mock('../canvas/CanvasLayer', () => ({ CanvasLayer: () => null }));
vi.mock('../components/Toolbox', () => ({ Toolbox: () => null }));
vi.mock('../components/PropertiesPanel', () => ({
  PropertiesPanel: () => null,
}));
vi.mock('../layers/LayersPanel', () => ({ LayersPanel: () => null }));
vi.mock('../components/ShortcutListener', () => ({
  ShortcutListener: () => null,
}));
vi.mock('../components/ExportPanel', () => ({ ExportPanel: () => null }));

const tokenStyles = new Map<string, string>([
  ['--canvas-600', '600px'],
  ['--color-neutral-0', '#ffffff'],
  ['--color-primary-200', '#cbd5e1'],
  ['--color-primary-900', '#0f172a'],
  ['--color-primary-400', '#64748b'],
  ['--color-primary-100', '#e2e8f0'],
  ['--color-primary-700', '#1e293b'],
  ['--color-primary-500', '#334155'],
  ['--color-accent-500', '#3b82f6'],
  ['--state-error', '#dc2626'],
  ['--color-primary-50', '#f8fafc'],
  ['--font-ui', 'Inter, sans-serif'],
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

function makeProject(
  id: string,
  name: string,
  tag?: string,
  updatedAt = '2026-12-14T10:00:00.000Z',
): Project {
  return {
    id,
    name,
    version: 2,
    tag,
    dirty: false,
    data: {
      elements: [],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: true,
      },
      assets: [],
      presets: [],
    },
    createdAt: '2026-12-14T08:00:00.000Z',
    updatedAt,
  };
}

function flush(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

function setInputValue(
  container: ParentNode,
  selector: string,
  value: string,
): void {
  const input = container.querySelector(selector) as HTMLInputElement | null;
  if (!input) {
    throw new Error(`input ${selector} non trovato`);
  }
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    )?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function setSelectValue(
  container: ParentNode,
  selector: string,
  value: string,
): void {
  const select = container.querySelector(selector) as HTMLSelectElement | null;
  if (!select) {
    throw new Error(`select ${selector} non trovato`);
  }
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLSelectElement.prototype,
      'value',
    )?.set;
    setter?.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function findButton(scope: ParentNode, label: string): HTMLButtonElement {
  const button = Array.from(scope.querySelectorAll('button')).find(
    candidate => candidate.textContent?.trim() === label,
  );
  if (!button) {
    throw new Error(`pulsante "${label}" non trovato`);
  }
  return button as HTMLButtonElement;
}

async function clickButton(scope: ParentNode, label: string): Promise<void> {
  const button = findButton(scope, label);
  await act(async () => {
    button.click();
    await flush();
  });
}

function visibleProjectNames(container: ParentNode): string[] {
  return Array.from(
    container.querySelectorAll('ul[aria-label="Progetti salvati"] > li button'),
  ).map(button => {
    const title = button.querySelector('span > span');
    return title?.textContent?.trim() ?? '';
  });
}

describe('ProjectManagerModal', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> =
    ReactDOM.createRoot(container);

  beforeEach(() => {
    mockTokens();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
    vi.restoreAllMocks();
  });

  function mountModal(
    projects: Project[],
    overrides: Partial<React.ComponentProps<typeof ProjectManagerModal>> = {},
  ): void {
    const props: React.ComponentProps<typeof ProjectManagerModal> = {
      open: true,
      projects,
      currentProject: projects[0] ?? null,
      loading: false,
      importError: null,
      actionError: null,
      onClose: vi.fn(),
      onOpen: vi.fn(),
      onRename: vi.fn(),
      onUpdateTag: vi.fn(),
      onDuplicate: vi.fn(),
      onDelete: vi.fn(),
      onImportFile: vi.fn(() => true),
      onDownloadProject: vi.fn(),
      onOpenVersions: vi.fn(),
      ...overrides,
    };
    act(() => {
      root.render(<ProjectManagerModal {...props} />);
    });
  }

  it('mostra i tag, cerca per nome o tag e filtra per tag', () => {
    const projects = [
      makeProject('proj-a', 'Campagna Natale', 'Natale'),
      makeProject('proj-b', 'Newsletter', 'Lavoro'),
      makeProject('proj-c', 'Bozza'),
    ];
    mountModal(projects);

    expect(visibleProjectNames(container)).toEqual([
      'Campagna Natale',
      'Newsletter',
      'Bozza',
    ]);
    expect(container.textContent).toContain('Natale');
    expect(container.textContent).toContain('Lavoro');

    setInputValue(container, '#project-manager-search', 'newsletter');
    expect(visibleProjectNames(container)).toEqual(['Newsletter']);

    setInputValue(container, '#project-manager-search', 'natale');
    expect(visibleProjectNames(container)).toEqual(['Campagna Natale']);

    setInputValue(container, '#project-manager-search', '');
    setSelectValue(container, '#project-manager-tag-filter', 'Lavoro');
    expect(visibleProjectNames(container)).toEqual(['Newsletter']);

    setInputValue(container, '#project-manager-search', 'nessuno');
    expect(container.textContent).toContain('Nessun progetto trovato');
  });

  it('modifica tag, rinomina, duplica, scarica ed elimina il progetto selezionato', async () => {
    const projects = [
      makeProject('proj-a', 'Campagna', 'Vecchio'),
      makeProject('proj-b', 'Newsletter', 'Lavoro'),
    ];
    const onRename = vi.fn();
    const onUpdateTag = vi.fn();
    const onDuplicate = vi.fn();
    const onDelete = vi.fn();
    const onDownloadProject = vi.fn();
    mountModal(projects, {
      onRename,
      onUpdateTag,
      onDuplicate,
      onDelete,
      onDownloadProject,
    });

    const tagInput = container.querySelector(
      '#project-manager-tag',
    ) as HTMLInputElement;
    expect(tagInput.value).toBe('Vecchio');

    setInputValue(container, '#project-manager-tag', ' Nuovo tag ');
    await clickButton(container, 'Salva tag');
    expect(onUpdateTag).toHaveBeenCalledWith('proj-a', 'Nuovo tag');

    setInputValue(container, '#project-manager-name', 'Campagna 2026');
    await clickButton(container, 'Rinomina');
    expect(onRename).toHaveBeenCalledWith('proj-a', 'Campagna 2026');

    await clickButton(container, 'Duplica');
    expect(onDuplicate).toHaveBeenCalledWith('proj-a');

    await clickButton(container, 'Scarica');
    expect(onDownloadProject).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'proj-a', name: 'Campagna' }),
    );

    await clickButton(container, 'Elimina');
    expect(onDelete).toHaveBeenCalledWith('proj-a');
  });

  it('apre Versioni progetto per il progetto selezionato e lo disabilita se non ce ne sono', async () => {
    const onOpenVersions = vi.fn();
    mountModal(
      [
        makeProject('proj-a', 'Campagna', 'Natale'),
        makeProject('proj-b', 'Newsletter', 'Lavoro'),
      ],
      { onOpenVersions },
    );

    const newsletterRow = Array.from(
      container.querySelectorAll(
        'ul[aria-label="Progetti salvati"] > li button',
      ),
    ).find(button => button.textContent?.includes('Newsletter'));
    act(() => {
      (newsletterRow as HTMLButtonElement).click();
    });
    await clickButton(container, 'Versioni progetto');
    expect(onOpenVersions).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'proj-b', name: 'Newsletter' }),
    );

    act(() => {
      root.unmount();
    });
    root = ReactDOM.createRoot(container);
    mountModal([]);
    const versionsButton = findButton(container, 'Versioni progetto');
    expect(versionsButton.disabled).toBe(true);
  });

  it('seleziona un progetto e lo apre con il pulsante Apri selezionato', async () => {
    const projects = [
      makeProject('proj-a', 'Campagna', 'Natale'),
      makeProject('proj-b', 'Newsletter', 'Lavoro'),
    ];
    const onOpen = vi.fn();
    const onClose = vi.fn();
    mountModal(projects, { onOpen, onClose });

    const newsletterRow = Array.from(
      container.querySelectorAll(
        'ul[aria-label="Progetti salvati"] > li button',
      ),
    ).find(button => button.textContent?.includes('Newsletter'));
    expect(newsletterRow).toBeTruthy();
    act(() => {
      (newsletterRow as HTMLButtonElement).click();
    });
    expect(newsletterRow!.getAttribute('aria-pressed')).toBe('true');

    const dialog = container.querySelector(
      '[role="dialog"][aria-modal="true"]',
    )!;
    await clickButton(dialog, 'Apri selezionato');
    expect(onOpen).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'proj-b', name: 'Newsletter' }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('mostra i messaggi di errore semplici', () => {
    mountModal([makeProject('proj-a', 'Campagna')], {
      actionError: 'Non è stato possibile salvare il progetto.',
    });
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain(
      'Non è stato possibile salvare il progetto.',
    );
  });
});

describe('App — Apri progetto', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> =
    ReactDOM.createRoot(container);

  beforeEach(() => {
    localStorage.clear();
    mockTokens();
    useProjectStore.setState({
      elements: [],
      selectedIds: [],
      dirty: false,
      currentProject: null,
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: true,
      },
      view: {
        zoom: 1,
        grid: false,
        snapEnabled: true,
        wireframe: false,
        preview: false,
      },
      history: { undoStack: [], redoStack: [] },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    useProjectStore.getState().stopAutosave();
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('niente select in header, apre il modal, salva il tag e chiude con Esc ripristinando il focus', async () => {
    const project = makeProject('proj-a', 'Campagna');
    localStorage.setItem(
      `lookout-projects-v1-${project.id}`,
      JSON.stringify(project),
    );

    await act(async () => {
      root.render(<App />);
      await flush();
    });
    await vi.waitFor(() =>
      expect(useProjectStore.getState().currentProject?.id).toBe('proj-a'),
    );

    const header = container.querySelector('header.lookout-topbar')!;
    expect(header.querySelector('select')).toBeNull();
    expect(container.querySelector('#project-select')).toBeNull();

    const openButton = Array.from(header.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Gestisci progetti',
    );
    expect(openButton).toBeTruthy();
    expect(openButton!.querySelector('svg')).not.toBeNull();

    act(() => {
      (openButton as HTMLButtonElement).focus();
      (openButton as HTMLButtonElement).click();
    });
    const dialog = container.querySelector(
      '[role="dialog"][aria-modal="true"]',
    );
    expect(dialog).not.toBeNull();

    setInputValue(dialog!, '#project-manager-tag', 'Campagna');
    await clickButton(dialog!, 'Salva tag');

    await vi.waitFor(() => {
      const raw = localStorage.getItem(`lookout-projects-v1-${project.id}`);
      expect(raw).not.toBeNull();
      const stored = JSON.parse(raw!) as { tag?: string };
      expect(stored.tag).toBe('Campagna');
    });

    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(
      container.querySelector('[role="dialog"][aria-modal="true"]'),
    ).toBeNull();
    expect(document.activeElement).toBe(openButton);
  });
});
