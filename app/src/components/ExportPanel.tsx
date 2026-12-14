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
import { ProjectRepository } from '../storage/projectRepository';
import type { Project } from '../storage/types';
import type { CanvasElement, PageSettings } from '../store/types';
import {
  buildExportPack,
  type ExportPackFile,
  type ExportPackFileKind,
} from '../utils/exportPack';
import {
  evaluateGmailBudget,
  formatByteSize,
  isPreflightExportBlocked,
  runPreflight,
  type GmailBudgetReport,
  type PreflightIssue,
} from '../utils/preflight';
import { ExportPreviewModal } from './ExportPreviewModal';
import { Button, Icon, type IconName } from './ui';

const EMPTY_ISSUES: ValidationIssue[] = [];
const EMPTY_PREFLIGHT_ISSUES: readonly PreflightIssue[] = [];
const EXPORT_ICON_SIZE = 16;
const BUDGET_ICON_SIZE = 14;
const PACK_ERROR_MESSAGE =
  'Impossibile preparare il pacchetto export. Riprova.';

interface PackFileOption {
  kind: ExportPackFileKind;
  label: string;
  ariaLabel: string;
  icon: IconName;
}

const PACK_FILE_OPTIONS: readonly PackFileOption[] = [
  {
    kind: 'html',
    label: 'HTML',
    ariaLabel: 'Scarica HTML con immagini incluse',
    icon: 'download',
  },
  {
    kind: 'eml',
    label: 'Email di prova',
    ariaLabel: 'Scarica email di prova in formato .eml',
    icon: 'attach',
  },
  {
    kind: 'readme',
    label: 'Istruzioni',
    ariaLabel: 'Scarica istruzioni (README.txt)',
    icon: 'text',
  },
];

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

const packSectionStyle: CSSProperties = {
  marginTop: 'var(--space-3)',
  padding: 'var(--space-3)',
  border: '1px solid var(--color-primary-200)',
  borderRadius: 'var(--radius-md)',
  backgroundColor: 'var(--color-primary-50)',
};

const packTitleStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  color: 'var(--color-primary-900)',
};

const packHintStyle: CSSProperties = {
  margin: 'var(--space-1) 0 var(--space-2)',
  fontSize: 'var(--text-xs)',
  lineHeight: 1.4,
  color: 'var(--color-primary-700)',
};

const packWarningsStyle: CSSProperties = {
  margin: 'var(--space-2) 0 0',
  paddingLeft: 'var(--space-5)',
  fontSize: 'var(--text-xs)',
  lineHeight: 1.4,
  color: 'var(--safe-yellow-text)',
};

const budgetHeaderStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-2)',
  flexWrap: 'wrap',
};

const budgetLimitStyle: CSSProperties = {
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
  color: 'var(--color-primary-700)',
  fontVariantNumeric: 'tabular-nums',
};

const budgetRowsStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
};

const budgetRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(72px, 1fr) auto auto',
  alignItems: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-2) var(--space-3)',
  fontSize: 'var(--text-xs)',
  color: 'var(--color-primary-900)',
  backgroundColor: 'var(--color-neutral-0)',
  border: '1px solid var(--color-primary-200)',
  borderRadius: 'var(--radius-md)',
};

const budgetValueStyle: CSSProperties = {
  fontWeight: 'var(--font-weight-semibold)',
  fontVariantNumeric: 'tabular-nums',
};

const budgetStatusStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-1)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
};

const budgetSuggestionsStyle: CSSProperties = {
  margin: 'var(--space-2) 0 0',
  padding: 'var(--space-2) var(--space-3)',
  fontSize: 'var(--text-xs)',
  lineHeight: 1.4,
  color: 'var(--safe-yellow-text)',
  backgroundColor: 'var(--safe-yellow-bg)',
  border: '1px solid var(--safe-yellow)',
  borderRadius: 'var(--radius-md)',
};

const budgetSuggestionListStyle: CSSProperties = {
  margin: 'var(--space-1) 0 0',
  paddingLeft: 'var(--space-5)',
};

