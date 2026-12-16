import { describe, expect, it, beforeEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement, PageSettings } from '../store/types';
import { PageSettingsPanel } from '../components/PageSettingsPanel';
import { PropertiesPanel } from '../components/PropertiesPanel';
import { ShortcutListener } from '../components/ShortcutListener';

/* D17 — le etichette tecniche CSS non devono comparire nel DOM dei pannelli. */
const FORBIDDEN_TECHNICAL_LABELS = [
  'font-weight',
  'text-align',
  'border-style',
  'opacity',
  'fill',
  'stroke',
  'background-color',
  'font-family',
  'font-size',
  'color',
  'letter-spacing',
  'line-height',
  'border-width',
  'border-radius',
  'border-color',
  'z-index',
  'object-fit',
  'pointer-events',
  'display',
  'transform',
  'width',
  'height',
  'left',
  'top',
] as const;

function collectAccessibleText(container: HTMLElement): string {
  const parts = [container.textContent ?? ''];
  container.querySelectorAll<HTMLElement>('[aria-label]').forEach(element => {
    parts.push(element.getAttribute('aria-label') ?? '');
  });
  return parts.join('\n').toLowerCase();
}

function expectNoTechnicalLabels(container: HTMLElement): void {
  const text = collectAccessibleText(container);
  for (const label of FORBIDDEN_TECHNICAL_LABELS) {
    const escaped = label.replace(/-/g, '\\-');
    const pattern = new RegExp(`(^|[^a-z0-9-])${escaped}([^a-z0-9-]|$)`, 'i');
    expect(pattern.test(text), `Etichetta tecnica visibile: ${label}`).toBe(
      false,
    );
  }
}

function resetPage(overrides: Partial<PageSettings> = {}) {
  useProjectStore.getState().setProject({
    elements: [],
    page: {
      width: 600,
      height: 900,
      backgroundColor: '#ffffff',
      gridSize: 10,
      safeOutlook: false,
      ...overrides,
    },
  });
}

function mountPanel() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof createRoot> | null = null;
  act(() => {
    root = createRoot(container);
    root.render(<PageSettingsPanel />);
  });
  return {
    container,
    unmount: () => act(() => root!.unmount()),
  };
}

function getForceLightCheckbox(container: HTMLElement): HTMLInputElement {
  const checkbox = container.querySelector<HTMLInputElement>(
    '#page-force-light-theme',
  );
  if (!checkbox) {
    throw new Error('Checkbox Forza tema chiaro non trovato');
  }
  return checkbox;
}

