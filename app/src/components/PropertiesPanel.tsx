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

import { useCallback, useMemo, useState, type CSSProperties } from 'react';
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
import { ELEMENT_CSS_MAP, type CssPropertyMapping } from '../utils/elementCss';
import { parseColorToHex } from '../utils/color';
import {
  getGlobalStatus,
  validateElement,
} from '../compiler/safeOutlookValidator';
import type { GlobalStatus } from '../compiler/types';
import { ColorPicker } from './ColorPicker';
import { NumericInput } from './NumericInput';
import { InspectorSection } from './InspectorSection';
import { OutlookBadge, type OutlookStatus } from './OutlookBadge';
import {
  Button,
  Icon,
  Input,
  SegmentedControl,
  Select,
  Slider,
  Textarea,
  type SegmentedOption,
  type SelectOption,
} from './ui';

export type TabId = 'design' | 'layout' | 'effects' | 'advanced';

const TABS: Record<TabId, string> = {
  design: 'Design',
  layout: 'Layout',
  effects: 'Effetti',
  advanced: 'Avanzate',
};

const TAB_OPTIONS: readonly SegmentedOption<TabId>[] = (
  Object.keys(TABS) as TabId[]
).map(tabId => ({ value: tabId, label: TABS[tabId] }));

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
const HIDDEN_UI_PROPS: Partial<
  Record<TabId, ReadonlySet<keyof CanvasElement>>
> = {
  layout: new Set(['zIndex']),
  effects: new Set(['visible', 'locked']),
};
const NUMERIC_PROPS = new Set([
  'width',
  'height',
  'x',
  'y',
  'zIndex',
  'rotation',
  'strokeWidth',
  'cornerRadius',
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

const NOTE_STYLE: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xs)',
  lineHeight: 1.5,
  color: 'var(--color-primary-500)',
};

const ROW_STYLE: CSSProperties = {
  marginBottom: 'var(--space-2)',
};

const CONTENT_HELPER_STYLE: CSSProperties = {
  margin: 'var(--space-1) 0 0',
  fontSize: 'var(--text-xs)',
  lineHeight: 1.4,
  color: 'var(--color-primary-500)',
};

const SLIDER_HEADER_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-2)',
};

const FORMAT_PAINTER_ICON_SIZE = 16;
// Valore esplicito undefined per azzerare richText quando si modifica il testo.
// eslint-disable-next-line no-undefined
const CLEARED_RICH_TEXT = undefined;

const FORMAT_PAINTER_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-1)',
};

const FORMAT_PAINTER_ACTIONS_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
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
  fontSize: { unit: 'px', min: 1 },
  lineHeight: { min: 0, step: 0.1 },
  letterSpacing: { unit: 'px' },
};

/* ------------------------------------------------------------------ */
/* Controlli grafici (W4)                                              */
/* ------------------------------------------------------------------ */

type TextAlignValue = NonNullable<CanvasElement['textAlign']>;
type FontWeightValue = '400' | '600' | '700';

const EMAIL_FONT_FAMILIES = [
  'Arial',
  'Helvetica',
  'Georgia',
  'Verdana',
  'Tahoma',
  'Times New Roman',
  'Trebuchet MS',
  'Courier New',
  'Segoe UI',
] as const;

const DEFAULT_FONT_FAMILY = 'Arial';
const FONT_FAMILY_OPTIONS: readonly SelectOption[] = EMAIL_FONT_FAMILIES.map(
  font => ({ value: font, label: font }),
);
const FONT_FAMILY_SET = new Set<string>(EMAIL_FONT_FAMILIES);

const FONT_WEIGHT_OPTIONS: readonly SelectOption[] = [
  { value: '400', label: '400' },
  { value: '600', label: '600' },
  { value: '700', label: '700' },
];

const FONT_WEIGHT_ALIASES = new Map<string, FontWeightValue>([
  ['normal', '400'],
  ['bold', '700'],
  ['400', '400'],
  ['600', '600'],
  ['700', '700'],
]);

const TEXT_ALIGN_OPTIONS: readonly {
  value: TextAlignValue;
  label: string;
  ariaLabel: string;
}[] = [
  { value: 'left', label: 'Sinistra', ariaLabel: 'Allinea a sinistra' },
  { value: 'center', label: 'Centro', ariaLabel: 'Allinea al centro' },
  { value: 'right', label: 'Destra', ariaLabel: 'Allinea a destra' },
  { value: 'justify', label: 'Giustifica', ariaLabel: 'Giustifica testo' },
];

