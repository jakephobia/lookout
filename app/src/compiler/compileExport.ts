/**
 * Pipeline di compilazione export con gestione errori centralizzata.
 *
 * L'ordine è importante (QA-22): prima si valida la compatibilità, poi si
 * costruisce l'HTML. Un progetto con ciclo di parentId o annidamento oltre
 * il limite non deve far crashare il pannello: l'errore viene mappato in una
 * issue `{type, code, message, fixHint}` e lo stato resta UNSAFE.
 */

import type { CanvasElement, PageSettings } from '../store/types';
import type { Project } from '../storage/types';
import { applyVmlFallback } from './vmlFallback';
import { buildEmailLayoutTree } from './emailLayoutTreeBuilder';
import { buildHtml } from './htmlBuilder';
import { buildLayoutTree } from './layoutTreeBuilder';
import {
  getGlobalStatus,
  validateHtmlString,
  validateOutlookCompatibility,
  VALIDATION_CODES,
  type ValidationCode,
} from './safeOutlookValidator';
import type { GlobalStatus, ValidationIssue } from './types';

export interface CompiledExport {
  html: string;
  status: GlobalStatus;
  issues: ValidationIssue[];
}

/** Issue che impediscono la costruzione dell'albero: l'HTML resta vuoto. */
const BLOCKING_LAYOUT_CODES = new Set<ValidationCode>([
  VALIDATION_CODES.PARENT_CYCLE,
  VALIDATION_CODES.CONTAINER_LIMIT_EXCEEDED,
]);

export function createExportProject(
  elements: CanvasElement[],
  page: PageSettings,
): Project {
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

/**
 * Mappa un errore imprevisto del compiler a una issue visibile.
 * I codici restano gli stessi del validator per non duplicare la diagnostica.
 */
export function mapCompileError(error: unknown): ValidationIssue {
  const rawMessage = error instanceof Error ? error.message : String(error);
  if (/cycle/i.test(rawMessage)) {
    return {
      elementId: 'project',
      type: 'ERROR',
      code: VALIDATION_CODES.PARENT_CYCLE,
      message:
        'Rilevato un ciclo di parentId: impossibile costruire l’albero di layout.',
      fixHint:
        'Rimuovi il riferimento circolare tra container prima di esportare.',
    };
  }
  if (/nesting|depth|maximum supported/i.test(rawMessage)) {
    return {
      elementId: 'project',
      type: 'ERROR',
      code: VALIDATION_CODES.CONTAINER_LIMIT_EXCEEDED,
      message:
        'Annidamento container oltre il limite massimo: impossibile costruire l’albero di layout.',
      fixHint:
        'Riduci i livelli di annidamento dei container prima di esportare.',
    };
  }
  return {
    elementId: 'project',
    type: 'ERROR',
    code: VALIDATION_CODES.COMPILE_FAILED,
    message:
      'Impossibile compilare l’HTML Outlook per un errore imprevisto del layout.',
    fixHint:
      'Verifica la struttura del progetto (container, parentId, dimensioni) e riprova.',
  };
}

/**
 * Compila il progetto in HTML Outlook-safe.
 * Non lancia per errori di layout noti: restituisce sempre un report.
 */
export function compileExport(
  elements: CanvasElement[],
  page: PageSettings,
): CompiledExport {
  const project = createExportProject(elements, page);
  const issues = validateOutlookCompatibility(project);
  const hasBlockingLayoutIssue = issues.some(
    issue =>
      issue.type === 'ERROR' &&
      BLOCKING_LAYOUT_CODES.has(issue.code as ValidationCode),
  );

  let html = '';
  if (!hasBlockingLayoutIssue) {
    try {
      const layoutTree = buildLayoutTree(project);
      const emailLayout = buildEmailLayoutTree(layoutTree, page.width);
      html = applyVmlFallback(buildHtml(emailLayout, page));
      issues.push(...validateHtmlString(html));
    } catch (error) {
      issues.push(mapCompileError(error));
      html = '';
    }
  }

  return {
    html,
    status: getGlobalStatus(issues),
    issues,
  };
}
