import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { v4 as uuidv4 } from 'uuid';
import { ProjectRepository, isProject } from './storage/projectRepository';
import { tryMigrateProjectRecord } from './storage/migrations';
import {
  ensureDraftOnboardingKey,
  renewDraftOnboardingKey,
} from './storage/onboardingState';
import type { Asset, Project } from './storage/types';
import { getRequiredDesignToken } from './utils/designTokens';
import { useProjectStore } from './store/useProjectStore';
import type { CanvasElement, PageSettings } from './store/types';
import {
  TOOLBOX_ITEMS,
  createElementFromToolboxItem,
  createImageElement,
  createTextElement,
  createShapeElement,
  defaultTheme,
  type ToolboxItem,
} from './store/elementFactory';
import { CanvasStage } from './canvas/CanvasStage';
import { CanvasLayer } from './canvas/CanvasLayer';
import { LayersPanel } from './layers/LayersPanel';
import { Dialog } from './components/Dialog';
import { Onboarding } from './components/Onboarding';
import { ShortcutListener } from './components/ShortcutListener';
import { ToastProvider, ToastViewport, useToast } from './components/Toast';
import { EmptyStateCanvas } from './components/EmptyStateCanvas';
import { EmptyStateInspector } from './components/EmptyStateInspector';
import { HelpPopover } from './components/HelpPopover';
import { AssetDrawer } from './components/AssetDrawer';
import { Toolbox } from './components/Toolbox';
import { PropertiesPanel } from './components/PropertiesPanel';
import { ExportPanel } from './components/ExportPanel';
import { PageSettingsPanel } from './components/PageSettingsPanel';
import { Topbar } from './components/Topbar';
import { Icon, IconButton } from './components/ui';
import { ZoomGridPill } from './components/ZoomGridPill';
import { useElementDrag } from './hooks/useElementDrag';
import { DesignTokensProvider } from './design/useDesignTokens';

function readPageWidth(): number {
  const styles = getComputedStyle(document.documentElement);
  const value = getRequiredDesignToken(styles, '--canvas-600');
  return parseInt(value, 10);
}

function buildOnboardingProjectKey(
  currentProject: Project | null,
  draftKey: string,
): string {
  if (!currentProject) {
    return draftKey;
  }
  return `project:${currentProject.id}`;
}

function buildElementFromToolboxItem(item: ToolboxItem): CanvasElement {
  return createElementFromToolboxItem(
    item,
    `el-${uuidv4()}`,
    100,
    100,
    defaultTheme(),
  );
}

/**
 * Costruisce un elemento immagine a partire da un asset della libreria.
 * Riusa la factory del toolbox quando disponibile (`media-image`) e ripiega
 * su `createImageElement` per mantenere i campi minimi coerenti a `CanvasElement`.
 * Lo store non viene modificato qui: la mutazione avviene nel chiamante.
 */
function buildImageElementFromAsset(
  asset: Asset,
  objectUrl: string,
): CanvasElement {
  const id = `el-${uuidv4()}`;
  const theme = defaultTheme();
  const mediaItem = TOOLBOX_ITEMS.find(item => item.id === 'media-image');
  const base = mediaItem
    ? createElementFromToolboxItem(mediaItem, id, 100, 100, theme)
    : createImageElement(id, 100, 100, theme);

  return {
    ...base,
    src: objectUrl,
    imageSrc: objectUrl,
    alt: asset.name,
    assetId: asset.id,
  };
}

/** Contenitore dell'inspector vuoto: mantiene il nome accessibile del pannello. */
const EMPTY_INSPECTOR_STYLE = { width: '100%' } as const;

/**
 * Risolve una media query in modo sicuro anche negli ambienti (jsdom)
 * pronti di matchMedia: restituisce false (layout desktop) di default.
 */
function useMatchMedia(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQueryList = window.matchMedia(query);
    const handler = (event: MediaQueryListEvent): void => {
      setMatches(event.matches);
    };
    mediaQueryList.addEventListener('change', handler);
    return () => {
      mediaQueryList.removeEventListener('change', handler);
    };
  }, [query]);

  return matches;
}

