import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement, PageSettings } from '../store/types';
import type { Project } from '../storage/types';

const mocks = vi.hoisted(() => ({
  listProjects: vi.fn(),
  saveProject: vi.fn(),
  deleteProject: vi.fn(),
  setCurrentProject: vi.fn(),
  close: vi.fn(),
}));

vi.mock('../storage/projectRepository', () => ({
  ProjectRepository: class {
    listProjects = mocks.listProjects;

    saveProject = mocks.saveProject;

    deleteProject = mocks.deleteProject;

    setCurrentProject = mocks.setCurrentProject;

    close = mocks.close;

    loadProject = vi.fn(() => Promise.resolve(null));

    startAutosave = vi.fn();

    checkAutosave = vi.fn();

    autosave = vi.fn();
  },
  isProject: vi.fn(
    (value: unknown) =>
      value !== null &&
      typeof value === 'object' &&
      'id' in value &&
      'name' in value &&
      'updatedAt' in value,
  ),
}));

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
  ['--color-accent-500', '#3b82f6'],
  ['--state-error', '#dc2626'],
  ['--color-primary-50', '#f8fafc'],
  ['--font-ui', 'Inter, sans-serif'],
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

const pageSettings: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: false,
};

function makeElement(id = 'el-1'): CanvasElement {
  return {
    id,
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
    scaleX: 1,
    scaleY: 1,
    text: 'Ciao',
    content: 'Ciao',
    fontFamily: 'Arial',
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
    imageSrc: null,
    cornerRadius: 0,
    label: '',
  };
}

