/* LOOKOUT — Test: PropertiesPanel per la "Barra della lingua".
 *
 * Copre: sezione dedicata visibile solo per SHAPE language-bar, stile,
 * lingue (toggle con protezione dell'ultima lingua), showFlags, labelMode,
 * lingua attiva, colori attivi e proprietà generiche ancora funzionanti.
 */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { PropertiesPanel } from '../components/PropertiesPanel';
import type { CanvasElement, LanguageBarConfig } from '../store/types';
import { LANGUAGE_DEFINITIONS } from '../utils/languageBar';
import { useProjectStore } from '../store/useProjectStore';

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function makeLanguageBarElement(
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  const languageBar: LanguageBarConfig = {
    style: 'flags-pipes',
    languages: ['it', 'en', 'zh'],
    activeLanguage: 'it',
    showFlags: true,
    labelMode: 'short',
    activeColor: '#2563eb',
    activeTextColor: '#ffffff',
  };
  return {
    id: 'lang-bar-prop',
    type: 'SHAPE',
    shapeType: 'language-bar',
    x: 0,
    y: 0,
    width: 250,
    height: 36,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    locked: false,
    visible: true,
    opacity: 1,
    fill: 'transparent',
    stroke: '#cbd5e1',
    strokeWidth: 0,
    borderStyle: 'none',
    color: '#0f172a',
    fontFamily: 'Arial',
    fontSize: 15,
    fontWeight: 'bold',
    text: '',
    imageSrc: null,
    textAlign: 'left',
    cornerRadius: 0,
    label: '',
    languageBar,
    ...overrides,
  };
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
      act(() => {
        root?.unmount();
      });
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

function storedElement(): CanvasElement {
  const element = useProjectStore
    .getState()
    .elements.find(item => item.id === 'lang-bar-prop');
  if (!element) {
    throw new Error('Elemento non trovato nello store');
  }
  return element;
}

function storedLanguageBar(): LanguageBarConfig {
  return storedElement().languageBar!;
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

function setSelectValue(
  container: HTMLElement,
  id: string,
  value: string,
): void {
  const select = requireElement<HTMLSelectElement>(container, `#${id}`);
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function clickCheckbox(container: HTMLElement, id: string): void {
  const input = requireElement<HTMLInputElement>(container, `#${id}`);
  act(() => {
    input.click();
  });
}

function openColorPicker(container: HTMLElement, id: string): void {
  const trigger = requireElement<HTMLButtonElement>(container, `#${id}`);
  act(() => {
    trigger.click();
  });
}

function colorInput(): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>(
    'input[placeholder="#rrggbb"]',
  );
}

function closeColorPopover(): void {
  act(() => {
    document.body.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true }),
    );
  });
}

/* ------------------------------------------------------------------ */
/* Test                                                               */
/* ------------------------------------------------------------------ */

