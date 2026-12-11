/* LOOKOUT — PropertiesPanel (Fase 3, componente 5).
 *
 * Pannello laterale destro con 4 schede: Design, Layout, Effects, Advanced.
 * Ogni scheda organizza le proprietà in sezioni collassabili accessibili
 * (InspectorSection); i campi numerici usano NumericInput.
 *
 * Ogni proprietà è mappata 1:1 a inline CSS editor-side tramite
 * elementCss.ts (ELEMENT_CSS_MAP). L'export Outlook (Fase 8) applica una
 * whitelist separata: questo mapping non è, da solo, Outlook-safe.
 *
 * Si attiva quando un elemento è selezionato. Le modifiche aggiornano lo
 * store Zustand via updateElement (con undo/redo automatico).
 * Lo stato di compatibilità Outlook dell'elemento viene calcolato con il
 * validator reale (validateElement) per il badge SAFE/PARTIAL/UNSAFE.
 *
 * Solo design token `var(--*)`; nessun colore hardcoded.
 */

import {
  useCallback,
  useMemo,
  useState,
  type CSSProperties,
  type ChangeEvent,
} from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useProjectStore } from '../store/useProjectStore';
import {
  createContainerElement,
  createTextElement,
  defaultTheme,
} from '../store/elementFactory';
import {
  MAX_NESTING_LEVEL,
  NESTING_WARNING_LEVEL,
  type CanvasElement,
  type NestingStatus,
} from '../store/types';
import {
  ELEMENT_CSS_MAP,
  elementToInlineCss,
  inlineCssString,
  type CssPropertyMapping,
} from '../utils/elementCss';
import {
  getGlobalStatus,
  validateElement,
} from '../compiler/safeOutlookValidator';
import type { GlobalStatus } from '../compiler/types';
import { NumericInput } from './NumericInput';
import { InspectorSection } from './InspectorSection';
import { OutlookBadge, type OutlookStatus } from './OutlookBadge';

export type TabId = 'design' | 'layout' | 'effects' | 'advanced';

const TABS: Record<TabId, string> = {
  design: 'Design',
  layout: 'Layout',
  effects: 'Effetti',
  advanced: 'Avanzate',
};

const LAYOUT_PROPS = new Set(['width', 'height', 'x', 'y', 'zIndex']);

const DESIGN_PROPS = new Set([
  'fill',
  'stroke',
  'strokeWidth',
  'borderStyle',
  'cornerRadius',
  'opacity',
  'color',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'textAlign',
  'lineHeight',
  'letterSpacing',
]);

const EFFECTS_PROPS = new Set(['rotation', 'visible', 'locked']);
const NUMERIC_PROPS = new Set([
  'width',
  'height',
  'x',
  'y',
  'zIndex',
  'rotation',
  'strokeWidth',
  'cornerRadius',
  'opacity',
  'fontSize',
  'lineHeight',
  'letterSpacing',
]);
const BOOLEAN_PROPS = new Set(['visible', 'locked']);

/* Suddivisione delle schede in sezioni collassabili. */
const TYPOGRAPHY_PROPS = new Set([
  'color',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'textAlign',
  'lineHeight',
  'letterSpacing',
]);
const FILL_BORDER_PROPS = new Set([
  'fill',
  'stroke',
  'strokeWidth',
  'borderStyle',
  'cornerRadius',
  'opacity',
]);
const POSITION_PROPS = new Set(['x', 'y', 'width', 'height', 'zIndex']);
const POSITION_ORDER: readonly string[] = [
  'x',
  'y',
  'width',
  'height',
  'zIndex',
];

const ELEMENT_TYPE_LABELS: Record<CanvasElement['type'], string> = {
  TEXT: 'Testo',
  IMAGE: 'Immagine',
  SHAPE: 'Forma',
  BUTTON: 'Pulsante',
  DIVIDER: 'Divisore',
  GROUP: 'Gruppo',
  CONTAINER: 'Container',
};

const OUTLOOK_BADGE_STATUS: Record<GlobalStatus, OutlookStatus> = {
  SAFE: 'safe',
  PARTIAL: 'partial',
  UNSAFE: 'unsafe',
};

const OUTLOOK_DESCRIPTION: Record<GlobalStatus, string> = {
  SAFE: 'Nessun problema rilevato per Outlook Desktop.',
  PARTIAL:
    'Compatibile con fallback VML: controlla gli avvisi prima di esportare.',
  UNSAFE: 'Ci sono errori bloccanti: correggili prima di esportare.',
};

