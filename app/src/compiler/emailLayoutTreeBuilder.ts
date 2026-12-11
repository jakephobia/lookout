/* eslint-disable @typescript-eslint/no-use-before-define */
import type {
  LayoutNode,
  EmailLayoutNode,
  EmailTableNode,
  EmailRowNode,
} from './types';
import { groupChildrenByRow } from './rowGrouping';

const COL_WIDTH = 100;
const DEFAULT_PAGE_WIDTH = 600;

/**
 * Converte i root del layout in UNA sola tabella Outlook.
 *
 * Ogni root diventa una cella della riga corrispondente alla propria Y:
 * così elementi affiancati restano affiancati e non vengono impilati in
 * tabelle separate. I container root conservano il proprio `LayoutNode`
 * (e quindi il CSS) dentro la cella, dove HtmlBuilder renderizza la tabella
 * annidata.
 *
 * QA-23: la griglia usa la larghezza reale della pagina (`page.width`), non
 * `max(600, extents)`. La stessa width va passata a `buildHtml`: una sola
 * fonte di verità per il layout esportato.
 */
export function buildEmailLayoutTree(
  layoutTree: LayoutNode[],
  pageWidth?: number,
): EmailLayoutNode[] {
  if (layoutTree.length === 0) {
    return [];
  }

  const width =
    typeof pageWidth === 'number' && Number.isFinite(pageWidth) && pageWidth > 0
      ? Math.round(pageWidth)
      : DEFAULT_PAGE_WIDTH;
  const totalCols = Math.max(1, Math.round(width / COL_WIDTH));
  const rowsByY = groupChildrenByRow(layoutTree);
  const rows: EmailRowNode[] = rowsByY.map(rowChildren => {
    const tableNodes: EmailTableNode[] = rowChildren.map(child => ({
      node: child,
      colspan: 1,
      rowspan: 1,
    }));
    adjustColspans(tableNodes, totalCols);
    return { nodes: tableNodes };
  });

  return [
    {
      id: 'root-table',
      type: 'CONTAINER',
      rows,
      columnCount: totalCols,
    },
  ];
}

/**
 * Aggiusta i colspan basati sulla larghezza degli elementi nella riga.
 * Se un elemento è largo, occupa più colonne; la somma per riga non supera
 * mai le colonne della griglia pagina.
 */
function adjustColspans(tableNodes: EmailTableNode[], totalCols: number): void {
  let currentCol = 0;
  for (const tn of tableNodes) {
    const colSpan = Math.max(1, Math.round(tn.node.width / COL_WIDTH));
    // Non scendere a zero/negativo quando la riga è già piena: ogni cella
    // deve occupare almeno una colonna.
    tn.colspan = Math.max(1, Math.min(colSpan, totalCols - currentCol));
    currentCol += tn.colspan;
  }
}
