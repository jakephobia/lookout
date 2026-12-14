/* LOOKOUT — ExportPanel (Phase 8 / Fase 3).
 *
 * Pannello esportazione HTML Outlook-safe.
 * Pipeline: buildLayoutTree → buildEmailLayoutTree → buildHtml → applyVmlFallback
 * Validazione: validateOutlookCompatibility + validateHtmlString → getGlobalStatus
 * UI: trigger di esportazione + modale di anteprima (ExportPreviewModal).
 *
 * Il pannello compila l'HTML e apre la modale; la modale gestisce
 * tab Visuale/Codice, switch Desktop/Mobile, copia, salvataggio,
 * diagnostica e conferma esplicita per output UNSAFE.
 * Con safeOutlook attivo ed errori bloccanti l'export è fermo:
 * trigger disabilitato, callout con frasi semplici, copia/salvataggio
 * bloccati anche nella modale (isExportBlocked / getFriendlyIssue).
 * Solo design token `var(--*)`: nessun colore hardcoded.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import {
  validateHtmlString,
  validateOutlookCompatibility,
  getGlobalStatus,
  getFriendlyIssue,
  isExportBlocked,
} from '../compiler/safeOutlookValidator';
import { applyVmlFallback } from '../compiler/vmlFallback';
import type { GlobalStatus, ValidationIssue } from '../compiler/types';
import type { Project } from '../storage/types';
import type { CanvasElement, PageSettings } from '../store/types';
import { ExportPreviewModal } from './ExportPreviewModal';

const EMPTY_ISSUES: ValidationIssue[] = [];

const sectionStyle: CSSProperties = {
  padding: 'var(--space-4)',
  borderBottom: '1px solid var(--color-primary-200)',
  backgroundColor: 'var(--color-neutral-0)',
};

const rowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
};

const actionsStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  flexWrap: 'wrap',
};

const secondaryButtonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-2) var(--space-4)',
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  color: 'var(--color-primary-700)',
  backgroundColor: 'var(--color-primary-100)',
  border: '1px solid var(--color-primary-200)',
  borderRadius: 'var(--radius-md)',
  cursor: 'pointer',
  transition:
    'background-color 120ms ease, border-color 120ms ease, color 120ms ease',
};

const errorTextStyle: CSSProperties = {
  marginTop: 'var(--space-2)',
  color: 'var(--safe-red-text)',
};

const staleTextStyle: CSSProperties = {
  marginTop: 'var(--space-2)',
  color: 'var(--safe-yellow-text)',
};

const blockedCalloutStyle: CSSProperties = {
  marginTop: 'var(--space-3)',
  padding: 'var(--space-3)',
  fontSize: 'var(--text-sm)',
  lineHeight: 1.4,
  color: 'var(--safe-red-text)',
  backgroundColor: 'var(--safe-red-bg)',
  border: '1px solid var(--safe-red)',
  borderRadius: 'var(--radius-md)',
};

interface CompiledOutput {
  html: string;
  status: GlobalStatus;
  issues: ValidationIssue[];
  elementsRef: CanvasElement[];
  pageRef: PageSettings;
}

function buildProject(elements: CanvasElement[], page: PageSettings): Project {
  const now = new Date().toISOString();
  return {
    id: 'lookout-project',
    name: 'Progetto LOOKOUT',
    version: 1,
    data: { elements, page, assets: [], presets: [] },
    createdAt: now,
    updatedAt: now,
  };
}

function compileProject(
  elements: CanvasElement[],
  page: PageSettings,
): CompiledOutput {
  const project = buildProject(elements, page);
  const layoutTree = buildLayoutTree(project);
  const emailLayout = buildEmailLayoutTree(layoutTree);
  const html = applyVmlFallback(buildHtml(emailLayout, page));
  const issues = [
    ...validateOutlookCompatibility(project),
    ...validateHtmlString(html),
  ];
  return {
    html,
    status: getGlobalStatus(issues),
    issues,
    elementsRef: elements,
    pageRef: page,
  };
}

/**
 * Copia l'HTML negli appunti con fallback progressivo:
 * 1) ClipboardItem (text/html + text/plain)
 * 2) navigator.clipboard.writeText
 * 3) textarea temporanea + execCommand('copy')
 * Lancia in caso di fallimento così la UI può mostrare "Copia fallita".
 */
