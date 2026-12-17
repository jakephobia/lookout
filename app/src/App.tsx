import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { v4 as uuidv4 } from 'uuid';
import { ProjectRepository, isProject } from './storage/projectRepository';
import { MAX_PROJECT_JSON_LENGTH } from './storage/limits';
import { tryMigrateProjectRecord } from './storage/migrations';
import {
  ensureDraftOnboardingKey,
  renewDraftOnboardingKey,
} from './storage/onboardingState';
import type {
  Asset,
  Project,
  ProjectData,
  ProjectVersion,
} from './storage/types';
import { getRequiredDesignToken } from './utils/designTokens';
import {
  normalizeActiveLanguage,
  normalizeLanguagePages,
  useProjectStore,
} from './store/useProjectStore';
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
import {
  ProjectManagerModal,
  type ProjectManagerModalProps,
} from './components/ProjectManagerModal';
import { Button, Icon, IconButton } from './components/ui';
import { ZoomGridPill } from './components/ZoomGridPill';
import { LanguageTabsBar } from './components/LanguageTabsBar';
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

const IMAGE_INSERT_MAX_WIDTH = 360;
const IMAGE_INSERT_MAX_HEIGHT = 260;
const IMAGE_INSERT_PAGE_WIDTH_RATIO = 0.6;
const IMAGE_INSERT_FALLBACK_PAGE_WIDTH = 600;

interface ImageDimensions {
  width: number;
  height: number;
}

function isValidImageSize(width: number, height: number): boolean {
  return (
    Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0
  );
}

/**
 * Sceglie dimensioni proporzionali per l'immagine inserita: riempie il box
 * massimo 360x260 (o il 60% della larghezza pagina) mantenendo l'aspect
 * ratio naturale, anche scalando verso l'alto le immagini piccole.
 */
export function getImageInsertDimensions(
  naturalWidth: number,
  naturalHeight: number,
  pageWidth: number,
): ImageDimensions {
  const safeNaturalWidth = isValidImageSize(naturalWidth, naturalHeight)
    ? naturalWidth
    : 160;
  const safeNaturalHeight = isValidImageSize(naturalWidth, naturalHeight)
    ? naturalHeight
    : 120;
  const safePageWidth =
    Number.isFinite(pageWidth) && pageWidth > 0
      ? pageWidth
      : IMAGE_INSERT_FALLBACK_PAGE_WIDTH;
  const maxWidth = Math.max(
    1,
    Math.min(
      IMAGE_INSERT_MAX_WIDTH,
      Math.round(safePageWidth * IMAGE_INSERT_PAGE_WIDTH_RATIO),
    ),
  );
  const scale = Math.min(
    maxWidth / safeNaturalWidth,
    IMAGE_INSERT_MAX_HEIGHT / safeNaturalHeight,
  );
  return {
    width: Math.max(1, Math.round(safeNaturalWidth * scale)),
    height: Math.max(1, Math.round(safeNaturalHeight * scale)),
  };
}

async function resolveImageNaturalSize(
  asset: Asset,
  objectUrl: string,
): Promise<ImageDimensions | null> {
  const blob = asset.blob;
  if (blob && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const size = { width: bitmap.width, height: bitmap.height };
      if (typeof bitmap.close === 'function') {
        bitmap.close();
      }
      if (isValidImageSize(size.width, size.height)) {
        return size;
      }
    } catch {
      // Decodifica bitmap non disponibile: si prova con <img>.
    }
  }
  if (
    typeof window === 'undefined' ||
    typeof window.Image !== 'function' ||
    !objectUrl
  ) {
    return null;
  }
  return new Promise<ImageDimensions | null>(resolve => {
    const image = new window.Image();
    let settled = false;
    const finish = (size: ImageDimensions | null): void => {
      if (settled) {
        return;
      }
      settled = true;
      image.onload = null;
      image.onerror = null;
      resolve(size);
    };
    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      finish(isValidImageSize(width, height) ? { width, height } : null);
    };
    image.onerror = () => {
      finish(null);
    };
    image.src = objectUrl;
  });
}

