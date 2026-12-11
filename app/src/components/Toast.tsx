/* LOOKOUT — Toast (Fase 3, componente 7).
 *
 * Sistema di notifiche non modali, autocontenuto:
 * - `ToastProvider` espone il contesto con `useToast()`
 * - `show(message, kind?)` accoda una notifica con auto-dismiss
 * - `ToastViewport` disegna la live region (`role="status"`, `aria-live="polite"`)
 *
 * Solo design token `var(--*)`; nessun colore hardcoded.
 * Gli stili sono inline per non dipendere da main.css/styles.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastApi {
  /** Mostra una notifica. Auto-dismiss dopo `duration` ms (default 2500). */
  show: (message: string, kind?: ToastKind) => void;
}

export interface ToastProviderProps {
  children: ReactNode;
  /** Durata in ms prima dell'auto-dismiss. Default: 2500. */
  duration?: number;
}

interface ToastEntry {
  id: number;
  message: string;
  kind: ToastKind;
}

interface ToastContextValue extends ToastApi {
  toasts: readonly ToastEntry[];
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const KIND_LABELS: Record<ToastKind, string> = {
  info: 'Informazione',
  success: 'Successo',
  error: 'Errore',
};

const KIND_COLORS: Record<ToastKind, string> = {
  info: 'var(--color-accent-500)',
  success: 'var(--safe-green)',
  error: 'var(--state-error)',
};

const viewportStyle: CSSProperties = {
  position: 'fixed',
  right: 'var(--space-6)',
  bottom: 'var(--space-6)',
  zIndex: 'var(--z-40)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  gap: 'var(--space-2)',
  width: 'min(360px, calc(100vw - var(--space-8)))',
  pointerEvents: 'none',
};

const toastStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 'var(--space-3)',
  width: '100%',
  boxSizing: 'border-box',
  padding: 'var(--space-3) var(--space-4)',
  border:
    'var(--border-width-1) var(--border-style-solid) var(--color-primary-200)',
  borderRadius: 'var(--radius-lg)',
  backgroundColor: 'var(--color-neutral-0)',
  boxShadow: 'var(--shadow-lg)',
  color: 'var(--color-primary-900)',
  fontSize: 'var(--text-base)',
  lineHeight: 1.4,
  pointerEvents: 'auto',
};

const dotStyle: CSSProperties = {
  flexShrink: 0,
  width: '8px',
  height: '8px',
  marginTop: '6px',
  borderRadius: 'var(--radius-pill)',
};

const messageStyle: CSSProperties = {
  flex: '1 1 auto',
  margin: 0,
  overflowWrap: 'anywhere',
};

const closeStyle: CSSProperties = {
  flexShrink: 0,
  width: '20px',
  height: '20px',
  padding: 0,
  border: 'none',
  borderRadius: 'var(--radius-sm)',
  backgroundColor: 'transparent',
  color: 'var(--color-primary-400)',
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--text-md)',
  lineHeight: 1,
  cursor: 'pointer',
  transition: 'var(--transition-bg), var(--transition-color)',
};

const srOnlyStyle: CSSProperties = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: 0,
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

interface ToastItemProps {
  toast: ToastEntry;
  onDismiss: (id: number) => void;
}

function ToastItem({ toast, onDismiss }: ToastItemProps) {
  const [closeHovered, setCloseHovered] = useState(false);
  const [closeFocused, setCloseFocused] = useState(false);
  const highlighted = closeHovered || closeFocused;

  return (
    <div style={toastStyle}>
      <span
        aria-hidden="true"
        style={{ ...dotStyle, backgroundColor: KIND_COLORS[toast.kind] }}
      />
      <p style={messageStyle}>
        <span style={srOnlyStyle}>{KIND_LABELS[toast.kind]}: </span>
        {toast.message}
      </p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        onMouseEnter={() => setCloseHovered(true)}
        onMouseLeave={() => setCloseHovered(false)}
        onFocus={() => setCloseFocused(true)}
        onBlur={() => setCloseFocused(false)}
        aria-label="Chiudi notifica"
        style={{
          ...closeStyle,
          backgroundColor: highlighted ? 'var(--state-hover)' : 'transparent',
          color: highlighted
            ? 'var(--color-primary-900)'
            : 'var(--color-primary-400)',
          outline: closeFocused ? '2px solid var(--state-focus)' : 'none',
          outlineOffset: '2px',
        }}
      >
        {'\u2715'}
      </button>
    </div>
  );
}

export function ToastProvider({
  children,
  duration = 2500,
}: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts(current => current.filter(toast => toast.id !== id));
  }, []);

  const show = useCallback(
    (message: string, kind: ToastKind = 'info') => {
      nextId.current += 1;
      const id = nextId.current;
      setToasts(current => [...current, { id, message, kind }]);

      const timer = setTimeout(() => {
        timers.current.delete(id);
        setToasts(current => current.filter(toast => toast.id !== id));
      }, duration);
      timers.current.set(id, timer);
    },
    [duration],
  );

  useEffect(() => {
    const activeTimers = timers.current;
    return () => {
      activeTimers.forEach(timer => clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({ show, dismiss, toasts }),
    [show, dismiss, toasts],
  );

  return (
    <ToastContext.Provider value={value}>{children}</ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast deve essere usato dentro <ToastProvider>.');
  }
  return context;
}

export function ToastViewport() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('ToastViewport deve essere usato dentro <ToastProvider>.');
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Notifiche"
      style={viewportStyle}
    >
      {context.toasts.map(toast => (
        <ToastItem key={toast.id} toast={toast} onDismiss={context.dismiss} />
      ))}
    </div>
  );
}
