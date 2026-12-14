/* LOOKOUT — W20 (D19): maniglia per regolare l'altezza della pagina.
 *
 * Overlay DOM ancorato al bordo inferiore del foglio (non al contenuto Konva),
 * così resta attaccato alla pagina a ogni zoom. Il trascinamento lavora in
 * coordinate schermo e viene convertito in px pagina con lo zoom corrente;
 * l'altezza salvata passa da `setPage`, come i pannelli delle impostazioni.
 */

/* eslint-disable jsx-a11y/no-noninteractive-tabindex --
 * Il "window splitter" dell'ARIA APG è un separatore focusabile per progetto
 * (role="separator" + aria-valuenow, regolabile da tastiera). */
/* eslint-disable jsx-a11y/no-noninteractive-element-interactions --
 * Stesse motivazioni: drag e frecce sono il comportamento del widget. */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useProjectStore } from '../store/useProjectStore';
import {
  PAGE_HEIGHT_KEY_STEP,
  PAGE_HEIGHT_KEY_STEP_LARGE,
  clampPageHeightTarget,
  getPageHeightAfterKey,
  getPageHeightFromPointer,
  getPageHeightLimits,
} from './pageHeight';

interface PageHeightHandleProps {
  /** Zoom corrente della pagina (1 = 100%). */
  zoom: number;
  /** Distanza in px dal bordo superiore del foglio al bordo inferiore visivo. */
  bottomOffsetPx: number;
}

interface DragState {
  pointerId: number;
  startClientY: number;
  startHeight: number;
}

export function PageHeightHandle({
  zoom,
  bottomOffsetPx,
}: PageHeightHandleProps) {
  const pageHeight = useProjectStore(state => state.page.height);
  const elements = useProjectStore(state => state.elements);
  const setPage = useProjectStore(state => state.setPage);

  const [dragging, setDragging] = useState(false);
  const dragStateRef = useRef<DragState | null>(null);

  const limits = useMemo(() => getPageHeightLimits(elements), [elements]);
  // Se la pagina arriva da fuori già più corta del contenuto, il limite
  // inferiore effettivo resta l'altezza corrente (mai allungare accorciando).
  const effectiveMin = Math.min(limits.min, pageHeight);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      dragStateRef.current = {
        pointerId: event.pointerId,
        startClientY: event.clientY,
        startHeight: pageHeight,
      };
      setDragging(true);
    },
    [pageHeight],
  );

  useEffect(() => {
    if (!dragging) {
      return;
    }
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }
      const height = getPageHeightFromPointer({
        startHeight: drag.startHeight,
        deltaClientY: event.clientY - drag.startClientY,
        zoom,
        elements,
      });
      // `setPage` non fa nulla se l'altezza è invariata (niente dirty inutile).
      setPage({ height });
    };
    const stopDragging = (event: PointerEvent) => {
      const drag = dragStateRef.current;
      if (drag && drag.pointerId !== event.pointerId) {
        return;
      }
      dragStateRef.current = null;
      setDragging(false);
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
    };
  }, [dragging, zoom, elements, setPage]);

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey
        ? PAGE_HEIGHT_KEY_STEP_LARGE
        : PAGE_HEIGHT_KEY_STEP;
      let target: number | null = null;
      if (event.key === 'ArrowUp') {
        target = getPageHeightAfterKey({
          current: pageHeight,
          delta: -step,
          elements,
        });
      } else if (event.key === 'ArrowDown') {
        target = getPageHeightAfterKey({
          current: pageHeight,
          delta: step,
          elements,
        });
      } else if (event.key === 'Home') {
        target = clampPageHeightTarget({
          target: limits.min,
          current: pageHeight,
          elements,
        });
      } else if (event.key === 'End') {
        target = limits.max;
      }
      if (target === null) {
        return;
      }
      event.preventDefault();
      setPage({ height: target });
    },
    [elements, limits, pageHeight, setPage],
  );

  return (
    <div
      className="lookout-page-height-handle"
      style={{ top: `${bottomOffsetPx}px` }}
      role="separator"
      aria-label="Altezza pagina"
      aria-orientation="horizontal"
      aria-valuenow={pageHeight}
      aria-valuemin={effectiveMin}
      aria-valuemax={limits.max}
      aria-valuetext={`${pageHeight} px`}
      tabIndex={0}
      data-testid="page-height-handle"
      data-dragging={String(dragging)}
      title="Trascina per cambiare l'altezza della pagina"
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
    >
      <svg
        className="lookout-page-height-grip"
        width="24"
        height="8"
        viewBox="0 0 24 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M4 2h16" />
        <path d="M7 6h10" />
      </svg>
    </div>
  );
}
