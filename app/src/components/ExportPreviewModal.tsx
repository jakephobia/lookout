/* LOOKOUT — ExportPreviewModal (Fase 3, W6).
 *
 * Modale di anteprima dell'HTML Outlook generato.
 * - Sfondo neutro, foglio email centrato (Desktop 600 / Mobile 375)
 *   con ombra; nessuna chrome dell'editor nel foglio.
 * - Header e footer sticky, corpo con scroll interno, max 88dvh.
 * - Tab Visuale/Codice e switch larghezza Desktop/Mobile.
 * - Copia codice con feedback temporaneo ("Copiato!").
 * - Diagnostica safeOutlookValidator in area scrollabile, con frasi
 *   semplici per l'utente (getFriendlyIssue).
 * - Con safeOutlook attivo ed errori bloccanti: copia/salvataggio
 *   disabilitati e callout con frasi semplici (isExportBlocked).
 * - Focus trap coerente con Dialog: Tab ciclico, Esc chiude, focus
 *   ripristinato sull'elemento attivo alla chiusura.
 *
 * Solo token di design `var(--*)`; nessun colore hardcoded.
 * L'HTML proviene dal compiler e viene mostrato in iframe sandboxed
 * (script bloccati, immagini caricate) oppure come testo
 * (mai iniettato con innerHTML).
 */

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type { GlobalStatus, ValidationIssue } from '../compiler/types';
import {
  getFriendlyIssue,
  isExportBlocked,
} from '../compiler/safeOutlookValidator';

const COPY_FEEDBACK_MS = 2000;
const MODAL_MAX_HEIGHT = '88dvh' as const;
const MODAL_WIDTH = 'min(920px, 100%)' as const;
const DESKTOP_PREVIEW_WIDTH = 'var(--canvas-600)' as const;
const MOBILE_PREVIEW_WIDTH = '375px' as const;
const PREVIEW_FRAME_HEIGHT = 'clamp(320px, 52dvh, 560px)' as const;
const DIAGNOSTICS_MAX_HEIGHT = '26dvh' as const;

type PreviewTab = 'visual' | 'code';
type PreviewDevice = 'desktop' | 'mobile';
type CopyState = 'idle' | 'copied' | 'failed';
type PendingUnsafeAction = 'download' | 'copy';

const STATUS_META: Record<
  GlobalStatus,
  { label: string; icon: string; background: string; color: string }
> = {
  SAFE: {
    label: 'SAFE',
    icon: '✔',
    background: 'var(--safe-green-bg)',
    color: 'var(--safe-green-text)',
  },
  PARTIAL: {
    label: 'PARTIAL',
    icon: '⚠',
    background: 'var(--safe-yellow-bg)',
    color: 'var(--safe-yellow-text)',
  },
  UNSAFE: {
    label: 'UNSAFE',
    icon: '✖',
    background: 'var(--safe-red-bg)',
    color: 'var(--safe-red-text)',
  },
};

const overlayStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 'var(--z-41)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 'var(--space-4)',
  pointerEvents: 'none',
};

const backdropStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 'var(--z-40)',
  backgroundColor: 'var(--color-backdrop)',
  border: 'none',
  padding: 0,
};

const dialogStyle: CSSProperties = {
  pointerEvents: 'auto',
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  width: MODAL_WIDTH,
  maxHeight: MODAL_MAX_HEIGHT,
  overflow: 'hidden',
  backgroundColor: 'var(--color-neutral-0)',
  color: 'var(--color-primary-900)',
  border: '1px solid var(--color-primary-200)',
  borderRadius: 'var(--radius-xl)',
  boxShadow: 'var(--shadow-lg)',
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-base)',
};

const headerStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  flexShrink: 0,
  position: 'sticky',
  top: 0,
  zIndex: 'var(--z-10)',
  padding: 'var(--space-3) var(--space-4)',
  borderBottom: '1px solid var(--color-primary-200)',
  backgroundColor: 'var(--color-primary-50)',
};

const toolbarStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
  flexShrink: 0,
  padding: 'var(--space-2) var(--space-4)',
  borderBottom: '1px solid var(--color-primary-200)',
  backgroundColor: 'var(--color-neutral-0)',
};

const bodyStyle: CSSProperties = {
  flex: '1 1 auto',
  minHeight: 0,
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
  padding: 'var(--space-4)',
  backgroundColor: 'var(--color-neutral-50)',
};

const footerStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
  flexShrink: 0,
  position: 'sticky',
  bottom: 0,
  zIndex: 'var(--z-10)',
  padding: 'var(--space-3) var(--space-4)',
  borderTop: '1px solid var(--color-primary-200)',
  backgroundColor: 'var(--color-neutral-0)',
};

const controlStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-2) var(--space-4)',
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  borderRadius: 'var(--radius-md)',
  cursor: 'pointer',
  transition:
    'background-color 120ms ease, border-color 120ms ease, color 120ms ease',
};

function previewButtonStyle(active: boolean, disabled = false): CSSProperties {
  return {
    ...controlStyle,
    color: disabled
      ? 'var(--state-disabled)'
      : active
        ? 'var(--color-accent-600)'
        : 'var(--color-primary-700)',
    backgroundColor: active
      ? 'var(--color-accent-100)'
      : 'var(--color-neutral-0)',
    border: `1px solid ${
      active ? 'var(--color-accent-500)' : 'var(--color-primary-200)'
    }`,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.6 : 1,
  };
}

function tabStyle(active: boolean): CSSProperties {
  return {
    padding: 'var(--space-2) var(--space-4)',
    font: 'inherit',
    fontWeight: 'var(--font-weight-semibold)',
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
    color: active ? 'var(--color-accent-600)' : 'var(--color-primary-700)',
    backgroundColor: active ? 'var(--color-accent-100)' : 'transparent',
  };
}

function StatusBadge({ status }: { status: GlobalStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      role="status"
      aria-label={`Stato compatibilità Outlook: ${meta.label}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 'var(--space-1)',
        padding: 'var(--space-1) var(--space-3)',
        fontSize: 'var(--text-xs)',
        fontWeight: 'var(--font-weight-bold)',
        color: meta.color,
        backgroundColor: meta.background,
        border: `1px solid ${meta.color}`,
        borderRadius: 'var(--radius-pill)',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        whiteSpace: 'nowrap',
      }}
    >
      <span aria-hidden="true">{meta.icon}</span>
      {meta.label}
    </span>
  );
}

interface CopyCodeButtonProps {
  disabled: boolean;
  copyState: CopyState;
  onCopy: () => void;
  describedBy?: string;
}

/* eslint-disable-next-line complexity */
function CopyCodeButton({
  disabled,
  copyState,
  onCopy,
  describedBy,
}: CopyCodeButtonProps) {
  const copied = copyState === 'copied';
  const failed = copyState === 'failed';
  const color = copied
    ? 'var(--safe-green-text)'
    : failed
      ? 'var(--safe-red-text)'
      : 'var(--color-primary-700)';
  const label = copied ? 'Copiato!' : failed ? 'Copia fallita' : 'Copia codice';
  const ariaLabel = copied
    ? 'Copiato negli appunti'
    : failed
      ? 'Copia fallita'
      : 'Copia HTML negli appunti';

  return (
    <button
      type="button"
      onClick={onCopy}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      style={{
        ...controlStyle,
        color,
        backgroundColor: copied
          ? 'var(--safe-green-bg)'
          : failed
            ? 'var(--safe-red-bg)'
            : 'var(--color-primary-100)',
        border: `1px solid ${color}`,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span aria-hidden="true">{copied ? '✔' : failed ? '✖' : '⧉'}</span>
      <span role="status" aria-live="polite">
        {label}
      </span>
    </button>
  );
}

function DiagnosticsPanel({ issues }: { issues: ValidationIssue[] }) {
  return (
    <section aria-labelledby="export-diagnostics-title">
      <h3
        id="export-diagnostics-title"
        style={{
          margin: '0 0 var(--space-2)',
          fontSize: 'var(--text-sm)',
          fontWeight: 'var(--font-weight-semibold)',
          color: 'var(--color-primary-700)',
        }}
      >
        Diagnostica Outlook ({issues.length})
      </h3>
      {issues.length === 0 ? (
        <p
          style={{
            margin: 0,
            padding: 'var(--space-3)',
            fontSize: 'var(--text-sm)',
            color: 'var(--safe-green-text)',
            backgroundColor: 'var(--safe-green-bg)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          Nessun problema rilevato: output compatibile con Outlook.
        </p>
      ) : (
        <div
          className="lookout-scrollbar-thin"
          style={{
            maxHeight: DIAGNOSTICS_MAX_HEIGHT,
            overflowY: 'auto',
            paddingRight: 'var(--space-1)',
          }}
        >
          <ul
            style={{
              margin: 0,
              padding: 0,
              listStyle: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-2)',
            }}
          >
            {issues.map((issue, index) => {
              const isError = issue.type === 'ERROR';
              const friendly = getFriendlyIssue(issue);
              const color = isError
                ? 'var(--safe-red-text)'
                : 'var(--safe-yellow-text)';
              const background = isError
                ? 'var(--safe-red-bg)'
                : 'var(--safe-yellow-bg)';
              return (
                <li
                  key={`${issue.elementId}-${issue.code}-${index}`}
                  style={{
                    padding: 'var(--space-2) var(--space-3)',
                    backgroundColor: background,
                    border: `1px solid ${color}`,
                    borderRadius: 'var(--radius-md)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <span
                      style={{
                        color,
                        fontSize: 'var(--text-xs)',
                        fontWeight: 'var(--font-weight-bold)',
                      }}
                    >
                      {isError ? 'Da sistemare' : 'Da controllare'}
                    </span>
                    <code
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 'var(--text-xs)',
                        color: 'var(--color-primary-400)',
                      }}
                    >
                      {issue.code}
                    </code>
                  </div>
                  <p
                    style={{
                      margin: 'var(--space-1) 0 0',
                      fontSize: 'var(--text-sm)',
                      lineHeight: 1.4,
                      color: 'var(--color-primary-900)',
                    }}
                  >
                    {friendly.title}
                  </p>
                  <p
                    style={{
                      margin: 'var(--space-1) 0 0',
                      fontSize: 'var(--text-sm)',
                      lineHeight: 1.4,
                      color: 'var(--color-primary-700)',
                    }}
                  >
                    {friendly.suggestion}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function deduplicateFriendly(issues: ValidationIssue[]) {
  const seen = new Set<string>();
  const result: ReturnType<typeof getFriendlyIssue>[] = [];
  for (const issue of issues) {
    const friendly = getFriendlyIssue(issue);
    const key = `${friendly.title}|${friendly.suggestion}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(friendly);
    }
  }
  return result;
}

