/* LOOKOUT — Topbar (Fase 3, W7; Step 5, W9; deduplica UI post-Step 9).
 *
 * Header fisso da 52px: brand + titolo progetto non editabile, icone
 * cronologia (annulla/ripeti), gestione progetti, Nuovo, Salva e indicatore
 * ultimo salvataggio a sinistra; Impostazioni mail e un unico pulsante
 * primario "Anteprima ed esporta" a destra (D20). Componente presentazionale:
 * la logica resta in App tramite callback tipizzate.
 *
 * D23: solo tema chiaro, nessun toggle tema. D17: etichette e tooltip in
 * italiano semplice, senza nomi tecnici CSS.
 */

import type { Project } from '../storage/types';
import { Button, Icon, IconButton } from './ui';

const OPEN_PROJECT_ICON_SIZE = 16;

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
  loading: boolean;
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onNew: () => void;
  onOpenProjectManager: () => void;
  onSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onPreview: () => void;
  onOpenPageSettings: () => void;
  savedAt?: string | null;
}

export function Topbar({
  currentProject,
  loading,
  dirty,
  canUndo,
  canRedo,
  onNew,
  onOpenProjectManager,
  onSave,
  onUndo,
  onRedo,
  onPreview,
  onOpenPageSettings,
  savedAt = null,
}: TopbarProps) {
  const savedTime = formatSavedTime(savedAt);
  const savedLabel = savedTime
    ? `Salvato alle ${savedTime}`
    : 'Non ancora salvato';
  const projectTitle = currentProject?.name.trim() || 'Progetto senza titolo';

  return (
    <header className="lookout-topbar">
      {/* Gruppo brand: logo + titolo progetto non editabile */}
      <div className="lookout-topbar-group lookout-topbar-brand">
        <h1 className="lookout-topbar-logo-text">
          <img
            src="./lookout_LOGO.png"
            alt="LOOKOUT"
            className="lookout-topbar-logo"
          />
        </h1>
        <p className="lookout-topbar-title" title={projectTitle}>
          {projectTitle}
        </p>
      </div>
      <div className="lookout-topbar-separator" aria-hidden="true" />

      {/* Cronologia: solo icone */}
      <div className="lookout-topbar-group lookout-topbar-history">
        <IconButton
          label="Annulla"
          icon="undo"
          onClick={onUndo}
          disabled={!canUndo}
        />
        <IconButton
          label="Ripeti"
          icon="redo"
          onClick={onRedo}
          disabled={!canRedo}
        />
      </div>

      {/* Azioni rapide sempre visibili */}
      <div className="lookout-topbar-group lookout-topbar-quick">
        <Button
          variant="secondary"
          size="sm"
          className="lookout-topbar-open-project"
          onClick={onOpenProjectManager}
          disabled={loading}
          aria-haspopup="dialog"
          title="Apri e gestisci i progetti salvati"
        >
          <Icon name="search" size={OPEN_PROJECT_ICON_SIZE} />
          Gestisci progetti
        </Button>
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

      {/* D20 — Azioni principali allineate a destra */}
      <div className="lookout-topbar-group lookout-topbar-actions">
        <Button
          variant="ghost"
          size="sm"
          className="lookout-topbar-pagesettings"
          onClick={onOpenPageSettings}
          aria-label="Impostazioni mail"
          title="Impostazioni mail"
        >
          Impostazioni mail
        </Button>
        <Button
          variant="primary"
          size="sm"
          className="lookout-topbar-export"
          onClick={onPreview}
          aria-label="Anteprima ed esporta"
          title="Apri anteprima ed esporta HTML"
        >
          Anteprima ed esporta
        </Button>
      </div>
    </header>
  );
}