interface CompiledOutput {
  html: string;
  status: GlobalStatus;
  issues: ValidationIssue[];
  preflight: PreflightIssue[];
  budget: GmailBudgetReport;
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
  assetBytesById: Readonly<Record<string, number>> = {},
): CompiledOutput {
  const project = buildProject(elements, page);
  const layoutTree = buildLayoutTree(project);
  const emailLayout = buildEmailLayoutTree(layoutTree);
  const html = applyVmlFallback(buildHtml(emailLayout, page));
  const issues = [
    ...validateOutlookCompatibility(project),
    ...validateHtmlString(html),
  ];
  const preflight = runPreflight({
    elements,
    page,
    html,
    assetBytesById,
  });
  const budget = evaluateGmailBudget({
    elements,
    html,
    assetBytesById,
  });
  return {
    html,
    status: getGlobalStatus(issues),
    issues,
    preflight,
    budget,
    elementsRef: elements,
    pageRef: page,
  };
}

async function resolveAssetBytes(
  elements: CanvasElement[],
): Promise<Record<string, number>> {
  const wanted = new Set<string>();
  for (const element of elements) {
    if (element.type === 'IMAGE' && element.assetId) {
      wanted.add(element.assetId);
    }
  }
  if (wanted.size === 0) {
    return {};
  }
  try {
    const repo = await new ProjectRepository().getAssetsRepo();
    if (!repo) {
      return {};
    }
    return repo.getAssetBytesById(wanted);
  } catch (error) {
    console.warn(
      'Impossibile leggere il peso degli asset per il pre-flight',
      error,
    );
    return {};
  }
}

/**
 * Copia l'HTML negli appunti con fallback progressivo:
 * 1) ClipboardItem (text/html + text/plain)
 * 2) navigator.clipboard.writeText
 * 3) textarea temporanea + execCommand('copy')
 * Lancia in caso di fallimento così la UI può mostrare "Copia fallita".
 */
function readBlobAsDataUri(blob: Blob): Promise<string | null> {
  if (typeof FileReader === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => {
      resolve(null);
    };
    reader.readAsDataURL(blob);
  });
}

function collectReferencedImageKeys(elements: CanvasElement[]): Set<string> {
  const keys = new Set<string>();
  for (const element of elements) {
    if (element.type !== 'IMAGE') {
      continue;
    }
    if (element.assetId) {
      keys.add(element.assetId);
    }
    const source = element.src || element.imageSrc || '';
    if (source && !/^(?:data|blob|https?):/i.test(source)) {
      keys.add(source);
    }
  }
  return keys;
}

async function resolveProjectPackImages(
  elements: CanvasElement[],
): Promise<Record<string, string>> {
  const wantedKeys = collectReferencedImageKeys(elements);
  if (wantedKeys.size === 0) {
    return {};
  }
  try {
    const repo = await new ProjectRepository().getAssetsRepo();
    if (!repo) {
      return {};
    }
    const images: Record<string, string> = {};
    for (const asset of repo.listAssets()) {
      if (!wantedKeys.has(asset.id) || !asset.blob) {
        continue;
      }
      const dataUri = await readBlobAsDataUri(asset.blob);
      if (dataUri) {
        images[asset.id] = dataUri;
      }
    }
    return images;
  } catch (error) {
    console.warn(
      'Impossibile leggere gli asset per il pacchetto export',
      error,
    );
    return {};
  }
}

