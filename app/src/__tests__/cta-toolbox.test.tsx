import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toolbox } from '../components/Toolbox';
import {
  createElementFromToolboxItem,
  defaultTheme,
  TOOLBOX_ITEMS,
  toolboxItemsByCategory,
} from '../store/elementFactory';
import { useProjectStore } from '../store/useProjectStore';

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

function mountToolbox() {
  mockTokens();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  const onAdd = vi.fn();
  act(() => {
    root.render(<Toolbox onAdd={onAdd} />);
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

function openCategory(container: HTMLElement, category: string): void {
  const header = Array.from(
    container.querySelectorAll('button[aria-expanded]'),
  ).find(button => button.textContent?.trim() === category);
  if (!header) {
    throw new Error(`Categoria non trovata: ${category}`);
  }
  clickElement(header);
}

describe('Toolbox Bottoni CTA — anteprime e inserimento', () => {
  beforeEach(() => {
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
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mostra la preview visiva per ogni CTA e per il vecchio email-cta', () => {
    const { container, unmount } = mountToolbox();
    openCategory(container, 'Bottoni CTA');

    const items = toolboxItemsByCategory('Bottoni CTA');
    expect(container.querySelectorAll('[data-button-preview]')).toHaveLength(6);

    for (const item of items) {
      const preview = container.querySelector(
        `[data-testid="button-preview-${item.id}"]`,
      );
      expect(preview, item.id).not.toBeNull();
      expect(preview?.getAttribute('data-button-preview')).toBe(item.shapeType);
      expect(preview?.getAttribute('title')).toBe(`Anteprima: ${item.label}`);
      expect(preview?.getAttribute('aria-label')).toBe(
        `Anteprima: ${item.label}`,
      );
      const card = preview?.closest('[role="button"]');
      expect(card, item.id).not.toBeNull();
      // I bottoni singoli restano trascinabili come prima.
      expect(card?.getAttribute('draggable')).toBe('true');
      expect(card?.querySelector('.lookout-library-icon')).toBeNull();

      const surface = preview?.querySelector(
        '[data-button-preview-surface="true"]',
      );
      expect(surface, item.id).not.toBeNull();
      expect(surface?.getAttribute('data-preview-fill')).toBe(
        item.defaults.fill,
      );
      expect(surface?.getAttribute('data-preview-stroke')).toBe(
        item.defaults.stroke,
      );
      expect(surface?.getAttribute('data-preview-stroke-width')).toBe(
        String(item.defaults.strokeWidth),
      );
      expect(surface?.getAttribute('data-preview-border-style')).toBe(
        item.defaults.borderStyle,
      );
      expect(surface?.getAttribute('data-preview-radius')).toBe(
        String(item.defaults.cornerRadius),
      );
      const surfaceElement = surface as HTMLElement;
      expect(surfaceElement.style.backgroundColor).toBeTruthy();
      if (item.id === 'cta-outline') {
        expect(surfaceElement.style.borderStyle).toBe('solid');
      } else {
        expect(surfaceElement.style.borderStyle).toBe('none');
      }
      if (item.id === 'cta-sharp') {
        expect(surfaceElement.style.borderRadius).toBe('0px');
      }

      const text = preview?.querySelector('[data-button-preview-text="true"]');
      expect(text?.textContent).toBe(item.defaults.text);
      expect(text?.getAttribute('data-preview-color')).toBe(
        item.defaults.color,
      );
      expect(text?.getAttribute('data-preview-font-weight')).toBe(
        String(item.defaults.fontWeight),
      );
      expect(text?.getAttribute('data-preview-text-align')).toBe('center');
      expect(
        parseInt((text as HTMLElement).style.fontSize, 10),
      ).toBeGreaterThan(0);
      if (item.id === 'cta-arrow') {
        expect(text?.textContent).toContain('→');
      }
    }

    openCategory(container, 'Email');
    const emailCtaPreview = container.querySelector(
      '[data-testid="button-preview-email-cta"]',
    );
    expect(emailCtaPreview).not.toBeNull();
    expect(
      emailCtaPreview?.querySelector('[data-button-preview-text="true"]')
        ?.textContent,
    ).toBe("Chiama all'azione");

    unmount();
  });

  it('cliccando una CTA aggiunge il bottone con i default del preset', () => {
    const { container, onAdd, unmount } = mountToolbox();
    openCategory(container, 'Bottoni CTA');

    const items = toolboxItemsByCategory('Bottoni CTA');
    for (const item of items) {
      const card = container.querySelector(
        `[aria-label="Aggiungi ${item.label} (Bottoni CTA)"]`,
      );
      expect(card, item.id).not.toBeNull();
      clickElement(card!);
    }

    expect(onAdd).toHaveBeenCalledTimes(items.length);
    items.forEach((item, index) => {
      expect(onAdd.mock.calls[index]?.[0]).toMatchObject({
        id: item.id,
        category: 'Bottoni CTA',
        type: 'BUTTON',
        shapeType: item.shapeType,
      });
      const element = createElementFromToolboxItem(
        item,
        `el-${item.id}`,
        0,
        0,
        defaultTheme(),
      );
      expect(element).toMatchObject({
        type: 'BUTTON',
        shapeType: item.shapeType,
        width: item.width,
        height: item.height,
        ...item.defaults,
      });
    });
    // I BUTTON singoli non scrivono direttamente nello store: passa da onAdd.
    expect(useProjectStore.getState().elements).toHaveLength(0);
    expect(
      TOOLBOX_ITEMS.filter(i => i.category === 'Bottoni CTA'),
    ).toHaveLength(6);

    unmount();
  });
});
