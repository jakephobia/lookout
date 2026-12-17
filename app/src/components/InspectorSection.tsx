/* LOOKOUT — InspectorSection (Fase 3, componente 5).
 *
 * Sezione collassabile riutilizzabile dell'Inspector. L'header è un vero
 * `<button>` con `aria-expanded` e `aria-controls`; il corpo è nascosto con
 * l'attributo `hidden` quando la sezione è chiusa, quindi non è raggiungibile
 * da tastiera né dagli screen reader.
 *
 * Solo design token `var(--*)`: nessun colore, font o spaziatura hardcoded.
 */

import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from './ui';

export interface InspectorSectionProps {
  /** Titolo della sezione, usato come nome accessibile del toggle. */
  title: string;
  /** Contenuto della sezione. */
  children: ReactNode;
  /** Se false la sezione parte chiusa. Default: true. */
  defaultOpen?: boolean;
  /** Id opzionale per test/ancore; altrimenti generato con useId. */
  id?: string;
  /** data-testid opzionale esposto sull'elemento section. */
  testId?: string;
}

const headerButtonStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-2)',
  width: '100%',
  padding: 'var(--space-2) var(--space-4)',
  border: 'none',
  borderBottom: 'var(--border-width-1) solid var(--color-primary-200)',
  backgroundColor: 'var(--color-primary-50)',
  color: 'var(--color-primary-700)',
  font: 'inherit',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
  textAlign: 'left',
  cursor: 'pointer',
  outlineOffset: '2px',
};

const chevronStyle: CSSProperties = {
  flexShrink: 0,
  fontSize: 'var(--text-xs)',
  color: 'var(--color-primary-500)',
};

export function InspectorSection({
  title,
  children,
  defaultOpen = true,
  id,
  testId,
}: InspectorSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const titleId = `${baseId}-title`;
  const bodyId = `${baseId}-body`;

  return (
    <section
      className="lookout-inspector-section"
      aria-labelledby={titleId}
      data-testid={testId}
    >
      <h3 style={{ margin: 0 }}>
        <button
          type="button"
          className="lookout-inspector-section-header"
          style={headerButtonStyle}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(value => !value)}
        >
          <span id={titleId}>{title}</span>
          <span aria-hidden="true" style={chevronStyle}>
            <Icon name={open ? 'chevron-down' : 'chevron-right'} size={14} />
          </span>
        </button>
      </h3>
      <div
        id={bodyId}
        className="lookout-inspector-section-body"
        hidden={!open}
      >
        {children}
      </div>
    </section>
  );
}