function BlockedExportCallout({ issues }: { issues: ValidationIssue[] }) {
  const blocking = deduplicateFriendly(
    issues.filter(issue => issue.type === 'ERROR'),
  );
  return (
    <div
      role="alert"
      id="export-blocked-callout"
      data-testid="export-blocked-callout"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 'var(--space-2)',
        padding: 'var(--space-3)',
        fontSize: 'var(--text-sm)',
        color: 'var(--safe-red-text)',
        backgroundColor: 'var(--safe-red-bg)',
        border: '1px solid var(--safe-red)',
        borderRadius: 'var(--radius-md)',
      }}
    >
      <span aria-hidden="true">✖</span>
      <div>
        <strong>Non puoi ancora esportare questa email.</strong>
        <p style={{ margin: 'var(--space-1) 0 0', lineHeight: 1.4 }}>
          Con “Outlook sicuro” attivo, l’esportazione si ferma se ci sono
          problemi importanti. Sistemali nell’editor e riprova: i pulsanti Copia
          e Salva si riattivano da soli.
        </p>
        {blocking.length > 0 && (
          <ul
            style={{
              margin: 'var(--space-2) 0 0',
              paddingLeft: 'var(--space-5)',
              lineHeight: 1.4,
            }}
          >
            {blocking.map(friendly => (
              <li key={`${friendly.title}|${friendly.suggestion}`}>
                {friendly.title}{' '}
                <span style={{ color: 'var(--color-primary-700)' }}>
                  {friendly.suggestion}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export interface ExportPreviewModalProps {
  open: boolean;
  onClose: () => void;
  html: string;
  status: GlobalStatus;
  issues: ValidationIssue[];
  busy: boolean;
  isStale: boolean;
  errorMessage: string | null;
  onReexport: () => void;
  onDownload: () => void;
  onCopy: () => Promise<void>;
  /** Se attivo e ci sono errori, copia/salvataggio sono bloccati. */
  safeOutlook?: boolean;
}

/* eslint-disable-next-line complexity */
export function ExportPreviewModal({
  open,
  onClose,
  html,
  status,
  issues,
  busy,
  isStale,
  errorMessage,
  onReexport,
  onDownload,
  onCopy,
  safeOutlook = false,
}: ExportPreviewModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const copyTimer = useRef<number | null>(null);
  const visualTabRef = useRef<HTMLButtonElement>(null);
  const codeTabRef = useRef<HTMLButtonElement>(null);
  const downloadButtonRef = useRef<HTMLButtonElement>(null);
  const confirmSaveRef = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<PreviewTab>('visual');
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [pendingUnsafeAction, setPendingUnsafeAction] =
    useState<PendingUnsafeAction | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
      }
    },
    [],
  );

  // Focus trap coerente con Dialog: primo focusabile, Tab ciclico,
  // Esc chiude, ripristino del focus alla chiusura.
  useEffect(() => {
    if (!open || !dialogRef.current) {
      return;
    }

    setTab('visual');
    setDevice('desktop');
    setCopyState('idle');
    setPendingUnsafeAction(null);

    const dialog = dialogRef.current;
    lastFocusRef.current = document.activeElement as HTMLElement | null;

    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]',
      ),
    ).filter(
      el =>
        !el.hasAttribute('disabled') && el.getAttribute('tabindex') !== '-1',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Tab') {
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (!active || active === first) {
          event.preventDefault();
          last?.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    const onEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    dialog.addEventListener('keydown', onKeyDown);
    window.addEventListener('keydown', onEscape);
    first?.focus();

    return () => {
      dialog.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keydown', onEscape);
      lastFocusRef.current?.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  // La conferma UNSAFE è un alertdialog: sposta il focus su "Salva comunque"
  // per non lasciare il focus su un controllo che sta per cambiare stato.
  useEffect(() => {
    if (pendingUnsafeAction !== null) {
      confirmSaveRef.current?.focus();
    }
  }, [pendingUnsafeAction]);

  if (!open) {
    return null;
  }

  const exportBlocked = isExportBlocked(issues, safeOutlook);
  const copyDisabled = isStale || exportBlocked;
  const downloadDisabled = isStale || busy || exportBlocked;

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    const next: PreviewTab = tab === 'visual' ? 'code' : 'visual';
    setTab(next);
    (next === 'visual' ? visualTabRef : codeTabRef).current?.focus();
  };

  const performCopy = async (): Promise<void> => {
    if (copyDisabled) {
      return;
    }
    try {
      await onCopy();
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (copyTimer.current !== null) {
      window.clearTimeout(copyTimer.current);
    }
    copyTimer.current = window.setTimeout(
      () => setCopyState('idle'),
      COPY_FEEDBACK_MS,
    );
  };

  const handleCopy = async (): Promise<void> => {
    if (copyDisabled) {
      return;
    }
    if (status === 'UNSAFE' && pendingUnsafeAction !== 'copy') {
      setPendingUnsafeAction('copy');
      return;
    }
    setPendingUnsafeAction(null);
    await performCopy();
  };

  const handleReexport = (): void => {
    setPendingUnsafeAction(null);
    setCopyState('idle');
    onReexport();
  };

  const handleDownloadClick = (): void => {
    if (downloadDisabled) {
      return;
    }
    if (status === 'UNSAFE' && pendingUnsafeAction !== 'download') {
      setPendingUnsafeAction('download');
      return;
    }
    setPendingUnsafeAction(null);
    onDownload();
  };

  const confirmUnsafeAction = async (): Promise<void> => {
    const action = pendingUnsafeAction;
    setPendingUnsafeAction(null);
    downloadButtonRef.current?.focus();
    if (action === 'copy') {
      await performCopy();
    } else if (action === 'download') {
      onDownload();
    }
  };

  const cancelUnsafeConfirm = (): void => {
    setPendingUnsafeAction(null);
    downloadButtonRef.current?.focus();
  };

  return (
    <>
      <div style={backdropStyle} onClick={onClose} aria-hidden="true" />
      <div style={overlayStyle}>
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-preview-title"
          tabIndex={-1}
          style={dialogStyle}
        >
          <header style={headerStyle}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-3)',
                flexWrap: 'wrap',
              }}
            >
              <h2
                id="export-preview-title"
                style={{
                  margin: 0,
                  fontSize: 'var(--text-md)',
                  fontWeight: 'var(--font-weight-semibold)',
                  color: 'var(--color-primary-900)',
                }}
              >
                Anteprima HTML
              </h2>
              <StatusBadge status={status} />
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi anteprima"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 'var(--space-8)',
                height: 'var(--space-8)',
                padding: 0,
                fontSize: 'var(--text-md)',
                color: 'var(--color-primary-700)',
                backgroundColor: 'var(--color-neutral-0)',
                border: '1px solid var(--color-primary-200)',
                borderRadius: 'var(--radius-md)',
                cursor: 'pointer',
              }}
            >
              <span aria-hidden="true">✕</span>
            </button>
          </header>

          <div style={toolbarStyle}>
            <div
              className="lookout-segmented"
              role="tablist"
              aria-label="Vista anteprima"
            >
              <button
                ref={visualTabRef}
                type="button"
                role="tab"
                id="export-tab-visual"
                aria-selected={tab === 'visual'}
                aria-controls="export-panel-visual"
                tabIndex={tab === 'visual' ? 0 : -1}
                onClick={() => setTab('visual')}
                onKeyDown={handleTabKeyDown}
                style={tabStyle(tab === 'visual')}
              >
                Visuale
              </button>
              <button
                ref={codeTabRef}
                type="button"
                role="tab"
                id="export-tab-code"
                aria-selected={tab === 'code'}
                aria-controls="export-panel-code"
                tabIndex={tab === 'code' ? 0 : -1}
                onClick={() => setTab('code')}
                onKeyDown={handleTabKeyDown}
                style={tabStyle(tab === 'code')}
              >
                Codice
              </button>
            </div>
            <div
              className="lookout-segmented"
              role="group"
              aria-label="Larghezza anteprima"
            >
              <button
                type="button"
                aria-pressed={device === 'desktop'}
                aria-label="Anteprima desktop, larghezza 600 pixel"
                onClick={() => setDevice('desktop')}
              >
                Desktop 600
              </button>
              <button
                type="button"
                aria-pressed={device === 'mobile'}
                aria-label="Anteprima mobile, larghezza 375 pixel"
                onClick={() => setDevice('mobile')}
              >
                Mobile 375
              </button>
            </div>
          </div>

          <div
            className="lookout-scrollbar-thin"
            style={bodyStyle}
            data-testid="export-preview-body"
          >
            {errorMessage && (
              <p
                role="alert"
                style={{
                  margin: 0,
                  padding: 'var(--space-3)',
                  fontSize: 'var(--text-sm)',
                  color: 'var(--safe-red-text)',
                  backgroundColor: 'var(--safe-red-bg)',
                  border: '1px solid var(--safe-red)',
                  borderRadius: 'var(--radius-md)',
                }}
              >
                {errorMessage}
              </p>
            )}

            {isStale && (
              <p
                role="status"
                data-testid="export-stale"
                style={{
                  margin: 0,
                  padding: 'var(--space-3)',
                  fontSize: 'var(--text-sm)',
                  color: 'var(--safe-yellow-text)',
                  backgroundColor: 'var(--safe-yellow-bg)',
                  border: '1px solid var(--safe-yellow)',
                  borderRadius: 'var(--radius-md)',
                }}
              >
                Progetto modificato dopo l’esportazione: rigenera per aggiornare
                HTML e anteprima.
              </p>
            )}

            {exportBlocked ? (
              <BlockedExportCallout issues={issues} />
            ) : (
              status === 'UNSAFE' && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 'var(--space-2)',
                    padding: 'var(--space-3)',
                    fontSize: 'var(--text-sm)',
                    color: 'var(--safe-red-text)',
                    backgroundColor: 'var(--safe-red-bg)',
                    border: '1px solid var(--safe-red)',
                    borderRadius: 'var(--radius-md)',
                  }}
                >
                  <span aria-hidden="true">✖</span>
                  <div>
                    <strong>Attenzione: output UNSAFE</strong>
                    <p
                      style={{ margin: 'var(--space-1) 0 0', lineHeight: 1.4 }}
                    >
                      Il codice generato contiene errori di compatibilità e
                      potrebbe non renderizzarsi correttamente in Outlook
                      Desktop.
                    </p>
                  </div>
                </div>
              )
            )}

            {tab === 'visual' ? (
              <div
                role="tabpanel"
                id="export-panel-visual"
                aria-labelledby="export-tab-visual"
                style={{ display: 'flex', justifyContent: 'center' }}
              >
                <div
                  data-testid="export-preview-sheet"
                  data-device={device}
                  style={{
                    width:
                      device === 'mobile'
                        ? MOBILE_PREVIEW_WIDTH
                        : DESKTOP_PREVIEW_WIDTH,
                    maxWidth: '100%',
                    overflow: 'hidden',
                    backgroundColor: 'var(--color-neutral-0)',
                    border: '1px solid var(--color-primary-200)',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: 'var(--shadow-md)',
                  }}
                >
                  <iframe
                    id="outlook-preview"
                    title="Anteprima email Outlook compilata"
                    srcDoc={html}
                    sandbox=""
                    aria-label="Anteprima rendering email Outlook"
                    style={{
                      display: 'block',
                      width: '100%',
                      height: PREVIEW_FRAME_HEIGHT,
                      border: 'none',
                      backgroundColor: 'var(--color-neutral-0)',
                    }}
                  />
                </div>
              </div>
            ) : (
              <div
                role="tabpanel"
                id="export-panel-code"
                aria-labelledby="export-tab-code"
              >
                <pre
                  className="lookout-scrollbar-thin"
                  style={{
                    margin: 0,
                    padding: 'var(--space-3)',
                    maxHeight: PREVIEW_FRAME_HEIGHT,
                    overflow: 'auto',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-xs)',
                    lineHeight: 1.5,
                    color: 'var(--color-primary-900)',
                    backgroundColor: 'var(--color-neutral-0)',
                    border: '1px solid var(--color-primary-200)',
                    borderRadius: 'var(--radius-md)',
                    whiteSpace: 'pre',
                  }}
                >
                  <code>{html}</code>
                </pre>
              </div>
            )}

            <DiagnosticsPanel issues={issues} />
          </div>

          {pendingUnsafeAction !== null && (
            <div
              role="alertdialog"
              aria-labelledby="export-unsafe-confirm-title"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-3)',
                flexWrap: 'wrap',
                flexShrink: 0,
                padding: 'var(--space-3) var(--space-4)',
                backgroundColor: 'var(--safe-red-bg)',
                borderTop: '1px solid var(--safe-red)',
                color: 'var(--safe-red-text)',
              }}
            >
              <p
                id="export-unsafe-confirm-title"
                style={{
                  margin: 0,
                  fontSize: 'var(--text-sm)',
                  fontWeight: 'var(--font-weight-semibold)',
                }}
              >
                {pendingUnsafeAction === 'copy'
                  ? 'Output UNSAFE: copiare comunque l’HTML?'
                  : 'Output UNSAFE: salvare comunque l’HTML?'}
              </p>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <button
                  type="button"
                  onClick={cancelUnsafeConfirm}
                  style={{
                    ...controlStyle,
                    color: 'var(--safe-red-text)',
                    backgroundColor: 'var(--color-neutral-0)',
                    border: '1px solid var(--safe-red)',
                  }}
                >
                  Annulla salvataggio
                </button>
                <button
                  ref={confirmSaveRef}
                  type="button"
                  onClick={confirmUnsafeAction}
                  style={{
                    ...controlStyle,
                    color: 'var(--color-neutral-0)',
                    backgroundColor: 'var(--safe-red)',
                    border: '1px solid var(--safe-red)',
                  }}
                >
                  {pendingUnsafeAction === 'copy'
                    ? 'Copia comunque'
                    : 'Salva comunque'}
                </button>
              </div>
            </div>
          )}

          <footer style={footerStyle}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-2)',
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                onClick={handleReexport}
                aria-disabled={busy}
                aria-busy={busy}
                aria-label="Rigenera HTML Outlook"
                style={{
                  ...controlStyle,
                  color: 'var(--color-neutral-0)',
                  backgroundColor: 'var(--color-accent-500)',
                  border: '1px solid var(--color-accent-500)',
                  cursor: busy ? 'wait' : 'pointer',
                  opacity: busy ? 0.7 : 1,
                }}
              >
                <span aria-hidden="true">{busy ? '◌' : '↻'}</span>
                <span>{busy ? 'Compilazione…' : 'Rigenera HTML'}</span>
              </button>
              <CopyCodeButton
                disabled={copyDisabled}
                copyState={copyState}
                onCopy={handleCopy}
                {...(exportBlocked
                  ? { describedBy: 'export-blocked-callout' }
                  : {})}
              />
              <button
                ref={downloadButtonRef}
                type="button"
                onClick={handleDownloadClick}
                disabled={downloadDisabled}
                aria-label="Salva HTML"
                {...(exportBlocked
                  ? { 'aria-describedby': 'export-blocked-callout' }
                  : {})}
                style={previewButtonStyle(false, downloadDisabled)}
              >
                <span aria-hidden="true">↓</span>
                <span>Salva HTML</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Annulla esportazione"
              style={previewButtonStyle(false)}
            >
              Annulla
            </button>
          </footer>
        </div>
      </div>
    </>
  );
}
