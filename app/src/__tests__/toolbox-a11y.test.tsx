/* LOOKOUT — Toolbox: accessibilità e tastiera (Step 3).

 * Verifica che ogni elemento della toolbox sia raggiungibile da tastiera
 * (alternativa accessibile all'aggiunta canvas via drag) e che l'attivazione
 * tramite Enter / Space aggiunga l'elemento al progetto.
 */

import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toolbox } from '../components/Toolbox';
import { useProjectStore } from '../store/useProjectStore';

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

function mountToolbox(options?: { onOpenAssetLibrary?: () => void }) {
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
        onOpenAssetLibrary={options?.onOpenAssetLibrary}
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

function getCategoryHeader(
  container: HTMLElement,
  category: string,
): HTMLElement {
  const header = Array.from(
    container.querySelectorAll('button[aria-expanded]'),
  ).find(button => button.textContent?.includes(category));
  if (!header) {
    throw new Error(`Header categoria non trovato: ${category}`);
  }
  return header as HTMLElement;
}

function clickCategoryHeader(container: HTMLElement, category: string): void {
  const header = getCategoryHeader(container, category);
  act(() => {
    header.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

function openAllCategories(container: HTMLElement): void {
  const headers = Array.from(
    container.querySelectorAll('button[aria-expanded]'),
  );
  for (const header of headers) {
    act(() => {
      header.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
  }
}

describe('Toolbox — accessibilità e tastiera (Step 3)', () => {
  beforeEach(() => {
    vi.spyOn(window, 'getComputedStyle');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('tutte le categorie sono chiuse di default e il contenuto non è montato', () => {
    const { container, unmount } = mountToolbox();

    const headers = container.querySelectorAll('button[aria-expanded]');
    expect(headers.length).toBeGreaterThan(0);
    for (const header of headers) {
      expect(header.getAttribute('aria-expanded')).toBe('false');
    }

    // Nessuna card montata finché le categorie restano chiuse.
    expect(container.querySelectorAll('[role="button"]')).toHaveLength(0);
    expect(
      container.querySelector('[aria-label="Aggiungi Cerchio (Forme)"]'),
    ).toBeNull();
    expect(
      container.querySelector(
        '[aria-label="Apri libreria asset per Immagine"]',
      ),
    ).toBeNull();

    unmount();
  });

  it('il toggle della categoria aggiorna aria-expanded e monta/smonta il contenuto', () => {
    const { container, unmount } = mountToolbox();
    const header = getCategoryHeader(container, 'Forme');

    // Chevron decorativo: nascosto agli screen reader.
    expect(header.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(
      container.querySelector('[aria-label="Aggiungi Cerchio (Forme)"]'),
    ).toBeNull();

    clickCategoryHeader(container, 'Forme');
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(
      container.querySelector('[aria-label="Aggiungi Cerchio (Forme)"]'),
    ).not.toBeNull();

    clickCategoryHeader(container, 'Forme');
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(
      container.querySelector('[aria-label="Aggiungi Cerchio (Forme)"]'),
    ).toBeNull();

    unmount();
  });

  it('ogni elemento della toolbox ha ruolo button, tabindex 0 e aria-label', () => {
    const { container, unmount } = mountToolbox();

    openAllCategories(container);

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

    clickCategoryHeader(container, 'Forme');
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

  it('la categoria Box è accessibile da tastiera e inserisce container + testo', () => {
    useProjectStore.getState().setProject({
      elements: [],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: true,
      },
    });
    const { container, added, unmount } = mountToolbox();

    clickCategoryHeader(container, 'Box');
    const card = container.querySelector(
      '[aria-label="Aggiungi Box con barra accento (Box)"]',
    ) as HTMLElement | null;
    expect(card).not.toBeNull();
    expect(card?.getAttribute('role')).toBe('button');
    expect(card?.getAttribute('tabindex')).toBe('0');
    expect(card?.getAttribute('draggable')).toBe('false');

    pressKeyOn(card!, 'Enter');
    let state = useProjectStore.getState();
    expect(state.elements).toHaveLength(2);
    const root = state.elements.find(element => !element.parentId);
    const child = state.elements.find(element => element.parentId);
    expect(root?.type).toBe('CONTAINER');
    expect(root?.shapeType).toBe('box-accent-left');
    expect(child?.type).toBe('TEXT');
    expect(child?.parentId).toBe(root?.id);

    pressKeyOn(card!, ' ');
    state = useProjectStore.getState();
    expect(state.elements).toHaveLength(4);
    expect(state.elements.filter(element => !element.parentId)).toHaveLength(2);
    expect(added).toHaveLength(0);

    unmount();
  });

  it('la categoria Bottoni CTA è accessibile da tastiera e mostra le anteprime', () => {
    const { container, added, unmount } = mountToolbox();

    clickCategoryHeader(container, 'Bottoni CTA');
    expect(container.querySelectorAll('[data-button-preview]')).toHaveLength(6);
    const card = container.querySelector(
      '[aria-label="Aggiungi CTA arrotondato (Bottoni CTA)"]',
    ) as HTMLElement | null;
    expect(card).not.toBeNull();
    expect(card?.getAttribute('role')).toBe('button');
    expect(card?.getAttribute('tabindex')).toBe('0');
    expect(card?.getAttribute('draggable')).toBe('true');

    pressKeyOn(card!, 'Enter');
    expect(added).toEqual(['cta-rounded']);
    pressKeyOn(card!, ' ');
    expect(added).toEqual(['cta-rounded', 'cta-rounded']);

    unmount();
  });

  it('la card immagine apre la libreria asset senza upload diretto né elementi', () => {
    const onOpenAssetLibrary = vi.fn();
    const { container, added, unmount } = mountToolbox({
      onOpenAssetLibrary,
    });

    clickCategoryHeader(container, 'Media');
    const card = container.querySelector(
      '[aria-label="Apri libreria asset per Immagine"]',
    ) as HTMLElement | null;
    expect(card).not.toBeNull();
    expect(container.querySelector('input[type="file"]')).toBeNull();

    act(() => {
      card!.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    expect(onOpenAssetLibrary).toHaveBeenCalledTimes(1);
    expect(added).toHaveLength(0);

    unmount();
  });

  it('il click sul pulsante aggiunge l elemento (stato preservato)', () => {
    const { container, added, unmount } = mountToolbox();

    clickCategoryHeader(container, 'Forme');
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

  it('la categoria Barra della lingua è accessibile da tastiera e inserisce un language-bar', () => {
    useProjectStore.getState().setProject({
      elements: [],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: true,
      },
    });
    const { container, added, unmount } = mountToolbox();

    clickCategoryHeader(container, 'Barra della lingua');
    expect(
      container.querySelectorAll('[data-language-bar-preview]'),
    ).toHaveLength(5);
    const card = container.querySelector(
      '[aria-label="Aggiungi Bandierine | IT | EN | CN (Barra della lingua)"]',
    ) as HTMLElement | null;
    expect(card).not.toBeNull();
    expect(card?.getAttribute('role')).toBe('button');
    expect(card?.getAttribute('tabindex')).toBe('0');
    // La card della barra lingua è anche trascinabile sul canvas.
    expect(card?.getAttribute('draggable')).toBe('true');

    pressKeyOn(card!, 'Enter');
    let state = useProjectStore.getState();
    expect(state.elements).toHaveLength(1);
    const element = state.elements[0]!;
    expect(element.type).toBe('SHAPE');
    expect(element.shapeType).toBe('language-bar');
    expect(element.languageBar).toMatchObject({
      style: 'flags-pipes',
      languages: ['it', 'en', 'zh'],
      activeLanguage: 'it',
    });
    // L'inserimento diretto nello store non passa dal callback onAdd.
    expect(added).toHaveLength(0);

    pressKeyOn(card!, ' ');
    state = useProjectStore.getState();
    expect(state.elements).toHaveLength(2);

    unmount();
  });
});
