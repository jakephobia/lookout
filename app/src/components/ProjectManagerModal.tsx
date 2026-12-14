/* LOOKOUT — ProjectManagerModal (Step 7, W15).
 *
 * Modal "Apri progetto": elenco progetti con ricerca per nome/tag, filtro
 * per tag, modifica del tag, rinomina, duplica, elimina, import e download.
 * Il dialog è il primitivo accessibile condiviso (focus trap, Esc, focus
 * ripristinato). Solo design token `var(--*)`, etichette in italiano (D17).
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from 'react';
import type { Project } from '../storage/types';
import { Dialog } from './Dialog';
import { Button, Icon, Input, Select, type SelectOption } from './ui';

const FILE_INPUT_ACCEPT = '.json,.maildesigner';
const ALL_TAGS_VALUE = '__tutti__';
const TAG_ICON_SIZE = 12;
const TAG_MAX_LENGTH = 40;

export interface ProjectManagerModalProps {
  open: boolean;
  projects: Project[];
  currentProject: Project | null;
  loading: boolean;
  importError: string | null;
  actionError?: string | null;
  onClose: () => void;
  onOpen: (project: Project) => void;
  onRename: (id: string, name: string) => Promise<void> | void;
  onUpdateTag: (id: string, tag: string) => Promise<void> | void;
  onDuplicate: (id: string) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
  onImportFile: (file: File) => Promise<boolean> | boolean;
  onDownloadProject: (project: Project) => void;
  onOpenVersions?: (project: Project) => void;
}

const SECTION_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
};

const TOOLBAR_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-end',
  gap: 'var(--space-3)',
};

const FIELD_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-1)',
};

const FIELD_GROW_STYLE: CSSProperties = {
  ...FIELD_STYLE,
  flex: '1 1 150px',
  minWidth: 0,
};

const LABEL_STYLE: CSSProperties = {
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
  color: 'var(--color-primary-700)',
};

const LIST_STYLE: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  maxHeight: '260px',
  overflowY: 'auto',
};

const ROW_TITLE_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  color: 'var(--color-primary-900)',
};

const CURRENT_BADGE_STYLE: CSSProperties = {
  padding: '0 var(--space-2)',
  borderRadius: 'var(--radius-pill)',
  backgroundColor: 'var(--color-accent-100)',
  color: 'var(--color-accent-600)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
};

const ROW_META_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'var(--space-2)',
  fontSize: 'var(--text-xs)',
  color: 'var(--color-primary-500)',
};

const TAG_CHIP_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-1)',
  padding: '0 var(--space-2)',
  borderRadius: 'var(--radius-pill)',
  backgroundColor: 'var(--color-primary-100)',
  color: 'var(--color-primary-700)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
};

const EDITOR_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-3)',
  padding: 'var(--space-3)',
  border: 'var(--border-width-1) solid var(--color-primary-200)',
  borderRadius: 'var(--radius-lg)',
  backgroundColor: 'var(--color-primary-50)',
};

const INLINE_ROW_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

const ACTIONS_ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

const FOOTER_STYLE: CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 'var(--space-2)',
};

const MUTED_TEXT_STYLE: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  color: 'var(--color-primary-500)',
};

function buildRowStyle(selected: boolean): CSSProperties {
  return {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: 'var(--space-1)',
    padding: 'var(--space-3)',
    textAlign: 'left',
    font: 'inherit',
    color: 'var(--color-primary-900)',
    backgroundColor: selected
      ? 'var(--color-accent-100)'
      : 'var(--color-neutral-0)',
    border: `var(--border-width-1) solid ${
      selected ? 'var(--color-accent-600)' : 'var(--color-primary-200)'
    }`,
    borderRadius: 'var(--radius-lg)',
    cursor: 'pointer',
  };
}

function initialSelection(
  projects: Project[],
  currentProject: Project | null,
): Project | null {
  if (currentProject && projects.some(p => p.id === currentProject.id)) {
    return currentProject;
  }
  return projects[0] ?? null;
}

function formatProjectDate(updatedAt: string): string {
  const date = new Date(updatedAt);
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

interface ProjectRowProps {
  project: Project;
  selected: boolean;
  current: boolean;
  onSelect: (id: string) => void;
}

function ProjectRow({ project, selected, current, onSelect }: ProjectRowProps) {
  const tag = (project.tag ?? '').trim();
  const elementCount = project.data.elements.length;
  const elementLabel = elementCount === 1 ? 'elemento' : 'elementi';
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(project.id)}
        style={buildRowStyle(selected)}
      >
        <span style={ROW_TITLE_STYLE}>
          <span>{project.name}</span>
          {current ? <span style={CURRENT_BADGE_STYLE}>Aperto</span> : null}
        </span>
        <span style={ROW_META_STYLE}>
          {tag ? (
            <span style={TAG_CHIP_STYLE}>
              <Icon name="tag" size={TAG_ICON_SIZE} />
              {tag}
            </span>
          ) : null}
          <span>Ultima modifica: {formatProjectDate(project.updatedAt)}</span>
          <span>
            {elementCount} {elementLabel}
          </span>
        </span>
      </button>
    </li>
  );
}

interface ProjectListSectionProps {
  projects: Project[];
  visibleProjects: Project[];
  selectedId: string | null;
  currentProject: Project | null;
  loading: boolean;
  onSelect: (id: string) => void;
}

function ProjectListSection({
  projects,
  visibleProjects,
  selectedId,
  currentProject,
  loading,
  onSelect,
}: ProjectListSectionProps) {
  if (loading) {
    return (
      <p role="status" style={MUTED_TEXT_STYLE}>
        Caricamento progetti…
      </p>
    );
  }
  if (visibleProjects.length === 0) {
    return (
      <p style={MUTED_TEXT_STYLE}>
        {projects.length === 0
          ? 'Nessun progetto salvato. Crea un nuovo progetto o importa un file.'
          : 'Nessun progetto trovato con questa ricerca.'}
      </p>
    );
  }
  return (
    <ul style={LIST_STYLE} aria-label="Progetti salvati">
      {visibleProjects.map(project => (
        <ProjectRow
          key={project.id}
          project={project}
          selected={project.id === selectedId}
          current={currentProject?.id === project.id}
          onSelect={onSelect}
        />
      ))}
    </ul>
  );
}

function ErrorAlert({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <p role="alert" className="lookout-file-error" style={{ margin: 0 }}>
      {message}
    </p>
  );
}

interface ModalFooterProps {
  canOpen: boolean;
  working: boolean;
  onClose: () => void;
  onOpen: () => void;
}

function ModalFooter({ canOpen, working, onClose, onOpen }: ModalFooterProps) {
  return (
    <div style={FOOTER_STYLE}>
      <Button variant="ghost" size="sm" onClick={onClose}>
        Chiudi
      </Button>
      <Button
        variant="primary"
        size="sm"
        onClick={onOpen}
        disabled={!canOpen || working}
      >
        Apri selezionato
      </Button>
    </div>
  );
}

interface ProjectEditorProps {
  selectedProject: Project;
  nameDraft: string;
  tagDraft: string;
  selectedTag: string;
  working: boolean;
  onNameChange: (value: string) => void;
  onTagChange: (value: string) => void;
  onRename: () => void;
  onSaveTag: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDownload: () => void;
}

function ProjectEditor({
  selectedProject,
  nameDraft,
  tagDraft,
  selectedTag,
  working,
  onNameChange,
  onTagChange,
  onRename,
  onSaveTag,
  onDuplicate,
  onDelete,
  onDownload,
}: ProjectEditorProps) {
  const renameDisabled =
    working || !nameDraft.trim() || nameDraft.trim() === selectedProject.name;
  const tagDisabled = working || tagDraft.trim() === selectedTag;

  return (
    <div
      role="group"
      aria-label={`Progetto selezionato: ${selectedProject.name}`}
      style={EDITOR_STYLE}
    >
      <div style={FIELD_STYLE}>
        <label htmlFor="project-manager-name" style={LABEL_STYLE}>
          Nome progetto
        </label>
        <div style={INLINE_ROW_STYLE}>
          <Input
            id="project-manager-name"
            inputSize="sm"
            block
            value={nameDraft}
            onChange={event => onNameChange(event.currentTarget.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onRename();
              }
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={onRename}
            disabled={renameDisabled}
          >
            Rinomina
          </Button>
        </div>
      </div>

      <div style={FIELD_STYLE}>
        <label htmlFor="project-manager-tag" style={LABEL_STYLE}>
          Tag
        </label>
        <div style={INLINE_ROW_STYLE}>
          <Input
            id="project-manager-tag"
            inputSize="sm"
            block
            maxLength={TAG_MAX_LENGTH}
            value={tagDraft}
            placeholder="Aggiungi un tag"
            onChange={event => onTagChange(event.currentTarget.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onSaveTag();
              }
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={onSaveTag}
            disabled={tagDisabled}
          >
            Salva tag
          </Button>
        </div>
      </div>

      <div style={ACTIONS_ROW_STYLE}>
        <Button
          variant="secondary"
          size="sm"
          onClick={onDuplicate}
          disabled={working}
        >
          Duplica
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onDownload}
          disabled={working}
          title="Scarica il file del progetto (.maildesigner)"
        >
          Scarica
        </Button>
        <Button
          variant="danger"
          size="sm"
          onClick={onDelete}
          disabled={working}
        >
          Elimina
        </Button>
      </div>
    </div>
  );
}

function projectDisplayName(project: Project | null): string {
  return project?.name ?? '';
}

function projectDisplayTag(project: Project | null): string {
  return (project?.tag ?? '').trim();
}

function resolveErrorMessage(
  localError: string | null,
  actionError: string | null,
  importError: string | null,
): string | null {
  return localError ?? actionError ?? importError;
}

export function ProjectManagerModal({
  open,
  projects,
  currentProject,
  loading,
  importError,
  actionError = null,
  onClose,
  onOpen,
  onRename,
  onUpdateTag,
  onDuplicate,
  onDelete,
  onImportFile,
  onDownloadProject,
  onOpenVersions,
}: ProjectManagerModalProps) {
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState(ALL_TAGS_VALUE);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initialSelection(projects, currentProject)?.id ?? null,
  );
  const [nameDraft, setNameDraft] = useState(() =>
    projectDisplayName(initialSelection(projects, currentProject)),
  );
  const [tagDraft, setTagDraft] = useState(() =>
    projectDisplayTag(initialSelection(projects, currentProject)),
  );
  const [working, setWorking] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const availableTags = useMemo(() => {
    const tags = new Set<string>();
    for (const project of projects) {
      const tag = (project.tag ?? '').trim();
      if (tag) {
        tags.add(tag);
      }
    }
    return Array.from(tags).sort((first, second) =>
      first.localeCompare(second, 'it'),
    );
  }, [projects]);

  const tagOptions = useMemo<SelectOption[]>(
    () => [
      { value: ALL_TAGS_VALUE, label: 'Tutti i tag' },
      ...availableTags.map(tag => ({ value: tag, label: tag })),
    ],
    [availableTags],
  );

  const visibleProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return projects.filter(project => {
      const tag = (project.tag ?? '').trim();
      if (tagFilter !== ALL_TAGS_VALUE && tag !== tagFilter) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      return (
        project.name.toLowerCase().includes(normalizedQuery) ||
        tag.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [projects, query, tagFilter]);

  const selectedProject = useMemo(() => {
    if (!selectedId) {
      return null;
    }
    return projects.find(project => project.id === selectedId) ?? null;
  }, [projects, selectedId]);

  const selectedName = projectDisplayName(selectedProject);
  const selectedTag = projectDisplayTag(selectedProject);

  useEffect(() => {
    const stillVisible =
      selectedId !== null &&
      visibleProjects.some(project => project.id === selectedId);
    if (!stillVisible) {
      const nextId = visibleProjects[0]?.id ?? null;
      if (nextId !== selectedId) {
        setSelectedId(nextId);
      }
    }
  }, [selectedId, visibleProjects]);

  useEffect(() => {
    if (tagFilter !== ALL_TAGS_VALUE && !availableTags.includes(tagFilter)) {
      setTagFilter(ALL_TAGS_VALUE);
    }
  }, [availableTags, tagFilter]);

  useEffect(() => {
    setNameDraft(selectedName);
    setTagDraft(selectedTag);
  }, [selectedName, selectedTag]);

  const runAction = async (
    action: () => Promise<void> | void,
  ): Promise<void> => {
    if (working) {
      return;
    }
    setWorking(true);
    setLocalError(null);
    try {
      await action();
    } catch (error) {
      console.error('Operazione progetto non riuscita', error);
      setLocalError('Operazione non riuscita. Riprova.');
    } finally {
      setWorking(false);
    }
  };

  const handleOpenSelected = (): void => {
    if (!selectedProject) {
      return;
    }
    onOpen(selectedProject);
    onClose();
  };

  const handleRenameSelected = (): void => {
    if (!selectedProject) {
      return;
    }
    const name = nameDraft.trim();
    if (!name || name === selectedProject.name) {
      return;
    }
    runAction(() => onRename(selectedProject.id, name));
  };

  const handleSaveTagSelected = (): void => {
    if (!selectedProject) {
      return;
    }
    const tag = tagDraft.trim();
    if (tag === selectedTag) {
      return;
    }
    runAction(() => onUpdateTag(selectedProject.id, tag));
  };

  const handleDuplicateSelected = (): void => {
    if (!selectedProject) {
      return;
    }
    runAction(() => onDuplicate(selectedProject.id));
  };

  const handleDeleteSelected = (): void => {
    if (!selectedProject) {
      return;
    }
    runAction(() => onDelete(selectedProject.id));
  };

  const handleDownloadSelected = (): void => {
    if (!selectedProject) {
      return;
    }
    try {
      onDownloadProject(selectedProject);
    } catch (error) {
      console.error('Download progetto non riuscito', error);
      setLocalError('Non è stato possibile scaricare il progetto.');
    }
  };

  const handleOpenVersionsSelected = (): void => {
    if (!selectedProject || !onOpenVersions) {
      return;
    }
    onOpenVersions(selectedProject);
  };

  const handleImportClick = (): void => {
    fileInputRef.current?.click();
  };

  const runImport = async (file: File): Promise<void> => {
    if (working) {
      return;
    }
    setWorking(true);
    setLocalError(null);
    try {
      const imported = await onImportFile(file);
      if (imported) {
        onClose();
      }
    } catch (error) {
      console.error('Importazione progetto non riuscita', error);
      setLocalError('Importazione non riuscita. Controlla il file.');
    } finally {
      setWorking(false);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.currentTarget.files?.[0];
    // Resetta l'input così lo stesso file può essere importato di nuovo.
    event.currentTarget.value = '';
    if (!file) {
      return;
    }
    runImport(file);
  };

  const errorMessage = resolveErrorMessage(
    localError,
    actionError,
    importError,
  );

  return (
    <Dialog open={open} onClose={onClose} title="Apri progetto">
      <section aria-label="Gestione progetti" style={SECTION_STYLE}>
        <div style={TOOLBAR_STYLE}>
          <div style={FIELD_GROW_STYLE}>
            <label htmlFor="project-manager-search" style={LABEL_STYLE}>
              Cerca
            </label>
            <Input
              id="project-manager-search"
              inputSize="sm"
              block
              value={query}
              placeholder="Nome o tag"
              autoComplete="off"
              onChange={event => setQuery(event.currentTarget.value)}
            />
          </div>
          <div style={FIELD_GROW_STYLE}>
            <label htmlFor="project-manager-tag-filter" style={LABEL_STYLE}>
              Filtra per tag
            </label>
            <Select
              id="project-manager-tag-filter"
              selectSize="sm"
              block
              options={tagOptions}
              value={tagFilter}
              onChange={event => setTagFilter(event.currentTarget.value)}
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleImportClick}
            disabled={working || loading}
          >
            <Icon name="plus" size={14} />
            Importa progetto…
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleOpenVersionsSelected}
            disabled={!selectedProject || working || !onOpenVersions}
            title={
              selectedProject
                ? 'Apri le versioni salvate del progetto selezionato'
                : 'Nessun progetto salvato selezionato'
            }
          >
            <Icon name="refresh" size={14} />
            Versioni progetto
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept={FILE_INPUT_ACCEPT}
            hidden
            tabIndex={-1}
            onChange={handleFileChange}
          />
        </div>

        <ErrorAlert message={errorMessage} />

        <ProjectListSection
          projects={projects}
          visibleProjects={visibleProjects}
          selectedId={selectedId}
          currentProject={currentProject}
          loading={loading}
          onSelect={setSelectedId}
        />

        {selectedProject ? (
          <ProjectEditor
            selectedProject={selectedProject}
            nameDraft={nameDraft}
            tagDraft={tagDraft}
            selectedTag={selectedTag}
            working={working}
            onNameChange={setNameDraft}
            onTagChange={setTagDraft}
            onRename={handleRenameSelected}
            onSaveTag={handleSaveTagSelected}
            onDuplicate={handleDuplicateSelected}
            onDelete={handleDeleteSelected}
            onDownload={handleDownloadSelected}
          />
        ) : null}

        <ModalFooter
          canOpen={selectedProject !== null}
          working={working}
          onClose={onClose}
          onOpen={handleOpenSelected}
        />
      </section>
    </Dialog>
  );
}
