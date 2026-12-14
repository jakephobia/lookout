/* LOOKOUT — ZoomGridPill (W5: pillola compatta a icone).
 *
 * Pillola in basso a destra sul canvas: zoom indietro/avanti con percentuale
 * corrente, toggle griglia a 12 colonne e toggle "Aggancia" (snap alle
 * colonne Outlook durante il drag, default ON). Lo stato arriva da
 * useProjectStore (view.zoom, view.grid, view.snapEnabled); lo zoom è
 * limitato tra 0.25 e 2 con step 0.1.
 *
 * W7: controlli migrati al mini design system interno (Button, IconButton,
 * Icon); etichette, aria-label e comportamento invariati.
 */

import { useProjectStore } from '../store/useProjectStore';
import { Button, Icon, IconButton } from './ui';

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;
const PILL_ICON_SIZE = 16;

function clampZoom(zoom: number): number {
  const rounded = Math.round(zoom * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

export function ZoomGridPill() {
  const zoom = useProjectStore(state => state.view.zoom);
  const grid = useProjectStore(state => state.view.grid);
  const snapEnabled = useProjectStore(state => state.view.snapEnabled);
  const setZoom = useProjectStore(state => state.setZoom);
  const toggleGrid = useProjectStore(state => state.toggleGrid);
  const toggleSnap = useProjectStore(state => state.toggleSnap);

  const zoomOut = () => setZoom(clampZoom(zoom - ZOOM_STEP));
  const zoomIn = () => setZoom(clampZoom(zoom + ZOOM_STEP));
  const resetZoom = () => setZoom(1);
  const atActualSize = Math.round(zoom * 100) === 100;

  return (
    <div
      className="lookout-zoom-grid-pill"
      role="group"
      aria-label="Zoom, griglia e aggancio"
    >
      <IconButton
        label="Zoom indietro"
        icon="minus"
        iconSize={PILL_ICON_SIZE}
        onClick={zoomOut}
      />
      <span
        className="lookout-zoom-grid-value ui-numeric-value"
        style={{ fontVariantNumeric: 'tabular-nums' }}
        aria-live="polite"
      >
        {Math.round(zoom * 100)}%
      </span>
      <IconButton
        label="Zoom avanti"
        icon="plus"
        iconSize={PILL_ICON_SIZE}
        onClick={zoomIn}
      />
      <IconButton
        label="Riporta zoom al 100%"
        icon="refresh"
        iconSize={PILL_ICON_SIZE}
        onClick={resetZoom}
        disabled={atActualSize}
      />
      <Button
        variant="ghost"
        size="sm"
        className="ui-pill-button"
        data-pressed={grid}
        aria-label={grid ? 'Nascondi griglia' : 'Mostra griglia'}
        aria-pressed={grid}
        title={grid ? 'Nascondi griglia' : 'Mostra griglia'}
        onClick={toggleGrid}
      >
        <Icon name="grid" size={PILL_ICON_SIZE} />
        Griglia
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="ui-pill-button"
        data-pressed={snapEnabled}
        aria-label="Aggancia"
        aria-pressed={snapEnabled}
        title={
          snapEnabled
            ? 'Aggancio alle colonne attivo'
            : 'Attiva aggancio alle colonne'
        }
        onClick={toggleSnap}
      >
        <Icon name="magnet" size={PILL_ICON_SIZE} />
        Aggancia
      </Button>
    </div>
  );
}