async function copyHtmlToClipboard(html: string): Promise<void> {
  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    const htmlBlob = new Blob([html], { type: 'text/html' });
    const textBlob = new Blob([html], { type: 'text/plain' });
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': htmlBlob,
        'text/plain': textBlob,
      }),
    ]);
    return;
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(html);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = html;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand('copy');
  textarea.remove();
  if (!copied) {
    throw new Error('Clipboard fallback failed');
  }
}

function DownloadIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className="lookout-spinner"
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        strokeOpacity="0.25"
        stroke="currentColor"
      />
      <path
        d="M12 2a10 10 0 0 1 10 10"
        strokeLinecap="round"
        stroke="currentColor"
      />
    </svg>
  );
}

interface ExportButtonProps {
  onClick: () => void;
  disabled: boolean;
  busy: boolean;
  label: string;
  ariaLabel: string;
  describedBy?: string;
}

function ExportButton({
  onClick,
  disabled,
  busy,
  label,
  ariaLabel,
  describedBy,
}: ExportButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        padding: 'var(--space-2) var(--space-4)',
        fontSize: 'var(--text-sm)',
        fontWeight: 'var(--font-weight-semibold)',
        color: 'var(--color-neutral-0)',
        backgroundColor: busy
          ? 'var(--color-primary-500)'
          : 'var(--color-accent-600)',
        border: 'none',
        borderRadius: 'var(--radius-md)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.7 : 1,
        transition: 'background-color 120ms ease, opacity 120ms ease',
      }}
    >
      {busy ? <SpinnerIcon /> : <DownloadIcon />}
      <span>{busy ? 'Compilazione…' : label}</span>
    </button>
  );
}

interface ExportPanelProps {
  exportSignal?: number;
  showToolbar?: boolean;
}

