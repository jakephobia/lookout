/* LOOKOUT — Blocchi Outlook-safe (W17).
 *
 * Verifica che la categoria Blocchi esponga Intestazione, Apertura, Due
 * colonne e Piè di pagina come modelli table-based multi-elemento, che il
 * click nel Toolbox li inserisca nello store e che l'export compiler li
 * validi come SAFE senza modificare il compiler.
 */

import { act, createElement } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toolbox } from '../components/Toolbox';
import { compileExport } from '../compiler/compileExport';
import {
  getGlobalStatus,
  validateOutlookCompatibility,
} from '../compiler/safeOutlookValidator';
import { OUTLOOK_BLOCK_PRESETS } from '../presets/presets';
import {
  createBlockElementsFromToolboxItem,
  defaultTheme,
  toolboxItemsByCategory,
} from '../store/elementFactory';
import type { CanvasElement, PageSettings } from '../store/types';
import { useProjectStore } from '../store/useProjectStore';

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: true,
};

const tokenStyles = new Map<string, string>([
  ['--color-neutral-0', '#ffffff'],
  ['--color-primary-300', '#94a3b8'],
  ['--color-primary-900', '#0f172a'],
  ['--font-email-2', 'Calibri, Carlito, sans-serif'],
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

function resetStore(): void {
  useProjectStore.getState().setProject({ elements: [], page: { ...PAGE } });
}

function mountToolbox() {
  mockTokens();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  const onAdd = vi.fn();
  act(() => {
    root.render(createElement(Toolbox, { onAdd }));
  });
  return {
    container,
    onAdd,
    unmount: () => {
      act(() => root.unmount());
      document.body.removeChild(container);
      vi.restoreAllMocks();
    },
  };
}

function clickElement(element: Element): void {
  act(() => {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

function openBlocchiCategory(container: HTMLElement): void {
  const header = Array.from(
    container.querySelectorAll('button[aria-expanded]'),
  ).find(button => button.textContent?.includes('Blocchi'));
  if (!header) {
    throw new Error('Categoria Blocchi non trovata');
  }
  clickElement(header);
}

function getBlockCard(container: HTMLElement, label: string): HTMLElement {
  const card = container.querySelector(
    `[aria-label="Aggiungi ${label} (Blocchi)"]`,
  );
  if (!card) {
    throw new Error(`Card blocco non trovata: ${label}`);
  }
  return card as HTMLElement;
}

function clickBlock(container: HTMLElement, label: string): void {
  openBlocchiCategory(container);
  clickElement(getBlockCard(container, label));
}

function rootElements(elements: CanvasElement[]): CanvasElement[] {
  return elements.filter(element => !element.parentId);
}

describe('OUTLOOK_BLOCK_PRESETS e Toolbox Blocchi', () => {
  it('espone i 4 blocchi con etichette italiane e tipo container', () => {
    const items = toolboxItemsByCategory('Blocchi');
    expect(items).toHaveLength(4);
    expect(items.map(item => item.label)).toEqual([
      'Intestazione',
      'Apertura',
      'Due colonne',
      'Piè di pagina',
    ]);
    expect(OUTLOOK_BLOCK_PRESETS.map(preset => preset.kind)).toEqual([
      'header',
      'hero',
      'two-columns',
      'footer',
    ]);
    items.forEach(item => {
      expect(item.type).toBe('CONTAINER');
      expect(item.category).toBe('Blocchi');
      expect(item.block).toBeDefined();
    });
  });

  it('genera un albero di elementi con id stabili e parentId validi', () => {
    const theme = defaultTheme();
    const expectedCounts: Record<string, number> = {
      'block-header': 3,
      'block-hero': 4,
      'block-two-columns': 7,
      'block-footer': 4,
    };

    for (const preset of OUTLOOK_BLOCK_PRESETS) {
      const item = toolboxItemsByCategory('Blocchi').find(
        candidate => candidate.id === preset.toolboxItemId,
      );
      expect(item).toBeDefined();
      if (!item) {
        continue;
      }
      const elements = createBlockElementsFromToolboxItem(
        item,
        'root-test',
        20,
        40,
        theme,
      );
      expect(elements).toHaveLength(expectedCounts[item.id] ?? 0);
      const [root, ...children] = elements;
      expect(root?.id).toBe('root-test');
      expect(root?.type).toBe('CONTAINER');
      expect(root?.parentId).toBeUndefined();
      expect(root?.x).toBe(20);
      expect(root?.y).toBe(40);
      expect(root?.cornerRadius).toBe(0);
      expect(root?.strokeWidth).toBe(0);

      const ids = new Set(elements.map(element => element.id));
      expect(ids.size).toBe(elements.length);
      for (const child of children) {
        expect(child.parentId).toBeDefined();
        expect(ids.has(child.parentId ?? '')).toBe(true);
        expect(child.cornerRadius).toBe(0);
        expect(child.fontFamily).toContain(',');
        expect(child.strokeWidth).toBe(child.type === 'DIVIDER' ? 1 : 0);
      }
    }
  });
});

describe('Inserimento dei blocchi dal Toolbox (click, D16)', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['Intestazione', 'block-header', 3],
    ['Apertura', 'block-hero', 4],
    ['Due colonne', 'block-two-columns', 7],
    ['Piè di pagina', 'block-footer', 4],
  ])(
    'cliccando %s crea %i elementi nello store e seleziona la radice',
    (label, shapeType, expectedCount) => {
      const { container, unmount } = mountToolbox();

      clickBlock(container, label);

      const state = useProjectStore.getState();
      expect(state.elements).toHaveLength(expectedCount);
      const roots = rootElements(state.elements);
      expect(roots).toHaveLength(1);
      const root = roots[0];
      expect(root?.type).toBe('CONTAINER');
      expect(root?.shapeType).toBe(shapeType);
      expect(root?.label).toBe(label);
      expect(state.selectedIds).toEqual([root?.id]);

      const ids = new Set(state.elements.map(element => element.id));
      const children = state.elements.filter(element => element.parentId);
      expect(children).toHaveLength(expectedCount - 1);
      for (const child of children) {
        expect(ids.has(child.parentId ?? '')).toBe(true);
      }

      unmount();
    },
  );

  it('inserendo due blocchi li impila senza sovrapposizione', () => {
    const { container, unmount } = mountToolbox();
    openBlocchiCategory(container);

    clickElement(getBlockCard(container, 'Intestazione'));
    clickElement(getBlockCard(container, 'Apertura'));

    const state = useProjectStore.getState();
    const roots = rootElements(state.elements);
    expect(roots).toHaveLength(2);
    const [first, second] = roots;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect((second?.y ?? 0) >= (first?.y ?? 0) + (first?.height ?? 0)).toBe(
      true,
    );

    const result = compileExport(state.elements, state.page);
    expect(result.status).toBe('SAFE');
    expect(result.issues).toHaveLength(0);

    unmount();
  });
});

describe('Export e validazione Outlook dei blocchi', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['Intestazione', 'block-header', 'Nome azienda', 1],
    ['Apertura', 'block-hero', 'Benvenuto nella nostra newsletter', 1],
    [
      'Due colonne',
      'block-two-columns',
      'Scrivi qui il contenuto della colonna sinistra.',
      3,
    ],
    ['Piè di pagina', 'block-footer', 'Tutti i diritti riservati', 1],
  ])(
    '%s è table-based e valida SAFE dal validator',
    (label, shapeType, expectedText, containerCount) => {
      const { container, unmount } = mountToolbox();
      clickBlock(container, label);
      unmount();

      const state = useProjectStore.getState();
      const project = {
        id: 'project-blocks',
        name: 'Blocchi Outlook',
        version: 1,
        data: {
          elements: state.elements,
          page: state.page,
          assets: [],
          presets: [],
        },
        createdAt: '2026-12-14T00:00:00.000Z',
        updatedAt: '2026-12-14T00:00:00.000Z',
      };
      const issues = validateOutlookCompatibility(project);
      expect(getGlobalStatus(issues)).toBe('SAFE');
      expect(issues).toHaveLength(0);

      const result = compileExport(state.elements, state.page);
      expect(result.status).toBe('SAFE');
      expect(result.issues).toHaveLength(0);
      expect(result.html).toContain('<table role="presentation"');
      expect(result.html).toContain('class="lk-container"');
      // Unico wrapper pagina; ogni riga (root e annidata) ha una tabella-riga.
      expect((result.html.match(/class="lk-container"/g) ?? []).length).toBe(1);
      expect(
        (result.html.match(/class="lk-row-table"/g) ?? []).length,
      ).toBeGreaterThanOrEqual(containerCount + 1);
      expect(result.html).toContain(expectedText);
      expect(result.html).not.toMatch(/display\s*:\s*(flex|grid)/i);

      const root = rootElements(state.elements)[0];
      expect(root?.shapeType).toBe(shapeType);
    },
  );
});