/**
 * Costruisce un elemento immagine a partire da un asset della libreria.
 * Riusa la factory del toolbox quando disponibile (`media-image`) e ripiega
 * su `createImageElement` per mantenere i campi minimi coerenti a `CanvasElement`.
 * Lo store non viene modificato qui: la mutazione avviene nel chiamante.
 */
export function buildImageElementFromAsset(
  asset: Asset,
  objectUrl: string,
  dimensions?: ImageDimensions,
): CanvasElement {
  const id = `el-${uuidv4()}`;
  const theme = defaultTheme();
  const mediaItem = TOOLBOX_ITEMS.find(item => item.id === 'media-image');
  const base = mediaItem
    ? createElementFromToolboxItem(mediaItem, id, 100, 100, theme)
    : createImageElement(id, 100, 100, theme);
  const size = dimensions ?? {
    width: base.width,
    height: base.height,
  };

  return {
    ...base,
    width: size.width,
    height: size.height,
    src: objectUrl,
    imageSrc: objectUrl,
    alt: asset.name,
    assetId: asset.id,
    fit: 'contain',
  };
}

/** Contenitore dell'inspector vuoto: mantiene il nome accessibile del pannello. */
const EMPTY_INSPECTOR_STYLE = { width: '100%' } as const;

/** Formatta data e ora locali di una versione in italiano semplice. */
function formatVersionDate(savedAt: string): string {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) {
    return 'data sconosciuta';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} alle ${hours}:${minutes}`;
}

/** Copia profonda dei dati progetto per non condividere riferimenti tra versioni. */
/**
 * Normalizza i campi lingua di un progetto v2 importato prima della
 * migrazione, così valori corrotti vengono recuperati invece di scartare
 * l'intero file.
 */
function normalizeImportedProjectV2Record(parsed: unknown): unknown {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return parsed;
  }
  const record = parsed as Record<string, unknown>;
  if (record.version !== 2) {
    return parsed;
  }
  const data = record.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return parsed;
  }
  const dataRecord = data as Record<string, unknown>;
  return {
    ...record,
    data: {
      ...dataRecord,
      activeLanguage: normalizeActiveLanguage(dataRecord.activeLanguage),
      languagePages: normalizeLanguagePages(dataRecord.languagePages),
    },
  };
}

function cloneProjectData(data: ProjectData): ProjectData {
  try {
    return JSON.parse(JSON.stringify(data)) as ProjectData;
  } catch {
    return data;
  }
}

function resolveRestoreBase(
  current: Project | null,
  targetVersion: ProjectVersion,
  projects: Project[],
  versionsProject: Project | null,
): Project | null {
  if (current?.id === targetVersion.projectId) {
    return current;
  }
  return (
    projects.find(project => project.id === targetVersion.projectId) ??
    versionsProject ??
    targetVersion.project
  );
}

async function loadRestorableVersion(
  repo: ProjectRepository,
  targetVersion: ProjectVersion,
): Promise<ProjectVersion> {
  const version = await repo.getProjectVersion(targetVersion.id);
  if (!version || version.projectId !== targetVersion.projectId) {
    throw new Error('Versione non trovata');
  }
  return version;
}

function createRestoredProject(
  latestBase: Project,
  version: ProjectVersion,
): Project {
  return {
    ...latestBase,
    data: cloneProjectData(version.project.data),
    updatedAt: new Date().toISOString(),
    dirty: false,
  };
}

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
  onOpenAssetLibrary: () => void;
  side?: boolean;
}

function DrawerPanel({
  drawer,
  closeDrawer,
  drawerTriggerRef,
  selectedElement,
  hasSelection,
  handleToolboxAdd,
  onOpenAssetLibrary,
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
      <EmptyStateInspector />
    </aside>
  );

  // Pannello Pagine (Livelli + Proprietà): due sezioni che condividono
  // l'altezza del drawer (Livelli 1/3, Proprietà 2/3), sia in modalità
  // side (desktop) che in modalità stretta/narrow (position fixed).
  const pagesPanelContent = (
    <div className="lookout-side-split" data-testid="side-split">
      <section
        className="lookout-side-section lookout-side-section--layers"
        data-testid="side-layers-section"
      >
        <LayersPanel />
      </section>
      <section
        className="lookout-side-section lookout-side-section--properties"
        data-testid="side-properties-section"
      >
        {inspectorContent}
      </section>
    </div>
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
          <Toolbox
            onAdd={handleToolboxAdd}
            onOpenAssetLibrary={onOpenAssetLibrary}
          />
        ) : (
          pagesPanelContent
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
        <Toolbox
          onAdd={handleToolboxAdd}
          onOpenAssetLibrary={onOpenAssetLibrary}
        />
      ) : (
        pagesPanelContent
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

const VERSION_STACK_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-3)',
};

const VERSION_ACTIONS_STYLE: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 'var(--space-2)',
};

const VERSION_MUTED_TEXT_STYLE: React.CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  color: 'var(--color-primary-500)',
};

const VERSION_LIST_STYLE: React.CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  maxHeight: '360px',
  overflowY: 'auto',
};

const VERSION_ITEM_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  padding: 'var(--space-3)',
  border: 'var(--border-width-1) solid var(--color-primary-200)',
  borderRadius: 'var(--radius-lg)',
};

const VERSION_ITEM_TEXT_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-1)',
};

function formatElementCount(count: number): string {
  return count === 1 ? 'elemento' : 'elementi';
}

function readSavedAt(project: Project | null): string | null {
  if (!project) {
    return null;
  }
  return project.updatedAt;
}

function replaceProjectInList(
  projects: Project[],
  updated: Project,
): Project[] {
  return projects.map(project => {
    if (project.id === updated.id) {
      return updated;
    }
    return project;
  });
}

function upsertProjectInList(projects: Project[], updated: Project): Project[] {
  if (!projects.some(project => project.id === updated.id)) {
    return [updated, ...projects];
  }
  return replaceProjectInList(projects, updated);
}

function hasProjectName(projects: Project[], name: string): boolean {
  return projects.some(project => project.name === name);
}

function buildCopyName(name: string, projects: Project[]): string {
  const baseCopyName = `${name} (copia)`;
  if (!hasProjectName(projects, baseCopyName)) {
    return baseCopyName;
  }
  let suffix = 2;
  let candidateName = `${name} (copia ${suffix})`;
  while (hasProjectName(projects, candidateName)) {
    suffix += 1;
    candidateName = `${name} (copia ${suffix})`;
  }
  return candidateName;
}

interface VersionConfirmPanelProps {
  pendingRestore: ProjectVersion;
  restoring: boolean;
  onCancelRestore: () => void;
  onConfirmRestore: () => void;
}

function VersionConfirmPanel({
  pendingRestore,
  restoring,
  onCancelRestore,
  onConfirmRestore,
}: VersionConfirmPanelProps) {
  return (
    <div style={VERSION_STACK_STYLE}>
      <p
        style={{
          margin: 0,
          fontSize: 'var(--text-base)',
          color: 'var(--color-primary-700)',
        }}
      >
        Vuoi ripristinare la versione del{' '}
        {formatVersionDate(pendingRestore.savedAt)}?
      </p>
      <p style={VERSION_MUTED_TEXT_STYLE}>
        Il progetto attuale verrà salvato prima come versione, così potrai
        recuperarlo.
      </p>
      <div style={VERSION_ACTIONS_STYLE}>
        <Button
          variant="ghost"
          size="sm"
          onClick={onCancelRestore}
          disabled={restoring}
        >
          Annulla
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={onConfirmRestore}
          disabled={restoring}
        >
          {restoring ? 'Ripristino in corso…' : 'Ripristina versione'}
        </Button>
      </div>
    </div>
  );
}

interface VersionListPanelProps {
  versions: ProjectVersion[];
  loading: boolean;
  error: string | null;
  onAskRestore: (version: ProjectVersion) => void;
  onClose: () => void;
}

function VersionListPanel({
  versions,
  loading,
  error,
  onAskRestore,
  onClose,
}: VersionListPanelProps) {
  const isEmpty = !loading && !error && versions.length === 0;
  return (
    <div style={VERSION_STACK_STYLE}>
      <p style={VERSION_MUTED_TEXT_STYLE}>
        Scegli una delle ultime versioni salvate del progetto. Vengono
        conservate le ultime 10.
      </p>
      {loading ? (
        <p role="status" style={VERSION_MUTED_TEXT_STYLE}>
          Caricamento versioni…
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: 'var(--text-sm)',
            color: 'var(--state-error)',
          }}
        >
          {error}
        </p>
      ) : null}
      {isEmpty ? (
        <p style={VERSION_MUTED_TEXT_STYLE}>Nessuna versione salvata finora.</p>
      ) : null}
      {versions.length > 0 ? (
        <ul style={VERSION_LIST_STYLE}>
          {versions.map((version, index) => (
            <li key={version.id} style={VERSION_ITEM_STYLE}>
              <div style={VERSION_ITEM_TEXT_STYLE}>
                <span
                  style={{
                    fontSize: 'var(--text-sm)',
                    fontWeight: 'var(--font-weight-semibold)',
                    color: 'var(--color-primary-900)',
                  }}
                >
                  {index === 0 ? 'Più recente — ' : ''}
                  Salvato il {formatVersionDate(version.savedAt)}
                </span>
                <span
                  style={{
                    fontSize: 'var(--text-xs)',
                    color: 'var(--color-primary-500)',
                  }}
                >
                  {version.project.data.elements.length}{' '}
                  {formatElementCount(version.project.data.elements.length)}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onAskRestore(version)}
                aria-label={`Ripristina versione del ${formatVersionDate(version.savedAt)}`}
              >
                Ripristina
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Chiudi
        </Button>
      </div>
    </div>
  );
}

interface VersionHistoryDialogProps {
  open: boolean;
  pendingRestore: ProjectVersion | null;
  versions: ProjectVersion[];
  loading: boolean;
  error: string | null;
  restoring: boolean;
  onClose: () => void;
  onAskRestore: (version: ProjectVersion) => void;
  onCancelRestore: () => void;
  onConfirmRestore: () => void;
}

function VersionHistoryDialog({
  open,
  pendingRestore,
  versions,
  loading,
  error,
  restoring,
  onClose,
  onAskRestore,
  onCancelRestore,
  onConfirmRestore,
}: VersionHistoryDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={
        pendingRestore ? 'Ripristinare questa versione?' : 'Versioni progetto'
      }
    >
      <section
        aria-label={
          pendingRestore ? 'Conferma ripristino' : 'Versioni progetto'
        }
      >
        {pendingRestore ? (
          <VersionConfirmPanel
            pendingRestore={pendingRestore}
            restoring={restoring}
            onCancelRestore={onCancelRestore}
            onConfirmRestore={onConfirmRestore}
          />
        ) : (
          <VersionListPanel
            versions={versions}
            loading={loading}
            error={error}
            onAskRestore={onAskRestore}
            onClose={onClose}
          />
        )}
      </section>
    </Dialog>
  );
}

type ProjectManagerModalHostProps = Omit<ProjectManagerModalProps, 'open'> & {
  open: boolean;
};

function ProjectManagerModalHost({
  open,
  ...props
}: ProjectManagerModalHostProps) {
  if (!open) {
    return null;
  }
  return <ProjectManagerModal open {...props} />;
}

const App: React.FC = () => {
  const {
    page,
    view,
    setProject,
    setCurrentProject,
    loadProject,
    startAutosave,
    stopAutosave,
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
  const [projectError, setProjectError] = useState<string | null>(null);
  const [projectManagerOpen, setProjectManagerOpen] = useState(false);
  const [exportSignal, setExportSignal] = useState(0);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versionsProject, setVersionsProject] = useState<Project | null>(null);
  const [versions, setVersions] = useState<ProjectVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<ProjectVersion | null>(
    null,
  );
  const [restoring, setRestoring] = useState(false);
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

  useEffect(
    () => () => {
      stopAutosave();
    },
    [stopAutosave],
  );

  const dirty = useProjectStore(state => state.dirty);
  const isSavingRef = useRef(false);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstDirtyAtRef = useRef<number | null>(null);

  const saveCurrentProject = useCallback(async (): Promise<Project | null> => {
    await saveProject();
    const saved = useProjectStore.getState().currentProject;
    if (saved) {
      setProjects(previous => upsertProjectInList(previous, saved));
    }
    return saved;
  }, [saveProject]);

  const flushAutosave = useCallback(async () => {
    if (autosaveTimerRef.current !== null) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (isSavingRef.current) {
      return;
    }
    const state = useProjectStore.getState();
    if (!state.dirty) {
      return;
    }
    isSavingRef.current = true;
    try {
      await saveCurrentProject();
    } catch (error) {
      console.warn('Autosave failed', error);
    } finally {
      // eslint-disable-next-line require-atomic-updates
      isSavingRef.current = false;
    }
  }, [saveCurrentProject]);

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

  const handleOpenVersions = useCallback(
    async (targetProject?: Project) => {
      const current = useProjectStore.getState().currentProject;
      const project = targetProject ?? current;
      setProjectManagerOpen(false);
      setPendingRestore(null);
      setVersionsProject(project);
      setVersionsOpen(true);
      setVersionsError(null);
      setVersionsLoading(true);
      if (!project) {
        setVersions([]);
        setVersionsLoading(false);
        setVersionsError('Nessun progetto salvato o aperto.');
        return;
      }
      await flushAutosave();
      try {
        const loadedVersions = await repo.listVersions(project.id);
        setVersions(loadedVersions);
      } catch (error) {
        console.warn('Caricamento versioni non riuscito', error);
        setVersions([]);
        setVersionsError('Non è stato possibile caricare le versioni.');
      } finally {
        setVersionsLoading(false);
      }
    },
    [flushAutosave, repo],
  );

  const handleCloseVersionsDialog = useCallback(() => {
    if (restoring) {
      return;
    }
    if (pendingRestore) {
      setPendingRestore(null);
      return;
    }
    setVersionsOpen(false);
    setVersionsProject(null);
  }, [restoring, pendingRestore]);

  const handleConfirmRestore = useCallback(async () => {
    const targetVersion = pendingRestore;
    if (!targetVersion) {
      return;
    }
    const store = useProjectStore.getState();
    const current = store.currentProject;
    const isCurrent = current?.id === targetVersion.projectId;
    const base = resolveRestoreBase(
      current,
      targetVersion,
      projects,
      versionsProject,
    );
    if (!base) {
      dispatchToast({ message: 'Nessun progetto disponibile', kind: 'error' });
      return;
    }
    setRestoring(true);
    try {
      if (isCurrent) {
        // Salva lo stato corrente (creando una versione) prima di sovrascrivere.
        await store.saveProject();
      }
      const version = await loadRestorableVersion(repo, targetVersion);
      const latestBase = isCurrent
        ? (useProjectStore.getState().currentProject ?? current ?? base)
        : base;
      const restoredProject = createRestoredProject(latestBase, version);
      await repo.saveProject(restoredProject);
      loadProject(restoredProject);
      startAutosave();
      setProjects(previous => upsertProjectInList(previous, restoredProject));
      setPendingRestore(null);
      setVersionsOpen(false);
      setVersionsProject(null);
      dispatchToast({ message: 'Versione ripristinata', kind: 'success' });
    } catch (error) {
      console.error('Ripristino versione fallito', error);
      dispatchToast({ message: 'Ripristino non riuscito', kind: 'error' });
    } finally {
      setRestoring(false);
    }
  }, [
    pendingRestore,
    projects,
    versionsProject,
    repo,
    loadProject,
    startAutosave,
  ]);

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
    if (state.currentProject) {
      flushAutosave();
    }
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

  const handleOpenProjectManager = useCallback(() => {
    setProjectError(null);
    setImportError(null);
    setProjectManagerOpen(true);
  }, []);

  const handleCloseProjectManager = useCallback(() => {
    setProjectManagerOpen(false);
  }, []);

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
      setProjectError(null);
    },
    [repo, loadProject, startAutosave, flushAutosave],
  );

  const handleDownloadProject = useCallback((targetProject?: Project) => {
    const state = useProjectStore.getState();
    const current = state.currentProject;
    const base = targetProject ?? current;
    if (!base) {
      return;
    }
    const isCurrent = current?.id === base.id;
    try {
      const project: Project = {
        ...base,
        data: isCurrent
          ? {
              ...base.data,
              elements: state.elements,
              page: state.page,
            }
          : base.data,
        dirty: false,
        updatedAt: isCurrent ? new Date().toISOString() : base.updatedAt,
      };
      const blob = new Blob([JSON.stringify(project, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const safeName =
        base.name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') ||
        'progetto';
      anchor.href = url;
      anchor.download = `${safeName}.maildesigner`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download progetto fallito', error);
      setProjectError('Non è stato possibile scaricare il progetto.');
    }
  }, []);

  const handleRenameProject = useCallback(
    async (id: string, nuovoNome: string) => {
      const nome = nuovoNome.trim();
      if (!nome) {
        return;
      }
      const store = useProjectStore.getState();
      const current = store.currentProject;
      const found = projects.find(project => project.id === id);
      const base = current?.id === id ? current : found;
      if (!base) {
        return;
      }
      setImportError(null);
      const updated: Project = {
        ...base,
        name: nome,
        data:
          current?.id === id
            ? { ...base.data, elements: store.elements, page: store.page }
            : base.data,
        updatedAt: new Date().toISOString(),
        dirty: false,
      };
      try {
        await repo.saveProject(updated);
        setProjects(prev => prev.map(p => (p.id === id ? updated : p)));
        if (useProjectStore.getState().currentProject?.id === id) {
          setCurrentProject(updated);
          useProjectStore.getState().markClean();
        }
        setProjectError(null);
      } catch (error) {
        console.error('Rinomina progetto fallita', error);
        setProjectError('Non è stato possibile rinominare il progetto.');
      }
    },
    [projects, repo, setCurrentProject],
  );

  const handleUpdateProjectTag = useCallback(
    async (id: string, nuovoTag: string) => {
      const tag = nuovoTag.trim();
      const store = useProjectStore.getState();
      const current = store.currentProject;
      const found = projects.find(project => project.id === id);
      const base = current?.id === id ? current : found;
      if (!base) {
        return;
      }
      setImportError(null);
      const updated: Project = {
        ...base,
        tag,
        data:
          current?.id === id
            ? { ...base.data, elements: store.elements, page: store.page }
            : base.data,
        updatedAt: new Date().toISOString(),
        dirty: false,
      };
      try {
        await repo.saveProject(updated);
        setProjects(prev => prev.map(p => (p.id === id ? updated : p)));
        if (useProjectStore.getState().currentProject?.id === id) {
          setCurrentProject(updated);
          useProjectStore.getState().markClean();
        }
        setProjectError(null);
      } catch (error) {
        console.error('Aggiornamento tag fallito', error);
        setProjectError('Non è stato possibile aggiornare il tag.');
      }
    },
    [projects, repo, setCurrentProject],
  );

  const handleDuplicateProject = useCallback(
    async (id: string) => {
      const store = useProjectStore.getState();
      const current = store.currentProject;
      const found = projects.find(project => project.id === id);
      const base = current?.id === id ? current : found;
      if (!base) {
        return;
      }
      setImportError(null);
      const now = new Date().toISOString();
      const copy: Project = {
        ...base,
        id: uuidv4(),
        name: buildCopyName(base.name, projects),
        tag: (base.tag ?? '').trim(),
        data: cloneProjectData(
          current?.id === id
            ? { ...base.data, elements: store.elements, page: store.page }
            : base.data,
        ),
        createdAt: now,
        updatedAt: now,
        dirty: false,
      };
      try {
        await repo.saveProject(copy);
        setProjects(prev => [copy, ...prev]);
        setProjectError(null);
        dispatchToast({ message: 'Progetto duplicato', kind: 'success' });
      } catch (error) {
        console.error('Duplicazione progetto fallita', error);
        setProjectError('Non è stato possibile duplicare il progetto.');
      }
    },
    [projects, repo],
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
      setImportError(null);
      try {
        await repo.deleteProject(id);
        setProjects(prev => prev.filter(p => p.id !== id));
        if (useProjectStore.getState().currentProject?.id === id) {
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
        setProjectError(null);
      } catch (error) {
        console.error('Eliminazione progetto fallita', error);
        setProjectError('Non è stato possibile eliminare il progetto.');
      }
    },
    [repo, setProject, setCurrentProject],
  );

  const handleImportProject = useCallback(
    async (file: File): Promise<boolean> => {
      setImportError(null);
      setProjectError(null);
      if (file.size > MAX_PROJECT_JSON_LENGTH) {
        setImportError(
          'File troppo grande: il limite per un progetto LOOKOUT è 4 MB.',
        );
        return false;
      }
      let text = '';
      try {
        text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.onerror = () =>
            reject(reader.error || new Error('Impossibile leggere il file.'));
          reader.readAsText(file);
        });
      } catch (error) {
        console.warn('Lettura file import non riuscita', error);
        setImportError('Impossibile leggere il file selezionato.');
        return false;
      }
      if (text.length > MAX_PROJECT_JSON_LENGTH) {
        setImportError(
          'File troppo grande: il limite per un progetto LOOKOUT è 4 MB.',
        );
        return false;
      }
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        setImportError('File JSON non valido.');
        return false;
      }
      // I campi lingua corrotti di un progetto v2 vanno normalizzati prima
      // della migrazione, così l'import li recupera invece di scartarli.
      const candidate = normalizeImportedProjectV2Record(parsed);
      const migratedProject = tryMigrateProjectRecord(candidate);
      if (!migratedProject || !isProject(migratedProject)) {
        setImportError('Il file non contiene un progetto LOOKOUT valido.');
        return false;
      }
      const project: Project = {
        ...migratedProject,
        tag: (migratedProject.tag ?? '').trim(),
        data: {
          ...migratedProject.data,
          activeLanguage: normalizeActiveLanguage(
            migratedProject.data.activeLanguage,
          ),
          languagePages: normalizeLanguagePages(
            migratedProject.data.languagePages,
          ),
        },
      };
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
        setProjectError(null);
        return true;
      } catch (error) {
        setImportError('Impossibile importare il progetto.');
        console.error('Import progetto fallito', error);
        return false;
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
      // Un dialog modale o un popover in primo piano ha la precedenza:
      // gestisce Esc da solo (chiude sé stesso, non il drawer sottostante).
      if (pageSettingsOpen || versionsOpen || projectManagerOpen) {
        return;
      }
      if (assetsOpen) {
        return;
      }
      if (document.querySelector('.lookout-help-popover')) {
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
  }, [
    drawer,
    closeDrawer,
    pageSettingsOpen,
    versionsOpen,
    projectManagerOpen,
    assetsOpen,
  ]);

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
    saveCurrentProject().catch(error => {
      console.warn("Salvataggio prima dell'anteprima non riuscito", error);
    });
    setExportSignal(signal => signal + 1);
  }, [saveCurrentProject]);

  const handleSaveAndToast = useCallback(async () => {
    try {
      const saved = await saveCurrentProject();
      if (!saved) {
        dispatchToast({ message: 'Salvataggio non riuscito', kind: 'error' });
        return;
      }
      dispatchToast({ message: 'Progetto salvato', kind: 'success' });
    } catch {
      dispatchToast({ message: 'Salvataggio non riuscito', kind: 'error' });
    }
  }, [saveCurrentProject]);

  const handleUndo = useCallback(() => {
    useProjectStore.getState().undo();
  }, []);

  const handleRedo = useCallback(() => {
    useProjectStore.getState().redo();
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

  const handleOpenAssetLibrary = useCallback(() => {
    setAssetsOpen(true);
    if (narrow) {
      setDrawer(null);
    }
  }, [narrow]);

  const handleInsertImage = useCallback((asset: Asset, objectUrl: string) => {
    const store = useProjectStore.getState();
    const element = buildImageElementFromAsset(asset, objectUrl);
    const fallbackWidth = element.width;
    const fallbackHeight = element.height;
    store.addElement(element);
    store.selectElement(element.id);
    // Inserimento immediato con dimensioni di fallback: la decodifica delle
    // dimensioni naturali aggiorna l'elemento appena disponibile, senza
    // bloccare l'UI né i test in ambienti dove <img> non emette eventi.
    resolveImageNaturalSize(asset, objectUrl).then(size => {
      if (!size) {
        return;
      }
      const state = useProjectStore.getState();
      const current = state.elements.find(item => item.id === element.id);
      if (
        !current ||
        current.width !== fallbackWidth ||
        current.height !== fallbackHeight
      ) {
        return;
      }
      const dimensions = getImageInsertDimensions(
        size.width,
        size.height,
        state.page.width,
      );
      if (
        dimensions.width === current.width &&
        dimensions.height === current.height
      ) {
        return;
      }
      state.updateElement(element.id, {
        width: dimensions.width,
        height: dimensions.height,
        fit: 'contain',
      });
    });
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
            loading={loading}
            dirty={dirty}
            canUndo={canUndo}
            canRedo={canRedo}
            onNew={handleNewProject}
            onOpenProjectManager={handleOpenProjectManager}
            onSave={handleSaveAndToast}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onPreview={handlePreview}
            onOpenPageSettings={handleOpenPageSettings}
            savedAt={readSavedAt(currentProject)}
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
                      onOpenAssetLibrary={handleOpenAssetLibrary}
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

              {/* 2.6 — Tabs lingue (visibili solo con barra della lingua) */}
              <LanguageTabsBar />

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
                  onOpenAssetLibrary={handleOpenAssetLibrary}
                />
              </>
            )}
          </div>

          <Dialog
            open={pageSettingsOpen}
            onClose={() => setPageSettingsOpen(false)}
            title="Impostazioni mail"
          >
            <PageSettingsPanel />
          </Dialog>
          <VersionHistoryDialog
            open={versionsOpen}
            pendingRestore={pendingRestore}
            versions={versions}
            loading={versionsLoading}
            error={versionsError}
            restoring={restoring}
            onClose={handleCloseVersionsDialog}
            onAskRestore={setPendingRestore}
            onCancelRestore={() => setPendingRestore(null)}
            onConfirmRestore={handleConfirmRestore}
          />
          <ProjectManagerModalHost
            open={projectManagerOpen}
            projects={projects}
            currentProject={currentProject}
            loading={loading}
            importError={importError}
            actionError={projectError}
            onClose={handleCloseProjectManager}
            onOpen={handleOpenProject}
            onRename={handleRenameProject}
            onUpdateTag={handleUpdateProjectTag}
            onDuplicate={handleDuplicateProject}
            onDelete={handleDeleteProject}
            onImportFile={handleImportProject}
            onDownloadProject={handleDownloadProject}
            onOpenVersions={handleOpenVersions}
          />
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
