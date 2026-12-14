import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { formatSavedTime } from '../components/Topbar';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement, PageSettings } from '../store/types';
import type { Project, ProjectVersion } from '../storage/types';

const mocks = vi.hoisted(() => ({
  listProjects: vi.fn(),
  saveProject: vi.fn(),
  deleteProject: vi.fn(),
  setCurrentProject: vi.fn(),
  close: vi.fn(),
  listVersions: vi.fn(),
  getProjectVersion: vi.fn(),
}));

vi.mock('../storage/projectRepository', () => ({
  ProjectRepository: class {
    listProjects = mocks.listProjects;

    saveProject = mocks.saveProject;

    deleteProject = mocks.deleteProject;

    setCurrentProject = mocks.setCurrentProject;

    close = mocks.close;

    listVersions = mocks.listVersions;

    getProjectVersion = mocks.getProjectVersion;

    loadProject = vi.fn(() => Promise.resolve(null));

    getAssetsRepo = vi.fn(() => Promise.resolve(null));

    startAutosave = vi.fn();

    autosave = vi.fn();
  },
  isProject: vi.fn(
    (value: unknown) =>
      value !== null && typeof value === 'object' && 'id' in value,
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

const pageSettings: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: true,
};

function makeElement(text: string, id = 'el-1'): CanvasElement {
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
    text,
    content: text,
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

function makeProject(text: string): Project {
  return {
    id: 'proj-a',
    name: 'Progetto A',
    version: 2,
    data: {
      elements: [makeElement(text)],
      page: pageSettings,
      assets: [],
      presets: [],
    },
    createdAt: '2026-12-14T08:00:00.000Z',
    updatedAt: '2026-12-14T11:26:00.000Z',
    dirty: false,
  };
}

function makeVersion(
  project: Project,
  text: string,
  savedAt: string,
  id: string,
): ProjectVersion {
  return {
    id,
    projectId: project.id,
    createdAt: Date.parse(savedAt),
    savedAt,
    project: {
      ...project,
      data: { ...project.data, elements: [makeElement(text)] },
      updatedAt: savedAt,
    },
  };
}

function flush(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

function click(element: Element): void {
  act(() => {
    (element as HTMLElement).focus();
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

describe('versioni progetto (App)', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> =
    ReactDOM.createRoot(container);

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockTokens();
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

  async function mountApp(project: Project): Promise<void> {
    mocks.listProjects.mockResolvedValue([project]);
    await act(async () => {
      root.render(<App />);
      await flush();
    });
    await vi.waitFor(() =>
      expect(useProjectStore.getState().currentProject?.id).toBe(project.id),
    );
  }

  it('mostra "Salvato alle HH:MM" nell header', async () => {
    const project = makeProject('Testo attuale');
    await mountApp(project);

    const status = document.querySelector('[data-testid="autosave-status"]');
    expect(status).not.toBeNull();
    expect(status?.textContent).toBe(
      `Salvato alle ${formatSavedTime(project.updatedAt)}`,
    );
    expect(status?.textContent).toMatch(/^Salvato alle \d{2}:\d{2}$/);
  });

  it('chiede conferma, annulla senza modifiche e ripristina salvando prima la versione corrente', async () => {
    const project = makeProject('Testo attuale');
    const newer = makeVersion(
      project,
      'Testo attuale',
      '2026-12-14T10:00:00.000Z',
      'ver-newer',
    );
    const older = makeVersion(
      project,
      'Testo vecchio',
      '2026-12-14T09:00:00.000Z',
      'ver-older',
    );
    mocks.listVersions.mockResolvedValue([newer, older]);
    mocks.getProjectVersion.mockResolvedValue(older);
    mocks.saveProject.mockResolvedValue(null);

    await mountApp(project);

    const projectsButton = Array.from(document.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Gestisci progetti',
    );
    expect(projectsButton).toBeTruthy();
    click(projectsButton!);
    const versionsButton = Array.from(document.querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Versioni progetto',
    );
    expect(versionsButton).toBeTruthy();
    await act(async () => {
      versionsButton!.click();
      await flush();
    });
    await vi.waitFor(() =>
      expect(mocks.listVersions).toHaveBeenCalledWith('proj-a'),
    );

    const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
    expect(dialog?.textContent).toContain('Versioni progetto');
    const restoreButtons = Array.from(
      dialog!.querySelectorAll('button'),
    ).filter(button => button.textContent?.trim() === 'Ripristina');
    expect(restoreButtons).toHaveLength(2);

    click(restoreButtons[1]!);
    expect(
      document.querySelector('[role="dialog"][aria-modal="true"]')?.textContent,
    ).toContain('Ripristinare questa versione?');
    const cancelButton = Array.from(
      document.querySelectorAll('[role="dialog"][aria-modal="true"] button'),
    ).find(button => button.textContent?.trim() === 'Annulla');
    expect(cancelButton).toBeTruthy();
    click(cancelButton!);
    expect(useProjectStore.getState().elements[0]?.content).toBe(
      'Testo attuale',
    );
    expect(mocks.saveProject).not.toHaveBeenCalled();

    const restoreButtonsAgain = Array.from(
      document.querySelectorAll('[role="dialog"][aria-modal="true"] button'),
    ).filter(button => button.textContent?.trim() === 'Ripristina');
    click(restoreButtonsAgain[1]!);
    const confirmButton = Array.from(
      document.querySelectorAll('[role="dialog"][aria-modal="true"] button'),
    ).find(button => button.textContent?.trim() === 'Ripristina versione');
    expect(confirmButton).toBeTruthy();
    await act(async () => {
      (confirmButton as HTMLElement).click();
      await flush();
    });

    await vi.waitFor(() =>
      expect(useProjectStore.getState().elements[0]?.content).toBe(
        'Testo vecchio',
      ),
    );
    expect(mocks.saveProject).toHaveBeenCalledTimes(2);
    const firstSaved = mocks.saveProject.mock.calls[0]?.[0] as Project;
    expect(firstSaved.data.elements[0]?.content).toBe('Testo attuale');
    const secondSaved = mocks.saveProject.mock.calls[1]?.[0] as Project;
    expect(secondSaved.data.elements[0]?.content).toBe('Testo vecchio');
    await vi.waitFor(() =>
      expect(
        document.querySelector('[role="dialog"][aria-modal="true"]'),
      ).toBeNull(),
    );
  });
});