/**
 * Gestisce il focus dentro un drawer (modalità stretta): tab ciclico tra gli
 * elementi focusabili, primo elemento focalizzato all'apertura e ripristino
 * del focus sul pulsante scatenante alla chiusura.
 */
function useDrawerFocus(
  containerRef: React.RefObject<HTMLDivElement>,
  active: boolean,
  restoreFocus: () => void,
): void {
  useEffect(() => {
    if (!active || !containerRef.current) {
      return;
    }

    const container = containerRef.current;
    const nodes = container.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]',
    );
    const focusable = Array.from(nodes).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !el.hasAttribute('disabled') &&
        el.getAttribute('tabindex') !== '-1',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Tab') {
        return;
      }
      const activeElement = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (!activeElement || activeElement === first) {
          event.preventDefault();
          last?.focus();
        }
      } else if (activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    container.addEventListener('keydown', onKeyDown);
    first?.focus();

    return () => {
      container.removeEventListener('keydown', onKeyDown);
      restoreFocus();
    };
  }, [active, containerRef, restoreFocus]);
}

interface DrawerToggleProps {
  kind: 'toolbox' | 'pages';
  drawer: 'toolbox' | 'pages' | null;
  openDrawer: (kind: 'toolbox' | 'pages', trigger: HTMLElement | null) => void;
  rail?: boolean;
}

function DrawerIcon({ kind }: { kind: 'toolbox' | 'pages' }) {
  return (
    <Icon
      name={kind === 'toolbox' ? 'grid' : 'group'}
      className="lookout-rail-icon"
    />
  );
}

function AssetIcon() {
  return <Icon name="image" className="lookout-rail-icon" />;
}

const DRAWER_LABELS: Record<
  'toolbox' | 'pages',
  {
    open: string;
    closed: string;
    title: string;
    ariaOpen: string;
    ariaClosed: string;
  }
> = {
  toolbox: {
    open: 'Nascondi strumenti',
    closed: 'Strumenti',
    title: 'Strumenti',
    ariaOpen: 'Nascondi pannello Strumenti',
    ariaClosed: 'Mostra pannello Strumenti',
  },
  pages: {
    open: 'Nascondi proprietà e livelli',
    closed: 'Proprietà e livelli',
    title: 'Proprietà e livelli',
    ariaOpen: 'Nascondi pannello Proprietà e Livelli',
    ariaClosed: 'Mostra pannello Proprietà e Livelli',
  },
};

function DrawerToggle({
  kind,
  drawer,
  openDrawer,
  rail = false,
}: DrawerToggleProps) {
  const label = DRAWER_LABELS[kind];
  const isOpen = drawer === kind;

  return (
    <button
      type="button"
      className={
        rail ? 'lookout-control lookout-rail-button' : 'lookout-control'
      }
      data-testid={`shell-toggle-${kind}`}
      onClick={event => openDrawer(kind, event.currentTarget as HTMLElement)}
      aria-expanded={isOpen}
      aria-label={isOpen ? label.open : label.closed}
    >
      <DrawerIcon kind={kind} />
      {rail ? (
        <span className="lookout-rail-label">
          {isOpen ? label.open : label.closed}
        </span>
      ) : isOpen ? (
        label.open
      ) : (
        label.closed
      )}
    </button>
  );
}

interface DrawerPanelProps {
  drawer: 'toolbox' | 'pages' | null;
  closeDrawer: () => void;
  drawerTriggerRef: React.RefObject<HTMLElement | null>;
  selectedElement: CanvasElement | null;
  hasSelection: boolean;
  handleToolboxAdd: (item: ToolboxItem) => void;
  onOpenPageSettings: () => void;
  side?: boolean;
}