const ACTION_BUTTON_STYLE: CSSProperties = {
  padding: 'var(--space-1) var(--space-2)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
  color: 'var(--color-primary-900)',
  backgroundColor: 'var(--color-primary-100)',
  border: 'var(--border-width-1) solid var(--color-primary-200)',
  borderRadius: 'var(--radius-md)',
  cursor: 'pointer',
  transition: 'var(--transition-bg), var(--transition-border)',
  outlineOffset: '2px',
};

const PANEL_ROOT_STYLE: CSSProperties = {
  width: '100%',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-3)',
};

const EMPTY_MESSAGE_STYLE: CSSProperties = {
  margin: 0,
  padding: 'var(--space-6) var(--space-4)',
  textAlign: 'center',
  color: 'var(--color-primary-500)',
  fontSize: 'var(--text-sm)',
  lineHeight: 1.5,
};

const TAB_BAR_STYLE: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-1)',
  borderBottom: 'var(--border-width-1) solid var(--color-primary-200)',
};

const TYPE_PILL_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '2px var(--space-2)',
  borderRadius: 'var(--radius-pill)',
  backgroundColor: 'var(--color-primary-100)',
  color: 'var(--color-primary-700)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
};

const FIELD_LABEL_STYLE: CSSProperties = {
  display: 'block',
  marginBottom: 'var(--space-1)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
  color: 'var(--color-primary-700)',
};

const INPUT_STYLE: CSSProperties = {
  width: '100%',
  padding: 'var(--space-1) var(--space-2)',
  fontSize: 'var(--text-sm)',
  borderRadius: 'var(--radius-md)',
  border: 'var(--border-width-1) solid var(--color-primary-300)',
  backgroundColor: 'var(--color-neutral-0)',
  color: 'var(--color-primary-900)',
  boxSizing: 'border-box',
  outlineOffset: '2px',
  transition: 'var(--transition-border), var(--transition-bg)',
};

const CHECKBOX_STYLE: CSSProperties = {
  width: 'auto',
  margin: 0,
  accentColor: 'var(--color-accent-600)',
  outlineOffset: '2px',
};

const HINT_STYLE: CSSProperties = {
  marginTop: '2px',
  fontSize: 'var(--text-xs)',
  color: 'var(--color-primary-500)',
};

const NOTE_STYLE: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xs)',
  lineHeight: 1.5,
  color: 'var(--color-primary-500)',
};

interface NumericConfig {
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
}

const NUMERIC_CONFIG: Partial<Record<keyof CanvasElement, NumericConfig>> = {
  x: { unit: 'px' },
  y: { unit: 'px' },
  width: { unit: 'px', min: 1 },
  height: { unit: 'px', min: 1 },
  zIndex: { step: 1 },
  rotation: { unit: '°', min: 0, max: 360 },
  strokeWidth: { unit: 'px', min: 0 },
  cornerRadius: { unit: 'px', min: 0 },
  opacity: { min: 0, max: 1, step: 0.05 },
  fontSize: { unit: 'px', min: 1 },
  lineHeight: { min: 0, step: 0.1 },
  letterSpacing: { unit: 'px' },
};

export function mappingByTab(): Record<TabId, CssPropertyMapping[]> {
  const byTab: Record<TabId, CssPropertyMapping[]> = {
    design: [],
    layout: [],
    effects: [],
    advanced: [],
  };

  for (const mapping of ELEMENT_CSS_MAP) {
    const prop = String(mapping.elementProperty);
    if (LAYOUT_PROPS.has(prop)) {
      byTab.layout.push(mapping);
    } else if (DESIGN_PROPS.has(prop)) {
      byTab.design.push(mapping);
    } else if (EFFECTS_PROPS.has(prop)) {
      byTab.effects.push(mapping);
    } else if (prop === 'fit') {
      byTab.advanced.push(mapping);
    }
  }

  return byTab;
}

function tabButtonStyle(isActive: boolean): CSSProperties {
  return {
    flex: '1 1 0',
    padding: 'var(--space-2) var(--space-1)',
    fontSize: 'var(--text-xs)',
    fontWeight: 'var(--font-weight-semibold)',
    color: isActive ? 'var(--color-primary-900)' : 'var(--color-primary-500)',
    backgroundColor: 'transparent',
    border: 'none',
    borderBottom: isActive
      ? '2px solid var(--color-accent-600)'
      : '2px solid transparent',
    cursor: 'pointer',
    outlineOffset: '2px',
    transition: 'var(--transition-color), var(--transition-border)',
  };
}

