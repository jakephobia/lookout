/* LOOKOUT — Test: pagine lingua + LanguageTabsBar (Idea 1).
 *
 * Copre store (creazione pagine da barra, update barra, switch lingua,
 * copia pagina, persistenza progetti, reset), e LanguageTabsBar (visibilità,
 * ordine tab, switch, select copia con option vuota, barra in pagina non attiva).
 */

import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LanguageTabsBar } from '../components/LanguageTabsBar';
import { ProjectRepository } from '../storage/projectRepository';
import type { Project } from '../storage/types';
import {
  getLanguageBarProjectInfo,
  useProjectStore,
} from '../store/useProjectStore';
import type {
  CanvasElement,
  LanguageBarConfig,
  LanguagePageData,
  PageSettings,
} from '../store/types';

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: false,
};

const BAR_CONFIG: LanguageBarConfig = {
  style: 'flags-pipes',
  languages: ['it', 'en', 'zh'],
  activeLanguage: 'it',
  showFlags: true,
  labelMode: 'short',
  activeColor: '#2563eb',
  activeTextColor: '#ffffff',
};

function makeElement(
  id: string,
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return {
    id,
    type: 'TEXT',
    x: 20,
    y: 20,
    width: 200,
    height: 40,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: 'Ciao',
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#1e293b',
    fontWeight: 'normal',
    textAlign: 'left',
    lineHeight: 1.2,
    letterSpacing: 0,
    fill: 'transparent',
    stroke: '#cbd5e1',
    strokeWidth: 0,
    borderStyle: 'none',
    cornerRadius: 0,
    imageSrc: null,
    label: 'Testo',
    ...overrides,
  };
}

function makeLanguageBar(
  overrides: Partial<CanvasElement> = {},
  config: Partial<LanguageBarConfig> = {},
): CanvasElement {
  return makeElement('lang-bar-1', {
    type: 'SHAPE',
    shapeType: 'language-bar',
    width: 300,
    height: 40,
    text: '',
    label: '',
    fill: 'transparent',
    languageBar: { ...BAR_CONFIG, ...config },
    ...overrides,
  });
}

function resetStore(): void {
  localStorage.clear();
  useProjectStore.getState().setProject({ elements: [], page: PAGE });
}

