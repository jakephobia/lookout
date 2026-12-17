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
 * copia/salvataggio bloccati anche nella modale (isExportBlocked).
 * La UI duplicata del vecchio pannello è stata rimossa: unica sorgente UI
 * è la modale ExportPreviewModal (D25 / post-Step 9).
 * Solo design token `var(--*)`: nessun colore hardcoded.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  useProjectStore,
  getLanguageBarProjectInfo,
} from '../store/useProjectStore';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import {
  validateHtmlString,
  validateOutlookCompatibility,
  getGlobalStatus,
  isExportBlocked,
} from '../compiler/safeOutlookValidator';
import { applyVmlFallback } from '../compiler/vmlFallback';
import type { GlobalStatus, ValidationIssue } from '../compiler/types';
import { ProjectRepository } from '../storage/projectRepository';
import { buildRoundedBackgroundsWithContent } from '../utils/roundedBackground';
import type { Project } from '../storage/types';
import type { CanvasElement, LanguageCode, PageSettings } from '../store/types';
import {
  buildExportPack,
  type ExportPackFile,
  type ExportPackFileKind,
} from '../utils/exportPack';
import {
  compileMultilingualExport,
  type LanguagePageEntry,
} from '../utils/multilingualExport';
import {
  evaluateGmailBudget,
  isPreflightExportBlocked,
  runPreflight,
  type GmailBudgetReport,
  type PreflightIssue,
} from '../utils/preflight';
import { ExportPreviewModal } from './ExportPreviewModal';

const EMPTY_ISSUES: ValidationIssue[] = [];
const EMPTY_PREFLIGHT_ISSUES: readonly PreflightIssue[] = [];
const PACK_ERROR_MESSAGE =
  'Impossibile preparare il pacchetto export. Riprova.';
const NO_COMPILABLE_PAGES_MESSAGE =
  'Nessuna pagina lingua compilabile: controlla i contenuti delle lingue visibili.';

