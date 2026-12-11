/* LOOKOUT — EmptyStateInspector (Fase 3, componente 7).
 *
 * Stato vuoto del pannello proprietà: nessun elemento selezionato.
 * Mostra una CTA opzionale verso le proprietà globali dell'email
 * (controllata dal chiamante via `onOpenPageSettings`).
 *
 * Solo design token `var(--*)`; nessun colore hardcoded.
 * Accessibile da tastiera: focus visibile sul bottone, aria label native.
 */

import { useState, type CSSProperties } from 'react';

export interface EmptyStateInspectorProps {
  onOpenPageSettings?: () => void;
}

const shellStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-6)',
  textAlign: 'center',
  color: 'var(--color-primary-400)',
};

const iconOuterStyle: CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  width: '40px',
  height: '40px',
  marginBottom: 'var(--space-1)',
  border:
    'var(--border-width-1) var(--border-style-dashed) var(--color-primary-200)',
  borderRadius: 'var(--radius-md)',
};

const iconInnerStyle: CSSProperties = {
  width: '12px',
  height: '12px',
  border:
    'var(--border-width-1) var(--border-style-solid) var(--color-primary-300)',
  borderRadius: 'var(--radius-sm)',
};

const titleStyle: CSSProperties = {
  margin: 0,
  color: 'var(--color-primary-500)',
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-base)',
  fontWeight: 'var(--font-weight-semibold)',
};

const descriptionStyle: CSSProperties = {
  maxWidth: '240px',
  margin: 0,
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-sm)',
  lineHeight: 1.5,
};

const actionStyle: CSSProperties = {
  marginTop: 'var(--space-3)',
  padding: 'var(--space-2) var(--space-4)',
  border: 'none',
  borderRadius: 'var(--radius-md)',
  backgroundColor: 'var(--color-accent-600)',
  color: 'var(--color-neutral-0)',
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  cursor: 'pointer',
  transition: 'var(--transition-bg)',
};

export function EmptyStateInspector({
  onOpenPageSettings,
}: EmptyStateInspectorProps) {
  const [actionHovered, setActionHovered] = useState(false);
  const [actionFocused, setActionFocused] = useState(false);

  return (
    <div style={shellStyle} data-empty-state="inspector">
      <span aria-hidden="true" style={iconOuterStyle}>
        <span style={iconInnerStyle} />
      </span>
      <p style={titleStyle}>Nessun elemento selezionato</p>
      <p style={descriptionStyle}>
        Seleziona un elemento sulla canvas per modificarne stile e contenuto.
      </p>
      {onOpenPageSettings ? (
        <button
          type="button"
          onClick={onOpenPageSettings}
          onMouseEnter={() => setActionHovered(true)}
          onMouseLeave={() => setActionHovered(false)}
          onFocus={() => setActionFocused(true)}
          onBlur={() => setActionFocused(false)}
          style={{
            ...actionStyle,
            backgroundColor: actionHovered
              ? 'var(--color-accent-500)'
              : 'var(--color-accent-600)',
            outline: actionFocused ? '2px solid var(--state-focus)' : 'none',
            outlineOffset: '2px',
          }}
        >
          Apri proprietà globali email
        </button>
      ) : null}
    </div>
  );
}