describe('pagine lingua — store', () => {
  beforeEach(() => {
    resetStore();
  });

  it('addElement barra: crea pagine mancanti come copia della pagina corrente e non sovrascrive', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'Ciao' })],
      page: PAGE,
    });
    const existingEn: LanguagePageData = {
      elements: [makeElement('en-old', { text: 'Old EN' })],
      page: PAGE,
    };
    store.setState({ languagePages: { en: existingEn } });

    store.getState().addElement(makeLanguageBar());

    const state = store.getState();
    expect(state.activeLanguage).toBe('it');
    // en già esistente non viene sovrascritta.
    expect(state.languagePages.en).toBe(existingEn);
    expect(state.languagePages.en!.elements[0]!.id).toBe('en-old');
    // zh mancante creata come copia della pagina corrente (barra inclusa).
    expect(state.languagePages.zh?.elements.map(el => el.id)).toEqual([
      'txt',
      'lang-bar-1',
    ]);
    expect(state.languagePages.zh?.page).toEqual(PAGE);
    // clone indipendente dalla pagina attiva e dalle altre lingue.
    expect(state.languagePages.zh?.elements).not.toBe(state.elements);
    expect(state.languagePages.zh?.elements).not.toBe(
      state.languagePages.it?.elements,
    );
  });

  it('addElement barra lascia activeLanguage alla lingua corrente', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'Current EN' })],
      page: PAGE,
      activeLanguage: 'en',
    });
    store.getState().addElement(makeLanguageBar());

    const state = store.getState();
    expect(state.activeLanguage).toBe('en');
    expect(state.languagePages.it?.elements[0]?.text).toBe('Current EN');
    expect(state.languagePages.zh?.elements[0]?.text).toBe('Current EN');
  });

  it('updateElement barra: crea pagina per nuova lingua e disabilitandola la pagina resta nascosta', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'Italiano' })],
      page: PAGE,
    });
    store.getState().addElement(makeLanguageBar());
    store.getState().updateElement('lang-bar-1', {
      languageBar: {
        ...BAR_CONFIG,
        languages: ['it', 'en', 'fr'],
      },
    });

    let state = store.getState();
    expect(state.languagePages.fr?.elements[0]?.text).toBe('Italiano');
    expect(
      state.languagePages.fr?.elements.some(el => el.id === 'lang-bar-1'),
    ).toBe(true);

    // Disabilita en e fr: le pagine restano, ma non sono più visibili.
    store.getState().updateElement('lang-bar-1', {
      languageBar: {
        ...BAR_CONFIG,
        languages: ['it', 'zh'],
      },
    });
    state = store.getState();
    expect(state.languagePages.en).toBeDefined();
    expect(state.languagePages.fr).toBeDefined();
    expect(
      getLanguageBarProjectInfo({ elements: state.elements }).languages,
    ).toEqual(['it', 'zh']);
  });

  it('switchLanguage salva/carica le pagine, resetta selezione e storia; naviga senza sporcare se esiste', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'IT' })],
      page: PAGE,
    });
    store.getState().addElement(makeLanguageBar());
    store.getState().markClean();
    store.getState().selectElement('txt');

    store.getState().switchLanguage('en');
    const state = store.getState();
    expect(state.activeLanguage).toBe('en');
    expect(state.dirty).toBe(false);
    expect(state.selectedIds).toEqual([]);
    expect(state.history.undoStack).toHaveLength(0);
    expect(state.history.redoStack).toHaveLength(0);
    expect(state.elements.find(el => el.id === 'txt')?.text).toBe('IT');

    store.getState().updateElement('txt', { text: 'EN' });
    store.getState().switchLanguage('it');
    expect(store.getState().elements.find(el => el.id === 'txt')?.text).toBe(
      'IT',
    );

    store.getState().updateElement('txt', { text: 'IT-2' });
    store.getState().switchLanguage('en');
    expect(store.getState().elements.find(el => el.id === 'txt')?.text).toBe(
      'EN',
    );
    store.getState().switchLanguage('it');
    expect(store.getState().elements.find(el => el.id === 'txt')?.text).toBe(
      'IT-2',
    );
  });

  it('switchLanguage verso lingua senza pagina copia la corrente e marca dirty', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'Sorgente' })],
      page: PAGE,
    });
    store.getState().markClean();
    store.getState().switchLanguage('de');
    const state = store.getState();
    expect(state.activeLanguage).toBe('de');
    expect(state.dirty).toBe(true);
    expect(state.elements.find(el => el.id === 'txt')?.text).toBe('Sorgente');
    expect(state.languagePages.de?.elements[0]?.text).toBe('Sorgente');
  });

  it('markClean + switch su pagina esistente resta dirty false; copia marca dirty true', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'IT' })],
      page: PAGE,
      languagePages: {
        en: { elements: [makeElement('txt', { text: 'EN' })], page: PAGE },
      },
    });
    store.getState().markClean();
    store.getState().switchLanguage('en');
    expect(store.getState().dirty).toBe(false);

    store.getState().markClean();
    store.getState().copyCurrentPageToLanguage('zh');
    expect(store.getState().dirty).toBe(true);
    expect(store.getState().languagePages.zh?.elements[0]?.text).toBe('EN');
  });

  it('loadProject normalizza activeLanguage e languagePages corrotti senza alias', () => {
    const store = useProjectStore;
    const validEn: LanguagePageData = {
      elements: [makeElement('en-1', { text: 'EN' })],
      page: PAGE,
    };
    const malformedPages: Record<string, unknown> = {
      en: validEn,
      zh: { elements: 'non-array', page: PAGE },
      fr: { elements: [], page: null },
      evil: { elements: [], page: PAGE },
    };
    Object.defineProperty(malformedPages, '__proto__', {
      value: { elements: [], page: PAGE },
      enumerable: true,
    });
    const corruptProject = {
      id: 'corrupt-1',
      name: 'Corrotto',
      version: 2,
      data: {
        elements: [makeElement('it-1', { text: 'IT' })],
        page: PAGE,
        assets: [],
        presets: [],
        activeLanguage: 'invalid' as never,
        languagePages:
          malformedPages as unknown as Project['data']['languagePages'],
      },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    } as Project;
    store.getState().loadProject(corruptProject);
    const state = store.getState();
    expect(state.activeLanguage).toBe('it');
    expect(Object.keys(state.languagePages)).toEqual(['en']);
    expect(state.languagePages.en?.elements[0]?.text).toBe('EN');
    expect(state.languagePages.en).not.toBe(validEn);
    expect(state.languagePages.en?.elements).not.toBe(validEn.elements);
    expect(state.elements).not.toBe(corruptProject.data.elements);
  });

  it('switchLanguage e copyCurrentPageToLanguage ignorano lingue non valide', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'IT' })],
      page: PAGE,
    });
    const before = store.getState();
    before.switchLanguage('xx' as never);
    before.copyCurrentPageToLanguage('__proto__' as never);
    expect(store.getState().activeLanguage).toBe('it');
    expect(store.getState().elements[0]?.text).toBe('IT');
  });

  it('switchLanguage it→en→zh sincronizza languageBar.activeLanguage e snapshot', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'IT' }), makeLanguageBar()],
      page: PAGE,
    });
    store.getState().switchLanguage('en');
    let state = store.getState();
    expect(
      state.elements.find(el => el.id === 'lang-bar-1')?.languageBar
        ?.activeLanguage,
    ).toBe('en');
    expect(
      state.languagePages.it?.elements.find(el => el.id === 'lang-bar-1')
        ?.languageBar?.activeLanguage,
    ).toBe('it');
    expect(
      state.languagePages.en?.elements.find(el => el.id === 'lang-bar-1')
        ?.languageBar?.activeLanguage,
    ).toBe('en');

    store.getState().switchLanguage('zh');
    state = store.getState();
    expect(
      state.elements.find(el => el.id === 'lang-bar-1')?.languageBar
        ?.activeLanguage,
    ).toBe('zh');
    expect(
      state.languagePages.zh?.elements.find(el => el.id === 'lang-bar-1')
        ?.languageBar?.activeLanguage,
    ).toBe('zh');
    expect(
      state.languagePages.en?.elements.find(el => el.id === 'lang-bar-1')
        ?.languageBar?.activeLanguage,
    ).toBe('en');
  });

  it('copyCurrentPageToLanguage sovrascrive il target con clone indipendente e passa al target', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'IT-mod' })],
      page: PAGE,
      languagePages: {
        en: {
          elements: [makeElement('txt', { text: 'EN-vecchio' })],
          page: PAGE,
        },
      },
    });
    store.getState().copyCurrentPageToLanguage('en');

    let state = store.getState();
    expect(state.activeLanguage).toBe('en');
    expect(state.elements.find(el => el.id === 'txt')?.text).toBe('IT-mod');
    expect(state.languagePages.en?.elements[0]?.text).toBe('IT-mod');
    expect(state.elements).not.toBe(state.languagePages.en!.elements);
    expect(state.elements[0]).not.toBe(state.languagePages.en!.elements[0]);

    // Le modifiche fatte sulla pagina target non alterano lo snapshot sorgente.
    store.getState().updateElement('txt', { text: 'EN-mod' });
    expect(state.languagePages.en?.elements[0]?.text).toBe('IT-mod');

    // Tornando alla sorgente non si perdono le modifiche precedenti alla copia.
    store.getState().switchLanguage('it');
    state = store.getState();
    expect(state.elements.find(el => el.id === 'txt')?.text).toBe('IT-mod');

    store.getState().switchLanguage('en');
    expect(store.getState().elements.find(el => el.id === 'txt')?.text).toBe(
      'EN-mod',
    );
  });

  it('ensureLanguagePages crea solo le mancanti con clone indipendente', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'Base' })],
      page: PAGE,
    });
    store.getState().ensureLanguagePages(['en', 'zh']);
    const state = store.getState();
    expect(state.languagePages.en?.elements[0]?.text).toBe('Base');
    expect(state.languagePages.zh?.elements[0]?.text).toBe('Base');
    expect(state.languagePages.en?.elements).not.toBe(
      state.languagePages.zh?.elements,
    );
  });

  it('saveProject/loadProject roundtrip persiste activeLanguage e languagePages', async () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'IT' })],
      page: PAGE,
    });
    store.getState().addElement(makeLanguageBar());
    store.getState().switchLanguage('en');
    store.getState().updateElement('txt', { text: 'EN' });

    await store.getState().saveProject();
    const saved = store.getState().currentProject;
    expect(saved).not.toBeNull();
    expect(saved!.data.activeLanguage).toBe('en');
    expect(saved!.data.languagePages?.it?.elements[0]?.text).toBe('IT');

    // Reset dello store e ricaricamento da repository.
    store.getState().setProject({ elements: [], page: PAGE });
    const loaded = await new ProjectRepository().loadProject(saved!.id);
    expect(loaded).not.toBeNull();
    store.getState().loadProject(loaded!);

    const state = store.getState();
    expect(state.activeLanguage).toBe('en');
    expect(state.elements.find(el => el.id === 'txt')?.text).toBe('EN');
    expect(state.languagePages.it?.elements[0]?.text).toBe('IT');
  });

  it('progetti vecchi senza campi lingua restano a pagina singola con activeLanguage it', () => {
    const store = useProjectStore;
    store.setState({
      activeLanguage: 'en',
      languagePages: {
        en: { elements: [makeElement('x')], page: PAGE },
      },
    });
    const oldProject: Project = {
      id: 'old-project',
      name: 'Vecchio progetto',
      version: 2,
      data: {
        elements: [makeElement('txt', { text: 'Solo IT' })],
        page: PAGE,
        assets: [],
        presets: [],
      },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    store.getState().loadProject(oldProject);
    let state = store.getState();
    expect(state.activeLanguage).toBe('it');
    expect(state.languagePages).toEqual({});
    expect(state.elements).toHaveLength(1);

    // setProject (nuovo progetto) resetta lingua e pagine.
    store.setState({
      activeLanguage: 'en',
      languagePages: { en: { elements: [], page: PAGE } },
    });
    store.getState().setProject({ elements: [], page: PAGE });
    state = store.getState();
    expect(state.activeLanguage).toBe('it');
    expect(state.languagePages).toEqual({});
  });
});

