/* LOOKOUT — Topbar (Fase 3, W7; Step 5, W9).
 *
 * Header fisso da 52px: brand + titolo progetto, gruppi File / Modifica /
 * Vista / Esporta con tendine, azioni rapide sempre visibili e azioni
 * principali allineate a destra (D20). Componente presentazionale: la
 * logica resta in App tramite callback tipizzate.
 *
 * D23: solo tema chiaro, nessun toggle tema. D17: etichette e tooltip in
 * italiano semplice, senza nomi tecnici CSS.
 */

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import type { Project } from '../storage/types';
import {
  Button,
  Icon,
  IconButton,
  Input,
  Select,
  type IconName,
  type SelectOption,
} from './ui';

const MENU_CHEVRON_SIZE = 12;
const MENU_ICON_SIZE = 16;
const FILE_INPUT_ACCEPT = '.json,.maildesigner';

type TopbarMenuKey = 'file' | 'edit' | 'view' | 'export';

/**
 * Formatta l'orario locale dell'ultimo salvataggio come HH:MM.
 * Restituisce null se la data non è valida.
 */
export function formatSavedTime(savedAt: string | null): string | null {
  if (!savedAt) {
    return null;
  }
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export interface TopbarProps {
  currentProject: Project | null;
  projects: Project[];
  loading: boolean;
  dirty: boolean;
  importError: string | null;
  canUndo: boolean;
  canRedo: boolean;
  gridVisible: boolean;
  snapEnabled: boolean;
  zoom: number;
  onNew: () => void;
  onOpen: (project: Project) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onSave: () => void;
  onImportFile: (file: File) => void;
  onUndo: () => void;
  onRedo: () => void;
  onPreview: () => void;
  onOpenPageSettings: () => void;
  onExport: () => void;
  onToggleGrid: () => void;
  onToggleSnap: () => void;
  onResetZoom: () => void;
  onDownloadProject?: () => void;
  savedAt?: string | null;
  onOpenVersions?: () => void;
}

interface TopbarMenuProps {
  menuKey: TopbarMenuKey;
  label: string;
  open: boolean;
  onToggle: (key: TopbarMenuKey) => void;
  triggerRef: (node: HTMLButtonElement | null) => void;
  children: ReactNode;
}

function TopbarMenu({
  menuKey,
  label,
  open,
  onToggle,
  triggerRef,
  children,
}: TopbarMenuProps) {
  const panelId = `lookout-topbar-menu-${menuKey}`;
  return (
    <div className="lookout-topbar-menu">
      <Button
        ref={triggerRef}
        variant="ghost"
        size="sm"
        className="lookout-topbar-menu-trigger"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onToggle(menuKey)}
      >
        {label}
        <Icon name="chevron-down" size={MENU_CHEVRON_SIZE} />
      </Button>
      <div id={panelId} className="lookout-topbar-menu-panel" hidden={!open}>
        {children}
      </div>
    </div>
  );
}

interface TopbarMenuItemProps {
  icon?: IconName;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function TopbarMenuItem({
  icon,
  disabled = false,
  pressed,
  onClick,
  children,
}: TopbarMenuItemProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="lookout-topbar-menu-item"
      disabled={disabled}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {icon ? <Icon name={icon} size={MENU_ICON_SIZE} /> : null}
      <span>{children}</span>
    </Button>
  );
}

interface ProjectFilePanelProps {
  projects: Project[];
  currentProject: Project | null;
  loading: boolean;
  importError: string | null;
  onOpen: (project: Project) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onImportFile: (file: File) => void;
  onDownloadProject?: () => void;
  onOpenVersions?: () => void;
}

