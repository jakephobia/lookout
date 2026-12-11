/* LOOKOUT — PageSettingsPanel (Step 2, chunk D).
 *
 * Pannello per modificare le impostazioni di pagina: larghezza, altezza,
 * colore di sfondo, griglia e safeOutlook. Le modifiche aggiornano lo store
 * Zustand via setPage (con validazione e dirty=true).
 *
 * Solo design token `var(--*)`; nessun colore, font o spaziatura hardcoded.
 * HTML semantico e accessibile: label associati, input type number/color.
 * È un pannello indipendente: non modifica PropertiesPanel.
 */

import { type ChangeEvent } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import {
  PAGE_HEIGHT_MAX,
  PAGE_HEIGHT_MIN,
  PAGE_WIDTH_MAX,
  PAGE_WIDTH_MIN,
} from '../utils/limits';
import { NumericInput } from './NumericInput';

const GRID_SIZES: { value: 5 | 10 | 20; label: string }[] = [
  { value: 5, label: '5 px' },
  { value: 10, label: '10 px' },
  { value: 20, label: '20 px' },
];

export function PageSettingsPanel() {
  const { page, setPage } = useProjectStore();

  const handleBackgroundChange = (event: ChangeEvent<HTMLInputElement>) => {
    setPage({ backgroundColor: event.currentTarget.value });
  };

  const handleGridSizeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = Number(event.currentTarget.value);
    if (value === 5 || value === 10 || value === 20) {
      setPage({ gridSize: value });
    }
  };

  const handleSafeOutlookChange = (event: ChangeEvent<HTMLInputElement>) => {
    setPage({ safeOutlook: event.currentTarget.checked });
  };

  return (
    <section
      data-testid="page-settings-panel"
      aria-label="Impostazioni pagina"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
        fontFamily: 'var(--font-ui)',
        fontSize: 'var(--text-base)',
        color: 'var(--color-primary-900)',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-3)',
        }}
      >
        <NumericInput
          id="page-width"
          label="Larghezza (px)"
          value={page.width}
          min={PAGE_WIDTH_MIN}
          max={PAGE_WIDTH_MAX}
          onChange={width => setPage({ width })}
        />

        <NumericInput
          id="page-height"
          label="Altezza (px)"
          value={page.height}
          min={PAGE_HEIGHT_MIN}
          max={PAGE_HEIGHT_MAX}
          onChange={height => setPage({ height })}
        />

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
          }}
        >
          <label
            htmlFor="page-background"
            style={{
              fontSize: 'var(--text-sm)',
              fontWeight: 600,
              color: 'var(--color-primary-700)',
            }}
          >
            Colore di sfondo
          </label>
          <input
            id="page-background"
            type="color"
            value={page.backgroundColor}
            onChange={handleBackgroundChange}
            className="lookout-control"
            style={{
              padding: 'var(--space-1) var(--space-3)',
              border: '1px solid var(--color-primary-400)',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--color-neutral-0)',
              cursor: 'pointer',
            }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
          }}
        >
          <label
            htmlFor="page-grid"
            style={{
              fontSize: 'var(--text-sm)',
              fontWeight: 600,
              color: 'var(--color-primary-700)',
            }}
          >
            Griglia
          </label>
          <select
            id="page-grid"
            value={String(page.gridSize)}
            onChange={handleGridSizeChange}
            className="lookout-control"
            style={{
              fontSize: 'var(--text-sm)',
              padding: 'var(--space-1) var(--space-3)',
              border: '1px solid var(--color-primary-400)',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--color-neutral-0)',
              color: 'var(--color-primary-900)',
            }}
          >
            {GRID_SIZES.map(size => (
              <option key={size.value} value={String(size.value)}>
                {size.label}
              </option>
            ))}
          </select>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
          }}
        >
          <input
            id="page-safe-outlook"
            type="checkbox"
            checked={page.safeOutlook}
            onChange={handleSafeOutlookChange}
            className="lookout-control"
            style={{ width: 'auto', margin: 0 }}
          />
          <label
            htmlFor="page-safe-outlook"
            style={{
              fontSize: 'var(--text-sm)',
              fontWeight: 600,
              color: 'var(--color-primary-700)',
              margin: 0,
              cursor: 'pointer',
            }}
          >
            Safe Outlook
          </label>
        </div>
      </div>
    </section>
  );
}
