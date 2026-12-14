/* LOOKOUT — Topbar (Fase 3, W7).
 *
 * Header fisso da 52px estratto da App: brand + titolo progetto, ciclo
 * progetto, undo/redo, anteprima, impostazioni pagina ed esportazione HTML.
 * Componente puramente presentazionale: tutta la logica resta in App
 * tramite callback tipizzate.
 *
 * W7: controlli migrati al mini design system interno (Button, IconButton,
 * Input) e icone SVG condivise; testi, aria-label e callback invariati.
 */

import type { Project } from '../storage/types';
import { ProjectBar } from './ProjectBar';
import { Button, IconButton, Input } from './ui';

export interface TopbarProps {
  currentProject: Project | null;
  projects: Project[];
  loading: boolean;
  dirty: boolean;
  importError: string | null;
  canUndo: boolean;
  canRedo: boolean;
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
      <div className="lookout-topbar-separator" aria-hidden="true" />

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