const BORDER_STYLE_OPTIONS: readonly SelectOption[] = [
  { value: 'none', label: 'Nessuno' },
  { value: 'solid', label: 'Solido' },
  { value: 'dashed', label: 'Tratteggiato' },
  { value: 'dotted', label: 'Puntinato' },
];
const BORDER_STYLE_SET = new Set<string>(['none', 'solid', 'dashed', 'dotted']);

const COLOR_PROPS = new Set<keyof CanvasElement>(['fill', 'stroke', 'color']);
const DEFAULT_COLOR_HEX = '#000000';
const OPACITY_MIN = 0;
const OPACITY_MAX = 1;
const OPACITY_STEP = 0.01;
const PERCENT_SCALE = 100;

const PROPERTY_LABELS: Partial<Record<keyof CanvasElement, string>> = {
  width: 'Larghezza',
  height: 'Altezza',
  x: 'Posizione X',
  y: 'Posizione Y',
  zIndex: 'Livello',
  rotation: 'Rotazione',
  visible: 'Visibile',
  locked: 'Bloccato',
  fill: 'Riempimento',
  stroke: 'Contorno',
  strokeWidth: 'Spessore bordo',
  borderStyle: 'Stile bordo',
  cornerRadius: 'Angoli arrotondati',
  opacity: 'Opacità',
  color: 'Colore testo',
  fontFamily: 'Tipo di carattere',
  fontSize: 'Dimensione testo',
  fontWeight: 'Spessore carattere',
  textAlign: 'Allineamento testo',
  lineHeight: 'Interlinea',
  letterSpacing: 'Spaziatura lettere',
  fit: 'Adattamento immagine',
  preserveAspectRatio: 'Blocca proporzioni',
};

function getPropertyLabel(property: keyof CanvasElement): string {
  return PROPERTY_LABELS[property] ?? 'Proprietà';
}

function normalizeFontWeight(value: unknown): FontWeightValue {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return '400';
  }
  return FONT_WEIGHT_ALIASES.get(String(value).trim().toLowerCase()) ?? '400';
}

function normalizeBorderStyle(value: unknown): string {
  return typeof value === 'string' && BORDER_STYLE_SET.has(value)
    ? value
    : 'none';
}

function normalizeTextAlign(value: unknown): TextAlignValue {
  if (typeof value !== 'string') {
    return 'left';
  }
  const match = TEXT_ALIGN_OPTIONS.find(option => option.value === value);
  return match?.value ?? 'left';
}

function normalizeOpacity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return OPACITY_MAX;
  }
  return Math.min(OPACITY_MAX, Math.max(OPACITY_MIN, value));
}

function fontFamilyOptionsFor(currentFont: string): readonly SelectOption[] {
  if (FONT_FAMILY_SET.has(currentFont)) {
    return FONT_FAMILY_OPTIONS;
  }
  return [
    { value: currentFont, label: `${currentFont} (attuale)` },
    ...FONT_FAMILY_OPTIONS,
  ];
}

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

interface ColorPropertyRowProps {
  inputId: string;
  label: string;
  value: unknown;
  disabled: boolean;
  onChange: (hex: string) => void;
}