function ProjectFilePanel({
  projects,
  currentProject,
  loading,
  importError,
  onOpen,
  onRename,
  onDelete,
  onImportFile,
  onDownloadProject,
  onOpenVersions,
}: ProjectFilePanelProps) {
  const [renameName, setRenameName] = useState(currentProject?.name ?? '');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRenameName(currentProject?.name ?? '');
  }, [currentProject]);

  const projectOptions: SelectOption[] = [
    { value: '', label: '— Nessun progetto —' },
    ...projects.map(project => ({ value: project.id, label: project.name })),
  ];

  const handleOpenChange = (event: ChangeEvent<HTMLSelectElement>): void => {
    const id = event.currentTarget.value;
    if (!id) {
      return;
    }
    const project = projects.find(candidate => candidate.id === id);
    if (project) {
      onOpen(project);
    }
  };

  const handleImportClick = (): void => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.currentTarget.files?.[0];
    if (file) {
      onImportFile(file);
    }
    // Resetta l'input così lo stesso file può essere importato di nuovo.
    event.currentTarget.value = '';
  };

  const handleRename = (): void => {
    const name = renameName.trim();
    if (!name || !currentProject) {
      return;
    }
    onRename(currentProject.id, name);
  };

  return (
    <div
      className="lookout-file-panel"
      role="group"
      aria-label="Ciclo progetto"
    >
      <div className="lookout-file-field">
        <label htmlFor="project-select">Progetto</label>
        <Select
          id="project-select"
          aria-label="Progetto"
          options={projectOptions}
          value={currentProject?.id ?? ''}
          onChange={handleOpenChange}
          disabled={loading}
          selectSize="sm"
          block
        />
      </div>

      <div className="lookout-file-actions">
        <Button variant="secondary" size="sm" onClick={handleImportClick}>
          Importa progetto…
        </Button>
        {currentProject && onDownloadProject ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={onDownloadProject}
            title="Scarica il file del progetto (.maildesigner)"
          >
            Scarica progetto
          </Button>
        ) : null}
        {currentProject && onOpenVersions ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenVersions}
            title="Apri le ultime versioni salvate del progetto"
          >
            Versioni progetto
          </Button>
        ) : null}
        <input
          ref={fileInputRef}
          type="file"
          accept={FILE_INPUT_ACCEPT}
          hidden
          onChange={handleFileChange}
        />
      </div>

      {currentProject ? (
        <>
          <div className="lookout-file-field">
            <label htmlFor="project-rename">Nome progetto</label>
            <Input
              id="project-rename"
              inputSize="sm"
              value={renameName}
              onChange={event => setRenameName(event.currentTarget.value)}
              onInput={event => setRenameName(event.currentTarget.value)}
            />
          </div>
          <div className="lookout-file-actions">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRename}
              disabled={!renameName.trim()}
            >
              Rinomina
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="lookout-file-delete"
              onClick={() => onDelete(currentProject.id)}
            >
              Elimina
            </Button>
          </div>
        </>
      ) : null}

      {importError ? (
        <p className="lookout-file-error" role="alert">
          {importError}
        </p>
      ) : null}
    </div>
  );
}

