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
 * QA-23: la larghezza reale della pagina (`page.width`) è la sola fonte di
 * verità. `columnCount` resta un metadato della griglia; le larghezze reali,
 * offset e gap vengono calcolati da HtmlBuilder con celle spaziatrici.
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
