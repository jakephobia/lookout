import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { PropertiesPanel } from '../components/PropertiesPanel';
import {
  createElementFromToolboxItem,
  defaultTheme,
  toolboxItemsByCategory,
  type ToolboxItem,
} from '../store/elementFactory';
import type { CanvasElement } from '../store/types';
import { useProjectStore } from '../store/useProjectStore';

function createCtaElement(): CanvasElement {
  const item = toolboxItemsByCategory('Bottoni CTA').find(
    candidate => candidate.id === 'cta-rounded',
  ) as ToolboxItem;
  return createElementFromToolboxItem(item, 'cta-prop', 20, 30, defaultTheme());
}

function PropertiesHarness({ elementId }: { elementId: string }) {
  const element = useProjectStore(
    state => state.elements.find(item => item.id === elementId) ?? null,
  );
  return <PropertiesPanel element={element} />;
}

function mountProperties(element: CanvasElement) {
  useProjectStore.getState().setProject({
    elements: [element],
    page: {
      width: 600,
      height: 900,
      backgroundColor: '#ffffff',
      gridSize: 10,
      safeOutlook: false,
    },
  });
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(<PropertiesHarness elementId={element.id} />);
  });
  return {
    container,
    unmount: () => {
      act(() => root?.unmount());
      document.body.removeChild(container);
    },
  };
}

function requireElement<T extends Element>(
  root: ParentNode,
  selector: string,
): T {
  const found = root.querySelector<T>(selector);
  if (!found) {
    throw new Error(`Elemento non trovato: ${selector}`);
  }
  return found;
}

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

function storedElement(elementId = 'cta-prop'): CanvasElement {
  const element = useProjectStore
    .getState()
    .elements.find(item => item.id === elementId);
  if (!element) {
    throw new Error('Elemento non trovato nello store');
  }
  return element;
}

describe('PropertiesPanel — link CTA', () => {
  it('mostra label, placeholder e helper chiari per il link del bottone', () => {
    const element = createCtaElement();
    const { container, unmount } = mountProperties(element);

    expect(
      container.querySelector('label[for="element-content-href"]')?.textContent,
    ).toBe('Link CTA (URL)');
    const input = requireElement<HTMLInputElement>(
      container,
      '#element-content-href',
    );
    expect(input.value).toBe('');
    expect(input.placeholder).toBe('https://esempio.it');
    expect(input.getAttribute('aria-label')).toBe('Link CTA (URL)');
    expect(input.getAttribute('aria-describedby')).toBe(
      'element-content-href-helper',
    );
    const helper = container.querySelector('#element-content-href-helper');
    expect(helper?.textContent).toBe(
      "Incolla qui l'indirizzo: nell'email il pulsante aprirà questo link.",
    );

    unmount();
  });

  it('modificare il campo Link CTA salva href nello store', () => {
    const element = createCtaElement();
    const { container, unmount } = mountProperties(element);
    const input = requireElement<HTMLInputElement>(
      container,
      '#element-content-href',
    );

    setInputValue(input, 'https://esempio.it/offerta');
    expect(storedElement().href).toBe('https://esempio.it/offerta');

    setInputValue(input, 'https://esempio.it/iscriviti');
    expect(storedElement().href).toBe('https://esempio.it/iscriviti');

    unmount();
  });

  it('mantiene il valore href esistente e non mostra il campo link per i testi', () => {
    const button = createCtaElement();
    button.href = 'https://example.com/cta';
    const first = mountProperties(button);
    const input = requireElement<HTMLInputElement>(
      first.container,
      '#element-content-href',
    );
    expect(input.value).toBe('https://example.com/cta');
    first.unmount();

    const text: CanvasElement = {
      ...createCtaElement(),
      id: 'text-prop',
      type: 'TEXT',
      text: 'Testo',
      content: 'Testo',
    };
    const second = mountProperties(text);
    expect(second.container.querySelector('#element-content-href')).toBeNull();
    expect(
      second.container.querySelector('#element-content-href-helper'),
    ).toBeNull();
    second.unmount();
  });
});