interface PropertyRowProps {
  mapping: CssPropertyMapping;
  element: CanvasElement;
  onChange: (
    property: keyof CanvasElement,
    value: string | number | boolean,
  ) => void;
}

function PropertyRow({ mapping, element, onChange }: PropertyRowProps) {
  const prop = mapping.elementProperty;
  const rawValue = element[prop];
  const isBoolean = BOOLEAN_PROPS.has(String(prop));
  const isNumeric = NUMERIC_PROPS.has(String(prop));
  const inputId = `element-property-${String(prop)}`;
  const disabled = element.locked && prop !== 'locked';

  if (isNumeric) {
    const config = NUMERIC_CONFIG[prop];
    const numericValue =
      typeof rawValue === 'number' && Number.isFinite(rawValue) ? rawValue : 0;
    return (
      <div style={{ marginBottom: 'var(--space-2)' }}>
        <NumericInput
          id={inputId}
          label={String(prop)}
          value={numericValue}
          unit={config?.unit}
          min={config?.min}
          max={config?.max}
          step={config?.step}
          disabled={disabled}
          onChange={value => onChange(prop, value)}
        />
        <div style={HINT_STYLE}>→ {mapping.cssProperty}</div>
      </div>
    );
  }

  if (isBoolean) {
    return (
      <div style={{ marginBottom: 'var(--space-2)' }}>
        <label htmlFor={inputId} style={FIELD_LABEL_STYLE}>
          {String(prop)}
        </label>
        <input
          id={inputId}
          aria-label={String(prop)}
          type="checkbox"
          checked={Boolean(rawValue)}
          onChange={event => onChange(prop, event.target.checked)}
          disabled={disabled}
          className="lookout-control"
          style={CHECKBOX_STYLE}
        />
        <div style={HINT_STYLE}>→ {mapping.cssProperty}</div>
      </div>
    );
  }

  const value =
    rawValue === null || typeof rawValue === 'undefined'
      ? ''
      : String(rawValue);

  return (
    <div style={{ marginBottom: 'var(--space-2)' }}>
      <label htmlFor={inputId} style={FIELD_LABEL_STYLE}>
        {String(prop)}
      </label>
      <input
        id={inputId}
        aria-label={prop === 'textAlign' ? 'Allineamento testo' : String(prop)}
        type="text"
        value={value}
        onChange={event => onChange(prop, event.target.value)}
        disabled={disabled}
        className="lookout-control"
        style={INPUT_STYLE}
      />
      <div style={HINT_STYLE}>→ {mapping.cssProperty}</div>
    </div>
  );
}

interface PropertiesPanelProps {
  element: CanvasElement | null;
}

interface PropertyContentRowProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

function PropertyContentRow({
  label,
  value,
  onChange,
  disabled = false,
}: PropertyContentRowProps) {
  const inputId = `element-content-${label}`;
  return (
    <div style={{ marginBottom: 'var(--space-2)' }}>
      <label htmlFor={inputId} style={FIELD_LABEL_STYLE}>
        {label}
      </label>
      <input
        id={inputId}
        aria-label={label}
        type="text"
        value={value}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          onChange(event.target.value)
        }
        disabled={disabled}
        className="lookout-control"
        style={INPUT_STYLE}
      />
    </div>
  );
}

