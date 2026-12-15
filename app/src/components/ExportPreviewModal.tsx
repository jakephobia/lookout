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
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import type { GlobalStatus, ValidationIssue } from '../compiler/types';
import {
  getFriendlyIssue,
  isExportBlocked,
} from '../compiler/safeOutlookValidator';
import type { ExportPackFileKind } from '../utils/exportPack';
import {
  buildOutlookSimulationHtml,
  collectOutlookSimulatorWarnings,
  type OutlookEffectWarning,
} from '../utils/outlookSimulator';
import {
  formatByteSize,
  isPreflightExportBlocked,
  type GmailBudgetReport,
  type PreflightIssue,
} from '../utils/preflight';
import {
  Button,
  Icon,
  IconButton,
  SegmentedControl,
  type IconName,
  type SegmentedOption,
} from './ui';

const COPY_FEEDBACK_MS = 2000;
const MODAL_MAX_HEIGHT = '88dvh' as const;
const MODAL_WIDTH = 'min(920px, 100%)' as const;
const DESKTOP_PREVIEW_WIDTH = 'var(--canvas-600)' as const;
const MOBILE_PREVIEW_WIDTH = '375px' as const;
const PREVIEW_FRAME_HEIGHT = 'clamp(320px, 52dvh, 560px)' as const;
const DIAGNOSTICS_MAX_HEIGHT = '26dvh' as const;
const STATUS_ICON_SIZE = 14;
const ACTION_ICON_SIZE = 16;
const BUDGET_ICON_SIZE = 14;

type PreviewTab = 'visual' | 'code';
type PreviewDevice = 'desktop' | 'mobile' | 'outlook-desktop';
type CopyState = 'idle' | 'copied' | 'failed';
type PackUnsafeAction = `pack-${ExportPackFileKind}`;
type PendingUnsafeAction = 'download' | 'copy' | PackUnsafeAction;

interface PackFileOption {
  kind: ExportPackFileKind;
  label: string;
  ariaLabel: string;
  title: string;
  icon: IconName;
}

const EMPTY_PACK_WARNINGS: readonly string[] = [];
const EMPTY_PREFLIGHT_ISSUES: readonly PreflightIssue[] = [];

const PACK_FILE_OPTIONS: readonly PackFileOption[] = [
  {
    kind: 'html',
    label: 'HTML con immagini incluse',
    ariaLabel: 'Scarica HTML con immagini incluse',
    title: 'Scarica l’HTML con le immagini incorporate nel file',
    icon: 'download',
  },
  {
    kind: 'eml',
    label: 'Scarica .eml',
    ariaLabel: 'Scarica email in formato .eml',
    title: 'Scarica l’email pronta da aprire o inviare (.eml)',
    icon: 'attach',
  },
  {
    kind: 'readme',
    label: 'Istruzioni',
    ariaLabel: 'Scarica istruzioni (README.txt)',
    title: 'Scarica le istruzioni per usare i file del pacchetto',
    icon: 'text',
  },
];

const PREVIEW_TAB_OPTIONS: readonly SegmentedOption<PreviewTab>[] = [
  {
    value: 'visual',
    label: 'Visuale',
    id: 'export-tab-visual',
    controls: 'export-panel-visual',
  },
  {
    value: 'code',
    label: 'Codice',
    id: 'export-tab-code',
    controls: 'export-panel-code',
  },
];

const DEVICE_OPTIONS: readonly SegmentedOption<PreviewDevice>[] = [
  {
    value: 'desktop',
    label: 'Desktop 600',
    ariaLabel: 'Anteprima desktop, larghezza 600 pixel',
  },
  {
    value: 'mobile',
    label: 'Mobile 375',
    ariaLabel: 'Anteprima mobile, larghezza 375 pixel',
  },
  {
    value: 'outlook-desktop',
    label: 'Outlook Desktop',
    ariaLabel:
      'Simulazione approssimata di Outlook Desktop, larghezza 600 pixel',
  },
];