export function Topbar({
  currentProject,
  projects,
  loading,
  dirty,
  importError,
  canUndo,
  canRedo,
  gridVisible,
  snapEnabled,
  zoom,
  onNew,
  onOpen,
  onRename,
  onDelete,
  onSave,
  onImportFile,
  onUndo,
  onRedo,
  onPreview,
  onOpenPageSettings,
  onExport,
  onToggleGrid,
  onToggleSnap,
  onResetZoom,
  onDownloadProject,
  savedAt = null,
  onOpenVersions,
}: TopbarProps) {
  const [openMenu, setOpenMenu] = useState<TopbarMenuKey | null>(null);
  const menuBarRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<Record<TopbarMenuKey, HTMLButtonElement | null>>({
    file: null,
    edit: null,
    view: null,
    export: null,
  });

  useEffect(() => {
    if (openMenu === null) {
      return;
    }
    const activeMenu = openMenu;
    const handlePointerDown = (event: PointerEvent): void => {
      if (menuBarRef.current?.contains(event.target as Node)) {
        return;
      }
      setOpenMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return;
      }
      setOpenMenu(null);
      triggerRefs.current[activeMenu]?.focus();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  const toggleMenu = (key: TopbarMenuKey): void => {
    setOpenMenu(current => (current === key ? null : key));
  };

  const handleMenuAction = (action: () => void) => (): void => {
    setOpenMenu(null);
    action();
  };

  const gridLabel = gridVisible ? 'Nascondi griglia' : 'Mostra griglia';
  const snapLabel = snapEnabled ? 'Disattiva aggancio' : 'Attiva aggancio';
  const zoomPercent = Math.round(zoom * 100);
  const savedTime = formatSavedTime(savedAt);
  const savedLabel = savedTime
    ? `Salvato alle ${savedTime}`
    : 'Non ancora salvato';

  return (
    <header className="lookout-topbar">
      {/* Gruppo brand: logo + titolo progetto (input ghost bordo solo hover/focus) */}
      <div className="lookout-topbar-group lookout-topbar-brand">
        <h1 className="lookout-topbar-logo-text">
          <img
            src="/lookout_LOGO.png"
            alt="LOOKOUT"
            className="lookout-topbar-logo"
          />
        </h1>
        <Input
          type="text"
          variant="ghost"
          inputSize="sm"
          className="lookout-topbar-title"
          placeholder="Progetto"
          aria-label="Titolo progetto"
          defaultValue={currentProject?.name ?? ''}
        />
      </div>
      <div className="lookout-topbar-separator" aria-hidden="true" />

      {/* Gruppi principali: File / Modifica / Vista / Esporta */}
      <div
        ref={menuBarRef}
        className="lookout-topbar-group lookout-topbar-groups"
      >
        <TopbarMenu
          menuKey="file"
          label="File"
          open={openMenu === 'file'}
          onToggle={toggleMenu}
          triggerRef={node => {
            triggerRefs.current.file = node;
          }}
        >
          <ProjectFilePanel
            projects={projects}
            currentProject={currentProject}
            loading={loading}
            importError={importError}
            onOpen={onOpen}
            onRename={onRename}
            onDelete={onDelete}
            onImportFile={onImportFile}
            onDownloadProject={onDownloadProject}
            onOpenVersions={onOpenVersions}
          />
        </TopbarMenu>
        <TopbarMenu
          menuKey="edit"
          label="Modifica"
          open={openMenu === 'edit'}
          onToggle={toggleMenu}
          triggerRef={node => {
            triggerRefs.current.edit = node;
          }}
        >
          <TopbarMenuItem
            icon="undo"
            disabled={!canUndo}
            onClick={handleMenuAction(onUndo)}
          >
            Annulla ultima modifica
          </TopbarMenuItem>
          <TopbarMenuItem
            icon="redo"
            disabled={!canRedo}
            onClick={handleMenuAction(onRedo)}
          >
            Ripristina modifica annullata
          </TopbarMenuItem>
        </TopbarMenu>
        <TopbarMenu
          menuKey="view"
          label="Vista"
          open={openMenu === 'view'}
          onToggle={toggleMenu}
          triggerRef={node => {
            triggerRefs.current.view = node;
          }}
        >
          <TopbarMenuItem
            icon="grid"
            pressed={gridVisible}
            onClick={handleMenuAction(onToggleGrid)}
          >
            {gridLabel}
          </TopbarMenuItem>
          <TopbarMenuItem
            icon="magnet"
            pressed={snapEnabled}
            onClick={handleMenuAction(onToggleSnap)}
          >
            {snapLabel}
          </TopbarMenuItem>
          <TopbarMenuItem
            icon="refresh"
            onClick={handleMenuAction(onResetZoom)}
          >
            Riporta zoom al 100% (ora {zoomPercent}%)
          </TopbarMenuItem>
        </TopbarMenu>
        <TopbarMenu
          menuKey="export"
          label="Esporta"
          open={openMenu === 'export'}
          onToggle={toggleMenu}
          triggerRef={node => {
            triggerRefs.current.export = node;
          }}
        >
          <TopbarMenuItem icon="eye" onClick={handleMenuAction(onPreview)}>
            Apri anteprima
          </TopbarMenuItem>
          <TopbarMenuItem icon="download" onClick={handleMenuAction(onExport)}>
            Esporta come HTML
          </TopbarMenuItem>
        </TopbarMenu>
      </div>

      {/* Azioni rapide sempre visibili */}
      <div className="lookout-topbar-group lookout-topbar-quick">
        <Button
          variant="secondary"
          size="sm"
          className="lookout-topbar-new"
          onClick={onNew}
          title="Crea un nuovo progetto"
        >
          Nuovo
        </Button>
        <Button
          variant="primary"
          size="sm"
          className="lookout-topbar-save"
          onClick={onSave}
          disabled={!dirty}
          title={dirty ? 'Salva le modifiche' : 'Nessuna modifica da salvare'}
        >
          Salva
        </Button>
        <span
          className="lookout-topbar-saved"
          data-testid="autosave-status"
          role="status"
          aria-live="polite"
          title={
            savedTime
              ? 'Ultimo salvataggio completato'
              : 'Il progetto non è ancora stato salvato'
          }
          style={{
            fontSize: 'var(--text-xs)',
            color: 'var(--color-primary-500)',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
          }}
        >
          {savedLabel}
        </span>
      </div>

      {/* Gruppo storico: Undo / Redo */}
      <div className="lookout-topbar-group lookout-topbar-history">
        <IconButton
          label="Annulla"
          icon="undo"
          onClick={onUndo}
          disabled={!canUndo}
        />
        <IconButton
          label="Ripristina"
          icon="redo"
          onClick={onRedo}
          disabled={!canRedo}
        />
      </div>

      {/* D20 — Azioni principali allineate a destra */}
      <div className="lookout-topbar-group lookout-topbar-actions">
        <Button
          variant="ghost"
          size="sm"
          className="lookout-topbar-preview"
          onClick={onPreview}
          aria-label="Anteprima"
          title="Apri anteprima email"
        >
          Anteprima
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="lookout-topbar-pagesettings"
          onClick={onOpenPageSettings}
          aria-label="Impostazioni pagina"
          title="Impostazioni pagina"
        >
          Impostazioni pagina
        </Button>
        <Button
          variant="primary"
          size="sm"
          className="lookout-topbar-export"
          onClick={onExport}
          aria-label="Esporta HTML"
          title="Esporta HTML"
        >
          Esporta HTML
        </Button>
      </div>
    </header>
  );
}