/* eslint-disable-next-line complexity */
export function ExportPanel({
  exportSignal,
  showToolbar = true,
}: ExportPanelProps) {
  const elements = useProjectStore(state => state.elements);
  const page = useProjectStore(state => state.page);
  const [output, setOutput] = useState<CompiledOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (exportTimer.current !== null) {
        window.clearTimeout(exportTimer.current);
      }
    },
    [],
  );

  const isStale = Boolean(
    output && (output.elementsRef !== elements || output.pageRef !== page),
  );

  // W6: con safeOutlook attivo (valore usato per l'ultimo output) ed
  // errori bloccanti, l'export è fermo finché il progetto non cambia.
  const exportBlocked = Boolean(
    output &&
    !isStale &&
    isExportBlocked(output.issues, output.pageRef.safeOutlook),
  );
  const blockingFriendly =
    exportBlocked && output
      ? output.issues
          .filter(issue => issue.type === 'ERROR')
          .map(issue => getFriendlyIssue(issue))
          .filter(
            (friendly, index, list) =>
              list.findIndex(
                other =>
                  other.title === friendly.title &&
                  other.suggestion === friendly.suggestion,
              ) === index,
          )
      : [];

  const handleExport = useCallback(() => {
    if (elements.length === 0 || busy || exportBlocked) {
      return;
    }
    setBusy(true);
    setExportError(null);
    // Un frame per permettere alla UI di mostrare lo stato busy.
    exportTimer.current = window.setTimeout(() => {
      try {
        setOutput(compileProject(elements, page));
        setModalOpen(true);
      } catch (error) {
        console.error('Export failed:', error);
        setOutput(null);
        setModalOpen(false);
        setExportError('Impossibile compilare l’HTML Outlook. Riprova.');
      } finally {
        setBusy(false);
      }
    }, 0);
  }, [elements, page, busy, exportBlocked]);

  const handleExportRef = useRef(handleExport);

  useEffect(() => {
    handleExportRef.current = handleExport;
  }, [handleExport]);

  const lastExportSignalRef = useRef(exportSignal ?? 0);

  useEffect(() => {
    if (typeof exportSignal !== 'number' || exportSignal <= 0) {
      return;
    }
    if (exportSignal <= lastExportSignalRef.current) {
      return;
    }
    lastExportSignalRef.current = exportSignal;
    handleExportRef.current();
  }, [exportSignal]);

  const handleCopy = useCallback(async (): Promise<void> => {
    if (!output || isStale || exportBlocked) {
      throw new Error('Nessun HTML aggiornato da copiare.');
    }
    await copyHtmlToClipboard(output.html);
  }, [output, isStale, exportBlocked]);

  const handleDownload = useCallback(() => {
    if (!output || isStale || exportBlocked) {
      return;
    }
    const blob = new Blob([output.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'lookout-email.html';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [output, isStale, exportBlocked]);

  const handleClose = useCallback(() => {
    setModalOpen(false);
  }, []);

  const handleOpenPreview = useCallback(() => {
    if (output) {
      setModalOpen(true);
    }
  }, [output]);

  const preview = (
    <ExportPreviewModal
      open={modalOpen && output !== null}
      onClose={handleClose}
      html={output?.html ?? ''}
      status={output?.status ?? 'SAFE'}
      issues={output?.issues ?? EMPTY_ISSUES}
      busy={busy}
      isStale={isStale}
      errorMessage={exportError}
      onReexport={handleExport}
      onDownload={handleDownload}
      onCopy={handleCopy}
      safeOutlook={output?.pageRef.safeOutlook ?? page.safeOutlook}
    />
  );

  // QW1: la barra di export duplicata può essere nascosta; il pulsante
  // "Esporta HTML" della topbar guida comunque il flusso via `exportSignal`.
  if (!showToolbar) {
    return preview;
  }

  return (
    <section aria-label="Esportazione HTML Outlook" style={sectionStyle}>
      <div style={rowStyle}>
        <div style={actionsStyle}>
          <ExportButton
            onClick={handleExport}
            disabled={elements.length === 0 || busy || exportBlocked}
            busy={busy}
            label={output ? 'Riesporta HTML Outlook' : 'Esporta HTML Outlook'}
            ariaLabel={
              output ? 'Riesporta HTML Outlook' : 'Esporta HTML Outlook'
            }
            {...(exportBlocked
              ? { describedBy: 'export-panel-blocked-callout' }
              : {})}
          />
          {output && !modalOpen && (
            <button
              type="button"
              onClick={handleOpenPreview}
              style={secondaryButtonStyle}
            >
              Apri anteprima
            </button>
          )}
        </div>
      </div>
      {exportError && !modalOpen && (
        <p role="alert" style={errorTextStyle}>
          {exportError}
        </p>
      )}
      {isStale && !modalOpen && (
        <p role="status" data-testid="export-stale" style={staleTextStyle}>
          Progetto modificato dopo l’esportazione: riesporta per aggiornare HTML
          e anteprima.
        </p>
      )}
      {exportBlocked && !modalOpen && (
        <div
          role="alert"
          id="export-panel-blocked-callout"
          data-testid="export-panel-blocked-callout"
          style={blockedCalloutStyle}
        >
          <strong>Non puoi ancora esportare questa email.</strong>
          <p style={{ margin: 'var(--space-1) 0 0' }}>
            Con “Outlook sicuro” attivo, l’esportazione si ferma se ci sono
            problemi importanti. Sistemali nell’editor e riprova.
          </p>
          {blockingFriendly.length > 0 && (
            <ul
              style={{
                margin: 'var(--space-2) 0 0',
                paddingLeft: 'var(--space-5)',
              }}
            >
              {blockingFriendly.map(friendly => (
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
      )}

      {preview}
    </section>
  );
}