describe('PropertiesPanel — barra della lingua', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('mostra la sezione "Barra della lingua" solo per gli elementi language-bar', () => {
    const element = makeLanguageBarElement();
    const { container, unmount } = mountProperties(element);

    const section = container.querySelector(
      '[data-testid="inspector-language-bar"]',
    );
    expect(section).not.toBeNull();
    expect(section?.textContent).toContain('Barra della lingua');

    const styleSelect = requireElement<HTMLSelectElement>(
      container,
      '#language-bar-style',
    );
    expect(styleSelect.options).toHaveLength(5);
    expect(Array.from(styleSelect.options).map(o => o.value)).toEqual([
      'flags-pipes',
      'pills',
      'underline',
      'dark',
      'soft-buttons',
    ]);

    unmount();

    // Elemento generico: nessuna sezione lingua.
    const base = makeLanguageBarElement();
    const { languageBar, ...generic } = base;
    expect(languageBar).toBeDefined();
    generic.id = 'generic-prop';
    const second = mountProperties(generic);
    expect(
      second.container.querySelector('[data-testid="inspector-language-bar"]'),
    ).toBeNull();
    second.unmount();
  });

  it('cambiando lo stile si aggiorna la config e si applicano i default dello stile', () => {
    const element = makeLanguageBarElement();
    const { container, unmount } = mountProperties(element);

    expect(storedLanguageBar().style).toBe('flags-pipes');
    expect(storedLanguageBar().labelMode).toBe('short');

    setSelectValue(container, 'language-bar-style', 'pills');

    const bar = storedLanguageBar();
    expect(bar.style).toBe('pills');
    // Default coerenti dello stile applicati, lingue mantenute.
    expect(bar.languages).toEqual(['it', 'en', 'zh']);
    expect(bar.labelMode).toBe('full');
    expect(bar.showFlags).toBe(true);
    expect(bar.activeColor).toBe('#2563eb');
    expect(bar.activeTextColor).toBe('#ffffff');
    // Proprietà elemento aggiornate dallo stile.
    expect(storedElement().fill).toBe('#f1f5f9');
    expect(storedElement().cornerRadius).toBe(24);

    // Torna a flags-pipes: i default si rieseguono.
    setSelectValue(container, 'language-bar-style', 'flags-pipes');
    expect(storedLanguageBar().style).toBe('flags-pipes');
    expect(storedLanguageBar().labelMode).toBe('short');
    expect(storedElement().fill).toBe('transparent');

    unmount();
  });

  it('mostra tutte le 6 lingue con bandierina e le toggle aggiornano la config', () => {
    const element = makeLanguageBarElement();
    const { container, unmount } = mountProperties(element);

    const initialLanguages = storedLanguageBar().languages;
    for (const def of LANGUAGE_DEFINITIONS) {
      const code = def.code;
      const input = requireElement<HTMLInputElement>(
        container,
        `#language-bar-lang-${code}`,
      );
      expect(input.checked).toBe(initialLanguages.includes(code));
      expect(input.getAttribute('aria-label')).toContain(def.shortCode);
      // Bandierina della lingua presente accanto alla checkbox.
      const label = input.closest('label');
      expect(label?.querySelector('img[src]')).not.toBeNull();
    }

    // Deseleziono EN: viene rimossa in ordine canonico.
    clickCheckbox(container, 'language-bar-lang-en');
    expect(storedLanguageBar().languages).toEqual(['it', 'zh']);
    expect(
      requireElement<HTMLInputElement>(container, '#language-bar-lang-en')
        .checked,
    ).toBe(false);

    // Riselenzio EN: rientra in ordine canonico (it, en, zh).
    clickCheckbox(container, 'language-bar-lang-en');
    expect(storedLanguageBar().languages).toEqual(['it', 'en', 'zh']);

    unmount();
  });

  it("l'ultima lingua visibile non è deselezionabile", () => {
    const element = makeLanguageBarElement();
    const { container, unmount } = mountProperties(element);

    // Rimango con una sola lingua.
    clickCheckbox(container, 'language-bar-lang-zh');
    expect(storedLanguageBar().languages).toEqual(['it', 'en']);
    clickCheckbox(container, 'language-bar-lang-en');
    expect(storedLanguageBar().languages).toEqual(['it']);

    const last = requireElement<HTMLInputElement>(
      container,
      '#language-bar-lang-it',
    );
    expect(last.checked).toBe(true);
    expect(last.disabled).toBe(true);
    expect(last.getAttribute('title')).toContain('unica lingua');

    // Il click sulla checkbox disabilitata non cambia nulla.
    act(() => {
      last.click();
    });
    expect(storedLanguageBar().languages).toEqual(['it']);

    unmount();
  });

  it('la lingua attiva dello store non è deselezionabile', () => {
    const element = makeLanguageBarElement();
    const { container, unmount } = mountProperties(element);

    const itBox = requireElement<HTMLInputElement>(
      container,
      '#language-bar-lang-it',
    );
    expect(itBox.checked).toBe(true);
    expect(itBox.disabled).toBe(true);
    expect(itBox.getAttribute('title')).toContain('lingua attiva');

    act(() => {
      itBox.click();
    });
    expect(storedLanguageBar().languages).toEqual(['it', 'en', 'zh']);

    // Le altre lingue restano deselezionabili normalmente.
    clickCheckbox(container, 'language-bar-lang-en');
    expect(storedLanguageBar().languages).toEqual(['it', 'zh']);

    const select = requireElement<HTMLSelectElement>(
      container,
      '#language-bar-active-language',
    );
    expect(select.value).toBe('it');
    expect(Array.from(select.options).map(o => o.value)).toEqual(['it', 'zh']);

    unmount();
  });

  it('showFlags, labelMode e lingua attiva aggiornano la config', () => {
    const element = makeLanguageBarElement();
    const { container, unmount } = mountProperties(element);

    clickCheckbox(container, 'language-bar-show-flags');
    expect(storedLanguageBar().showFlags).toBe(false);

    setSelectValue(container, 'language-bar-label-mode', 'full');
    expect(storedLanguageBar().labelMode).toBe('full');

    setSelectValue(container, 'language-bar-active-language', 'zh');
    expect(storedLanguageBar().activeLanguage).toBe('zh');

    unmount();
  });

  it('i colori attivi si agiscono tramite ColorPicker', () => {
    const element = makeLanguageBarElement();
    const { container, unmount } = mountProperties(element);

    openColorPicker(container, 'language-bar-active-color');
    const hex = colorInput();
    expect(hex).not.toBeNull();
    setInputValue(hex!, '#ff0000');
    closeColorPopover();
    expect(storedLanguageBar().activeColor).toBe('#ff0000');

    openColorPicker(container, 'language-bar-active-text-color');
    const hex2 = colorInput();
    expect(hex2).not.toBeNull();
    setInputValue(hex2!, '#00ff00');
    closeColorPopover();
    expect(storedLanguageBar().activeTextColor).toBe('#00ff00');

    unmount();
  });

  it("le proprietà generiche (fill, colore testo) aggiornano ancora l'elemento", () => {
    const element = makeLanguageBarElement({ fill: '#ff0000' });
    const { container, unmount } = mountProperties(element);

    openColorPicker(container, 'element-property-fill');
    const fillHex = colorInput();
    expect(fillHex).not.toBeNull();
    setInputValue(fillHex!, '#112233');
    closeColorPopover();
    expect(storedElement().fill).toBe('#112233');

    openColorPicker(container, 'element-property-color');
    const colorHex = colorInput();
    expect(colorHex).not.toBeNull();
    setInputValue(colorHex!, '#223344');
    closeColorPopover();
    expect(storedElement().color).toBe('#223344');

    // La barra lingua resta intatta.
    expect(storedLanguageBar().style).toBe('flags-pipes');

    unmount();
  });

  it("l'aggiornamento è immutabile (nuovo oggetto languageBar) per undo corretto", () => {
    const element = makeLanguageBarElement();
    const { container, unmount } = mountProperties(element);

    const before = storedLanguageBar();
    clickCheckbox(container, 'language-bar-lang-fr');
    const after = storedLanguageBar();

    expect(after).not.toBe(before);
    expect(after.languages).toEqual(['it', 'en', 'zh', 'fr']);
    expect(before.languages).toEqual(['it', 'en', 'zh']); // immutato

    unmount();
  });
});