function DrawerPanel({
  drawer,
  closeDrawer,
  drawerTriggerRef,
  selectedElement,
  hasSelection,
  handleToolboxAdd,
  onOpenPageSettings,
  side = false,
}: DrawerPanelProps) {
  const drawerRef = useRef<HTMLDivElement>(null);

  const restoreDrawerFocus = useCallback((): void => {
    drawerTriggerRef.current?.focus({ preventScroll: true });
  }, [drawerTriggerRef]);

  // Hook sempre invocato (regole dei hook): attivo solo in modalità overlay.
  useDrawerFocus(drawerRef, !side && drawer !== null, restoreDrawerFocus);

  const inspectorContent = hasSelection ? (
    <PropertiesPanel element={selectedElement} />
  ) : (
    <aside aria-label="Pannello Proprieta" style={EMPTY_INSPECTOR_STYLE}>
      <EmptyStateInspector onOpenPageSettings={onOpenPageSettings} />
    </aside>
  );

  if (side) {
    // Modalità pannello laterale fisso (desktop): nessun role dialog,
    // focus trap disattivo, chiusura tramite toggle.
    return (
      <div
        ref={drawerRef}
        className={`lookout-drawer lookout-drawer-side lookout-drawer-${drawer}`}
      >
        <div className="lookout-drawer-header">
          <h2 className="lookout-drawer-title">
            {DRAWER_LABELS[drawer!].title}
          </h2>
          <IconButton
            icon="close"
            label="Chiudi pannello"
            className="lookout-dialog-close"
            onClick={closeDrawer}
          />
        </div>
        {drawer === 'toolbox' ? (
          <Toolbox onAdd={handleToolboxAdd} />
        ) : (
          <>
            <LayersPanel />
            {inspectorContent}
          </>
        )}
      </div>
    );
  }

  if (drawer === null) {
    return null;
  }

  const label = DRAWER_LABELS[drawer];

  return (
    <div
      ref={drawerRef}
      className={`lookout-drawer lookout-drawer-${drawer === 'toolbox' ? 'left' : 'right'}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Pannello ${label.title}`}
    >
      <div className="lookout-drawer-header">
        <h2 className="lookout-drawer-title">{label.title}</h2>
        <IconButton
          icon="close"
          label="Chiudi pannello"
          className="lookout-dialog-close"
          onClick={closeDrawer}
        />
      </div>
      {drawer === 'toolbox' ? (
        <Toolbox onAdd={handleToolboxAdd} />
      ) : (
        <>
          <LayersPanel />
          {inspectorContent}
        </>
      )}
    </div>
  );
}

interface ToastEventDetail {
  message: string;
  kind?: 'info' | 'success' | 'error';
}

function ToastBridge() {
  const toast = useToast();
  useEffect(() => {
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<ToastEventDetail>).detail;
      if (detail?.message) {
        toast.show(detail.message, detail.kind);
      }
    };
    window.addEventListener('lookout:toast', onToast);
    return () => window.removeEventListener('lookout:toast', onToast);
  }, [toast]);
  return null;
}

function dispatchToast(detail: ToastEventDetail) {
  window.dispatchEvent(
    new CustomEvent<ToastEventDetail>('lookout:toast', { detail }),
  );
}