/* ------------------------------------------------------------------ */
/* LanguageTabsBar                                                    */
/* ------------------------------------------------------------------ */

interface Mounted {
  container: HTMLDivElement;
  unmount: () => void;
}

const mounted: Mounted[] = [];

function renderTabs(): Mounted {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  act(() => {
    root.render(React.createElement(LanguageTabsBar));
  });
  const entry: Mounted = {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
  mounted.push(entry);
  return entry;
}

function setSelectValue(select: HTMLSelectElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value',
  )?.set;
  setter?.call(select, value);
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

afterEach(() => {
  while (mounted.length > 0) {
    mounted.pop()!.unmount();
  }
});

describe('LanguageTabsBar', () => {
  beforeEach(() => {
    resetStore();
  });

  it('senza barra della lingua non renderizza nulla', () => {
    const { container } = renderTabs();
    expect(
      container.querySelector('[data-testid="lookout-language-tabs-bar"]'),
    ).toBeNull();
  });

  it('mostra una tab per lingua visibile in ordine e switcha al click', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt')],
      page: PAGE,
    });
    store
      .getState()
      .addElement(makeLanguageBar({}, { languages: ['zh', 'en', 'it'] }));
    const { container } = renderTabs();

    const tabs = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    );
    expect(tabs.map(tab => tab.getAttribute('data-testid'))).toEqual([
      'lookout-language-tab-it',
      'lookout-language-tab-en',
      'lookout-language-tab-zh',
    ]);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    expect(tabs.every(tab => tab.getAttribute('type') === 'button')).toBe(true);

    act(() => {
      tabs[1]!.click();
    });
    expect(store.getState().activeLanguage).toBe('en');
    expect(
      container
        .querySelector('[data-testid="lookout-language-tab-en"]')
        ?.getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('esclude le lingue disabilitate pur mantenendo la pagina salvata', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt')],
      page: PAGE,
    });
    store.getState().addElement(makeLanguageBar());
    store.getState().updateElement('lang-bar-1', {
      languageBar: { ...BAR_CONFIG, languages: ['it', 'zh'] },
    });
    const { container } = renderTabs();

    expect(
      container.querySelector('[data-testid="lookout-language-tab-it"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="lookout-language-tab-zh"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="lookout-language-tab-en"]'),
    ).toBeNull();
    expect(store.getState().languagePages.en).toBeDefined();
  });

  it('select copia ha option vuota, bottone disabled finché non si sceglie, poi copia', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'IT' })],
      page: PAGE,
    });
    store.getState().addElement(makeLanguageBar());
    const { container } = renderTabs();

    const select = container.querySelector<HTMLSelectElement>(
      '[data-testid="lookout-language-copy-select"]',
    );
    const button = container.querySelector<HTMLButtonElement>(
      '[data-testid="lookout-language-copy-button"]',
    );
    expect(select).not.toBeNull();
    expect(button).not.toBeNull();
    expect(select!.options[0]?.value).toBe('');
    expect(select!.value).toBe('');
    expect(button!.disabled).toBe(true);

    act(() => {
      setSelectValue(select!, 'en');
    });
    expect(button!.disabled).toBe(false);
    act(() => {
      button!.click();
    });
    expect(store.getState().activeLanguage).toBe('en');
    expect(store.getState().elements.find(el => el.id === 'txt')?.text).toBe(
      'IT',
    );
  });

  it('reset copyTarget quando la lingua selezionata non è più tra i target', () => {
    const store = useProjectStore;
    store.setState({
      elements: [makeElement('txt', { text: 'IT' })],
      page: PAGE,
    });
    store.getState().addElement(makeLanguageBar());
    const { container } = renderTabs();
    const select = container.querySelector<HTMLSelectElement>(
      '[data-testid="lookout-language-copy-select"]',
    )!;
    const button = container.querySelector<HTMLButtonElement>(
      '[data-testid="lookout-language-copy-button"]',
    )!;

    act(() => {
      setSelectValue(select, 'en');
    });
    expect(select.value).toBe('en');
    expect(button.disabled).toBe(false);

    act(() => {
      useProjectStore.getState().switchLanguage('en');
    });
    expect(select.value).toBe('');
    expect(button.disabled).toBe(true);
  });

  it('mostra la tab della lingua attiva anche se rimossa dalla config', () => {
    const store = useProjectStore;
    store.setState({
      elements: [
        makeElement('txt'),
        makeLanguageBar({}, { languages: ['it', 'zh'] }),
      ],
      page: PAGE,
      activeLanguage: 'en',
    });
    const { container } = renderTabs();
    expect(
      container.querySelector('[data-testid="lookout-language-tab-en"]'),
    ).not.toBeNull();
  });

  it('è visibile se la barra esiste in una pagina non attiva', () => {
    const store = useProjectStore;
    store.setState({
      elements: [],
      activeLanguage: 'it',
      languagePages: {
        en: {
          elements: [makeLanguageBar({ id: 'bar-en' })],
          page: PAGE,
        },
      },
    });
    const { container } = renderTabs();
    expect(
      container.querySelector('[data-testid="lookout-language-tabs-bar"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="lookout-language-tab-en"]'),
    ).not.toBeNull();
    expect(store.getState().activeLanguage).toBe('it');
  });
});