describe('Page settings (chunk D)', () => {
  beforeEach(() => {
    resetPage();
    document.body.innerHTML = '';
  });

  it('setPage aggiorna width, height, backgroundColor, gridSize e safeOutlook', () => {
    const store = useProjectStore;
    store.getState().setPage({
      width: 800,
      height: 1200,
      backgroundColor: '#ff0000',
      gridSize: 20,
      safeOutlook: true,
    });
    const page = store.getState().page;
    expect(page.width).toBe(800);
    expect(page.height).toBe(1200);
    expect(page.backgroundColor).toBe('#ff0000');
    expect(page.gridSize).toBe(20);
    expect(page.safeOutlook).toBe(true);
    expect(store.getState().dirty).toBe(true);
  });

  it('rifiuta gridSize non valido (diverso da 5/10/20)', () => {
    const store = useProjectStore;
    store
      .getState()
      .setPage({ gridSize: 7 } as unknown as Partial<PageSettings>);
    store
      .getState()
      .setPage({ gridSize: 15 } as unknown as Partial<PageSettings>);
    store
      .getState()
      .setPage({ gridSize: 0 } as unknown as Partial<PageSettings>);
    expect(store.getState().page.gridSize).toBe(10);
  });

  it('rifiuta width e height <= 0 o non finiti', () => {
    const store = useProjectStore;
    store.getState().setPage({ width: 0 });
    store.getState().setPage({ height: -5 });
    store.getState().setPage({ width: Number.NaN });
    expect(store.getState().page.width).toBe(600);
    expect(store.getState().page.height).toBe(900);
  });

  it('imposta dirty=true dopo una modifica di page', () => {
    const store = useProjectStore;
    store.getState().markClean();
    expect(store.getState().dirty).toBe(false);
    store.getState().setPage({ width: 700 });
    expect(store.getState().dirty).toBe(true);
  });

  it('non imposta dirty per un patch senza modifiche', () => {
    const store = useProjectStore;
    store.getState().markClean();
    store.getState().setPage({ width: 600 });
    store.getState().setPage({ gridSize: 10 });
    expect(store.getState().dirty).toBe(false);
  });

  it('renderizza i controlli del pannello PageSettingsPanel', () => {
    const { unmount } = mountPanel();
    expect(
      document.querySelector('[data-testid="page-settings-panel"]'),
    ).not.toBeNull();
    expect(document.getElementById('page-width')).not.toBeNull();
    expect(document.getElementById('page-height')).not.toBeNull();
    expect(document.getElementById('page-background')).not.toBeNull();
    expect(document.getElementById('page-grid')).not.toBeNull();
    expect(document.getElementById('page-safe-outlook')).not.toBeNull();
    expect(document.querySelector('label[for="page-width"]')).not.toBeNull();
    expect(
      document.querySelector('label[for="page-safe-outlook"]'),
    ).not.toBeNull();
    unmount();
  });

  it('mostra “Forza tema chiaro” attivo di default anche su progetti esistenti', () => {
    const { container, unmount } = mountPanel();
    const checkbox = getForceLightCheckbox(container);
    expect(checkbox.checked).toBe(true);
    expect(
      container.querySelector('label[for="page-force-light-theme"]')
        ?.textContent,
    ).toContain('Forza tema chiaro nell’email');
    const note = document.getElementById('page-force-light-theme-note');
    expect(note?.textContent).toContain('Outlook desktop');
    expect(note?.textContent).toContain('Gmail');
    expect(note?.textContent).toContain('Apple Mail');
    unmount();
  });

  it('disattiva Forza tema chiaro aggiornando page e dirty', () => {
    const { container, unmount } = mountPanel();
    const checkbox = getForceLightCheckbox(container);
    act(() => {
      checkbox.click();
    });
    expect(useProjectStore.getState().page.forceLightTheme).toBe(false);
    expect(useProjectStore.getState().dirty).toBe(true);
    unmount();
  });

  it('riattiva Forza tema chiaro quando il progetto aveva il valore false', () => {
    resetPage({ forceLightTheme: false });
    const { container, unmount } = mountPanel();
    const checkbox = getForceLightCheckbox(container);
    expect(checkbox.checked).toBe(false);
    act(() => {
      checkbox.click();
    });
    expect(useProjectStore.getState().page.forceLightTheme).toBe(true);
    unmount();
  });
});

/* ------------------------------------------------------------------ */
/* PropertiesPanel — controlli grafici (W4)                            */
/* ------------------------------------------------------------------ */

