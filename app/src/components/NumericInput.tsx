/* LOOKOUT — NumericInput (Fase 3).
 *
 * Input numerico riutilizzabile per l'Inspector: label a sinistra, unità a
 * destra, nessuna freccetta di incremento. Conferma su input valido (con un
 * breve debounce), Enter e blur; Escape ripristina il valore precedente,
 * clamp tra min/max, input non numerico scartato.
 *
 * Il commit su input serve ai flussi E2E che usano `fill()` e si aspettano
 * l'aggiornamento immediato senza blur; il debounce evita una mutazione per
 * ogni tasto e lascia spazio a Escape per annullare.
 *
 * Solo design token `var(--*)` (gli stili sono in app/src/main.css).
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react';

const COMMIT_DELAY_MS = 150;

export interface NumericInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  id?: string;
}

function clamp(value: number, min?: number, max?: number): number {
  let next = value;
  if (typeof min === 'number' && next < min) {
    next = min;
  }
  if (typeof max === 'number' && next > max) {
    next = max;
  }
  return next;
}

function parseDraft(draft: string): number {
  const trimmed = draft.trim();
  if (trimmed === '') {
    return Number.NaN;
  }
  return Number(trimmed);
}

export function NumericInput({
  label,
  value,
  onChange,
  unit,
  min,
  max,
  step = 1,
  disabled = false,
  id,
}: NumericInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  const [draft, setDraft] = useState(() => String(value));
  const committedRef = useRef(value);
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCommitTimer = useCallback(() => {
    if (commitTimerRef.current !== null) {
      clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearCommitTimer();
    committedRef.current = value;
    setDraft(String(value));
  }, [value, clearCommitTimer]);

  useEffect(() => () => clearCommitTimer(), [clearCommitTimer]);

  const commitValue = (raw: string) => {
    const parsed = parseDraft(raw);
    if (!Number.isFinite(parsed)) {
      setDraft(String(committedRef.current));
      return;
    }

    const next = clamp(parsed, min, max);
    setDraft(String(next));

    if (next === committedRef.current) {
      return;
    }
    committedRef.current = next;
    onChange(next);
  };

  const commit = () => {
    clearCommitTimer();
    commitValue(draft);
  };

  const scheduleCommit = (raw: string) => {
    clearCommitTimer();
    if (!Number.isFinite(parseDraft(raw))) {
      return;
    }
    commitTimerRef.current = setTimeout(() => {
      commitTimerRef.current = null;
      commitValue(raw);
    }, COMMIT_DELAY_MS);
  };

  const restore = () => {
    clearCommitTimer();
    committedRef.current = value;
    setDraft(String(value));
  };

  return (
    <div className="lookout-numeric">
      <label className="lookout-numeric-label" htmlFor={inputId}>
        {label}
      </label>
      <span className="lookout-numeric-field">
        <input
          id={inputId}
          className="lookout-input-number lookout-numeric-input"
          type="number"
          inputMode="decimal"
          value={draft}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onChange={event => {
            const next = event.currentTarget.value;
            setDraft(next);
            scheduleCommit(next);
          }}
          onBlur={commit}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              restore();
            } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
              event.preventDefault();
              clearCommitTimer();
              const base = Number.isFinite(parseDraft(draft))
                ? parseDraft(draft)
                : committedRef.current;
              const delta = event.key === 'ArrowUp' ? step : -step;
              const next = clamp(
                Math.round((base + delta) * 100) / 100,
                min,
                max,
              );
              committedRef.current = next;
              setDraft(String(next));
              if (next !== value) {
                onChange(next);
              }
            }
          }}
        />
        {unit ? <span className="lookout-numeric-unit">{unit}</span> : null}
      </span>
    </div>
  );
}
