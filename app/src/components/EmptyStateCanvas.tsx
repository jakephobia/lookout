/* LOOKOUT — EmptyStateCanvas (Fase 3, componente 7).
 *
 * Placeholder centrato mostrato quando la canvas non contiene elementi.
 * Autonomo: titolo, descrizione e azione (ReactNode) personalizzabili.
 *
 * Solo design token `var(--*)`; nessun colore hardcoded.
 * Il contenitore non intercetta i click della canvas (`pointerEvents: none`),
 * mentre l'eventuale azione resta interattiva.
 */

import type { CSSProperties, ReactNode } from 'react';

export interface EmptyStateCanvasProps {
  title?: string;
  description?: string;
  action?: ReactNode;
}

const shellStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'var(--space-3)',
  width: '100%',
  height: '100%',
  padding: 'var(--space-10)',
  boxSizing: 'border-box',
  textAlign: 'center',
  color: 'var(--color-primary-400)',
  pointerEvents: 'none',
};

const iconStyle: CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  width: '48px',
  height: '48px',
  border:
    'var(--border-width-1) var(--border-style-dashed) var(--color-primary-200)',
  borderRadius: 'var(--radius-lg)',
  color: 'var(--color-primary-300)',
  fontSize: 'var(--text-xl)',
  lineHeight: 1,
};

const titleStyle: CSSProperties = {
  margin: 0,
  color: 'var(--color-primary-500)',
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-md)',
  fontWeight: 'var(--font-weight-semibold)',
};

const descriptionStyle: CSSProperties = {
  maxWidth: '260px',
  margin: 0,
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-sm)',
  lineHeight: 1.5,
};

const actionStyle: CSSProperties = {
  marginTop: 'var(--space-2)',
  pointerEvents: 'auto',
};

export function EmptyStateCanvas({
  title = 'Canvas vuoto',
  description = "Aggiungi un elemento dal toolbox per iniziare a comporre l'email.",
  action,
}: EmptyStateCanvasProps) {
  return (
    <div style={shellStyle} data-empty-state="canvas">
      <span aria-hidden="true" style={iconStyle}>
        {'+'}
      </span>
      <p style={titleStyle}>{title}</p>
      <p style={descriptionStyle}>{description}</p>
      {action ? <div style={actionStyle}>{action}</div> : null}
    </div>
  );
}
