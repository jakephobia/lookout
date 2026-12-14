/* LOOKOUT — EmptyStateInspector (Fase 3, componente 7).
 *
 * Stato vuoto del pannello proprietà: nessun elemento selezionato.
 * La CTA duplicata verso le proprietà globali è stata rimossa: resta il
 * pulsante "Impostazioni mail" nell'header della topbar.
 *
 * Solo design token `var(--*)`; nessun colore hardcoded.
 */

import type { CSSProperties } from 'react';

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

export function EmptyStateInspector() {
  return (
    <div style={shellStyle} data-empty-state="inspector">
      <span aria-hidden="true" style={iconOuterStyle}>
        <span style={iconInnerStyle} />
      </span>
      <p style={titleStyle}>Nessun elemento selezionato</p>
      <p style={descriptionStyle}>
        Seleziona un elemento sulla canvas per modificarne stile e contenuto.
      </p>
    </div>
  );
}
