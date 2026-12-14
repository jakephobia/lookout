/* LOOKOUT — useElementDrag (Fase 6).
 *
 * Hook per il drag&drop di elementi dalla Toolbox sul Canvas.
 *
 * Flusso:
 * 1. L'utente trascina un elemento dalla Toolbox (dataTransfer con itemId).
 * 2. Il canvas gestisce dragOver/dragEnter per consentire il drop.
 * 3. Sul drop, calcola le coordinate canvas (corrette per zoom/pan) e
 *    chiama addElement nello store.
 *
 * D16: la creazione di elementi con click/drag dalla toolbar è stata
 * rimossa; gli elementi si inseriscono solo dal pannello strumenti.
 *
 * Il drag è di tipo "copy" (effetto copia): l'elemento originale resta
 * nella toolbox, una copia viene creata sul canvas.
 */

import React, { useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useProjectStore } from '../store/useProjectStore';
import {
  createElementFromToolboxItem,
  defaultTheme,
  TOOLBOX_ITEMS,
} from '../store/elementFactory';
import type { CanvasElement } from '../store/types';

export const DRAG_TYPE = 'application/lookout-toolbox-item';

interface UseElementDragOptions {
  /** Callback opzionale chiamato dopo la creazione dell'elemento. */
  onElementAdded?: (element: CanvasElement) => void;
}

export interface CanvasDropContext {
  left: number;
  top: number;
  stageX: number;
  stageY: number;
  scaleX: number;
  scaleY: number;
}

interface CanvasPoint {
  x: number;
  y: number;
}

export function getCanvasDropPoint(
  clientX: number,
  clientY: number,
  context: CanvasDropContext,
): CanvasPoint {
  const scaleX = context.scaleX || 1;
  const scaleY = context.scaleY || 1;
  return {
    x: (clientX - context.left - context.stageX) / scaleX,
    y: (clientY - context.top - context.stageY) / scaleY,
  };
}

export function useElementDrag({ onElementAdded }: UseElementDragOptions = {}) {
  const addElement = useProjectStore(state => state.addElement);
  const selectElement = useProjectStore(state => state.selectElement);

  const handleDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    },
    [],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>, context: CanvasDropContext) => {
      event.preventDefault();

      const itemId = event.dataTransfer.getData(DRAG_TYPE);
      if (!itemId) {
        return;
      }

      const item = TOOLBOX_ITEMS.find(i => i.id === itemId);
      if (!item) {
        return;
      }

      const { x, y } = getCanvasDropPoint(
        event.clientX,
        event.clientY,
        context,
      );

      const theme = defaultTheme();
      const element = createElementFromToolboxItem(
        item,
        `el-${uuidv4()}`,
        x,
        y,
        theme,
      );

      addElement(element);
      selectElement(element.id);
      onElementAdded?.(element);
    },
    [addElement, selectElement, onElementAdded],
  );

  return { handleDragOver, handleDrop, dragType: DRAG_TYPE };
}