function downloadPackFile(file: ExportPackFile): void {
  const blob = new Blob([file.content], { type: file.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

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
    <Button
      variant={busy ? 'secondary' : 'primary'}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-busy={busy}
      {...(describedBy ? { 'aria-describedby': describedBy } : {})}
    >
      {busy ? (
        <Icon
          name="spinner"
          size={EXPORT_ICON_SIZE}
          className="ui-icon--spin"
        />
      ) : (
        <Icon name="download" size={EXPORT_ICON_SIZE} />
      )}
      <span>{busy ? 'Compilazione…' : label}</span>
    </Button>
  );
}

interface BudgetRowProps {
  readonly testId: string;
  readonly label: string;
  readonly bytes: number;
  readonly budgetBytes: number;
  readonly overBudget: boolean;
}

function BudgetRow({
  testId,
  label,
  bytes,
  budgetBytes,
  overBudget,
}: BudgetRowProps) {
  const statusColor = overBudget
    ? 'var(--safe-yellow-text)'
    : 'var(--safe-green-text)';
  return (
    <li style={budgetRowStyle} data-testid={testId}>
      <span>{label}</span>
      <span style={budgetValueStyle}>{formatByteSize(bytes)}</span>
      <span
        style={{
          ...budgetStatusStyle,
          color: statusColor,
        }}
      >
        <Icon name={overBudget ? 'alert' : 'check'} size={BUDGET_ICON_SIZE} />
        <span>
          {overBudget ? `Oltre ${formatByteSize(budgetBytes)}` : 'Nel limite'}
        </span>
      </span>
    </li>
  );
}

interface GmailBudgetSectionProps {
  readonly budget: GmailBudgetReport | null;
}

function GmailBudgetSection({ budget }: GmailBudgetSectionProps) {
  const budgetLabel = budget ? formatByteSize(budget.budgetBytes) : '102 KB';
  const unmeasuredLabel =
    budget && budget.unmeasuredImageCount === 1
      ? 'Un’immagine non ha un peso misurabile.'
      : `${budget?.unmeasuredImageCount ?? 0} immagini non hanno un peso misurabile.`;
  return (
    <section
      aria-labelledby="export-gmail-budget-title"
      data-testid="export-gmail-budget"
      style={packSectionStyle}
    >
      <div style={budgetHeaderStyle}>
        <p id="export-gmail-budget-title" style={packTitleStyle}>
          Budget Gmail
        </p>
        <span style={budgetLimitStyle}>Limite circa {budgetLabel}</span>
      </div>
      <p style={packHintStyle}>
        Gmail può tagliare le email più grandi del limite. È solo un avviso:
        l’esportazione non viene bloccata.
      </p>
      {budget ? (
        <>
          <ul style={budgetRowsStyle} aria-label="Peso dell’email">
            <BudgetRow
              testId="gmail-budget-html"
              label="HTML"
              bytes={budget.htmlBytes}
              budgetBytes={budget.budgetBytes}
              overBudget={budget.htmlOverBudget}
            />
            <BudgetRow
              testId="gmail-budget-images"
              label="Immagini"
              bytes={budget.imageBytes}
              budgetBytes={budget.budgetBytes}
              overBudget={budget.imagesOverBudget}
            />
          </ul>
          {budget.unmeasuredImageCount > 0 && (
            <p style={packHintStyle}>{unmeasuredLabel}</p>
          )}
          {budget.suggestions.length > 0 && (
            <div role="note" style={budgetSuggestionsStyle}>
              <strong>Suggerimenti</strong>
              <ul style={budgetSuggestionListStyle}>
                {budget.suggestions.map(suggestion => (
                  <li key={suggestion}>{suggestion}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <p style={packHintStyle}>
          Esporta per calcolare il peso di HTML e immagini.
        </p>
      )}
    </section>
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
  const projectName = useProjectStore(
    state => state.currentProject?.name ?? 'Progetto LOOKOUT',
  );
  const [output, setOutput] = useState<CompiledOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [packBusy, setPackBusy] = useState(false);
  const [packError, setPackError] = useState<string | null>(null);
  const [packWarnings, setPackWarnings] = useState<readonly string[]>([]);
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

  // W6/W14: con safeOutlook attivo (valore usato per l'ultimo output) ed
  // errori bloccanti (validator Outlook o pre-flight), l'export è fermo
  // finché il progetto non cambia. Gli avvisi restano informativi.
  const validatorBlocked = Boolean(
    output &&
    !isStale &&
    isExportBlocked(output.issues, output.pageRef.safeOutlook),
  );
  const preflightBlocked = Boolean(
    output &&
    !isStale &&
    isPreflightExportBlocked(output.preflight, output.pageRef.safeOutlook),
  );
  const exportBlocked = validatorBlocked || preflightBlocked;
  const blockingFriendly: Array<{ title: string; suggestion: string }> =
    exportBlocked && output
      ? [
          ...output.issues
            .filter(issue => issue.type === 'ERROR')
            .map(issue => {
              const friendly = getFriendlyIssue(issue);
              return { title: friendly.title, suggestion: friendly.suggestion };
            }),
          ...output.preflight
            .filter(issue => issue.severity === 'error')
            .map(issue => ({
              title: issue.title,
              suggestion: issue.suggestion,
            })),
        ].filter(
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
      resolveAssetBytes(elements)
        .then(assetBytesById => {
          setOutput(compileProject(elements, page, assetBytesById));
          setPackError(null);
          setPackWarnings([]);
          setModalOpen(true);
        })
        .catch((error: unknown) => {
          console.error('Export failed:', error);
          setOutput(null);
          setModalOpen(false);
          setExportError('Impossibile compilare l’HTML Outlook. Riprova.');
        })
        .finally(() => {
          setBusy(false);
        });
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

  const handleDownloadPackFile = useCallback(
    async (kind: ExportPackFileKind): Promise<void> => {
      if (!output || isStale || exportBlocked || packBusy) {
        return;
      }
      setPackBusy(true);
      setPackError(null);
      setPackWarnings([]);
      try {
        const images = await resolveProjectPackImages(elements);
        const pack = buildExportPack({
          elements,
          page,
          images,
          projectName,
        });
        const file = pack.files.find(entry => entry.kind === kind);
        if (!file) {
          throw new Error(`File del pacchetto non disponibile: ${kind}`);
        }
        downloadPackFile(file);
        setPackWarnings(pack.warnings);
      } catch (error) {
        console.error('Export pack failed:', error);
        setPackError(PACK_ERROR_MESSAGE);
      } finally {
        setPackBusy(false);
      }
    },
    [output, isStale, exportBlocked, packBusy, elements, page, projectName],
  );

  const handleClose = useCallback(() => {
    setModalOpen(false);
  }, []);

  const handleOpenPreview = useCallback(() => {
    if (output) {
      setModalOpen(true);
    }
  }, [output]);

  const handleGoToIssue = useCallback((issue: PreflightIssue) => {
    setModalOpen(false);
    if (issue.target === 'element' && issue.elementId) {
      useProjectStore.getState().selectElement(issue.elementId);
      return;
    }
    // Problema di pagina: apriamo il pannello Impostazioni pagina tramite il
    // trigger della topbar (lo stato del Dialog vive in App.tsx).
    window.setTimeout(() => {
      const trigger = document.querySelector<HTMLButtonElement>(
        '.lookout-topbar-pagesettings, button[aria-label="Impostazioni pagina"]',
      );
      trigger?.click();
    }, 0);
  }, []);

  const preview = (
    <ExportPreviewModal
      open={modalOpen && output !== null}
      onClose={handleClose}
      html={output?.html ?? ''}
      status={output?.status ?? 'SAFE'}
      issues={output?.issues ?? EMPTY_ISSUES}
      preflightIssues={output?.preflight ?? EMPTY_PREFLIGHT_ISSUES}
      onGoToIssue={handleGoToIssue}
      busy={busy}
      isStale={isStale}
      errorMessage={exportError}
      onReexport={handleExport}
      onDownload={handleDownload}
      onCopy={handleCopy}
      safeOutlook={output?.pageRef.safeOutlook ?? page.safeOutlook}
      onDownloadPackFile={handleDownloadPackFile}
      packBusy={packBusy}
      packError={packError}
      packWarnings={packWarnings}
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
            <Button variant="secondary" onClick={handleOpenPreview}>
              Apri anteprima
            </Button>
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

      <GmailBudgetSection budget={output?.budget ?? null} />

      <div data-testid="export-panel-pack-section" style={packSectionStyle}>
        <p id="export-panel-pack-title" style={packTitleStyle}>
          Pacchetto export
        </p>
        <p style={packHintStyle}>
          Scarica i file separatamente: HTML con immagini incluse, email di
          prova (.eml) e istruzioni (README.txt).
        </p>
        <div
          role="group"
          aria-labelledby="export-panel-pack-title"
          aria-busy={packBusy}
          style={actionsStyle}
        >
          {PACK_FILE_OPTIONS.map(option => (
            <Button
              key={option.kind}
              variant="secondary"
              size="sm"
              onClick={() => {
                handleDownloadPackFile(option.kind);
              }}
              disabled={!output || isStale || exportBlocked || packBusy}
              aria-label={option.ariaLabel}
              {...(exportBlocked
                ? { 'aria-describedby': 'export-panel-blocked-callout' }
                : {})}
            >
              <Icon
                name={packBusy ? 'spinner' : option.icon}
                size={EXPORT_ICON_SIZE}
                {...(packBusy ? { className: 'ui-icon--spin' } : {})}
              />
              <span>{option.label}</span>
            </Button>
          ))}
        </div>
        {packError && !modalOpen && (
          <p role="alert" style={errorTextStyle}>
            {packError}
          </p>
        )}
        {packWarnings.length > 0 && !modalOpen && (
          <ul aria-label="Avvisi pacchetto export" style={packWarningsStyle}>
            {packWarnings.map(warning => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}
      </div>

      {preview}
    </section>
  );
}
