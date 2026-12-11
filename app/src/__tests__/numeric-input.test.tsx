/* LOOKOUT — NumericInput (Fase 3).
 *
 * Test del comportamento base dell'input numerico: label/valore, conferma
 * su Enter e blur, ripristino con Escape, clamp tra min e max.
 * Usa react-dom/client + act come gli altri test del repo (niente
 * @testing-library/react).
 */

import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NumericInput } from '../components/NumericInput';

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function pressKey(input: HTMLInputElement, key: string): void {
  act(() => {
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
  });
}

function blurInput(input: HTMLInputElement): void {
  act(() => {
    input.dispatchEvent(new FocusEvent('focus', { bubbles: false }));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
}

function mountNumericInput(initialValue = 10) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  const changes: number[] = [];

  act(() => {
    root.render(
      <NumericInput
        label="Larghezza"
        value={initialValue}
        onChange={value => {
          changes.push(value);
        }}
        unit="px"
        min={10}
        max={200}
      />,
    );
  });

  const input = container.querySelector('input');
  if (!input) {
    throw new Error('input non renderizzato');
  }

  return {
    container,
    input,
    changes,
    unmount: () => {
      act(() => root.unmount());
      document.body.removeChild(container);
    },
  };
}

describe('NumericInput', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renderizza label, valore e unità', () => {
    const { container, input, unmount } = mountNumericInput(10);

    const label = container.querySelector('label');
    expect(label).not.toBeNull();
    expect(label?.textContent).toContain('Larghezza');
    expect(label?.getAttribute('for')).toBe(input.id);
    expect(input.value).toBe('10');
    expect(container.textContent).toContain('px');

    unmount();
  });

  it('conferma il valore su Enter', () => {
    const { input, changes, unmount } = mountNumericInput(10);

    setInputValue(input, '20');
    pressKey(input, 'Enter');

    expect(changes).toEqual([20]);
    expect(input.value).toBe('20');

    unmount();
  });

  it('conferma il valore su blur', () => {
    const { input, changes, unmount } = mountNumericInput(10);

    setInputValue(input, '30');
    blurInput(input);

    expect(changes).toEqual([30]);
    expect(input.value).toBe('30');

    unmount();
  });

  it('Escape ripristina il valore precedente senza onChange', () => {
    const { input, changes, unmount } = mountNumericInput(10);

    setInputValue(input, '99');
    expect(input.value).toBe('99');

    pressKey(input, 'Escape');

    expect(input.value).toBe('10');
    expect(changes).toEqual([]);

    unmount();
  });

  it('effettua il clamp tra min e max', () => {
    const { input, changes, unmount } = mountNumericInput(15);

    setInputValue(input, '5');
    blurInput(input);
    expect(changes).toEqual([10]);
    expect(input.value).toBe('10');

    setInputValue(input, '300');
    blurInput(input);
    expect(changes).toEqual([10, 200]);
    expect(input.value).toBe('200');

    unmount();
  });

  it('scarta un input non numerico ripristinando il valore', () => {
    const { input, changes, unmount } = mountNumericInput(10);

    setInputValue(input, 'abc');
    pressKey(input, 'Enter');

    expect(changes).toEqual([]);
    expect(input.value).toBe('10');

    unmount();
  });
});
