/* LOOKOUT — ZoomGridPill (W5: pillola compatta a icone).
 *
 * Pillola in basso a destra sul canvas: zoom indietro/avanti con percentuale
 * corrente, toggle griglia a 12 colonne e toggle "Aggancia" (snap alle
 * colonne Outlook durante il drag, default ON). Lo stato arriva da
 * useProjectStore (view.zoom, view.grid, view.snapEnabled); lo zoom è
 * limitato tra 0.25 e 2 con step 0.1.
 */

import type { CSSProperties, ReactNode } from 'react';
import { useProjectStore } from '../store/useProjectStore';

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;

function clampZoom(zoom: number): number {
  const rounded = Math.round(zoom * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

const pillButtonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'var(--space-1)',
  padding: 'var(--space-1) var(--space-2)',
  font: 'inherit',
  fontSize: 'var(--text-sm)',
  color: 'var(--color-primary-700)',
  backgroundColor: 'transparent',
  border: '1px solid var(--color-primary-200)',
  borderRadius: 'var(--radius-pill)',
  cursor: 'pointer',
};

const pressedButtonStyle: CSSProperties = {
  backgroundColor: 'var(--color-accent-100)',
  borderColor: 'var(--color-accent-600)',
  color: 'var(--color-accent-600)',
};

interface PillIconProps {
  children: ReactNode;
}

function PillIcon({ children }: PillIconProps) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

function MinusIcon() {
  return (
    <PillIcon>
      <path d="M5 12h14" />
    </PillIcon>
  );
}

function PlusIcon() {
  return (
    <PillIcon>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </PillIcon>
  );
}

function GridIcon() {
  return (
    <PillIcon>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18" />
      <path d="M15 3v18" />
      <path d="M3 9h18" />
      <path d="M3 15h18" />
    </PillIcon>
  );
}

function MagnetIcon() {
  return (
    <PillIcon>
      <path d="M7 3v8a5 5 0 0 0 10 0V3" />
      <path d="M7 3h3" />
      <path d="M14 3h3" />
      <path d="M7 8h3" />
      <path d="M14 8h3" />
    </PillIcon>
  );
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

  return (
    <div
      className="lookout-zoom-grid-pill"
      role="group"
      aria-label="Zoom, griglia e aggancio"
    >
      <button
        type="button"
        className="lookout-control"
        style={pillButtonStyle}
        aria-label="Zoom indietro"
        title="Zoom indietro"
        onClick={zoomOut}
      >
        <MinusIcon />
      </button>
      <span
        className="lookout-zoom-grid-value"
        style={{ fontVariantNumeric: 'tabular-nums' }}
        aria-live="polite"
      >
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        className="lookout-control"
        style={pillButtonStyle}
        aria-label="Zoom avanti"
        title="Zoom avanti"
        onClick={zoomIn}
      >
        <PlusIcon />
      </button>
      <button
        type="button"
        className="lookout-control"
        style={
          grid ? { ...pillButtonStyle, ...pressedButtonStyle } : pillButtonStyle
        }
        aria-label={grid ? 'Nascondi griglia' : 'Mostra griglia'}
        aria-pressed={grid}
        title={grid ? 'Nascondi griglia' : 'Mostra griglia'}
        onClick={toggleGrid}
      >
        <GridIcon />
        Griglia
      </button>
      <button
        type="button"
        className="lookout-control"
        style={
          snapEnabled
            ? { ...pillButtonStyle, ...pressedButtonStyle }
            : pillButtonStyle
        }
        aria-label="Aggancia"
        aria-pressed={snapEnabled}
        title={
          snapEnabled
            ? 'Aggancio alle colonne attivo'
            : 'Attiva aggancio alle colonne'
        }
        onClick={toggleSnap}
      >
        <MagnetIcon />
        Aggancia
      </button>
    </div>
  );
}