function makeElement(patch: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'element-props',
    type: 'SHAPE',
    x: 0,
    y: 0,
    width: 120,
    height: 80,
    rotation: 0,
    zIndex: 1,
    opacity: 0.5,
    locked: false,
    visible: true,
    scaleX: 1,
    scaleY: 1,
    text: '',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    fill: '#ff0000',
    stroke: '#00ff00',
    strokeWidth: 2,
    borderStyle: 'solid',
    color: '#0000ff',
    fontFamily: 'Arial',
    fontSize: 16,
    fontWeight: 'normal',
    textAlign: 'left',
    lineHeight: 1.5,
    letterSpacing: 0,
    ...patch,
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

function clickElement(element: Element): void {
  act(() => {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

async function flushAsync(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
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

function setSelectValue(select: HTMLSelectElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value',
  )?.set;
  act(() => {
    setter?.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function setTextareaValue(textarea: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    'value',
  )?.set;
  act(() => {
    setter?.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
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
    unmount: () => act(() => root?.unmount()),
  };
}

function storedElement(elementId = 'element-props'): CanvasElement {
  const element = useProjectStore
    .getState()
    .elements.find(item => item.id === elementId);
  if (!element) {
    throw new Error('Elemento non trovato nello store');
  }
  return element;
}

describe('PageSettingsPanel sfondo pagina (W4)', () => {
  beforeEach(() => {
    resetPage();
    document.body.innerHTML = '';
  });

  it('usa ColorPicker per lo sfondo pagina e aggiorna backgroundColor', async () => {
    const { container, unmount } = mountPanel();
    const trigger = requireElement<HTMLButtonElement>(
      container,
      '#page-background',
    );
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    const label = container.querySelector('label[for="page-background"]');
    expect(label?.textContent).toContain('Sfondo pagina');

    clickElement(trigger);
    await flushAsync();
    // Il popover ColorPicker è in portal su document.body.
    const hexInput = requireElement<HTMLInputElement>(
      document.body,
      'input[placeholder="#rrggbb"]',
    );
    setInputValue(hexInput, '#123456');

    expect(useProjectStore.getState().page.backgroundColor).toBe('#123456');
    unmount();
  });

  it('non mostra etichette tecniche nel pannello Impostazioni pagina', () => {
    const { container, unmount } = mountPanel();

    expect(container.textContent).toContain('Sfondo pagina');
    expectNoTechnicalLabels(container);

    unmount();
  });
});

describe('PropertiesPanel controlli grafici (W4)', () => {
  beforeEach(() => {
    resetPage();
    document.body.innerHTML = '';
  });

  it('renderizza ColorPicker, select, segmentato e slider opacità', () => {
    const { container, unmount } = mountProperties(makeElement());

    const fillTrigger = requireElement<HTMLButtonElement>(
      container,
      '#element-property-fill',
    );
    expect(fillTrigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(
      requireElement<HTMLButtonElement>(
        container,
        '#element-property-stroke',
      ).getAttribute('aria-haspopup'),
    ).toBe('dialog');
    expect(
      requireElement<HTMLButtonElement>(
        container,
        '#element-property-color',
      ).getAttribute('aria-haspopup'),
    ).toBe('dialog');
    expect(
      container.querySelector('label[for="element-property-fill"]')
        ?.textContent,
    ).toContain('Riempimento');
    expect(
      container.querySelector('label[for="element-property-stroke"]')
        ?.textContent,
    ).toContain('Contorno');
    expect(
      container.querySelector('label[for="element-property-color"]')
        ?.textContent,
    ).toContain('Colore testo');
    expect(
      container.querySelector('label[for="element-property-fontFamily"]')
        ?.textContent,
    ).toContain('Tipo di carattere');
    expect(
      container.querySelector('label[for="element-property-fontSize"]')
        ?.textContent,
    ).toContain('Dimensione testo');
    expect(
      container.querySelector('label[for="element-property-fontWeight"]')
        ?.textContent,
    ).toContain('Spessore carattere');
    expect(
      container.querySelector('#element-property-textAlign-label')?.textContent,
    ).toContain('Allineamento testo');
    expect(
      container.querySelector('label[for="element-property-borderStyle"]')
        ?.textContent,
    ).toContain('Stile bordo');
    expect(
      container.querySelector('label[for="element-property-opacity"]')
        ?.textContent,
    ).toContain('Opacità');
    expect(container.textContent).toContain('Aspetto');
    expect(fillTrigger.getAttribute('aria-label')).toContain('#FF0000');

    const fontSelect = requireElement<HTMLSelectElement>(
      container,
      '#element-property-fontFamily',
    );
    expect(Array.from(fontSelect.options).map(option => option.value)).toEqual([
      'Arial',
      'Helvetica',
      'Georgia',
      'Verdana',
      'Tahoma',
      'Times New Roman',
      'Trebuchet MS',
      'Courier New',
      'Segoe UI',
    ]);
    expect(fontSelect.value).toBe('Arial');

    const weightSelect = requireElement<HTMLSelectElement>(
      container,
      '#element-property-fontWeight',
    );
    expect(
      Array.from(weightSelect.options).map(option => option.value),
    ).toEqual(['400', '600', '700']);
    expect(weightSelect.value).toBe('400');

    const borderSelect = requireElement<HTMLSelectElement>(
      container,
      '#element-property-borderStyle',
    );
    expect(
      Array.from(borderSelect.options).map(option => option.value),
    ).toEqual(['none', 'solid', 'dashed', 'dotted']);
    expect(borderSelect.value).toBe('solid');

    const alignGroup = requireElement<HTMLElement>(
      container,
      '[role="group"][aria-labelledby="element-property-textAlign-label"]',
    );
    expect(alignGroup.querySelectorAll('button[aria-pressed]')).toHaveLength(4);
    expect(
      requireElement<HTMLButtonElement>(
        alignGroup,
        '[aria-label="Allinea a sinistra"]',
      ).getAttribute('aria-pressed'),
    ).toBe('true');

    const opacityInput = requireElement<HTMLInputElement>(
      container,
      '#element-property-opacity',
    );
    expect(opacityInput.type).toBe('range');
    expect(opacityInput.min).toBe('0');
    expect(opacityInput.max).toBe('1');
    expect(opacityInput.value).toBe('0.5');
    expect(opacityInput.getAttribute('aria-valuetext')).toBe('50%');
    expect(opacityInput.parentElement?.textContent).toContain('50%');

    unmount();
  });

  it('le interazioni aggiornano elemento nello store', async () => {
    const { container, unmount } = mountProperties(makeElement());

    setSelectValue(
      requireElement<HTMLSelectElement>(
        container,
        '#element-property-fontFamily',
      ),
      'Georgia',
    );
    expect(storedElement().fontFamily).toBe('Georgia');

    setSelectValue(
      requireElement<HTMLSelectElement>(
        container,
        '#element-property-fontWeight',
      ),
      '700',
    );
    expect(storedElement().fontWeight).toBe('700');

    clickElement(
      requireElement<HTMLButtonElement>(
        container,
        '[aria-label="Allinea al centro"]',
      ),
    );
    expect(storedElement().textAlign).toBe('center');

    setSelectValue(
      requireElement<HTMLSelectElement>(
        container,
        '#element-property-borderStyle',
      ),
      'dashed',
    );
    expect(storedElement().borderStyle).toBe('dashed');

    const opacityInput = requireElement<HTMLInputElement>(
      container,
      '#element-property-opacity',
    );
    setInputValue(opacityInput, '0.75');
    expect(storedElement().opacity).toBe(0.75);
    expect(opacityInput.getAttribute('aria-valuetext')).toBe('75%');

    clickElement(
      requireElement<HTMLButtonElement>(container, '#element-property-fill'),
    );
    await flushAsync();
    const hexInput = requireElement<HTMLInputElement>(
      document.body,
      'input[placeholder="#rrggbb"]',
    );
    setInputValue(hexInput, '#00ff00');
    expect(storedElement().fill).toBe('#00ff00');

    unmount();
  });

  it('non mostra etichette tecniche in nessuna scheda (D17)', () => {
    const { container, unmount } = mountProperties(makeElement());

    expectNoTechnicalLabels(container);
    const tabButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        '[role="group"][aria-label="Categorie proprietà"] button',
      ),
    );
    expect(tabButtons).toHaveLength(4);
    for (const tabButton of tabButtons) {
      clickElement(tabButton);
      expectNoTechnicalLabels(container);
    }

    unmount();
  });

  it('usa etichette italiane per i campi di contenuto testuali', () => {
    const { container, unmount } = mountProperties(
      makeElement({
        type: 'BUTTON',
        text: 'Acquista ora',
        href: 'https://example.com',
      }),
    );

    expect(
      container.querySelector('label[for="element-content-text"]')?.textContent,
    ).toBe('Testo');
    expect(
      container.querySelector('label[for="element-content-href"]')?.textContent,
    ).toBe('Link CTA (URL)');
    expectNoTechnicalLabels(container);

    unmount();
  });

  it('elemento bloccato: tutti i controlli grafici sono disabilitati', () => {
    const { container, unmount } = mountProperties(
      makeElement({ locked: true }),
    );

    expect(
      requireElement<HTMLButtonElement>(container, '#element-property-fill')
        .disabled,
    ).toBe(true);
    expect(
      requireElement<HTMLSelectElement>(
        container,
        '#element-property-fontFamily',
      ).disabled,
    ).toBe(true);
    expect(
      requireElement<HTMLSelectElement>(
        container,
        '#element-property-fontWeight',
      ).disabled,
    ).toBe(true);
    expect(
      requireElement<HTMLSelectElement>(
        container,
        '#element-property-borderStyle',
      ).disabled,
    ).toBe(true);
    expect(
      requireElement<HTMLInputElement>(container, '#element-property-opacity')
        .disabled,
    ).toBe(true);
    const alignButtons = container.querySelectorAll<HTMLButtonElement>(
      '[aria-label^="Allinea"], [aria-label="Giustifica testo"]',
    );
    expect(alignButtons.length).toBe(4);
    alignButtons.forEach(button => {
      expect(button.disabled).toBe(true);
    });

    unmount();
  });

  it('fontFamily non D14 resta selezionabile come opzione attuale', () => {
    const { container, unmount } = mountProperties(
      makeElement({ fontFamily: 'Calibri, Carlito, sans-serif' }),
    );
    const fontSelect = requireElement<HTMLSelectElement>(
      container,
      '#element-property-fontFamily',
    );
    expect(fontSelect.value).toBe('Calibri, Carlito, sans-serif');
    expect(fontSelect.options[0]?.textContent).toContain('attuale');

    unmount();
  });

  it('il testo usa una textarea multiriga e mantiene gli a capo nello store', () => {
    const { container, unmount } = mountProperties(
      makeElement({
        type: 'TEXT',
        text: 'Riga 1\nRiga 2',
        content: 'Riga 1\nRiga 2',
      }),
    );

    expect(container.querySelector('input#element-content-text')).toBeNull();
    const textarea = requireElement<HTMLTextAreaElement>(
      container,
      'textarea#element-content-text',
    );
    expect(textarea.value).toBe('Riga 1\nRiga 2');
    expect(textarea.getAttribute('aria-label')).toBe('Testo');
    expect(
      container.querySelector('label[for="element-content-text"]')?.textContent,
    ).toBe('Testo');

    setTextareaValue(textarea, 'Prima\nSeconda\nTerza');
    expect(storedElement().text).toBe('Prima\nSeconda\nTerza');
    expect(storedElement().content).toBe('Prima\nSeconda\nTerza');

    setTextareaValue(textarea, '');
    expect(storedElement().text).toBe('');
    expect(storedElement().content).toBe('');

    unmount();
  });

  it('il pulsante usa la textarea e sincronizza testo, contenuto ed etichetta', () => {
    const { container, unmount } = mountProperties(
      makeElement({
        type: 'BUTTON',
        text: 'CTA',
        content: 'CTA',
        label: 'CTA',
        href: 'https://example.com',
      }),
    );

    const textarea = requireElement<HTMLTextAreaElement>(
      container,
      'textarea#element-content-text',
    );
    expect(
      requireElement<HTMLInputElement>(container, '#element-content-href')
        .tagName,
    ).toBe('INPUT');

    setTextareaValue(textarea, 'Riga 1\nRiga 2');
    expect(storedElement().text).toBe('Riga 1\nRiga 2');
    expect(storedElement().content).toBe('Riga 1\nRiga 2');
    expect(storedElement().label).toBe('Riga 1\nRiga 2');

    unmount();
  });

  it('ShortcutListener non intercetta Enter/Delete dentro la textarea', () => {
    const { container, unmount } = mountProperties(
      makeElement({ type: 'TEXT', text: 'Testo', content: 'Testo' }),
    );
    const shortcutContainer = document.createElement('div');
    document.body.appendChild(shortcutContainer);
    let shortcutRoot: ReturnType<typeof createRoot> | null = null;
    act(() => {
      shortcutRoot = createRoot(shortcutContainer);
      shortcutRoot.render(<ShortcutListener />);
    });

    const textarea = requireElement<HTMLTextAreaElement>(
      container,
      'textarea#element-content-text',
    );
    textarea.focus();

    const enterEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      textarea.dispatchEvent(enterEvent);
    });
    expect(enterEvent.defaultPrevented).toBe(false);

    const deleteEvent = new KeyboardEvent('keydown', {
      key: 'Delete',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      textarea.dispatchEvent(deleteEvent);
    });
    expect(deleteEvent.defaultPrevented).toBe(false);
    expect(storedElement().id).toBe('element-props');

    act(() => shortcutRoot?.unmount());
    unmount();
  });
});