// La complessità deriva dai rami delle 4 schede e dai controlli di contenuto;
// il componente resta una vista dichiarativa sullo store.
// eslint-disable-next-line complexity
export function PropertiesPanel({ element }: PropertiesPanelProps) {
  const {
    updateElement,
    promoteToContainer,
    addChildToContainer,
    getElementDepth,
    selectElement,
  } = useProjectStore();
  const [activeTab, setActiveTab] = useState<TabId>('design');
  const [nestingFeedback, setNestingFeedback] = useState<{
    status: NestingStatus;
    message: string;
  } | null>(null);
  const byTab = useMemo(() => mappingByTab(), []);
  const depth = element ? getElementDepth(element.id) : 0;

  const applicableMappings = useMemo(() => {
    if (!element) {
      return [];
    }
    return byTab[activeTab].filter(mapping => {
      if (!mapping.appliesTo) {
        return true;
      }
      return mapping.appliesTo(element);
    });
  }, [element, byTab, activeTab]);

  const outlook = useMemo((): {
    status: GlobalStatus;
    issues: ReturnType<typeof validateElement>;
  } => {
    if (!element) {
      return { status: 'SAFE', issues: [] };
    }
    const issues = validateElement(element);
    return { status: getGlobalStatus(issues), issues };
  }, [element]);

  const handlePropertyChange = useCallback(
    (property: keyof CanvasElement, value: string | number | boolean) => {
      if (!element) {
        return;
      }
      updateElement(element.id, {
        [property]: value,
      } as Partial<CanvasElement>);
    },
    [element, updateElement],
  );

  const handlePromoteToContainer = useCallback(() => {
    if (!element) {
      return;
    }
    promoteToContainer(element.id);
    setNestingFeedback({
      status: 'added',
      message: `Elemento promosso a container (livello ${depth}).`,
    });
  }, [element, promoteToContainer, depth]);

  const handleAddChild = useCallback(
    (kind: 'container' | 'text') => {
      if (!element) {
        return;
      }
      const theme = defaultTheme();
      const childId = `el-${uuidv4()}`;
      const buildChild = (): CanvasElement => {
        if (kind === 'container') {
          return createContainerElement(
            childId,
            element.x + 24,
            element.y + 24,
            theme,
          );
        }
        return createTextElement(
          childId,
          element.x + 24,
          element.y + 24,
          theme,
        );
      };
      const child = buildChild();
      const result = addChildToContainer(element.id, child);
      if (result === 'blocked') {
        setNestingFeedback({
          status: 'blocked',
          message: `Bloccato: livello massimo di ${MAX_NESTING_LEVEL} raggiunto.`,
        });
        return;
      }
      const childDepth = getElementDepth(childId);
      if (kind === 'container') {
        selectElement(childId);
      }
      setNestingFeedback({
        status: result,
        message:
          result === 'warning'
            ? `Attenzione: livello ${childDepth} supera il limite consigliato di ${NESTING_WARNING_LEVEL}.`
            : `Elemento aggiunto al livello ${childDepth}.`,
      });
    },
    [element, addChildToContainer, getElementDepth, selectElement],
  );

  const css = useMemo(() => {
    if (!element) {
      return '';
    }
    return inlineCssString(elementToInlineCss(element));
  }, [element]);

  if (!element) {
    return (
      <aside aria-label="Pannello Proprietà" style={PANEL_ROOT_STYLE}>
        <p style={EMPTY_MESSAGE_STYLE}>
          Seleziona un elemento per modificarne le proprietà
        </p>
      </aside>
    );
  }

  const disabled = element.locked;
  const positionMappings = applicableMappings
    .filter(mapping => POSITION_PROPS.has(String(mapping.elementProperty)))
    .sort(
      (first, second) =>
        POSITION_ORDER.indexOf(String(first.elementProperty)) -
        POSITION_ORDER.indexOf(String(second.elementProperty)),
    );
  const typographyMappings = applicableMappings.filter(mapping =>
    TYPOGRAPHY_PROPS.has(String(mapping.elementProperty)),
  );
  const fillBorderMappings = applicableMappings.filter(mapping =>
    FILL_BORDER_PROPS.has(String(mapping.elementProperty)),
  );

  const renderMappingRow = (mapping: CssPropertyMapping) => {
    const prop = mapping.elementProperty;
    const rawScale =
      prop === 'width'
        ? element.scaleX
        : prop === 'height'
          ? element.scaleY
          : 1;
    const isScaled =
      (prop === 'width' || prop === 'height') &&
      Number.isFinite(rawScale) &&
      rawScale !== 1;
    const safeScale = Math.max(0.01, rawScale);
    const displayElement = isScaled
      ? {
          ...element,
          [prop]: Math.max(1, (element[prop] as number) * safeScale),
        }
      : element;
    const handleChange: PropertyRowProps['onChange'] = isScaled
      ? (key, value) =>
          handlePropertyChange(
            key,
            typeof value === 'number' ? value / safeScale : value,
          )
      : handlePropertyChange;
    return (
      <PropertyRow
        key={String(prop)}
        mapping={mapping}
        element={displayElement}
        onChange={handleChange}
      />
    );
  };

  return (
    <aside aria-label="Pannello Proprietà" style={PANEL_ROOT_STYLE}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <span style={TYPE_PILL_STYLE}>{ELEMENT_TYPE_LABELS[element.type]}</span>
      </div>

      <div style={TAB_BAR_STYLE} role="group" aria-label="Categorie proprietà">
        {(Object.keys(TABS) as TabId[]).map(tabId => {
          const isActive = activeTab === tabId;
          return (
            <button
              key={tabId}
              type="button"
              className="lookout-control"
              aria-pressed={isActive}
              onClick={() => setActiveTab(tabId)}
              style={tabButtonStyle(isActive)}
            >
              {TABS[tabId]}
            </button>
          );
        })}
      </div>

      {element.locked && (
        <p
          role="status"
          style={{
            margin: 0,
            padding: 'var(--space-1) var(--space-2)',
            backgroundColor: 'var(--safe-yellow-bg)',
            color: 'var(--safe-yellow-text)',
            borderRadius: 'var(--radius-sm)',
            fontSize: 'var(--text-xs)',
          }}
        >
          Elemento bloccato: sbloccalo dal pannello Livelli per modificarlo.
        </p>
      )}

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-3)',
          minWidth: 0,
        }}
      >
        {activeTab === 'design' && (
          <>
            {(element.type === 'TEXT' ||
              element.type === 'BUTTON' ||
              element.type === 'IMAGE') && (
              <InspectorSection title="Contenuto" id="inspector-content">
                {(element.type === 'TEXT' || element.type === 'BUTTON') && (
                  <PropertyContentRow
                    label="text"
                    value={element.text || element.content || ''}
                    disabled={disabled}
                    onChange={value => {
                      if (element.type === 'BUTTON') {
                        updateElement(element.id, {
                          text: value,
                          label: value,
                        });
                      } else {
                        handlePropertyChange('text', value);
                      }
                    }}
                  />
                )}
                {element.type === 'BUTTON' && (
                  <PropertyContentRow
                    label="href"
                    value={element.href ?? '#'}
                    disabled={disabled}
                    onChange={value => handlePropertyChange('href', value)}
                  />
                )}
                {element.type === 'IMAGE' && (
                  <>
                    <PropertyContentRow
                      label="src"
                      value={element.src || element.imageSrc || ''}
                      disabled={disabled}
                      onChange={value => handlePropertyChange('src', value)}
                    />
                    <PropertyContentRow
                      label="alt"
                      value={element.alt ?? ''}
                      disabled={disabled}
                      onChange={value => handlePropertyChange('alt', value)}
                    />
                  </>
                )}
              </InspectorSection>
            )}

            {typographyMappings.length > 0 && (
              <InspectorSection title="Tipografia" id="inspector-typography">
                {typographyMappings.map(renderMappingRow)}
              </InspectorSection>
            )}

            {fillBorderMappings.length > 0 && (
              <InspectorSection
                title="Riempimento e bordo"
                id="inspector-fill-border"
              >
                {fillBorderMappings.map(renderMappingRow)}
              </InspectorSection>
            )}
          </>
        )}

        {activeTab === 'layout' && (
          <>
            {positionMappings.length > 0 && (
              <InspectorSection
                title="Posizione e dimensioni"
                id="inspector-position"
              >
                {positionMappings.map(renderMappingRow)}
              </InspectorSection>
            )}
            {positionMappings.length === 0 && (
              <p style={NOTE_STYLE}>
                Nessuna proprietà di posizione per questo elemento.
              </p>
            )}
            {element.type === 'CONTAINER' && (
              <InspectorSection title="Padding" id="inspector-padding">
                <p style={NOTE_STYLE}>
                  Il padding del contenuto non è ancora esposto dal modello
                  dati. Usa X/Y per posizionare i figli dentro il container.
                </p>
              </InspectorSection>
            )}
          </>
        )}

        {activeTab === 'effects' && (
          <>
            {applicableMappings.length > 0 ? (
              <InspectorSection title="Effetti e stato" id="inspector-effects">
                {applicableMappings.map(renderMappingRow)}
              </InspectorSection>
            ) : (
              <p style={NOTE_STYLE}>
                Nessun effetto disponibile per questo elemento.
              </p>
            )}
          </>
        )}

        {activeTab === 'advanced' && (
          <>
            {applicableMappings.length > 0 ? (
              <InspectorSection title="Avanzate" id="inspector-advanced">
                {applicableMappings.map(renderMappingRow)}
              </InspectorSection>
            ) : (
              <p style={NOTE_STYLE}>
                Nessuna proprietà avanzata per questo elemento.
              </p>
            )}
          </>
        )}

        <InspectorSection title="Compatibilità Outlook" id="inspector-outlook">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--space-2)',
              marginBottom: 'var(--space-2)',
            }}
          >
            <span style={NOTE_STYLE}>Stato export elemento</span>
            <OutlookBadge status={OUTLOOK_BADGE_STATUS[outlook.status]} />
          </div>
          <p style={NOTE_STYLE}>{OUTLOOK_DESCRIPTION[outlook.status]}</p>
          {outlook.issues.length > 0 && (
            <ul
              style={{
                margin: 'var(--space-2) 0 0',
                paddingLeft: 'var(--space-4)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-1)',
              }}
            >
              {outlook.issues.map((issue, index) => (
                <li
                  key={`${issue.code}-${index}`}
                  style={{
                    fontSize: 'var(--text-xs)',
                    lineHeight: 1.4,
                    color:
                      issue.type === 'ERROR'
                        ? 'var(--state-error)'
                        : 'var(--state-warning)',
                  }}
                >
                  <strong style={{ fontWeight: 'var(--font-weight-semibold)' }}>
                    {issue.type === 'ERROR' ? 'Errore' : 'Avviso'}:
                  </strong>{' '}
                  {issue.message}
                </li>
              ))}
            </ul>
          )}
        </InspectorSection>

        <InspectorSection title="Container e livelli" id="inspector-nesting">
          <div
            data-testid="nesting-panel"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-2)',
              fontSize: 'var(--text-xs)',
              color: 'var(--color-primary-700)',
            }}
          >
            <p
              data-testid="nesting-depth"
              style={{ margin: 0, fontWeight: 'var(--font-weight-semibold)' }}
            >
              Livello corrente: {depth} / {MAX_NESTING_LEVEL}
            </p>
            {depth > NESTING_WARNING_LEVEL && (
              <p
                data-testid="nesting-depth-warning"
                role="status"
                style={{ margin: 0, color: 'var(--state-warning)' }}
              >
                Attenzione: oltre {NESTING_WARNING_LEVEL} livelli annidati.
              </p>
            )}
            {depth >= MAX_NESTING_LEVEL && (
              <p
                data-testid="nesting-depth-limit"
                style={{ margin: 0, color: 'var(--state-error)' }}
              >
                Limite massimo di {MAX_NESTING_LEVEL} livelli raggiunto.
              </p>
            )}
            {element.type === 'SHAPE' && (
              <button
                type="button"
                className="lookout-control"
                onClick={handlePromoteToContainer}
                disabled={disabled}
                style={ACTION_BUTTON_STYLE}
              >
                Promuovi a container
              </button>
            )}
            {element.type === 'CONTAINER' && (
              <>
                <button
                  type="button"
                  className="lookout-control"
                  onClick={() => handleAddChild('container')}
                  disabled={disabled}
                  style={ACTION_BUTTON_STYLE}
                >
                  Aggiungi container figlio
                </button>
                <button
                  type="button"
                  className="lookout-control"
                  onClick={() => handleAddChild('text')}
                  disabled={disabled}
                  style={ACTION_BUTTON_STYLE}
                >
                  Aggiungi testo figlio
                </button>
              </>
            )}
            {nestingFeedback && (
              <p
                data-testid="nesting-status"
                data-status={nestingFeedback.status}
                role="status"
                style={{
                  margin: 0,
                  fontWeight: 'var(--font-weight-semibold)',
                }}
              >
                {nestingFeedback.message}
              </p>
            )}
          </div>
        </InspectorSection>

        <div
          style={{
            padding: 'var(--space-3)',
            backgroundColor: 'var(--color-primary-50)',
            border: 'var(--border-width-1) solid var(--color-primary-200)',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--text-xs)',
            color: 'var(--color-primary-700)',
          }}
        >
          <div
            style={{
              fontWeight: 'var(--font-weight-semibold)',
              marginBottom: 'var(--space-1)',
            }}
          >
            CSS inline (anteprima editor)
          </div>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--text-xs)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
            }}
          >
            {css}
          </div>
        </div>
      </div>
    </aside>
  );
}
