/* LOOKOUT — ProjectBar (Step 1, chunk 2).
 *
 * Controlli minimi del ciclo progetto: selettore, nuovo, salva, rinomina,
 * elimina e import JSON. Espone solo pulsanti e input accessibili; la
 * logica di persistenza resta in App (store + repository).
 * Nessun colore, font o spaziatura hardcoded: si usano i design token
 * `var(--*)` di main.css.
 */

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { Project } from '../storage/types';

interface ProjectBarProps {
  projects: Project[];
  currentProject: Project | null;
  loading: boolean;
  dirty: boolean;
  importError: string | null;
  onNew: () => void;
  onOpen: (project: Project) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onSave: () => void;
  onImportFile: (file: File) => void;
  onDownloadProject?: () => void;
}

export function ProjectBar({
  projects,
  currentProject,
  loading,
  dirty,
  importError,
  onNew,
  onOpen,
  onRename,
  onDelete,
  onSave,
  onImportFile,
  onDownloadProject,
}: ProjectBarProps) {
  const [renameName, setRenameName] = useState(currentProject?.name ?? '');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRenameName(currentProject?.name ?? '');
  }, [currentProject]);

  const handleOpenChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const id = event.currentTarget.value;
    if (!id) {
      return;
    }
    const project = projects.find(p => p.id === id);
    if (project) {
      onOpen(project);
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (file) {
      onImportFile(file);
    }
    // Resetta l'input così lo stesso file può essere rieseguito.
    event.currentTarget.value = '';
  };

  const handleRename = () => {
    const name = renameName.trim();
    if (!name || !currentProject) {
      return;
    }
    onRename(currentProject.id, name);
  };

  return (
    <div
      role="group"
      aria-label="Ciclo progetto"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-1)',
        flexWrap: 'nowrap',
        fontFamily: 'var(--font-ui)',
      }}
    >
      <label
        htmlFor="project-select"
        style={{
          fontSize: 'var(--text-xs)',
          fontWeight: 600,
          color: 'var(--color-primary-700)',
          margin: 0,
        }}
      >
        Progetto
      </label>
      <select
        id="project-select"
        aria-label="Progetto"
        value={currentProject?.id ?? ''}
        onChange={handleOpenChange}
        disabled={loading}
        className="lookout-control"
        style={{
          fontSize: 'var(--text-sm)',
          minWidth: 0,
          padding: 'var(--space-1) var(--space-3)',
          border: '1px solid var(--color-primary-400)',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'var(--color-neutral-0)',
          color: 'var(--color-primary-900)',
          cursor: loading ? 'not-allowed' : 'pointer',
        }}
      >
        <option value="">— Nessun progetto —</option>
        {projects.map(project => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={onNew}
        className="lookout-control"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 'var(--space-1)',
          padding: 'var(--space-1) var(--space-2)',
          fontSize: 'var(--text-sm)',
          fontWeight: 600,
          color: 'var(--color-primary-900)',
          backgroundColor: 'var(--color-primary-100)',
          border: '1px solid var(--color-primary-200)',
          borderRadius: 'var(--radius-md)',
          cursor: 'pointer',
        }}
      >
        Nuovo
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={!dirty}
        className="lookout-control"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 'var(--space-1)',
          padding: 'var(--space-1) var(--space-2)',
          fontSize: 'var(--text-sm)',
          fontWeight: 600,
          color: 'var(--color-neutral-0)',
          backgroundColor: 'var(--color-accent-500)',
          border: 'none',
          borderRadius: 'var(--radius-md)',
          cursor: 'pointer',
          opacity: !dirty ? 0.55 : 1,
        }}
      >
        Salva
      </button>
      <button
        type="button"
        onClick={handleImportClick}
        className="lookout-control"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 'var(--space-1)',
          padding: 'var(--space-1) var(--space-2)',
          fontSize: 'var(--text-sm)',
          fontWeight: 600,
          color: 'var(--color-primary-900)',
          backgroundColor: 'var(--color-primary-100)',
          border: '1px solid var(--color-primary-200)',
          borderRadius: 'var(--radius-md)',
          cursor: 'pointer',
        }}
      >
        Importa JSON…
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.maildesigner"
        hidden
        onChange={handleFileChange}
      />
      {currentProject && onDownloadProject ? (
        <button
          type="button"
          onClick={onDownloadProject}
          className="lookout-control"
          aria-label="Scarica progetto (.maildesigner)"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 'var(--space-1)',
            padding: 'var(--space-1) var(--space-2)',
            fontSize: 'var(--text-sm)',
            fontWeight: 600,
            color: 'var(--color-primary-900)',
            backgroundColor: 'var(--color-primary-100)',
            border: '1px solid var(--color-primary-200)',
            borderRadius: 'var(--radius-md)',
            cursor: 'pointer',
          }}
        >
          .maildesigner
        </button>
      ) : null}
      {currentProject && (
        <div
          className="lookout-project-manage"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
          }}
        >
          <label
            htmlFor="project-rename"
            style={{
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
              color: 'var(--color-primary-700)',
              margin: 0,
            }}
          >
            Rinomina
          </label>
          <input
            id="project-rename"
            value={renameName}
            onChange={event => setRenameName(event.currentTarget.value)}
            onInput={event => setRenameName(event.currentTarget.value)}
            className="lookout-control"
            style={{
              fontSize: 'var(--text-sm)',
              padding: 'var(--space-1) var(--space-3)',
              border: '1px solid var(--color-primary-400)',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--color-neutral-0)',
              color: 'var(--color-primary-900)',
            }}
          />
          <button
            type="button"
            onClick={handleRename}
            disabled={!renameName.trim()}
            className="lookout-control"
            style={{
              padding: 'var(--space-1) var(--space-2)',
              fontSize: 'var(--text-sm)',
              fontWeight: 600,
              color: 'var(--color-primary-900)',
              backgroundColor: 'var(--color-primary-100)',
              border: '1px solid var(--color-primary-200)',
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
            }}
          >
            Rinomina
          </button>
          <button
            type="button"
            onClick={() => onDelete(currentProject.id)}
            className="lookout-control"
            style={{
              padding: 'var(--space-1) var(--space-2)',
              fontSize: 'var(--text-sm)',
              fontWeight: 600,
              color: 'var(--state-error)',
              backgroundColor: 'var(--color-primary-50)',
              border: '1px solid var(--color-primary-200)',
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
            }}
          >
            Elimina
          </button>
        </div>
      )}
      {importError && (
        <p
          role="alert"
          style={{
            fontSize: 'var(--text-sm)',
            color: 'var(--state-error)',
            margin: 0,
          }}
        >
          {importError}
        </p>
      )}
    </div>
  );
}
