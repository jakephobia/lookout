/* LOOKOUT — Topbar (Fase 3).
 *
 * Header fisso da 52px estratto da App: brand + titolo progetto, ciclo
 * progetto, undo/redo, badge Outlook, anteprima/codice, impostazioni pagina
 * ed esportazione HTML. Componente puramente presentazionale: tutta la
 * logica resta in App tramite callback tipizzate.
 */

import type { Project } from '../storage/types';
import { OutlookBadge } from './OutlookBadge';
import { ProjectBar } from './ProjectBar';

export interface TopbarProps {
  currentProject: Project | null;
  projects: Project[];
  loading: boolean;
  dirty: boolean;
  importError: string | null;
  canUndo: boolean;
  canRedo: boolean;
  preview: boolean;
  onNew: () => void;
  onOpen: (project: Project) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onSave: () => void;
  onImportFile: (file: File) => void;
  onUndo: () => void;
  onRedo: () => void;
  onTogglePreview: () => void;
  onOpenPageSettings: () => void;
  onExport: () => void;
  onDownloadProject?: () => void;
}

export function Topbar({
  currentProject,
  projects,
  loading,
  dirty,
  importError,
  canUndo,
  canRedo,
  preview,
  onNew,
  onOpen,
  onRename,
  onDelete,
  onSave,
  onImportFile,
  onUndo,
  onRedo,
  onTogglePreview,
  onOpenPageSettings,
  onExport,
  onDownloadProject,
}: TopbarProps) {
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
        <input
          type="text"
          className="lookout-topbar-title"
          placeholder="Progetto"
          aria-label="Titolo progetto"
          defaultValue={currentProject?.name ?? ''}
        />
      </div>
      <div className="lookout-topbar-separator" aria-hidden="true" />

      {/* Gruppo progetto */}
      <div className="lookout-topbar-group lookout-topbar-project">
        <ProjectBar
          projects={projects}
          currentProject={currentProject}
          loading={loading}
          dirty={dirty}
          importError={importError}
          onNew={onNew}
          onOpen={onOpen}
          onRename={onRename}
          onDelete={onDelete}
          onSave={onSave}
          onImportFile={onImportFile}
          onDownloadProject={onDownloadProject}
        />
      </div>
      <div className="lookout-topbar-separator" aria-hidden="true" />

      {/* Gruppo storico: Undo / Redo */}
      <div className="lookout-topbar-group lookout-topbar-history">
        <button
          type="button"
          className="lookout-topbar-button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Annulla"
        >
          ↩
        </button>
        <button
          type="button"
          className="lookout-topbar-button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Ripristina"
        >
          ↪
        </button>
      </div>
      <div className="lookout-topbar-separator" aria-hidden="true" />

      {/* Gruppo compatibilità Outlook */}
      <div className="lookout-topbar-group lookout-topbar-outlook">
        <OutlookBadge status={dirty ? 'dirty' : 'default'} />
      </div>
      <div className="lookout-topbar-separator" aria-hidden="true" />

      {/* Gruppo Anteprima / Codice */}
      <div className="lookout-topbar-group lookout-topbar-preview">
        <button
          type="button"
          className="lookout-topbar-button"
          role="switch"
          aria-checked={preview}
          onClick={onTogglePreview}
        >
          {preview ? 'Codice' : 'Anteprima'}
        </button>
      </div>
      <div className="lookout-topbar-separator" aria-hidden="true" />

      {/* Gruppo Impostazioni pagina */}
      <div className="lookout-topbar-group lookout-topbar-pagesettings">
        <button
          type="button"
          className="lookout-topbar-button"
          onClick={onOpenPageSettings}
          aria-label="Impostazioni pagina"
        >
          Impostazioni pagina
        </button>
      </div>
      <div className="lookout-topbar-separator" aria-hidden="true" />

      {/* Gruppo Esporta HTML (CTA primario) */}
      <div className="lookout-topbar-group lookout-topbar-export">
        <button
          type="button"
          className="lookout-topbar-button lookout-topbar-button-primary"
          onClick={onExport}
          aria-label="Esporta HTML"
        >
          Esporta HTML
        </button>
      </div>
    </header>
  );
}
