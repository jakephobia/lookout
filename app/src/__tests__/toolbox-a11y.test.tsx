/* LOOKOUT — Toolbox: accessibilità e tastiera (Step 3).

 * Verifica che ogni elemento della toolbox sia raggiungibile da tastiera
 * (alternativa accessibile all'aggiunta canvas via drag) e che l'attivazione
 * tramite Enter / Space aggiunga l'elemento al progetto.
 */

import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toolbox } from '../components/Toolbox';

const tokenStyles = new Map<string, string>([
  ['--color-neutral-0', '#ffffff'],
  ['--color-primary-100', '#e2e8f0'],
  ['--color-primary-200', '#cbd5e1'],
  ['--color-primary-300', '#94a3b8'],
  ['--color-primary-400', '#64748b'],
  ['--color-primary-500', '#334155'],
  ['--color-primary-700', '#1e293b'],
  ['--color-primary-900', '#0f172a'],
  ['--color-accent-100', '#dbeafe'],
  ['--color-accent-600', '#2563eb'],
  ['--color-neutral-50', '#f8fafc'],
  ['--state-focus', '#2563eb'],
  ['--font-ui', 'Inter, sans-serif'],
  ['--text-xs', '11px'],
  ['--text-md', '16px'],
  ['--space-1', '4px'],
  ['--space-2', '8px'],
  ['--space-3', '12px'],
  ['--space-4', '16px'],
  ['--radius-md', '4px'],
  ['--radius-pill', '9999px'],
  ['--safe-red', '#ef4444'],
  ['--safe-red-bg', '#fee2e2'],
  ['--safe-red-text', '#7f1d1d'],
  ['--radius-sm', '2px'],
]);

function mockTokens(): void {
  const mockImplementation = (_element: Element) =>
    ({
      getPropertyValue: (name: string) => tokenStyles.get(name) || '',
    }) as unknown as CSSStyleDeclaration;
  vi.spyOn(window, 'getComputedStyle').mockImplementation(mockImplementation);
  (globalThis as unknown as { getComputedStyle: unknown }).getComputedStyle =
    mockImplementation;
}

function mountToolbox() {
  mockTokens();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  const added: string[] = [];
  act(() => {
    root.render(
      <Toolbox
        onAdd={item => {
          added.push(item.id);
        }}
      />,
    );
  });
  return {
    container,
    added,
    unmount: () => {
      act(() => root.unmount());
      document.body.removeChild(container);
      vi.restoreAllMocks();
    },
  };
}

function pressKeyOn(element: Element, key: string): void {
  act(() => {
    element.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
  });
}

describe('Toolbox — accessibilità e tastiera (Step 3)', () => {
  beforeEach(() => {
    vi.spyOn(window, 'getComputedStyle');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ogni elemento della toolbox ha ruolo button, tabindex 0 e aria-label', () => {
    const { container, unmount } = mountToolbox();

    const cards = container.querySelectorAll('[role="button"]');
    expect(cards.length).toBeGreaterThan(0);

    for (const card of cards) {
      expect(card.getAttribute('tabindex')).toBe('0');
      const label = card.getAttribute('aria-label');
      expect(label).not.toBeNull();
      expect(label!.length).toBeGreaterThan(0);
    }

    const cerchio = container.querySelector(
      '[aria-label="Aggiungi Cerchio (Forme)"]',
    );
    expect(cerchio).not.toBeNull();

    unmount();
  });

  it("l'attivazione da tastiera (Enter e Space) aggiunge l'elemento", () => {
    const { container, added, unmount } = mountToolbox();

    const cerchio = container.querySelector(
      '[aria-label="Aggiungi Cerchio (Forme)"]',
    )! as HTMLElement;
    expect(added).toHaveLength(0);

    pressKeyOn(cerchio, 'Enter');
    expect(added).toHaveLength(1);

    pressKeyOn(cerchio, ' ');
    expect(added).toHaveLength(2);

    unmount();
  });

  it('il click sul pulsante aggiunge l elemento (stato preservato)', () => {
    const { container, added, unmount } = mountToolbox();

    const cerchio = container.querySelector(
      '[aria-label="Aggiungi Cerchio (Forme)"]',
    )! as HTMLElement;
    act(() => {
      cerchio.focus();
      cerchio.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    expect(added).toHaveLength(1);

    unmount();
  });
});