interface CompiledOutput {
  html: string;
  status: GlobalStatus;
  issues: ValidationIssue[];
  preflight: PreflightIssue[];
  budget: GmailBudgetReport;
  elementsRef: CanvasElement[];
  pageRef: PageSettings;
  warnings: string[];
  safeOutlook: boolean;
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
  const { backgrounds: roundedBackgrounds, compositeIds } =
    buildRoundedBackgroundsWithContent(elements);
  const layoutTree = buildLayoutTree(project, {
    roundedBackgrounds,
    compositeBackgroundIds: compositeIds,
  });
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
    warnings: [],
    safeOutlook: page.safeOutlook,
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

interface ExportPanelProps {
  exportSignal?: number;
  /** Compatibilità con App: la toolbar duplicata non esiste più. */
  showToolbar?: boolean;
}

interface ExportDerivedState {
  isStale: boolean;
  exportBlocked: boolean;
}

function deriveExportState(
  output: CompiledOutput | null,
  elements: CanvasElement[],
  page: PageSettings,
): ExportDerivedState {
  const isStale = Boolean(
    output && (output.elementsRef !== elements || output.pageRef !== page),
  );
  // W6/W14: con safeOutlook attivo (valore usato per l'ultimo output) ed
  // errori bloccanti (validator Outlook o pre-flight), l'export è fermo
  // finché il progetto non cambia. Gli avvisi restano informativi.
  const validatorBlocked = Boolean(
    output && !isStale && isExportBlocked(output.issues, output.safeOutlook),
  );
  const preflightBlocked = Boolean(
    output &&
    !isStale &&
    isPreflightExportBlocked(output.preflight, output.safeOutlook),
  );
  return {
    isStale,
    exportBlocked: validatorBlocked || preflightBlocked,
  };
}

interface PreviewModalData {
  html: string;
  status: GlobalStatus;
  issues: ValidationIssue[];
  preflightIssues: readonly PreflightIssue[];
  safeOutlook: boolean;
  gmailBudget: GmailBudgetReport | null;
}

function buildPreviewModalData(
  output: CompiledOutput | null,
  page: PageSettings,
): PreviewModalData {
  if (!output) {
    return {
      html: '',
      status: 'SAFE',
      issues: EMPTY_ISSUES,
      preflightIssues: EMPTY_PREFLIGHT_ISSUES,
      safeOutlook: page.safeOutlook,
      gmailBudget: null,
    };
  }
  return {
    html: output.html,
    status: output.status,
    issues: output.issues,
    preflightIssues: output.preflight,
    safeOutlook: output.safeOutlook,
    gmailBudget: output.budget,
  };
}

export function ExportPanel({ exportSignal }: ExportPanelProps) {
  const elements = useProjectStore(state => state.elements);
  const page = useProjectStore(state => state.page);
  const languagePages = useProjectStore(state => state.languagePages);
  const activeLanguage = useProjectStore(state => state.activeLanguage);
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

  const { isStale, exportBlocked } = deriveExportState(output, elements, page);
  const previewData = buildPreviewModalData(output, page);

  const handleExport = useCallback(() => {
    const languageBarInfo = getLanguageBarProjectInfo({
      elements,
      languagePages,
    });
    if (
      (!languageBarInfo.hasLanguageBar && elements.length === 0) ||
      busy ||
      exportBlocked
    ) {
      return;
    }
    setBusy(true);
    setExportError(null);
    // Un frame per permettere alla UI di mostrare lo stato busy.
    exportTimer.current = window.setTimeout(() => {
      const compileMultilingual = async (): Promise<CompiledOutput> => {
        const visibleLanguages = languageBarInfo.languages;
        const missingLanguages: LanguageCode[] = [];
        const pages: LanguagePageEntry[] = [];
        for (const lang of visibleLanguages) {
          if (lang === activeLanguage) {
            pages.push({ language: lang, elements, page });
            continue;
          }
          const saved = languagePages[lang];
          if (!saved) {
            missingLanguages.push(lang);
            continue;
          }
          pages.push({
            language: lang,
            elements: saved.elements,
            page: saved.page,
          });
        }
        const allElements = pages.flatMap(entry => entry.elements);
        const allPageSettings = pages.map(entry => entry.page);
        const [assetBytesById, images] = await Promise.all([
          resolveAssetBytes(allElements),
          resolveProjectPackImages(allElements),
        ]);
        const combined = compileMultilingualExport(pages, {
          images,
          missingLanguages,
          languageBarConfig: languageBarInfo.config,
        });
        if (!combined.html) {
          throw new Error(NO_COMPILABLE_PAGES_MESSAGE);
        }
        const pageIssues = combined.pages.flatMap(compiled =>
          compiled.issues.map(issue => ({
            ...issue,
            message: `[${compiled.language}] ${issue.message}`,
          })),
        );
        const combinedIssues = validateHtmlString(combined.html).map(issue => ({
          ...issue,
          message: `[combinato] ${issue.message}`,
        }));
        const partialIssues: ValidationIssue[] = visibleLanguages
          .filter(lang => !combined.includedLanguages.includes(lang))
          .map(lang => ({
            elementId: 'project',
            type: 'WARNING',
            code: 'MULTILINGUAL_PARTIAL',
            message: `Lingua ${lang}: pagina mancante o vuota, la sezione non è inclusa nell’export.`,
            fixHint:
              'Aggiungi i contenuti per questa lingua oppure nascondila dalla barra della lingua.',
          }));
        const issues = [...pageIssues, ...combinedIssues, ...partialIssues];
        return {
          html: combined.html,
          status: getGlobalStatus(issues),
          issues,
          preflight: runPreflight({
            elements: allElements,
            page,
            html: combined.html,
            assetBytesById,
          }),
          budget: evaluateGmailBudget({
            elements: allElements,
            html: combined.html,
            assetBytesById,
          }),
          elementsRef: elements,
          pageRef: page,
          warnings: combined.warnings,
          safeOutlook: allPageSettings.every(entry => entry.safeOutlook),
        };
      };
      const task = languageBarInfo.hasLanguageBar
        ? compileMultilingual()
        : resolveAssetBytes(elements).then(assetBytesById =>
            compileProject(elements, page, assetBytesById),
          );
      task
        .then(nextOutput => {
          setOutput(nextOutput);
          setPackError(null);
          setPackWarnings([]);
          setModalOpen(true);
        })
        .catch((error: unknown) => {
          console.error('Export failed:', error);
          setOutput(null);
          setModalOpen(false);
          setExportError(
            error instanceof Error &&
              error.message === NO_COMPILABLE_PAGES_MESSAGE
              ? NO_COMPILABLE_PAGES_MESSAGE
              : 'Impossibile compilare l’HTML Outlook. Riprova.',
          );
        })
        .finally(() => {
          setBusy(false);
        });
    }, 0);
  }, [elements, page, languagePages, activeLanguage, busy, exportBlocked]);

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
        const languageBarInfo = getLanguageBarProjectInfo({
          elements,
          languagePages,
        });
        const pack = buildExportPack({
          elements,
          page,
          images,
          projectName,
          warnings: output.warnings,
          ...(languageBarInfo.hasLanguageBar && output
            ? { html: output.html }
            : {}),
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
    [
      output,
      isStale,
      exportBlocked,
      packBusy,
      elements,
      page,
      languagePages,
      projectName,
    ],
  );

  const handleClose = useCallback(() => {
    setModalOpen(false);
  }, []);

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

  return (
    <ExportPreviewModal
      open={modalOpen && output !== null}
      onClose={handleClose}
      html={previewData.html}
      status={previewData.status}
      issues={previewData.issues}
      preflightIssues={previewData.preflightIssues}
      onGoToIssue={handleGoToIssue}
      busy={busy}
      isStale={isStale}
      errorMessage={exportError}
      onReexport={handleExport}
      onDownload={handleDownload}
      onCopy={handleCopy}
      safeOutlook={previewData.safeOutlook}
      onDownloadPackFile={handleDownloadPackFile}
      packBusy={packBusy}
      packError={packError}
      packWarnings={packWarnings}
      gmailBudget={previewData.gmailBudget}
    />
  );
}
