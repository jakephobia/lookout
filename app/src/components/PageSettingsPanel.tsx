/* LOOKOUT — PageSettingsPanel (Step 2, chunk D).
 *
 * Pannello per modificare le impostazioni di pagina: larghezza, altezza,
 * colore di sfondo, griglia e safeOutlook. Le modifiche aggiornano lo store
 * Zustand via setPage (con validazione e dirty=true).
 *
 * Solo design token `var(--*)`; nessun colore, font o spaziatura hardcoded.
 * HTML semantico e accessibile: label associati, input numerici e ColorPicker.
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
import { parseColorToHex } from '../utils/color';
import { ColorPicker } from './ColorPicker';
import { NumericInput } from './NumericInput';
import { Select, type SelectOption } from './ui';

const GRID_SIZES: { value: 5 | 10 | 20; label: string }[] = [
  { value: 5, label: '5 px' },
  { value: 10, label: '10 px' },
  { value: 20, label: '20 px' },
];

const GRID_OPTIONS: readonly SelectOption[] = GRID_SIZES.map(size => ({
  value: String(size.value),
  label: size.label,
}));

const DEFAULT_PAGE_BACKGROUND = '#ffffff';

export function PageSettingsPanel() {
  const { page, setPage } = useProjectStore();
  const backgroundHex =
    parseColorToHex(page.backgroundColor) ?? DEFAULT_PAGE_BACKGROUND;
  const forceLightTheme = page.forceLightTheme ?? true;

  const handleGridSizeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = Number(event.currentTarget.value);
    if (value === 5 || value === 10 || value === 20) {
      setPage({ gridSize: value });
    }
  };

  const handleSafeOutlookChange = (event: ChangeEvent<HTMLInputElement>) => {
    setPage({ safeOutlook: event.currentTarget.checked });
  };

  // W14: campo additivo PageSettings.forceLightTheme (default true). Lo store
  // non ha ancora un'azione dedicata per questo campo: aggiorniamo con una
  // copia immutabile della pagina, senza mutare lo stato.
  const handleForceLightThemeChange = (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const checked = event.currentTarget.checked;
    useProjectStore.setState(state => ({
      page: { ...state.page, forceLightTheme: checked },
      dirty: true,
    }));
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

        <ColorPicker
          id="page-background"
          label="Sfondo pagina"
          value={backgroundHex}
          onChange={hex => setPage({ backgroundColor: hex })}
        />

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
          }}
        >
          <label htmlFor="page-grid" className="ui-field-label">
            Dimensione griglia
          </label>
          <Select
            id="page-grid"
            options={GRID_OPTIONS}
            value={String(page.gridSize)}
            onChange={handleGridSizeChange}
            block
          />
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
            className="ui-checkbox"
          />
          <label
            htmlFor="page-safe-outlook"
            style={{
              fontSize: 'var(--text-sm)',
              fontWeight: 'var(--font-weight-semibold)',
              color: 'var(--color-primary-700)',
              margin: 0,
              cursor: 'pointer',
            }}
          >
            Safe Outlook
          </label>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
            }}
          >
            <input
              id="page-force-light-theme"
              type="checkbox"
              checked={forceLightTheme}
              onChange={handleForceLightThemeChange}
              aria-describedby="page-force-light-theme-note"
              className="ui-checkbox"
            />
            <label
              htmlFor="page-force-light-theme"
              style={{
                fontSize: 'var(--text-sm)',
                fontWeight: 'var(--font-weight-semibold)',
                color: 'var(--color-primary-700)',
                margin: 0,
                cursor: 'pointer',
              }}
            >
              Forza tema chiaro nell’email (best effort)
            </label>
          </div>
          <p
            id="page-force-light-theme-note"
            style={{
              margin: 0,
              fontSize: 'var(--text-xs)',
              lineHeight: 1.4,
              color: 'var(--color-primary-500)',
            }}
          >
            Outlook desktop di solito rispetta i colori scelti; Gmail e Apple
            Mail possono invertirli.
          </p>
        </div>
      </div>
    </section>
  );
}
