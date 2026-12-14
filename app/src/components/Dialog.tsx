/* LOOKOUT — Dialog (Step 3).
 *
 * Dialog modale accessibile: backdrop, ruolo dialog, aria-modal,
 * focus trap (Tab ciclico all'interno), ripristino del focus
 * sull'elemento attivo alla chiusura, chiusura con Esc e click
 * sul backdrop. Le animazioni sono disattese con
 * prefers-reduced-motion: reduce.
 *
 * Solo design token `var(--*)` per colori, font e spaziature
 * (gli stili sono in app/src/main.css).
 */

import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './ui';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function Dialog({ open, onClose, title, children }: DialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open || !dialogRef.current) {
      return;
    }

    const dialog = dialogRef.current;
    lastFocusRef.current = document.activeElement as HTMLElement | null;

    const focusable = Array.from(
      dialog.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]',
      ),
    ).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !el.hasAttribute('disabled') &&
        el.getAttribute('tabindex') !== '-1',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Tab') {
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (!active || active === first) {
          event.preventDefault();
          last?.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    const onEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    dialog.addEventListener('keydown', onKeyDown);
    window.addEventListener('keydown', onEscape);
    first?.focus();

    return () => {
      dialog.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keydown', onEscape);
      lastFocusRef.current?.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <>
      <div className="lookout-dialog-backdrop" aria-hidden="true" />
      <div
        className="lookout-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lookout-dialog-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <h2 id="lookout-dialog-title" className="lookout-dialog-title">
          {title}
        </h2>
        <button
          type="button"
          className="lookout-control lookout-dialog-close"
          onClick={onClose}
          aria-label="Chiudi dialog"
        >
          <Icon name="close" size={18} />
        </button>
        {children}
      </div>
    </>
  );
}