const simulationDisclaimerStyle: CSSProperties = {
  margin: 0,
  padding: 'var(--space-3)',
  fontSize: 'var(--text-sm)',
  lineHeight: 1.4,
  color: 'var(--color-primary-700)',
  backgroundColor: 'var(--color-primary-50)',
  border: '1px solid var(--color-primary-200)',
  borderRadius: 'var(--radius-md)',
};

const simulationWarningsListStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
};

const simulationWarningItemStyle: CSSProperties = {
  padding: 'var(--space-2) var(--space-3)',
  backgroundColor: 'var(--safe-yellow-bg)',
  border: '1px solid var(--safe-yellow)',
  borderRadius: 'var(--radius-md)',
};

const packTitleStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  color: 'var(--color-primary-900)',
};

const budgetSectionStyle: CSSProperties = {
  padding: 'var(--space-3)',
  border: '1px solid var(--color-primary-200)',
  borderRadius: 'var(--radius-md)',
  backgroundColor: 'var(--color-primary-50)',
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

const budgetHintStyle: CSSProperties = {
  margin: 'var(--space-1) 0 var(--space-2)',
  fontSize: 'var(--text-xs)',
  lineHeight: 1.4,
  color: 'var(--color-primary-700)',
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

function previewSheetWidth(device: PreviewDevice): string {
  return device === 'mobile' ? MOBILE_PREVIEW_WIDTH : DESKTOP_PREVIEW_WIDTH;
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

export function GmailBudgetSection({ budget }: GmailBudgetSectionProps) {
  const budgetLabel = budget ? formatByteSize(budget.budgetBytes) : '102 KB';
  const unmeasuredLabel =
    budget && budget.unmeasuredImageCount === 1
      ? 'Un’immagine non ha un peso misurabile.'
      : `${budget?.unmeasuredImageCount ?? 0} immagini non hanno un peso misurabile.`;
  return (
    <section
      aria-labelledby="export-gmail-budget-title"
      data-testid="export-gmail-budget"
      style={budgetSectionStyle}
    >
      <div style={budgetHeaderStyle}>
        <p id="export-gmail-budget-title" style={packTitleStyle}>
          Budget Gmail
        </p>
        <span style={budgetLimitStyle}>Limite circa {budgetLabel}</span>
      </div>
      <p style={budgetHintStyle}>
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
            <p style={budgetHintStyle}>{unmeasuredLabel}</p>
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
        <p style={budgetHintStyle}>
          Esporta per calcolare il peso di HTML e immagini.
        </p>
      )}
    </section>
  );
}

const STATUS_META: Record<
  GlobalStatus,
  { label: string; icon: IconName; background: string; color: string }
> = {
  SAFE: {
    label: 'SAFE',
    icon: 'check',
    background: 'var(--safe-green-bg)',
    color: 'var(--safe-green-text)',
  },
  PARTIAL: {
    label: 'PARTIAL',
    icon: 'alert',
    background: 'var(--safe-yellow-bg)',
    color: 'var(--safe-yellow-text)',
  },
  UNSAFE: {
    label: 'UNSAFE',
    icon: 'x-circle',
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

const packSectionStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  padding: 'var(--space-3)',
  border: '1px solid var(--color-primary-200)',
  borderRadius: 'var(--radius-md)',
  backgroundColor: 'var(--color-neutral-0)',
};

const packActionsStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  flexWrap: 'wrap',
};

function isPackUnsafeAction(
  action: PendingUnsafeAction | null,
): action is PackUnsafeAction {
  return action !== null && action.startsWith('pack-');
}

function packKindFromUnsafeAction(
  action: PackUnsafeAction,
): ExportPackFileKind {
  return action.slice('pack-'.length) as ExportPackFileKind;
}

function unsafeConfirmTitle(action: PendingUnsafeAction): string {
  if (action === 'copy') {
    return 'Output UNSAFE: copiare comunque l’HTML?';
  }
  if (action === 'download') {
    return 'Output UNSAFE: scaricare comunque l’HTML senza immagini?';
  }
  const kind = packKindFromUnsafeAction(action);
  if (kind === 'eml') {
    return 'Output UNSAFE: scaricare comunque l’email di prova?';
  }
  if (kind === 'readme') {
    return 'Output UNSAFE: scaricare comunque le istruzioni?';
  }
  return 'Output UNSAFE: scaricare comunque l’HTML con immagini incluse?';
}

function unsafeConfirmButtonLabel(action: PendingUnsafeAction): string {
  if (action === 'copy') {
    return 'Copia comunque';
  }
  if (action === 'download') {
    return 'Salva comunque';
  }
  return 'Scarica comunque';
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
      <Icon name={meta.icon} size={STATUS_ICON_SIZE} />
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

function CopyCodeButton({
  disabled,
  copyState,
  onCopy,
  describedBy,
}: CopyCodeButtonProps) {
  const copied = copyState === 'copied';
  const failed = copyState === 'failed';
  const variant = copied ? 'success' : failed ? 'danger' : 'secondary';
  const iconName: IconName = copied ? 'check' : failed ? 'x-circle' : 'copy';
  const label = copied ? 'Copiato!' : failed ? 'Copia fallita' : 'Copia codice';
  const ariaLabel = copied
    ? 'Copiato negli appunti'
    : failed
      ? 'Copia fallita'
      : 'Copia HTML negli appunti';

  return (
    <Button
      variant={variant}
      onClick={onCopy}
      disabled={disabled}
      aria-label={ariaLabel}
      {...(describedBy ? { 'aria-describedby': describedBy } : {})}
    >
      <Icon name={iconName} size={ACTION_ICON_SIZE} />
      <span role="status" aria-live="polite">
        {label}
      </span>
    </Button>
  );
}

function OutlookSimulationWarnings({
  warnings,
}: {
  warnings: readonly OutlookEffectWarning[];
}) {
  return (
    <section
      aria-labelledby="outlook-simulation-warnings-title"
      data-testid="outlook-simulation-warnings"
    >
      <h3
        id="outlook-simulation-warnings-title"
        style={{
          margin: '0 0 var(--space-2)',
          fontSize: 'var(--text-sm)',
          fontWeight: 'var(--font-weight-semibold)',
          color: 'var(--color-primary-700)',
        }}
      >
        Effetti non supportati da Outlook Desktop ({warnings.length})
      </h3>
      {warnings.length === 0 ? (
        <p
          style={{
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            padding: 'var(--space-3)',
            fontSize: 'var(--text-sm)',
            color: 'var(--safe-green-text)',
            backgroundColor: 'var(--safe-green-bg)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <Icon name="check" size={STATUS_ICON_SIZE} />
          <span>
            Nessun effetto problematico: la simulazione mostra l’email così
            com’è.
          </span>
        </p>
      ) : (
        <ul style={simulationWarningsListStyle}>
          {warnings.map(warning => (
            <li
              key={warning.id}
              data-effect={warning.id}
              style={simulationWarningItemStyle}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-2)',
                  color: 'var(--safe-yellow-text)',
                  fontSize: 'var(--text-xs)',
                  fontWeight: 'var(--font-weight-bold)',
                }}
              >
                <Icon name="alert" size={STATUS_ICON_SIZE} />
                <span>{warning.label}</span>
              </div>
              <p
                style={{
                  margin: 'var(--space-1) 0 0',
                  fontSize: 'var(--text-sm)',
                  lineHeight: 1.4,
                  color: 'var(--color-primary-900)',
                }}
              >
                {warning.title}
              </p>
              <p
                style={{
                  margin: 'var(--space-1) 0 0',
                  fontSize: 'var(--text-sm)',
                  lineHeight: 1.4,
                  color: 'var(--color-primary-700)',
                }}
              >
                {warning.suggestion}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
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

interface PreflightPanelProps {
  issues: readonly PreflightIssue[];
  onGoToIssue?: (issue: PreflightIssue) => void;
}

function PreflightPanel({ issues, onGoToIssue }: PreflightPanelProps) {
  return (
    <section
      aria-labelledby="export-preflight-title"
      data-testid="export-preflight-panel"
    >
      <h3
        id="export-preflight-title"
        style={{
          margin: '0 0 var(--space-2)',
          fontSize: 'var(--text-sm)',
          fontWeight: 'var(--font-weight-semibold)',
          color: 'var(--color-primary-700)',
        }}
      >
        Controlli prima di esportare ({issues.length})
      </h3>
      {issues.length === 0 ? (
        <p
          style={{
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            padding: 'var(--space-3)',
            fontSize: 'var(--text-sm)',
            color: 'var(--safe-green-text)',
            backgroundColor: 'var(--safe-green-bg)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <Icon name="check" size={STATUS_ICON_SIZE} />
          <span>Nessun problema: l’email è pronta per l’esportazione.</span>
        </p>
      ) : (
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
          {issues.map(issue => {
            const isError = issue.severity === 'error';
            const color = isError
              ? 'var(--safe-red-text)'
              : 'var(--safe-yellow-text)';
            const background = isError
              ? 'var(--safe-red-bg)'
              : 'var(--safe-yellow-bg)';
            return (
              <li
                key={issue.id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 'var(--space-3)',
                  flexWrap: 'wrap',
                  padding: 'var(--space-2) var(--space-3)',
                  backgroundColor: background,
                  border: `1px solid ${color}`,
                  borderRadius: 'var(--radius-md)',
                }}
              >
                <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                      color,
                      fontSize: 'var(--text-xs)',
                      fontWeight: 'var(--font-weight-bold)',
                    }}
                  >
                    <Icon
                      name={isError ? 'x-circle' : 'alert'}
                      size={STATUS_ICON_SIZE}
                    />
                    <span>{isError ? 'Da sistemare' : 'Da controllare'}</span>
                  </div>
                  <p
                    style={{
                      margin: 'var(--space-1) 0 0',
                      fontSize: 'var(--text-sm)',
                      lineHeight: 1.4,
                      color: 'var(--color-primary-900)',
                      fontWeight: 'var(--font-weight-semibold)',
                    }}
                  >
                    {issue.title}
                  </p>
                  <p
                    style={{
                      margin: 'var(--space-1) 0 0',
                      fontSize: 'var(--text-sm)',
                      lineHeight: 1.4,
                      color: 'var(--color-primary-700)',
                    }}
                  >
                    {issue.suggestion}
                  </p>
                </div>
                {onGoToIssue && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onGoToIssue(issue)}
                    aria-label={`Vai al problema: ${issue.title}`}
                  >
                    <Icon name="arrow-right" size={ACTION_ICON_SIZE} />
                    <span>Vai al problema</span>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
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

interface BlockedExportCalloutProps {
  issues: ValidationIssue[];
  preflightIssues: readonly PreflightIssue[];
}

function BlockedExportCallout({
  issues,
  preflightIssues,
}: BlockedExportCalloutProps) {
  const validatorBlocking = deduplicateFriendly(
    issues.filter(issue => issue.type === 'ERROR'),
  );
  const preflightBlocking = preflightIssues
    .filter(issue => issue.severity === 'error')
    .map(issue => ({ title: issue.title, suggestion: issue.suggestion }));
  const blocking = [...validatorBlocking, ...preflightBlocking].filter(
    (friendly, index, list) =>
      list.findIndex(
        other =>
          other.title === friendly.title &&
          other.suggestion === friendly.suggestion,
      ) === index,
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
      <Icon name="x-circle" size={ACTION_ICON_SIZE} />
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
  /** Controlli pre-flight (W14): errori bloccanti e avvisi informativi. */
  preflightIssues?: readonly PreflightIssue[];
  /** Azione "Vai al problema": seleziona l'elemento o apre il pannello pagina. */
  onGoToIssue?: (issue: PreflightIssue) => void;
  busy: boolean;
  isStale: boolean;
  errorMessage: string | null;
  onReexport: () => void;
  onDownload: () => void;
  onCopy: () => Promise<void>;
  /** Se attivo e ci sono errori, copia/salvataggio sono bloccati. */
  safeOutlook?: boolean;
  /** Scarica un singolo file del pacchetto export. */
  onDownloadPackFile?: (kind: ExportPackFileKind) => void | Promise<void>;
  packBusy?: boolean;
  packError?: string | null;
  packWarnings?: readonly string[];
  /** Budget Gmail informativo (HTML + immagini) calcolato all'esportazione. */
  gmailBudget?: GmailBudgetReport | null;
  /** Evita duplicati quando il pannello toolbar mostra già il budget. */
  showGmailBudget?: boolean;
}

/* eslint-disable-next-line complexity */
export function ExportPreviewModal({
  open,
  onClose,
  html,
  status,
  issues,
  preflightIssues = EMPTY_PREFLIGHT_ISSUES,
  onGoToIssue,
  busy,
  isStale,
  errorMessage,
  onReexport,
  onDownload,
  onCopy,
  safeOutlook = false,
  onDownloadPackFile,
  packBusy = false,
  packError = null,
  packWarnings = EMPTY_PACK_WARNINGS,
  gmailBudget = null,
  showGmailBudget = true,
}: ExportPreviewModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const copyTimer = useRef<number | null>(null);
  const downloadButtonRef = useRef<HTMLButtonElement>(null);
  const confirmSaveRef = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<PreviewTab>('visual');
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [pendingUnsafeAction, setPendingUnsafeAction] =
    useState<PendingUnsafeAction | null>(null);
  const simulatedHtml = useMemo(() => buildOutlookSimulationHtml(html), [html]);
  const outlookWarnings = useMemo(
    () => collectOutlookSimulatorWarnings(html, issues),
    [html, issues],
  );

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

  // La conferma UNSAFE è un alertdialog: sposta il focus sul pulsante di
  // conferma per non lasciarlo su un controllo che sta per cambiare stato.
  useEffect(() => {
    if (pendingUnsafeAction !== null) {
      confirmSaveRef.current?.focus();
    }
  }, [pendingUnsafeAction]);

  if (!open) {
    return null;
  }

  const exportBlocked =
    isExportBlocked(issues, safeOutlook) ||
    isPreflightExportBlocked(preflightIssues, safeOutlook);
  const copyDisabled = isStale || exportBlocked;
  const downloadDisabled = isStale || busy || exportBlocked;
  const packDisabled =
    downloadDisabled || packBusy || typeof onDownloadPackFile !== 'function';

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

  const handlePackDownload = (kind: ExportPackFileKind): void => {
    if (packDisabled || !onDownloadPackFile) {
      return;
    }
    const action: PackUnsafeAction = `pack-${kind}`;
    if (status === 'UNSAFE' && pendingUnsafeAction !== action) {
      setPendingUnsafeAction(action);
      return;
    }
    setPendingUnsafeAction(null);
    onDownloadPackFile(kind);
  };

  const confirmUnsafeAction = async (): Promise<void> => {
    const action = pendingUnsafeAction;
    setPendingUnsafeAction(null);
    downloadButtonRef.current?.focus();
    if (action === 'copy') {
      await performCopy();
      return;
    }
    if (action === 'download') {
      onDownload();
      return;
    }
    if (isPackUnsafeAction(action) && onDownloadPackFile) {
      await onDownloadPackFile(packKindFromUnsafeAction(action));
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
            <IconButton
              label="Chiudi anteprima"
              icon="close"
              appearance="outline"
              onClick={onClose}
            />
          </header>

          <div style={toolbarStyle}>
            <SegmentedControl
              value={tab}
              options={PREVIEW_TAB_OPTIONS}
              onChange={setTab}
              mode="tabs"
              ariaLabel="Vista anteprima"
              size="sm"
            />
            <SegmentedControl
              value={device}
              options={DEVICE_OPTIONS}
              onChange={setDevice}
              ariaLabel="Larghezza anteprima"
              size="sm"
            />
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
              <BlockedExportCallout
                issues={issues}
                preflightIssues={preflightIssues}
              />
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
                  <Icon name="x-circle" size={ACTION_ICON_SIZE} />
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
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-3)',
                }}
              >
                {device === 'outlook-desktop' && (
                  <>
                    <p
                      data-testid="outlook-simulation-disclaimer"
                      style={simulationDisclaimerStyle}
                    >
                      <strong>
                        Simulazione approssimata di Outlook Desktop.
                      </strong>{' '}
                      Non mostra l’email esattamente come la vedrai in Outlook:
                      gli effetti non supportati vengono semplificati e le
                      immagini non caricabili diventano segnaposto.
                    </p>
                    <OutlookSimulationWarnings warnings={outlookWarnings} />
                  </>
                )}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                  }}
                >
                  <div
                    data-testid="export-preview-sheet"
                    data-device={device}
                    style={{
                      width: previewSheetWidth(device),
                      maxWidth: '100%',
                      overflow: 'hidden',
                      backgroundColor: 'var(--color-neutral-0)',
                      border: '1px solid var(--color-primary-200)',
                      borderRadius:
                        device === 'outlook-desktop'
                          ? 'var(--radius-none)'
                          : 'var(--radius-md)',
                      boxShadow:
                        device === 'outlook-desktop'
                          ? 'none'
                          : 'var(--shadow-md)',
                    }}
                  >
                    <iframe
                      id="outlook-preview"
                      title={
                        device === 'outlook-desktop'
                          ? 'Simulazione approssimata di Outlook Desktop'
                          : 'Anteprima email Outlook compilata'
                      }
                      srcDoc={
                        device === 'outlook-desktop' ? simulatedHtml : html
                      }
                      sandbox=""
                      aria-label={
                        device === 'outlook-desktop'
                          ? 'Simulazione approssimata dell’email in Outlook Desktop'
                          : 'Anteprima rendering email Outlook'
                      }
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

            {showGmailBudget && <GmailBudgetSection budget={gmailBudget} />}

            {typeof onDownloadPackFile === 'function' && (
              <section
                aria-labelledby="export-pack-title"
                data-testid="export-pack-section"
                style={packSectionStyle}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 'var(--space-2)',
                    flexWrap: 'wrap',
                  }}
                >
                  <h3 id="export-pack-title" style={packTitleStyle}>
                    Pacchetto export
                  </h3>
                  {packBusy && (
                    <span
                      role="status"
                      aria-live="polite"
                      style={{
                        fontSize: 'var(--text-xs)',
                        color: 'var(--color-primary-700)',
                      }}
                    >
                      Preparazione…
                    </span>
                  )}
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-sm)',
                    lineHeight: 1.4,
                    color: 'var(--color-primary-700)',
                  }}
                >
                  Scarica i file separatamente: HTML con immagini incluse
                  (incorporate nel file), email di prova (.eml) e istruzioni
                  (README.txt).
                </p>
                <div
                  role="group"
                  aria-labelledby="export-pack-title"
                  aria-busy={packBusy}
                  style={packActionsStyle}
                >
                  {PACK_FILE_OPTIONS.map(option => (
                    <Button
                      key={option.kind}
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        handlePackDownload(option.kind);
                      }}
                      disabled={packDisabled}
                      aria-label={option.ariaLabel}
                      title={option.title}
                      {...(exportBlocked
                        ? { 'aria-describedby': 'export-blocked-callout' }
                        : {})}
                    >
                      <Icon
                        name={packBusy ? 'spinner' : option.icon}
                        size={ACTION_ICON_SIZE}
                        {...(packBusy ? { className: 'ui-icon--spin' } : {})}
                      />
                      <span>{option.label}</span>
                    </Button>
                  ))}
                </div>
                {packError && (
                  <p
                    role="alert"
                    style={{
                      margin: 0,
                      fontSize: 'var(--text-sm)',
                      color: 'var(--safe-red-text)',
                    }}
                  >
                    {packError}
                  </p>
                )}
                {packWarnings.length > 0 && (
                  <ul
                    aria-label="Avvisi pacchetto export"
                    style={{
                      margin: 0,
                      paddingLeft: 'var(--space-5)',
                      fontSize: 'var(--text-xs)',
                      lineHeight: 1.4,
                      color: 'var(--safe-yellow-text)',
                    }}
                  >
                    {packWarnings.map(warning => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <PreflightPanel
              issues={preflightIssues}
              onGoToIssue={onGoToIssue}
            />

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
                {unsafeConfirmTitle(pendingUnsafeAction)}
              </p>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <Button variant="secondary" onClick={cancelUnsafeConfirm}>
                  {pendingUnsafeAction === 'copy' ||
                  pendingUnsafeAction === 'download'
                    ? 'Annulla salvataggio'
                    : 'Annulla'}
                </Button>
                <Button
                  ref={confirmSaveRef}
                  variant="danger"
                  onClick={confirmUnsafeAction}
                >
                  {unsafeConfirmButtonLabel(pendingUnsafeAction)}
                </Button>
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
              <Button
                variant={busy ? 'secondary' : 'primary'}
                onClick={handleReexport}
                aria-disabled={busy}
                aria-busy={busy}
                aria-label="Rigenera HTML Outlook"
              >
                {busy ? (
                  <Icon
                    name="spinner"
                    size={ACTION_ICON_SIZE}
                    className="ui-icon--spin"
                  />
                ) : (
                  <Icon name="refresh" size={ACTION_ICON_SIZE} />
                )}
                <span>{busy ? 'Compilazione…' : 'Rigenera HTML'}</span>
              </Button>
              <CopyCodeButton
                disabled={copyDisabled}
                copyState={copyState}
                onCopy={handleCopy}
                {...(exportBlocked
                  ? { describedBy: 'export-blocked-callout' }
                  : {})}
              />
              <Button
                ref={downloadButtonRef}
                variant="secondary"
                onClick={handleDownloadClick}
                disabled={downloadDisabled}
                aria-label="Scarica HTML senza immagini"
                title="Scarica l’HTML senza incorporare le immagini"
                {...(exportBlocked
                  ? { 'aria-describedby': 'export-blocked-callout' }
                  : {})}
              >
                <Icon name="download" size={ACTION_ICON_SIZE} />
                <span>Scarica HTML senza immagini</span>
              </Button>
              {typeof onDownloadPackFile === 'function' && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    handlePackDownload('eml');
                  }}
                  disabled={packDisabled}
                  aria-label="Esporta email in formato .eml"
                  title="Scarica l’email pronta da aprire o inviare (.eml)"
                  {...(exportBlocked
                    ? { 'aria-describedby': 'export-blocked-callout' }
                    : {})}
                >
                  <Icon
                    name={packBusy ? 'spinner' : 'attach'}
                    size={ACTION_ICON_SIZE}
                    {...(packBusy ? { className: 'ui-icon--spin' } : {})}
                  />
                  <span>Esporta .eml</span>
                </Button>
              )}
            </div>
            <Button
              variant="secondary"
              onClick={onClose}
              aria-label="Annulla esportazione"
            >
              Annulla
            </Button>
          </footer>
        </div>
      </div>
    </>
  );
}
