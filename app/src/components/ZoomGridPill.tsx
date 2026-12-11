/* LOOKOUT — ZoomGridPill (Fase 3).
 *
 * Pillola in basso a destra sul canvas: zoom indietro/avanti con percentuale
 * corrente e toggle griglia. Lo stato arriva da useProjectStore (view.zoom,
 * view.grid); lo zoom è limitato tra 0.25 e 2 con step 0.1.
 */

import { useProjectStore } from '../store/useProjectStore';

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;

function clampZoom(zoom: number): number {
  const rounded = Math.round(zoom * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

export function ZoomGridPill() {
  const zoom = useProjectStore(state => state.view.zoom);
  const grid = useProjectStore(state => state.view.grid);
  const setZoom = useProjectStore(state => state.setZoom);
  const toggleGrid = useProjectStore(state => state.toggleGrid);

  const zoomOut = () => setZoom(clampZoom(zoom - ZOOM_STEP));
  const zoomIn = () => setZoom(clampZoom(zoom + ZOOM_STEP));

  return (
    <div
      className="lookout-zoom-grid-pill"
      role="group"
      aria-label="Zoom e griglia"
    >
      <button
        type="button"
        className="lookout-control"
        aria-label="Zoom indietro"
        onClick={zoomOut}
      >
        −
      </button>
      <span className="lookout-zoom-grid-value" aria-live="polite">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        className="lookout-control"
        aria-label="Zoom avanti"
        onClick={zoomIn}
      >
        +
      </button>
      <button
        type="button"
        className="lookout-control"
        aria-label={grid ? 'Nascondi griglia' : 'Mostra griglia'}
        aria-pressed={grid}
        onClick={toggleGrid}
      >
        Griglia
      </button>
    </div>
  );
}