function makeProject(id: string, name: string): Project {
  return {
    id,
    name,
    version: 1,
    data: {
      elements: [makeElement(`${id}-el`)],
      page: pageSettings,
      assets: [],
      presets: [],
    },
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function resetStore() {
  useProjectStore.setState({
    elements: [],
    selectedIds: [],
    dirty: false,
    currentProject: null,
    page: pageSettings,
    view: {
      zoom: 1,
      grid: false,
      snapEnabled: true,
      wireframe: false,
      preview: false,
    },
    history: { undoStack: [], redoStack: [] },
  });
}

function flush(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

// Clicca un pulsante; il chiamante avvolge nella `act` quando necessario.
function clickButton(container: HTMLElement, name: string) {
  const button = Array.from(container.querySelectorAll('button')).find(
    b => b.textContent?.trim() === name,
  );
  expect(button, `pulsante "${name}" non trovato`).toBeTruthy();
  (button as HTMLButtonElement).click();
}

// Clicca un pulsante con gestore asincrono (elimina, rinomina).
async function clickButtonAsync(container: HTMLElement, name: string) {
  const button = Array.from(container.querySelectorAll('button')).find(
    b => b.textContent?.trim() === name,
  );
  expect(button, `pulsante "${name}" non trovato`).toBeTruthy();
  await act(async () => {
    (button as HTMLButtonElement).click();
    await flush();
  });
}

async function openProjectFromManager(
  container: HTMLElement,
  projectName: string,
) {
  const openManagerButton = Array.from(
    container.querySelectorAll('button'),
  ).find(button => button.textContent?.trim() === 'Gestisci progetti');
  if (!openManagerButton) {
    throw new Error('pulsante Gestisci progetti non trovato');
  }
  act(() => {
    (openManagerButton as HTMLButtonElement).click();
  });
  const dialog = container.querySelector('[role="dialog"][aria-modal="true"]');
  if (!dialog) {
    throw new Error('modal gestione progetti non trovato');
  }
  const projectRow = Array.from(dialog.querySelectorAll('button')).find(
    button => button.textContent?.includes(projectName),
  );
  if (!projectRow) {
    throw new Error(`progetto "${projectName}" non trovato nel modal`);
  }
  act(() => {
    (projectRow as HTMLButtonElement).click();
  });
  const dialogAfterSelect = container.querySelector(
    '[role="dialog"][aria-modal="true"]',
  );
  if (!dialogAfterSelect) {
    throw new Error('modal gestione progetti chiuso inaspettatamente');
  }
  const openSelectedButton = Array.from(
    dialogAfterSelect.querySelectorAll('button'),
  ).find(button => button.textContent?.trim() === 'Apri selezionato');
  if (!openSelectedButton) {
    throw new Error('pulsante Apri selezionato non trovato');
  }
  await act(async () => {
    (openSelectedButton as HTMLButtonElement).click();
    await flush();
  });
}

function openProjectManager(container: HTMLElement): HTMLElement {
  const openManagerButton = Array.from(
    container.querySelectorAll('button'),
  ).find(button => button.textContent?.trim() === 'Gestisci progetti');
  if (!openManagerButton) {
    throw new Error('pulsante Gestisci progetti non trovato');
  }
  act(() => {
    (openManagerButton as HTMLButtonElement).click();
  });
  const dialog = container.querySelector(
    '[role="dialog"][aria-modal="true"]',
  ) as HTMLElement | null;
  if (!dialog) {
    throw new Error('modal gestione progetti non trovato');
  }
  return dialog;
}

function typeRename(container: HTMLElement, value: string) {
  const input = container.querySelector(
    '#project-manager-name',
  ) as HTMLInputElement | null;
  if (!input) {
    throw new Error('input rinomina non trovato');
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

async function importFile(container: HTMLElement, file: File) {
  const input = container.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement | null;
  if (!input) {
    throw new Error('input file non trovato');
  }
  Object.defineProperty(input, 'files', {
    value: [file],
    configurable: true,
  });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
  });
}

describe('ciclo progetto (new/open/rename/delete/import)', () => {
  let mountedContainer: HTMLDivElement = document.createElement('div');
  let mountedRoot: ReturnType<typeof ReactDOM.createRoot> =
    ReactDOM.createRoot(mountedContainer);
  // eslint-disable-next-line init-declarations
  let confirmSpy: ReturnType<typeof vi.spyOn>;

  async function mountApp() {
    await act(async () => {
      mountedRoot.render(<App />);
      await flush();
    });
    return mountedContainer;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveProject.mockClear();
    mocks.listProjects.mockClear();
    mocks.deleteProject.mockClear();
    mockTokens();
    resetStore();
    mocks.listProjects.mockResolvedValue([]);
    confirmSpy = vi.spyOn(window, 'confirm');
    mountedContainer = document.createElement('div');
    document.body.appendChild(mountedContainer);
    mountedRoot = ReactDOM.createRoot(mountedContainer);
  });

  afterEach(() => {
    act(() => {
      mountedRoot.unmount();
    });
    document.body.removeChild(mountedContainer);
    vi.restoreAllMocks();
  });

  it('non sovrascrive un progetto dirty se l utente nega la conferma', async () => {
    const projA = makeProject('proj-a', 'Progetto A');
    useProjectStore.setState({
      elements: [makeElement()],
      selectedIds: [],
      dirty: false,
      currentProject: projA,
      page: pageSettings,
      view: {
        zoom: 1,
        grid: false,
        snapEnabled: true,
        wireframe: false,
        preview: false,
      },
      history: { undoStack: [], redoStack: [] },
    });
    confirmSpy.mockReturnValue(false);
    mocks.listProjects.mockResolvedValue([]);

    await mountApp();

    act(() => {
      useProjectStore.getState().setDirty();
      clickButton(mountedContainer, 'Nuovo');
    });
    await flush();

    const state = useProjectStore.getState();
    expect(state.elements).toHaveLength(1);
    expect(state.currentProject?.id).toBe('proj-a');
  });

  it('azzera lo store con un nuovo progetto dopo conferma', async () => {
    const projA = makeProject('proj-a', 'Progetto A');
    useProjectStore.setState({
      elements: [makeElement()],
      selectedIds: [],
      dirty: false,
      currentProject: projA,
      page: pageSettings,
      view: {
        zoom: 1,
        grid: false,
        snapEnabled: true,
        wireframe: false,
        preview: false,
      },
      history: { undoStack: [], redoStack: [] },
    });
    confirmSpy.mockReturnValue(true);
    mocks.listProjects.mockResolvedValue([]);

    await mountApp();

    act(() => {
      useProjectStore.getState().setDirty();
      clickButton(mountedContainer, 'Nuovo');
    });
    await flush();

    const state = useProjectStore.getState();
    expect(state.elements).toHaveLength(0);
    expect(state.currentProject).toBeNull();
    expect(state.dirty).toBe(false);
  });

  it('aprire un progetto lo carica nello store e selezionarne un altro lo ricarica', async () => {
    const projA = makeProject('proj-a', 'Progetto A');
    const projB = makeProject('proj-b', 'Progetto B');
    mocks.listProjects.mockResolvedValue([projA, projB]);

    await mountApp();

    let state = useProjectStore.getState();
    expect(state.currentProject?.id).toBe('proj-a');
    expect(state.elements.some(el => el.id === 'proj-a-el')).toBe(true);

    await openProjectFromManager(mountedContainer, 'Progetto B');
    await vi.waitFor(() =>
      expect(useProjectStore.getState().currentProject?.id).toBe('proj-b'),
    );
    state = useProjectStore.getState();
    expect(state.currentProject?.id).toBe('proj-b');
    expect(state.elements.some(el => el.id === 'proj-b-el')).toBe(true);
    expect(state.dirty).toBe(false);
  });

  it('rinomina aggiorna nome e updatedAt e salva', async () => {
    const projA = makeProject('proj-a', 'Progetto A');
    mocks.listProjects.mockResolvedValue([projA]);

    await mountApp();

    act(() => {
      useProjectStore.getState().updateElement('proj-a-el', { x: 5 });
    });

    const dialog = openProjectManager(mountedContainer);
    typeRename(dialog, 'Progetto Rinomato');
    await clickButtonAsync(dialog, 'Rinomina');

    expect(mocks.saveProject).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'proj-a',
        name: 'Progetto Rinomato',
        updatedAt: expect.any(String),
      }),
    );
    expect(useProjectStore.getState().currentProject?.name).toBe(
      'Progetto Rinomato',
    );
  });

  it('eliminare il progetto corrente resetta lo store', async () => {
    const projA = makeProject('proj-a', 'Progetto A');
    mocks.listProjects.mockResolvedValue([projA]);
    confirmSpy.mockReturnValue(true);

    await mountApp();

    const dialog = openProjectManager(mountedContainer);
    await clickButtonAsync(dialog, 'Elimina');

    expect(mocks.deleteProject).toHaveBeenCalledWith('proj-a');
    const state = useProjectStore.getState();
    expect(state.elements).toHaveLength(0);
    expect(state.currentProject).toBeNull();
    expect(state.dirty).toBe(false);
  });

  it('importare un progetto JSON valido lo salva e lo apre', async () => {
    const imported = makeProject('imported-1', 'Importato');
    const file = new File([JSON.stringify(imported)], 'import.json', {
      type: 'application/json',
    });
    mocks.listProjects.mockResolvedValue([]);

    await mountApp();

    openProjectManager(mountedContainer);
    await importFile(mountedContainer, file);

    await vi.waitFor(() =>
      expect(mocks.saveProject).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'imported-1', name: 'Importato' }),
      ),
    );
    expect(useProjectStore.getState().currentProject?.id).toBe('imported-1');
    expect(useProjectStore.getState().currentProject?.name).toBe('Importato');
    expect(mountedContainer.querySelector('[role="alert"]')).toBeNull();
  });

  it('importare JSON invalido non crascia e non salva', async () => {
    const badFile = new File(['{ non è json'], 'bad.json', {
      type: 'application/json',
    });
    mocks.listProjects.mockResolvedValue([]);

    await mountApp();

    openProjectManager(mountedContainer);
    await importFile(mountedContainer, badFile);

    // Il FileReader è asincrono: attende che l'alert di errore sia montato.
    await vi.waitFor(() => {
      const alert = mountedContainer.querySelector('[role="alert"]');
      expect(alert).not.toBeNull();
      expect(alert?.textContent).toContain('non valido');
    });
    expect(mocks.saveProject).not.toHaveBeenCalled();
    expect(useProjectStore.getState().currentProject).toBeNull();
  });

  it('salvare un nuovo progetto draft crea e persiste un Project reale', async () => {
    mocks.listProjects.mockResolvedValue([]);

    await mountApp();

    act(() => {
      clickButton(mountedContainer, 'Nuovo');
    });
    expect(useProjectStore.getState().currentProject).toBeNull();

    act(() => {
      useProjectStore.getState().addElement(makeElement('el-draft'));
    });
    await clickButtonAsync(mountedContainer, 'Salva');

    expect(mocks.saveProject).toHaveBeenCalledWith(
      expect.objectContaining({
        id: expect.any(String),
        name: 'Progetto senza titolo',
        tag: '',
        data: expect.objectContaining({
          elements: expect.arrayContaining([
            expect.objectContaining({ id: 'el-draft' }),
          ]),
          assets: [],
          presets: [],
        }),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      }),
    );
    const state = useProjectStore.getState();
    expect(state.currentProject).not.toBeNull();
    expect(state.currentProject?.name).toBe('Progetto senza titolo');
    expect(state.dirty).toBe(false);
    expect(
      mountedContainer.querySelector('[data-testid="autosave-status"]')
        ?.textContent,
    ).toMatch(/^Salvato alle \d{2}:\d{2}$/);

    await clickButtonAsync(mountedContainer, 'Gestisci progetti');
    const dialog = mountedContainer.querySelector(
      '[role="dialog"][aria-modal="true"]',
    );
    expect(dialog?.textContent).toContain('Progetto senza titolo');
  });

  it('importare un progetto con campi lingua corrotti li normalizza prima di salvare', async () => {
    const corrupt = {
      ...makeProject('imported-corrupt', 'Importato corrotto'),
      version: 2,
      data: {
        elements: [makeElement('corrupt-el')],
        page: pageSettings,
        assets: [],
        presets: [],
        activeLanguage: 'xx',
        languagePages: {
          en: { elements: [makeElement('en-el')], page: pageSettings },
          zh: { elements: 'non-array', page: pageSettings },
          evil: { elements: [], page: pageSettings },
        },
      },
    };
    const file = new File([JSON.stringify(corrupt)], 'corrupt.json', {
      type: 'application/json',
    });
    mocks.listProjects.mockResolvedValue([]);

    await mountApp();
    openProjectManager(mountedContainer);
    await importFile(mountedContainer, file);

    await vi.waitFor(() =>
      expect(mocks.saveProject).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'imported-corrupt',
          data: expect.objectContaining({
            activeLanguage: 'it',
            languagePages: expect.objectContaining({
              en: expect.objectContaining({}),
            }),
          }),
        }),
      ),
    );
    const saved = mocks.saveProject.mock.calls[0]![0] as Project;
    expect(saved.data.languagePages?.en?.elements[0]?.id).toBe('en-el');
    expect(Object.keys(saved.data.languagePages ?? {})).toEqual(['en']);
    expect(useProjectStore.getState().activeLanguage).toBe('it');
    expect(Object.keys(useProjectStore.getState().languagePages)).toEqual([
      'en',
    ]);
  });

  it('saveProject non azzera dirty se lo stato cambia durante l await', async () => {
    const projA = makeProject('proj-a', 'Progetto A');
    useProjectStore.setState({
      elements: [makeElement('proj-a-el')],
      page: pageSettings,
      currentProject: projA,
      dirty: true,
    });
    let resolveSave: (() => void) | null = null;
    mocks.saveProject.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveSave = resolve;
        }),
    );

    const savePromise = useProjectStore.getState().saveProject();
    useProjectStore.getState().updateElement('proj-a-el', { x: 123 });
    resolveSave!();
    await savePromise;

    expect(useProjectStore.getState().dirty).toBe(true);
    expect(useProjectStore.getState().currentProject?.id).toBe('proj-a');
  });

  it('startAutosave intercetta gli errori della promise di saveProject', async () => {
    vi.useFakeTimers();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {
      // silenzia il warning atteso
    });
    try {
      const projA = makeProject('proj-a', 'Progetto A');
      useProjectStore.setState({
        elements: [makeElement('proj-a-el')],
        page: pageSettings,
        currentProject: projA,
        dirty: true,
      });
      mocks.saveProject.mockRejectedValueOnce(new Error('autosave fail'));
      useProjectStore.getState().startAutosave();
      await act(async () => {
        vi.advanceTimersByTime(30_000);
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(mocks.saveProject).toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        'Autosave failed',
        expect.any(Error),
      );
    } finally {
      useProjectStore.getState().stopAutosave();
      vi.useRealTimers();
      warnSpy.mockRestore();
    }
  });

  it('salvare dopo una modifica pulisce dirty', async () => {
    const projA = makeProject('proj-a', 'Progetto A');
    mocks.listProjects.mockResolvedValue([projA]);

    await mountApp();

    act(() => {
      useProjectStore.getState().updateElement('proj-a-el', { x: 9 });
      expect(useProjectStore.getState().dirty).toBe(true);
      clickButton(mountedContainer, 'Salva');
    });
    // Autosave debounced (Fase 5): attende lo scatto del timer (1s).
    await vi.waitFor(
      () => {
        expect(mocks.saveProject).toHaveBeenCalled();
      },
      { timeout: 3000 },
    );
    await flush();

    expect(useProjectStore.getState().dirty).toBe(false);
  });
});