const App: React.FC = () => {
  const {
    page,
    view,
    setProject,
    setCurrentProject,
    loadProject,
    startAutosave,
    saveProject,
    getSelectedElement,
  } = useProjectStore();

  const currentProject = useProjectStore(state => state.currentProject);
  const elements = useProjectStore(state => state.elements);
  const selectedIds = useProjectStore(state => state.selectedIds);

  const { handleDragOver, handleDrop } = useElementDrag();

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [importError, setImportError] = useState<string | null>(null);
  const [exportSignal, setExportSignal] = useState(0);
  const [draftOnboardingKey, setDraftOnboardingKey] = useState<string>(() =>
    ensureDraftOnboardingKey(),
  );
  const onboardingProjectKey = buildOnboardingProjectKey(
    currentProject,
    draftOnboardingKey,
  );

  const repo = useMemo(() => new ProjectRepository(), []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const fetchedProjects = await repo.listProjects();
        if (cancelled) {
          return;
        }
        setLoading(false);
        setProjects(fetchedProjects);
        const validProjects = fetchedProjects.filter(isProject);
        const currentState = useProjectStore.getState();
        if (currentState.dirty) {
          return;
        }
        if (validProjects.length > 0) {
          const mostRecent = validProjects[0]!;
          loadProject(mostRecent);
          startAutosave();
        } else if (currentState.elements.length === 0) {
          const theme = defaultTheme();
          const pageSettings: PageSettings = {
            width: readPageWidth(),
            height: 900,
            backgroundColor: theme.background,
            gridSize: 10,
            safeOutlook: true,
          };
          const project = {
            elements: [
              createTextElement('text-1', 120, 110, theme),
              createShapeElement('shape-1', 260, 180, theme),
            ],
            page: pageSettings,
          };
          setProject(project);
        }
      } catch (error) {
        setLoading(false);
        console.warn('Bootstrap failed', error);
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, [repo, setProject, loadProject, startAutosave]);

  const dirty = useProjectStore(state => state.dirty);
  const isSavingRef = useRef(false);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstDirtyAtRef = useRef<number | null>(null);

  const flushAutosave = useCallback(async () => {
    if (autosaveTimerRef.current !== null) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (isSavingRef.current) {
      return;
    }
    const state = useProjectStore.getState();
    if (!state.dirty || !state.currentProject) {
      return;
    }
    isSavingRef.current = true;
    try {
      await saveProject();
    } catch (error) {
      console.warn('Autosave failed', error);
    } finally {
      // eslint-disable-next-line require-atomic-updates
      isSavingRef.current = false;
    }
  }, [saveProject]);

  useEffect(() => {
    if (!dirty) {
      if (autosaveTimerRef.current !== null) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      firstDirtyAtRef.current = null;
      return;
    }
    if (firstDirtyAtRef.current === null) {
      firstDirtyAtRef.current = Date.now();
    }
    const elapsed = Date.now() - firstDirtyAtRef.current;
    const delay = Math.min(1000, Math.max(0, 30000 - elapsed));
    autosaveTimerRef.current = setTimeout(() => {
      flushAutosave();
    }, delay);
    return () => {
      if (autosaveTimerRef.current !== null) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, [dirty, flushAutosave]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        flushAutosave();
      }
    };
    const handlePageHide = () => {
      flushAutosave();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushAutosave]);

  const canUndo = useProjectStore(state => state.history.undoStack.length > 0);
  const canRedo = useProjectStore(state => state.history.redoStack.length > 0);

  const handleNewProject = useCallback(() => {
    const state = useProjectStore.getState();
    if (state.dirty) {
      if (
        // eslint-disable-next-line no-alert
        !window.confirm(
          'Hai modifiche non salvate. Continuare con un nuovo progetto?',
        )
      ) {
        return;
      }
    }
    flushAutosave();
    let pageWidth = 600;
    try {
      pageWidth = readPageWidth();
    } catch {
      // Il token canvas non è disponibile: si usa la larghezza di default.
    }
    const theme = defaultTheme();
    const pageSettings: PageSettings = {
      width: pageWidth,
      height: 900,
      backgroundColor: theme.background,
      gridSize: 10,
      safeOutlook: true,
    };
    setProject({ elements: [], page: pageSettings });
    setCurrentProject(null);
    setDraftOnboardingKey(renewDraftOnboardingKey());
    setImportError(null);
  }, [setProject, setCurrentProject, flushAutosave]);

  const handleOpenProject = useCallback(
    async (project: Project) => {
      flushAutosave();
      let loaded: Project | null = null;
      try {
        loaded = await repo.loadProject(project.id);
      } catch {
        loaded = null;
      }
      loadProject(loaded ?? project);
      startAutosave();
      setImportError(null);
    },
    [repo, loadProject, startAutosave, flushAutosave],
  );

  const handleDownloadProject = useCallback(() => {
    const state = useProjectStore.getState();
    const current = state.currentProject;
    if (!current) {
      return;
    }
    const project: Project = {
      ...current,
      data: {
        ...current.data,
        elements: state.elements,
        page: state.page,
      },
      dirty: false,
      updatedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const safeName =
      current.name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') ||
      'progetto';
    anchor.href = url;
    anchor.download = `${safeName}.maildesigner`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, []);

  const handleRenameProject = useCallback(
    async (id: string, nuovoNome: string) => {
      const nome = nuovoNome.trim();
      if (!nome) {
        return;
      }
      const project = projects.find(p => p.id === id);
      if (!project) {
        return;
      }
      const updated: Project = {
        ...project,
        name: nome,
        updatedAt: new Date().toISOString(),
      };
      try {
        await repo.saveProject(updated);
        setProjects(prev => prev.map(p => (p.id === id ? updated : p)));
        if (currentProject?.id === id) {
          setCurrentProject(updated);
          useProjectStore.getState().markClean();
        }
      } catch (error) {
        console.error('Rinomina progetto fallita', error);
      }
    },
    [projects, currentProject, setCurrentProject, repo],
  );

  const handleDeleteProject = useCallback(
    async (id: string) => {
      if (
        // eslint-disable-next-line no-alert
        !window.confirm(
          'Eliminare questo progetto? L’operazione non è reversibile.',
        )
      ) {
        return;
      }
      try {
        await repo.deleteProject(id);
        setProjects(prev => prev.filter(p => p.id !== id));
        if (currentProject?.id === id) {
          let pageWidth = 600;
          try {
            pageWidth = readPageWidth();
          } catch {
            // Il token canvas non è disponibile: si usa la larghezza di default.
          }
          const theme = defaultTheme();
          const pageSettings: PageSettings = {
            width: pageWidth,
            height: 900,
            backgroundColor: theme.background,
            gridSize: 10,
            safeOutlook: true,
          };
          setProject({ elements: [], page: pageSettings });
          setCurrentProject(null);
          setDraftOnboardingKey(renewDraftOnboardingKey());
          useProjectStore.getState().markClean();
        }
      } catch (error) {
        console.error('Eliminazione progetto fallita', error);
      }
    },
    [currentProject, repo, setProject, setCurrentProject],
  );

  const handleImportProject = useCallback(
    async (file: File) => {
      setImportError(null);
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () =>
          reject(reader.error || new Error('Impossibile leggere il file.'));
        reader.readAsText(file);
      });
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        setImportError('File JSON non valido.');
        return;
      }
      const migratedProject = tryMigrateProjectRecord(parsed);
      if (!migratedProject || !isProject(migratedProject)) {
        setImportError('Il file non contiene un progetto LOOKOUT valido.');
        return;
      }
      const project: Project = migratedProject;
      try {
        await repo.saveProject(project);
        setProjects(prev => [
          project,
          ...prev.filter(p => p.id !== project.id),
        ]);
        flushAutosave();
        loadProject(project);
        startAutosave();
        setImportError(null);
      } catch (error) {
        setImportError('Impossibile importare il progetto.');
        console.error('Import progetto fallito', error);
      }
    },
    [repo, loadProject, startAutosave, flushAutosave],
  );

  const selectedElement = getSelectedElement();
  const hasSelection = selectedIds.length > 0;

  // 2.7 — Breakpoint reattivi
  const narrow = useMatchMedia('(max-width: 1023px)');

  // Sul desktop il drawer parte aperto su Proprietà e livelli (D5); in
  // modalità stretta è chiuso.
  const [drawer, setDrawer] = useState<'toolbox' | 'pages' | null>(
    narrow ? null : 'pages',
  );
  const [pageSettingsOpen, setPageSettingsOpen] = useState(false);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const drawerTriggerRef = useRef<HTMLElement | null>(null);
  const openDrawer = useCallback(
    (kind: 'toolbox' | 'pages', trigger: HTMLElement | null): void => {
      if (trigger) {
        drawerTriggerRef.current = trigger;
      }
      setDrawer(kind);
    },
    [],
  );

  const closeDrawer = useCallback((): void => {
    setDrawer(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return;
      }
      // Un dialog modale aperto ha la precedenza: gestisce Esc da solo
      // (chiude il dialog, non il drawer sottostante).
      if (pageSettingsOpen) {
        return;
      }
      if (drawer !== null) {
        event.preventDefault();
        closeDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawer, closeDrawer, pageSettingsOpen]);

  const handleToolboxAdd = useCallback((item: ToolboxItem) => {
    const element = buildElementFromToolboxItem(item);
    useProjectStore.getState().addElement(element);
    useProjectStore.getState().selectElement(element.id);
  }, []);

  const handleOnboardingWidth = useCallback((width: number): void => {
    useProjectStore.getState().setPage({ width });
  }, []);

  const handleOnboardingPalette = useCallback(
    (backgroundColorToken: string): void => {
      if (typeof document === 'undefined') {
        return;
      }
      try {
        const styles = getComputedStyle(document.documentElement);
        const color = getRequiredDesignToken(styles, backgroundColorToken);
        useProjectStore.getState().setPage({ backgroundColor: color });
      } catch (error) {
        console.warn('Palette onboarding non applicata', error);
      }
    },
    [],
  );

  const handleOnboardingFirstBlock = useCallback((): void => {
    const titleItem = TOOLBOX_ITEMS.find(item => item.id === 'text-title');
    if (!titleItem) {
      return;
    }
    const element = buildElementFromToolboxItem(titleItem);
    const state = useProjectStore.getState();
    state.addElement(element);
    state.selectElement(element.id);
  }, []);

  const handlePreview = useCallback(() => {
    saveProject();
    setExportSignal(signal => signal + 1);
  }, [saveProject]);

  const handleTopbarExport = useCallback(() => {
    saveProject();
    setExportSignal(signal => signal + 1);
  }, [saveProject]);

  const handleSaveAndToast = useCallback(async () => {
    try {
      await saveProject();
      dispatchToast({ message: 'Progetto salvato', kind: 'success' });
    } catch {
      dispatchToast({ message: 'Salvataggio non riuscito', kind: 'error' });
    }
  }, [saveProject]);

  const handleUndo = useCallback(() => {
    useProjectStore.getState().undo();
  }, []);

  const handleRedo = useCallback(() => {
    useProjectStore.getState().redo();
  }, []);

  const handleToggleGrid = useCallback(() => {
    useProjectStore.getState().toggleGrid();
  }, []);

  const handleToggleSnap = useCallback(() => {
    useProjectStore.getState().toggleSnap();
  }, []);

  const handleResetZoom = useCallback(() => {
    useProjectStore.getState().setZoom(1);
  }, []);

  const handleOpenPageSettings = useCallback(() => {
    setPageSettingsOpen(true);
  }, []);

  const handleToggleAssets = useCallback(() => {
    setAssetsOpen(open => !open);
  }, []);

  const handleCloseAssets = useCallback(() => {
    setAssetsOpen(false);
  }, []);

  const handleInsertImage = useCallback((asset: Asset, objectUrl: string) => {
    const element = buildImageElementFromAsset(asset, objectUrl);
    useProjectStore.getState().addElement(element);
    useProjectStore.getState().selectElement(element.id);
    // Il drawer resta aperto: l'object URL dell'anteprima appartiene al
    // drawer e viene revocato alla chiusura, quindi lasciamo il tempo
    // all'immagine del canvas di caricarsi prima di chiuderlo.
  }, []);

  const canvasPanel = (
    <div className="lookout-canvas-stage-wrap">
      <CanvasStage
        width={page.width}
        height={page.height}
        zoom={view.zoom}
        onDragOver={handleDragOver}
        onDrop={(event, context) => {
          handleDrop(event, context);
        }}
      >
        <CanvasLayer />
      </CanvasStage>
    </div>
  );

  return (
    <DesignTokensProvider>
      <ToastProvider>
        <div className="lookout-shell">
          {/* 2.2 — Topbar fissa 52px */}
          <Topbar
            currentProject={currentProject}
            projects={projects}
            loading={loading}
            dirty={dirty}
            importError={importError}
            canUndo={canUndo}
            canRedo={canRedo}
            onNew={handleNewProject}
            onOpen={handleOpenProject}
            onRename={handleRenameProject}
            onDelete={handleDeleteProject}
            onSave={handleSaveAndToast}
            onImportFile={handleImportProject}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onPreview={handlePreview}
            onOpenPageSettings={handleOpenPageSettings}
            onExport={handleTopbarExport}
            gridVisible={view.grid}
            snapEnabled={view.snapEnabled}
            zoom={view.zoom}
            onToggleGrid={handleToggleGrid}
            onToggleSnap={handleToggleSnap}
            onResetZoom={handleResetZoom}
            onDownloadProject={handleDownloadProject}
          />

          <ExportPanel exportSignal={exportSignal} showToolbar={false} />

          {/* 2.3 — Main Workspace Row */}
          <div className="lookout-workspace">
            {/* Colonna sinistra (desktop): rail + drawer. Nessuna mini barra
                strumenti: i controlli contestuali stanno nel pannello Proprietà. */}
            {!narrow && (
              <div className="lookout-left-column">
                <div className="lookout-left-panels">
                  {/* 2.4 — Left Object Rail (68px) */}
                  <aside className="lookout-rail" aria-label="Rail oggetti">
                    <DrawerToggle
                      kind="toolbox"
                      drawer={drawer}
                      openDrawer={openDrawer}
                      rail
                    />
                    <DrawerToggle
                      kind="pages"
                      drawer={drawer}
                      openDrawer={openDrawer}
                      rail
                    />
                    <button
                      type="button"
                      className="lookout-control lookout-rail-button"
                      data-testid="shell-toggle-assets"
                      aria-label={
                        assetsOpen
                          ? 'Chiudi libreria asset'
                          : 'Apri libreria asset'
                      }
                      aria-expanded={assetsOpen}
                      onClick={handleToggleAssets}
                    >
                      <AssetIcon />
                      <span className="lookout-rail-label">Asset</span>
                    </button>
                  </aside>

                  {/* Drawer side panel (desktop) — 260-280px */}
                  {drawer !== null && (
                    <DrawerPanel
                      drawer={drawer}
                      closeDrawer={closeDrawer}
                      drawerTriggerRef={drawerTriggerRef}
                      selectedElement={selectedElement}
                      hasSelection={hasSelection}
                      handleToolboxAdd={handleToolboxAdd}
                      onOpenPageSettings={handleOpenPageSettings}
                      side
                    />
                  )}
                </div>
              </div>
            )}

            {/* 2.5 — Center Canvas Viewport */}
            <div className="lookout-canvas-viewport">
              {narrow && (
                <>
                  <div className="lookout-toggle-bar">
                    <DrawerToggle
                      kind="toolbox"
                      drawer={drawer}
                      openDrawer={openDrawer}
                    />
                    <DrawerToggle
                      kind="pages"
                      drawer={drawer}
                      openDrawer={openDrawer}
                    />
                  </div>
                  {/* 2.7 — Banner "Finestra troppo stretta" (non bloccante) */}
                  <div
                    className="lookout-narrow-banner"
                    role="status"
                    aria-live="polite"
                  >
                    Finestra troppo stretta
                  </div>
                </>
              )}

              <div className="lookout-canvas-stage-wrap">
                {canvasPanel}
                {elements.length === 0 && (
                  <div className="lookout-empty-state-overlay">
                    <EmptyStateCanvas />
                  </div>
                )}
              </div>

              {/* 2.5 — Zoom & Grid Pill basso-destra */}
              <ZoomGridPill />
            </div>

            {/* Drawer overlay (modalità stretta) */}
            {narrow && drawer !== null && (
              <>
                <div
                  className="lookout-backdrop"
                  aria-hidden="true"
                  onClick={closeDrawer}
                />
                <DrawerPanel
                  drawer={drawer}
                  closeDrawer={closeDrawer}
                  drawerTriggerRef={drawerTriggerRef}
                  selectedElement={selectedElement}
                  hasSelection={hasSelection}
                  handleToolboxAdd={handleToolboxAdd}
                  onOpenPageSettings={handleOpenPageSettings}
                />
              </>
            )}
          </div>

          <Dialog
            open={pageSettingsOpen}
            onClose={() => setPageSettingsOpen(false)}
            title="Impostazioni pagina"
          >
            <PageSettingsPanel />
          </Dialog>
          <AssetDrawer
            open={assetsOpen}
            onClose={handleCloseAssets}
            onInsertImage={handleInsertImage}
          />
          {!loading && (
            <Onboarding
              projectKey={onboardingProjectKey}
              onApplyWidth={handleOnboardingWidth}
              onApplyPalette={handleOnboardingPalette}
              onAddFirstBlock={handleOnboardingFirstBlock}
            />
          )}
          <HelpPopover />
          <ShortcutListener />
          <ToastBridge />
          <ToastViewport />
        </div>
      </ToastProvider>
    </DesignTokensProvider>
  );
};

export default App;
