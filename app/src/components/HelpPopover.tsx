/* LOOKOUT — HelpPopover (Fase 3, componente #10).
 *
 * Pulsante flottante di aiuto in basso a sinistra e popover non modale con
 * l'elenco delle scorciatoie da tastiera realmente attive.
 *
 * Fonte di verità: components/ShortcutListener.tsx (Ctrl+Z/Y/D, Canc, G, W, P)
 * e canvas/CanvasStage.tsx (Spazio per il pan). Le azioni copy/paste e
 * riordino livelli esistono nello store ma NON sono collegate a tastiera,
 * quindi non vengono elencate per non promettere comportamenti inesistenti.
 *
 * Accessibilità: apertura/chiusura con click e Esc, focus sul primo elemento
 * all'apertura, chiusura su click esterno e nessun focus trap (il popover è
 * informativo e non deve bloccare l'app). Colori e spaziature usano solo i
 * design token var(--*): main.css non viene toccato.
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from './ui';

interface ShortcutItem {
  label: string;
  keys: readonly string[];
  /** Testo aggiuntivo non racchiuso in <kbd>, es. "trascina". */
  hint?: string;
}

interface ShortcutGroup {
  title: string;
  items: readonly ShortcutItem[];
}

const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: 'Modifica',
    items: [
      { label: 'Annulla', keys: ['Ctrl', 'Z'] },
      { label: 'Ripeti', keys: ['Ctrl', 'Y'] },
      { label: 'Duplica selezione', keys: ['Ctrl', 'D'] },
      { label: 'Elimina selezione', keys: ['Canc'] },
    ],
  },
  {
    title: 'Vista e navigazione',
    items: [
      { label: 'Mostra o nascondi griglia', keys: ['G'] },
      { label: 'Mostra o nascondi wireframe', keys: ['W'] },
      { label: 'Attiva o disattiva anteprima', keys: ['P'] },
      { label: 'Sposta la vista', keys: ['Spazio'], hint: 'trascina' },
      { label: 'Chiudi pannelli e dialoghi', keys: ['Esc'] },
    ],
  },
];

const POPOVER_ID = 'lookout-help-popover';
const TITLE_ID = 'lookout-help-title';

const containerStyle: CSSProperties = {
  position: 'fixed',
  left: 'var(--space-4)',
  bottom: 'var(--space-4)',
  zIndex: 'var(--z-41)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 'var(--space-2)',
};

const triggerStyle: CSSProperties = {
  width: 'var(--space-10)',
  height: 'var(--space-10)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  borderRadius: 'var(--radius-pill)',
  border: 'var(--border-width-1) solid var(--color-accent-600)',
  backgroundColor: 'var(--color-accent-600)',
  color: 'var(--color-neutral-0)',
  boxShadow: 'var(--shadow-md)',
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-lg)',
  fontWeight: 'var(--font-weight-bold)',
  lineHeight: 1,
  cursor: 'pointer',
};

const popoverStyle: CSSProperties = {
  position: 'relative',
  width: 'min(540px, calc(100vw - var(--space-8)))',
  padding: 'var(--space-4)',
  backgroundColor: 'var(--color-neutral-0)',
  border: 'var(--border-width-1) solid var(--color-primary-200)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  color: 'var(--color-primary-900)',
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-sm)',
};

const innerScrollStyle: CSSProperties = {
  maxHeight: 'calc(100dvh - var(--space-16))',
  overflowY: 'auto',
};

const headerStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  marginBottom: 'var(--space-3)',
};

const titleStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md)',
  fontWeight: 'var(--font-weight-semibold)',
  color: 'var(--color-primary-900)',
};

const closeStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 'var(--space-1)',
  border: 'none',
  backgroundColor: 'transparent',
  color: 'var(--color-primary-400)',
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-md)',
  lineHeight: 1,
  cursor: 'pointer',
};

const gridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: 'var(--space-4)',
};

const groupTitleStyle: CSSProperties = {
  margin: '0 0 var(--space-2)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--font-weight-semibold)',
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: 'var(--color-primary-400)',
};

const listStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
};

const rowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-2)',
};

const labelStyle: CSSProperties = {
  color: 'var(--color-primary-700)',
};

const keysStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-1)',
  flexShrink: 0,
};

const keyGroupStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-1)',
};

const plusStyle: CSSProperties = {
  color: 'var(--color-primary-400)',
};

const kbdStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 'var(--space-5)',
  padding: 'var(--space-1) var(--space-2)',
  fontFamily: 'var(--font-mono)',
  fontSize: 'var(--text-xs)',
  lineHeight: 1,
  color: 'var(--color-primary-900)',
  backgroundColor: 'var(--color-primary-50)',
  border: 'var(--border-width-1) solid var(--color-primary-200)',
  borderBottomWidth: 'var(--border-width-2)',
  borderRadius: 'var(--radius-sm)',
};

const hintStyle: CSSProperties = {
  color: 'var(--color-primary-400)',
};

const noteStyle: CSSProperties = {
  margin: 'var(--space-3) 0 0',
  fontSize: 'var(--text-xs)',
  color: 'var(--color-primary-400)',
};

function ShortcutKeys({ item }: { item: ShortcutItem }) {
  return (
    <span style={keysStyle}>
      {item.keys.map((key, index) => (
        <span key={`${key}-${index}`} style={keyGroupStyle}>
          {index > 0 ? (
            <span aria-hidden="true" style={plusStyle}>
              +
            </span>
          ) : null}
          <kbd style={kbdStyle}>{key}</kbd>
        </span>
      ))}
      {item.hint ? <span style={hintStyle}>+ {item.hint}</span> : null}
    </span>
  );
}

export function HelpPopover() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    closeRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return;
      }
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    };

    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (popoverRef.current?.contains(target)) {
        return;
      }
      if (triggerRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const close = (): void => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  return (
    <div style={containerStyle}>
      {open ? (
        <div
          id={POPOVER_ID}
          ref={popoverRef}
          role="dialog"
          aria-modal={false}
          aria-labelledby={TITLE_ID}
          className="lookout-help-popover"
          style={popoverStyle}
          tabIndex={-1}
        >
          <div style={innerScrollStyle}>
            <div style={headerStyle}>
              <h2 id={TITLE_ID} style={titleStyle}>
                Scorciatoie da tastiera
              </h2>
              <button
                ref={closeRef}
                type="button"
                style={closeStyle}
                onClick={close}
                aria-label="Chiudi scorciatoie"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            <div style={gridStyle}>
              {SHORTCUT_GROUPS.map(group => (
                <section key={group.title} aria-label={group.title}>
                  <h3 style={groupTitleStyle}>{group.title}</h3>
                  <ul style={listStyle}>
                    {group.items.map(item => (
                      <li key={item.label} style={rowStyle}>
                        <span style={labelStyle}>{item.label}</span>
                        <ShortcutKeys item={item} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <p style={noteStyle}>
              Scorciatoie attive quando il focus non è su un campo di testo.
            </p>
          </div>
        </div>
      ) : null}
      <button
        ref={triggerRef}
        type="button"
        style={triggerStyle}
        aria-label="Scorciatoie da tastiera"
        aria-haspopup="dialog"
        aria-expanded={open}
        {...(open ? { 'aria-controls': POPOVER_ID } : {})}
        title="Scorciatoie da tastiera"
        onClick={() => setOpen(current => !current)}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M7.5 7.2a2.5 2.5 0 1 1 4.1 1.9c-.9.7-1.6 1.2-1.6 2.6" />
          <path d="M10 15.2h.01" />
        </svg>
      </button>
    </div>
  );
}