function ColorPropertyRow({
  inputId,
  label,
  value,
  disabled,
  onChange,
}: ColorPropertyRowProps) {
  const rawColor = typeof value === 'string' ? value : '';
  const colorHex = parseColorToHex(rawColor) ?? DEFAULT_COLOR_HEX;
  return (
    <div style={ROW_STYLE}>
      <ColorPicker
        id={inputId}
        label={label}
        value={colorHex}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}

interface SelectPropertyRowProps {
  inputId: string;
  label: string;
  value: string;
  options: readonly SelectOption[];
  disabled: boolean;
  onChange: (value: string) => void;
}

function SelectPropertyRow({
  inputId,
  label,
  value,
  options,
  disabled,
  onChange,
}: SelectPropertyRowProps) {
  return (
    <div style={ROW_STYLE}>
      <label htmlFor={inputId} className="ui-field-label">
        {label}
      </label>
      <Select
        id={inputId}
        aria-label={label}
        value={value}
        options={options}
        block
        disabled={disabled}
        onChange={event => onChange(event.currentTarget.value)}
      />
    </div>
  );
}

interface TextAlignPropertyRowProps {
  inputId: string;
  label: string;
  value: unknown;
  disabled: boolean;
  onChange: (value: TextAlignValue) => void;
}

function TextAlignPropertyRow({
  inputId,
  label,
  value,
  disabled,
  onChange,
}: TextAlignPropertyRowProps) {
  const current = normalizeTextAlign(value);
  return (
    <div style={ROW_STYLE}>
      <span id={`${inputId}-label`} className="ui-field-label">
        {label}
      </span>
      <SegmentedControl
        value={current}
        options={TEXT_ALIGN_OPTIONS}
        onChange={onChange}
        ariaLabelledBy={`${inputId}-label`}
        disabled={disabled}
        size="sm"
        className="ui-segmented--full"
      />
    </div>
  );
}

interface OpacityPropertyRowProps {
  inputId: string;
  label: string;
  value: unknown;
  disabled: boolean;
  onChange: (value: number) => void;
}

function OpacityPropertyRow({
  inputId,
  label,
  value,
  disabled,
  onChange,
}: OpacityPropertyRowProps) {
  const opacity = normalizeOpacity(value);
  const percent = Math.round(opacity * PERCENT_SCALE);
  return (
    <div style={ROW_STYLE}>
      <div style={SLIDER_HEADER_STYLE}>
        <label htmlFor={inputId} className="ui-field-label">
          {label}
        </label>
        <span className="ui-numeric-value">{percent}%</span>
      </div>
      <Slider
        id={inputId}
        min={OPACITY_MIN}
        max={OPACITY_MAX}
        step={OPACITY_STEP}
        value={opacity}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={`${percent}%`}
        onChange={onChange}
      />
    </div>
  );
}

interface ScalarPropertyRowProps {
  inputId: string;
  label: string;
  property: keyof CanvasElement;
  rawValue: unknown;
  disabled: boolean;
  onChange: (
    property: keyof CanvasElement,
    value: string | number | boolean,
  ) => void;
}

function ScalarPropertyRow({
  inputId,
  label,
  property,
  rawValue,
  disabled,
  onChange,
}: ScalarPropertyRowProps) {
  if (NUMERIC_PROPS.has(String(property))) {
    const config = NUMERIC_CONFIG[property];
    const numericValue =
      typeof rawValue === 'number' && Number.isFinite(rawValue) ? rawValue : 0;
    return (
      <div style={ROW_STYLE}>
        <NumericInput
          id={inputId}
          label={label}
          value={numericValue}
          unit={config?.unit}
          min={config?.min}
          max={config?.max}
          step={config?.step}
          disabled={disabled}
          onChange={value => onChange(property, value)}
        />
      </div>
    );
  }

  if (BOOLEAN_PROPS.has(String(property))) {
    return (
      <div style={ROW_STYLE}>
        <label htmlFor={inputId} className="ui-field-label">
          {label}
        </label>
        <input
          id={inputId}
          aria-label={label}
          type="checkbox"
          checked={Boolean(rawValue)}
          onChange={event => onChange(property, event.target.checked)}
          disabled={disabled}
          className="ui-checkbox"
        />
      </div>
    );
  }

  const value = String(rawValue ?? '');

  return (
    <div style={ROW_STYLE}>
      <label htmlFor={inputId} className="ui-field-label">
        {label}
      </label>
      <Input
        id={inputId}
        aria-label={label}
        type="text"
        value={value}
        onChange={event => onChange(property, event.target.value)}
        disabled={disabled}
        block
      />
    </div>
  );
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
  const inputId = `element-property-${String(prop)}`;
  const disabled = element.locked && prop !== 'locked';
  const label = getPropertyLabel(prop);

  if (COLOR_PROPS.has(prop)) {
    return (
      <ColorPropertyRow
        inputId={inputId}
        label={label}
        value={rawValue}
        disabled={disabled}
        onChange={value => onChange(prop, value)}
      />
    );
  }

  if (prop === 'fontFamily') {
    const currentFont =
      typeof rawValue === 'string' && rawValue.trim() !== ''
        ? rawValue
        : DEFAULT_FONT_FAMILY;
    return (
      <SelectPropertyRow
        inputId={inputId}
        label={label}
        value={currentFont}
        options={fontFamilyOptionsFor(currentFont)}
        disabled={disabled}
        onChange={value => onChange(prop, value)}
      />
    );
  }

  if (prop === 'fontWeight') {
    return (
      <SelectPropertyRow
        inputId={inputId}
        label={label}
        value={normalizeFontWeight(rawValue)}
        options={FONT_WEIGHT_OPTIONS}
        disabled={disabled}
        onChange={value => onChange(prop, value)}
      />
    );
  }

  if (prop === 'textAlign') {
    return (
      <TextAlignPropertyRow
        inputId={inputId}
        label={label}
        value={rawValue}
        disabled={disabled}
        onChange={value => onChange(prop, value)}
      />
    );
  }

  if (prop === 'borderStyle') {
    return (
      <SelectPropertyRow
        inputId={inputId}
        label={label}
        value={normalizeBorderStyle(rawValue)}
        options={BORDER_STYLE_OPTIONS}
        disabled={disabled}
        onChange={value => onChange(prop, value)}
      />
    );
  }

  if (prop === 'opacity') {
    return (
      <OpacityPropertyRow
        inputId={inputId}
        label={label}
        value={rawValue}
        disabled={disabled}
        onChange={value => onChange(prop, value)}
      />
    );
  }

  return (
    <ScalarPropertyRow
      inputId={inputId}
      label={label}
      property={prop}
      rawValue={rawValue}
      disabled={disabled}
      onChange={onChange}
    />
  );
}

interface PropertiesPanelProps {
  element: CanvasElement | null;
}

interface PropertyContentRowProps {
  field: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  multiline?: boolean;
  placeholder?: string;
  helper?: string;
}

function PropertyContentRow({
  field,
  label,
  value,
  onChange,
  disabled = false,
  multiline = false,
  placeholder,
  helper,
}: PropertyContentRowProps) {
  const inputId = `element-content-${field}`;
  const helperId = `${inputId}-helper`;
  const describedByProps = helper ? { 'aria-describedby': helperId } : {};
  return (
    <div style={ROW_STYLE}>
      <label htmlFor={inputId} className="ui-field-label">
        {label}
      </label>
      {multiline ? (
        <Textarea
          id={inputId}
          aria-label={label}
          value={value}
          onChange={event => onChange(event.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          {...describedByProps}
          block
        />
      ) : (
        <Input
          id={inputId}
          aria-label={label}
          type="text"
          value={value}
          onChange={event => onChange(event.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          {...describedByProps}
          block
        />
      )}
      {helper && (
        <p id={helperId} style={CONTENT_HELPER_STYLE}>
          {helper}
        </p>
      )}
    </div>
  );
}

interface FormatPainterProps {
  canCopy: boolean;
  canPaste: boolean;
  hasCopiedStyle: boolean;
  onCopy: () => void;
  onPaste: () => void;
}

function FormatPainter({
  canCopy,
  canPaste,
  hasCopiedStyle,
  onCopy,
  onPaste,
}: FormatPainterProps) {
  return (
    <div style={FORMAT_PAINTER_STYLE}>
      <div
        role="group"
        aria-label="Copia e incolla stile"
        style={FORMAT_PAINTER_ACTIONS_STYLE}
      >
        <Button
          variant="secondary"
          size="sm"
          onClick={onCopy}
          disabled={!canCopy}
          aria-label="Copia stile"
          title={
            canCopy
              ? "Copia lo stile dell'elemento selezionato"
              : 'Seleziona un solo elemento per copiare lo stile'
          }
        >
          <Icon name="copy" size={FORMAT_PAINTER_ICON_SIZE} />
          Copia stile
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onPaste}
          disabled={!canPaste}
          aria-label="Incolla stile"
          title={
            canPaste
              ? 'Applica lo stile copiato agli elementi selezionati'
              : 'Copia prima uno stile e seleziona un elemento'
          }
        >
          <Icon name="corner-down-right" size={FORMAT_PAINTER_ICON_SIZE} />
          Incolla stile
        </Button>
      </div>
      {hasCopiedStyle && (
        <p role="status" style={NOTE_STYLE}>
          Stile copiato: seleziona uno o più elementi e premi Incolla stile.
        </p>
      )}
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
    copyStyle,
    pasteStyle,
    copiedStyle,
    selectedIds,
    elements,
  } = useProjectStore();
  const [activeTab, setActiveTab] = useState<TabId>('design');
  const [nestingFeedback, setNestingFeedback] = useState<{
    status: NestingStatus;
    message: string;
  } | null>(null);
  const byTab = useMemo(() => mappingByTab(), []);
  const depth = element ? getElementDepth(element.id) : 0;
  const hasUnlockedSelection = useMemo(() => {
    if (selectedIds.length === 0) {
      return false;
    }
    const selectedSet = new Set(selectedIds);
    return elements.some(
      candidate => selectedSet.has(candidate.id) && !candidate.locked,
    );
  }, [selectedIds, elements]);
  const canCopy = selectedIds.length === 1 && element !== null;
  const canPaste = copiedStyle !== null && hasUnlockedSelection;

  const applicableMappings = useMemo(() => {
    if (!element) {
      return [];
    }
    const hiddenProps = HIDDEN_UI_PROPS[activeTab];
    return byTab[activeTab].filter(mapping => {
      if (hiddenProps?.has(mapping.elementProperty)) {
        return false;
      }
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

  if (!element) {
    return (
      <aside aria-label="Pannello Proprietà" style={PANEL_ROOT_STYLE}>
        {selectedIds.length > 0 && (
          <FormatPainter
            canCopy={false}
            canPaste={canPaste}
            hasCopiedStyle={copiedStyle !== null}
            onCopy={copyStyle}
            onPaste={pasteStyle}
          />
        )}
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

      <FormatPainter
        canCopy={canCopy}
        canPaste={canPaste}
        hasCopiedStyle={copiedStyle !== null}
        onCopy={copyStyle}
        onPaste={pasteStyle}
      />

      <SegmentedControl
        value={activeTab}
        options={TAB_OPTIONS}
        onChange={setActiveTab}
        ariaLabel="Categorie proprietà"
        size="sm"
        className="ui-segmented--full"
      />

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
                    field="text"
                    label="Testo"
                    value={element.text || element.content || ''}
                    disabled={disabled}
                    multiline
                    onChange={value => {
                      if (element.type === 'BUTTON') {
                        updateElement(element.id, {
                          text: value,
                          content: value,
                          label: value,
                          ...(typeof element.richText !== 'undefined'
                            ? { richText: CLEARED_RICH_TEXT }
                            : {}),
                        });
                      } else {
                        updateElement(element.id, {
                          text: value,
                          content: value,
                          ...(typeof element.richText !== 'undefined'
                            ? { richText: CLEARED_RICH_TEXT }
                            : {}),
                        });
                      }
                    }}
                  />
                )}
                {element.type === 'BUTTON' && (
                  <PropertyContentRow
                    field="href"
                    label="Link CTA (URL)"
                    value={element.href ?? ''}
                    disabled={disabled}
                    placeholder="https://esempio.it"
                    helper="Incolla qui l'indirizzo: nell'email il pulsante aprirà questo link."
                    onChange={value => handlePropertyChange('href', value)}
                  />
                )}
                {element.type === 'IMAGE' && (
                  <>
                    <PropertyContentRow
                      field="src"
                      label="Indirizzo immagine"
                      value={element.src || element.imageSrc || ''}
                      disabled={disabled}
                      onChange={value => handlePropertyChange('src', value)}
                    />
                    <PropertyContentRow
                      field="alt"
                      label="Testo alternativo"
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
              <InspectorSection title="Aspetto" id="inspector-fill-border">
                {fillBorderMappings.map(renderMappingRow)}
              </InspectorSection>
            )}
          </>
        )}

        {activeTab === 'layout' && (
          <>
            <InspectorSection
              title="Posizione e dimensioni"
              id="inspector-position"
            >
              {positionMappings.length > 0 ? (
                positionMappings.map(renderMappingRow)
              ) : (
                <p style={NOTE_STYLE}>
                  Nessuna proprietà di posizione per questo elemento.
                </p>
              )}
              <div style={ROW_STYLE}>
                <label
                  htmlFor="element-property-preserveAspectRatio"
                  className="ui-field-label"
                >
                  {getPropertyLabel('preserveAspectRatio')}
                </label>
                <input
                  id="element-property-preserveAspectRatio"
                  data-testid="element-property-preserveAspectRatio"
                  type="checkbox"
                  aria-label={getPropertyLabel('preserveAspectRatio')}
                  checked={element.preserveAspectRatio !== false}
                  onChange={event =>
                    updateElement(element.id, {
                      preserveAspectRatio: event.target.checked,
                    })
                  }
                  disabled={disabled}
                  className="ui-checkbox"
                />
                <p style={NOTE_STYLE}>
                  Se disattivo puoi cambiare solo la larghezza o solo
                  l&apos;altezza.
                </p>
              </div>
            </InspectorSection>
            {element.type === 'CONTAINER' && (
              <InspectorSection
                title="Spaziatura interna"
                id="inspector-padding"
              >
                <p style={NOTE_STYLE}>
                  La spaziatura interna del contenuto non è ancora esposta dal
                  modello dati. Usa i campi Posizione X e Posizione Y per
                  posizionare i figli dentro il container.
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
            <p style={NOTE_STYLE}>
              Visibilità e blocco si gestiscono dal pannello Livelli.
            </p>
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
              <Button
                variant="secondary"
                size="sm"
                onClick={handlePromoteToContainer}
                disabled={disabled}
              >
                Promuovi a container
              </Button>
            )}
            {element.type === 'CONTAINER' && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleAddChild('container')}
                  disabled={disabled}
                >
                  Aggiungi container figlio
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleAddChild('text')}
                  disabled={disabled}
                >
                  Aggiungi testo figlio
                </Button>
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
      </div>
    </aside>
  );
}
