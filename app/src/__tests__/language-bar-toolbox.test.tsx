/* LOOKOUT — Test: barra della lingua in toolbox (Idea 1, sottoinsieme base).
 *
 * Copre: categoria toolbox, anteprime visive, inserimento click-to-add,
 * normalizzazione config, etichette, layout puro e generazione immagini tab.
 */

import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toolbox } from '../components/Toolbox';
import { LanguageTabsBar } from '../components/LanguageTabsBar';
import {
  createElementFromToolboxItem,
  defaultTheme,
  languageBarToolboxItems,
  toolboxCategories,
  toolboxItemsByCategory,
} from '../store/elementFactory';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement, LanguageBarConfig } from '../store/types';
import {
  LANGUAGE_DEFINITIONS,
  LANGUAGE_BAR_STYLE_IDS,
  createDefaultLanguageBarConfig,
  normalizeLanguageBarConfig,
  getLanguageDefinition,
  getLanguageBarLabel,
  getVisibleLanguageDefinitions,
  computeLanguageBarLayout,
  buildLanguageBarTabImages,
  languageBarUsesContainerBackground,
} from '../utils/languageBar';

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
  ['--font-email-2', 'Calibri, Carlito, sans-serif'],
  ['--text-xs', '11px'],
  ['--text-sm', '12px'],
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

function resetStore(pageWidth = 600): void {
  useProjectStore.getState().setProject({
    elements: [],
    page: {
      width: pageWidth,
      height: 900,
      backgroundColor: '#ffffff',
      gridSize: 10,
      safeOutlook: true,
    },
  });
}

function clickCategoryHeader(container: HTMLElement, category: string): void {
  const header = Array.from(
    container.querySelectorAll('button[aria-expanded]'),
  ).find(button => button.textContent?.includes(category));
  if (!header) {
    throw new Error(`Categoria non trovata: ${category}`);
  }
  act(() => {
    header.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

function clickCard(container: HTMLElement, ariaLabel: string): void {
  const card = container.querySelector(
    `[aria-label="${ariaLabel}"]`,
  ) as HTMLElement | null;
  if (!card) {
    throw new Error(`Card non trovata: ${ariaLabel}`);
  }
  act(() => {
    card.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

describe('Utils lingua e config', () => {
  it('LANGUAGE_DEFINITIONS definisce le 6 lingue in ordine canonico', () => {
    expect(LANGUAGE_DEFINITIONS).toHaveLength(6);
    expect(LANGUAGE_DEFINITIONS.map(d => d.code)).toEqual([
      'it',
      'en',
      'zh',
      'fr',
      'de',
      'es',
    ]);
    const zh = getLanguageDefinition('zh')!;
    expect(zh.shortCode).toBe('CN');
    expect(zh.label).toBe('中文');
    expect(zh.anchorId).toBe('lang-zh');
    expect(zh.flagDataUrl).toMatch(/^data:image\/png;base64,/);
    for (const def of LANGUAGE_DEFINITIONS) {
      expect(def.flagDataUrl).toMatch(/^data:image\/png;base64,/);
    }
  });

  it('getLanguageDefinition restituisce undefined per codice sconosciuto', () => {
    // 'it' esiste; un codice fuori tipo viene simulato con cast.
    expect(getLanguageDefinition('it')?.code).toBe('it');
    expect(
      (getLanguageDefinition as (code: string) => unknown)('xx'),
    ).toBeUndefined();
  });

  it('LANGUAGE_BAR_STYLE_IDS ha i 5 stili del contratto', () => {
    expect(LANGUAGE_BAR_STYLE_IDS).toEqual([
      'flags-pipes',
      'pills',
      'underline',
      'dark',
      'soft-buttons',
    ]);
  });

  it('createDefaultLanguageBarConfig restituisce i default del contratto', () => {
    const config = createDefaultLanguageBarConfig();
    expect(config).toEqual({
      style: 'flags-pipes',
      languages: ['it', 'en', 'zh'],
      activeLanguage: 'it',
      showFlags: true,
      labelMode: 'short',
      activeColor: '#2563eb',
      activeTextColor: '#ffffff',
    });
  });

  it('createDefaultLanguageBarConfig accetta override parziali', () => {
    const config = createDefaultLanguageBarConfig({
      languages: ['fr', 'de'],
      activeLanguage: 'de',
    });
    expect(config.languages).toEqual(['fr', 'de']);
    expect(config.activeLanguage).toBe('de');
    expect(config.style).toBe('flags-pipes');
    expect(config.activeColor).toBe('#2563eb');
  });
});

describe('normalizeLanguageBarConfig', () => {
  it('config vuota ritorna i default', () => {
    expect(normalizeLanguageBarConfig(null)).toEqual(
      createDefaultLanguageBarConfig(),
    );
    expect(normalizeLanguageBarConfig(null)).toEqual(
      createDefaultLanguageBarConfig(),
    );
  });

  it('stile sconosciuto diventa flags-pipes', () => {
    const config = normalizeLanguageBarConfig({
      style: 'non-esistente' as never,
    });
    expect(config.style).toBe('flags-pipes');
  });

  it('lingue filtrate, deduplicate, fallback minimo', () => {
    const config = normalizeLanguageBarConfig({
      languages: ['zh', 'it', 'zh', 'it'],
    });
    expect(config.languages).toEqual(['zh', 'it']);
    const empty = normalizeLanguageBarConfig({ languages: [] });
    expect(empty.languages).toEqual(['it']);
    const sconosciute = normalizeLanguageBarConfig({
      languages: ['xx' as never, 'yy' as never],
    } as never);
    expect(sconosciute.languages).toEqual(['it']);
  });

  it('activeLanguage non visibile diventa la prima visibile', () => {
    const config = normalizeLanguageBarConfig({
      languages: ['it', 'en'],
      activeLanguage: 'fr',
    });
    expect(config.activeLanguage).toBe('it');
  });

  it('colori non validi o tentativi di CSS injection vengono scartati', () => {
    const config = normalizeLanguageBarConfig({
      activeColor: 'red; background:url(javascript:alert(1))',
      activeTextColor: 'rgb(10, 20, 30);display:flex',
    } as never);
    expect(config.activeColor).toBe('#2563eb');
    expect(config.activeTextColor).toBe('#ffffff');

    const functional = normalizeLanguageBarConfig({
      activeColor: 'rgb(10, 20, 30)',
      activeTextColor: '#000',
    });
    expect(functional.activeColor).toBe('#0a141e');
    expect(functional.activeTextColor).toBe('#000');
  });

  it('booleani e colori con default di sicurezza', () => {
    const config = normalizeLanguageBarConfig({
      showFlags: false,
      labelMode: 'full' as const,
    } as Parameters<typeof normalizeLanguageBarConfig>[0]);
    expect(config.showFlags).toBe(false);
    expect(config.labelMode).toBe('full');
    const colori = normalizeLanguageBarConfig({
      activeColor: '',
      activeTextColor: '',
    } as never);
    expect(colori.activeColor).toBe('#2563eb');
    expect(colori.activeTextColor).toBe('#ffffff');
  });
});

describe('getLanguageBarLabel e getVisibleLanguageDefinitions', () => {
  const configShort = normalizeLanguageBarConfig({
    languages: ['it', 'en', 'zh'],
    labelMode: 'short',
  });
  const configFull = normalizeLanguageBarConfig({
    languages: ['it', 'en', 'zh'],
    labelMode: 'full',
  });

  it('short mode restituisce i shortCode (IT EN CN)', () => {
    const defIt = getLanguageDefinition('it')!;
    const defEn = getLanguageDefinition('en')!;
    const defZh = getLanguageDefinition('zh')!;
    expect(getLanguageBarLabel(defIt, configShort)).toBe('IT');
    expect(getLanguageBarLabel(defEn, configShort)).toBe('EN');
    expect(getLanguageBarLabel(defZh, configShort)).toBe('CN');
  });

  it('full mode restituisce le etichette estese', () => {
    const defIt = getLanguageDefinition('it')!;
    const defEn = getLanguageDefinition('en')!;
    const defZh = getLanguageDefinition('zh')!;
    expect(getLanguageBarLabel(defIt, configFull)).toBe('Italiano');
    expect(getLanguageBarLabel(defEn, configFull)).toBe('English');
    expect(getLanguageBarLabel(defZh, configFull)).toBe('中文');
  });

  it('lingue visibili in ordine canonico indipendente dall input', () => {
    const definizioni = getVisibleLanguageDefinitions({
      languages: ['zh', 'it'],
    });
    expect(definizioni.map(d => d.code)).toEqual(['it', 'zh']);
    const tutte = getVisibleLanguageDefinitions({
      languages: ['es', 'fr', 'de'],
    });
    expect(tutte.map(d => d.code)).toEqual(['fr', 'de', 'es']);
  });
});

describe('computeLanguageBarLayout', () => {
  const baseConfig = normalizeLanguageBarConfig({
    languages: ['it', 'en', 'zh'],
    activeLanguage: 'it',
    showFlags: true,
  });

  it('flags-pipes: 3 item, 2 separatori, tutto centrato', () => {
    const { items, separators } = computeLanguageBarLayout(
      { ...baseConfig, style: 'flags-pipes' },
      300,
      36,
      15,
    );
    expect(items).toHaveLength(3);
    expect(separators).toHaveLength(2);
    expect(items.map(i => i.lang)).toEqual(['it', 'en', 'zh']);
    expect(items.map(i => i.shortLabel)).toEqual(['IT', 'EN', 'CN']);
    expect(items.map(i => i.label)).toEqual(['IT', 'EN', 'CN']);
    expect(items.map(i => i.showFlag)).toEqual([true, true, true]);
    expect(items[0]?.active).toBe(true);
    expect(items[1]?.active).toBe(false);
    // Centrato: primo item inizia oltre il margine sinistro se lo spazio basta.
    expect(items[0]?.x ?? -1).toBeGreaterThan(0);
    // Nessun item esce a destra (pagina 300).
    for (const item of items) {
      expect(item.x + item.width).toBeLessThanOrEqual(300);
      expect(item.y).toBeGreaterThanOrEqual(0);
      expect(item.height).toBeGreaterThan(0);
    }
    // I separatori sono verticali e centrati in altezza.
    for (const sep of separators) {
      expect(sep.width).toBe(2);
      expect(sep.height).toBeGreaterThan(0);
      expect(sep.y).toBeGreaterThanOrEqual(0);
      expect(sep.y + sep.height).toBeLessThanOrEqual(36);
    }
  });

  it('pills: zero separatori, item attivo segnato', () => {
    const { items, separators } = computeLanguageBarLayout(
      { ...baseConfig, style: 'pills' },
      400,
      48,
      14,
    );
    expect(items).toHaveLength(3);
    expect(separators).toHaveLength(0);
    expect(items.filter(i => i.active)).toHaveLength(1);
    for (const item of items) {
      expect(item.width).toBeGreaterThan(0);
      expect(item.height).toBeGreaterThan(0);
    }
  });

  it('underline: zero separatori pipe, item attivo segnato', () => {
    const { items, separators } = computeLanguageBarLayout(
      { ...baseConfig, style: 'underline', showFlags: false },
      400,
      44,
      14,
    );
    expect(items).toHaveLength(3);
    expect(separators).toHaveLength(0);
    expect(items[0]?.active).toBe(true);
  });

  it('dark e soft-buttons: zero separatori pipe', () => {
    for (const style of ['dark', 'soft-buttons'] as const) {
      const { separators } = computeLanguageBarLayout(
        { ...baseConfig, style },
        400,
        50,
        14,
      );
      expect(separators).toHaveLength(0);
    }
  });

  it('spazio insufficiente: posizioni mai negative', () => {
    const { items } = computeLanguageBarLayout(
      { ...baseConfig, style: 'flags-pipes' },
      40,
      36,
      15,
    );
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item.x).toBeGreaterThanOrEqual(0);
      expect(item.width).toBeGreaterThanOrEqual(0);
    }
  });

  it('width ridotta con nomi completi: etichette dentro i limiti e non negative', () => {
    const fullConfig = normalizeLanguageBarConfig({
      languages: ['it', 'en', 'zh'],
      activeLanguage: 'it',
      showFlags: true,
      labelMode: 'full',
    });
    for (const width of [40, 70, 100, 120, 160, 200]) {
      const { items, separators } = computeLanguageBarLayout(
        { ...fullConfig, style: 'flags-pipes' },
        width,
        36,
        14,
      );
      expect(items).toHaveLength(3);
      for (const item of items) {
        expect(item.x).toBeGreaterThanOrEqual(0);
        expect(item.width).toBeGreaterThanOrEqual(0);
        expect(item.x + item.width).toBeLessThanOrEqual(width);
        expect(item.label.length).toBeGreaterThan(0);
        expect(item.fontSize).toBeGreaterThan(0);
        expect(item.paddingX).toBeGreaterThanOrEqual(0);
        expect(item.flagGap).toBeGreaterThanOrEqual(0);
      }
      for (const sep of separators) {
        expect(sep.x).toBeGreaterThanOrEqual(0);
        expect(sep.x + sep.width).toBeLessThanOrEqual(width);
      }
    }
  });

  it('fontSize zero o non finito usa fallback ragionevole', () => {
    const { items } = computeLanguageBarLayout({ ...baseConfig }, 300, 36, NaN);
    expect(items).toHaveLength(3);
  });
});

describe('buildLanguageBarTabImages', () => {
  it('in jsdom senza canvas 2D restituisce [] (fallback)', () => {
    const element: CanvasElement = {
      id: 'el-1',
      type: 'SHAPE',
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
      fill: 'transparent',
      stroke: '#cbd5e1',
      strokeWidth: 0,
      borderStyle: 'none',
      opacity: 1,
      text: '',
      fontFamily: 'Arial',
      fontSize: 15,
      color: '#0f172a',
      textAlign: 'left',
      imageSrc: null,
      cornerRadius: 0,
      label: '',
      languageBar: {
        style: 'flags-pipes',
        languages: ['it', 'en', 'zh'],
        activeLanguage: 'it',
        showFlags: true,
        labelMode: 'short',
        activeColor: '#2563eb',
        activeTextColor: '#ffffff',
      },
    };
    expect(buildLanguageBarTabImages(element)).toEqual([]);
  });

  it('con canvas 2D mockato genera un immagine per lingua visibile', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      rect: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      clip: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn(() => ({ width: 20 })),
      fillText: vi.fn(),
      font: '',
      textBaseline: '',
      textAlign: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    } as unknown as CanvasRenderingContext2D;
    const toDataURL = vi.fn(() => 'data:image/png;base64,stub');
    const getContext = vi.fn(() => ctx);
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = vi.spyOn(document, 'createElement');
    createElementSpy.mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        const canvas = {
          getContext,
          toDataURL,
          width: 0,
          height: 0,
        } as unknown as HTMLCanvasElement;
        return canvas;
      }
      return originalCreateElement(tag);
    });

    try {
      const element: CanvasElement = {
        id: 'el-1',
        type: 'SHAPE',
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
        fill: 'transparent',
        stroke: '#cbd5e1',
        strokeWidth: 0,
        borderStyle: 'none',
        opacity: 1,
        text: '',
        fontFamily: 'Arial',
        fontSize: 15,
        color: '#0f172a',
        textAlign: 'left',
        imageSrc: null,
        cornerRadius: 0,
        label: '',
        languageBar: {
          style: 'flags-pipes',
          languages: ['it', 'en', 'zh'],
          activeLanguage: 'it',
          showFlags: true,
          labelMode: 'short',
          activeColor: '#2563eb',
          activeTextColor: '#ffffff',
        },
      };
      const images = buildLanguageBarTabImages(element);
      expect(images).toHaveLength(3);
      expect(images.map(i => i.lang)).toEqual(['it', 'en', 'zh']);
      expect(images.map(i => i.label)).toEqual(['IT', 'EN', 'CN']);
      expect(images.map(i => i.anchorId)).toEqual([
        'lang-it',
        'lang-en',
        'lang-zh',
      ]);
      const expectedLayout = computeLanguageBarLayout(
        normalizeLanguageBarConfig(element.languageBar),
        element.width,
        element.height,
        15,
      );
      for (const [index, image] of images.entries()) {
        const item = expectedLayout.items[index]!;
        expect(image.width).toBe(item.width);
        expect(image.height).toBe(item.height);
        expect(image.dataUrl).toBe('data:image/png;base64,stub');
      }
      // Le larghezze non sono una divisione uguale: seguono il layout reale.
      expect(images.map(i => i.width)).toEqual(
        expectedLayout.items.map(i => i.width),
      );
      expect(toDataURL).toHaveBeenCalledTimes(3);
    } finally {
      createElementSpy.mockRestore();
    }
  });

  it('label mode full usa le etichette estese nelle immagini', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      rect: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      clip: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn(() => ({ width: 20 })),
      fillText: vi.fn(),
      font: '',
      textBaseline: '',
      textAlign: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    } as unknown as CanvasRenderingContext2D;
    const toDataURL = vi.fn(() => 'data:image/png;base64,stub');
    const getContext = vi.fn(() => ctx);
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = vi.spyOn(document, 'createElement');
    createElementSpy.mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        return {
          getContext,
          toDataURL,
          width: 0,
          height: 0,
        } as unknown as HTMLCanvasElement;
      }
      return originalCreateElement(tag);
    });
    try {
      const element: CanvasElement = {
        id: 'el-1',
        type: 'SHAPE',
        x: 0,
        y: 0,
        width: 300,
        height: 40,
        rotation: 0,
        zIndex: 0,
        scaleX: 1,
        scaleY: 1,
        locked: false,
        visible: true,
        fill: 'transparent',
        stroke: '#cbd5e1',
        strokeWidth: 0,
        borderStyle: 'none',
        opacity: 1,
        text: '',
        fontFamily: 'Arial',
        fontSize: 14,
        color: '#0f172a',
        textAlign: 'left',
        imageSrc: null,
        cornerRadius: 0,
        label: '',
        languageBar: {
          style: 'flags-pipes',
          languages: ['it', 'en', 'zh'],
          activeLanguage: 'it',
          showFlags: true,
          labelMode: 'full',
          activeColor: '#2563eb',
          activeTextColor: '#ffffff',
        },
      };
      const images = buildLanguageBarTabImages(element);
      expect(images.map(i => i.label)).toEqual(['Italiano', 'English', '中文']);
    } finally {
      createElementSpy.mockRestore();
    }
  });

  it('fillText parte da cursorX e underline misura dopo aver impostato il font', () => {
    const fontAtMeasure: string[] = [];
    let currentFont = '';
    const fillText = vi.fn();
    const fillRect = vi.fn();
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      fillRect,
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      rect: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      clip: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn((text: string) => {
        fontAtMeasure.push(currentFont);
        return { width: text.length * 8 };
      }),
      fillText,
      get font() {
        return currentFont;
      },
      set font(value: string) {
        currentFont = value;
      },
      textBaseline: '',
      textAlign: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
    } as unknown as CanvasRenderingContext2D;
    const toDataURL = vi.fn(() => 'data:image/png;base64,stub');
    const getContext = vi.fn(() => ctx);
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = vi.spyOn(document, 'createElement');
    createElementSpy.mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        return {
          getContext,
          toDataURL,
          width: 0,
          height: 0,
        } as unknown as HTMLCanvasElement;
      }
      return originalCreateElement(tag);
    });

    try {
      const element: CanvasElement = {
        id: 'el-underline',
        type: 'SHAPE',
        x: 0,
        y: 0,
        width: 260,
        height: 36,
        rotation: 0,
        zIndex: 0,
        scaleX: 1,
        scaleY: 1,
        locked: false,
        visible: true,
        fill: 'transparent',
        stroke: 'transparent',
        strokeWidth: 0,
        borderStyle: 'none',
        opacity: 1,
        text: '',
        fontFamily: 'Arial',
        fontSize: 15,
        color: '#0f172a',
        textAlign: 'left',
        imageSrc: null,
        cornerRadius: 0,
        label: '',
        languageBar: {
          style: 'underline',
          languages: ['it'],
          activeLanguage: 'it',
          showFlags: false,
          labelMode: 'short',
          activeColor: '#2563eb',
          activeTextColor: '#ffffff',
        },
      };
      const images = buildLanguageBarTabImages(element);
      expect(images).toHaveLength(1);
      // padX = max(4, round(15 * 0.5)) = 8; senza bandierina il testo parte da lì.
      expect(fillText).toHaveBeenCalledWith('IT', 8, 13);
      // L'underline parte da cursorX (8) e non da 0.
      const underlineCall = fillRect.mock.calls.find(
        call => call[3] === Math.max(1, Math.round(15 * 0.2)),
      );
      expect(underlineCall?.[0]).toBe(8);
      // measureText è stato chiamato solo con font già impostato.
      expect(fontAtMeasure.length).toBeGreaterThan(0);
      for (const font of fontAtMeasure) {
        expect(font).toContain('15px');
      }
    } finally {
      createElementSpy.mockRestore();
    }
  });

  it('soft-buttons applica inactiveTabBg alle tab inattive', () => {
    const fillStyles: string[] = [];
    let currentFillStyle = '';
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      rect: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      clip: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn(() => ({ width: 20 })),
      fillText: vi.fn(),
      font: '',
      textBaseline: '',
      textAlign: '',
      get fillStyle() {
        return currentFillStyle;
      },
      set fillStyle(value: string) {
        currentFillStyle = value;
        fillStyles.push(value);
      },
      strokeStyle: '',
      lineWidth: 0,
    } as unknown as CanvasRenderingContext2D;
    const toDataURL = vi.fn(() => 'data:image/png;base64,stub');
    const getContext = vi.fn(() => ctx);
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = vi.spyOn(document, 'createElement');
    createElementSpy.mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        return {
          getContext,
          toDataURL,
          width: 0,
          height: 0,
        } as unknown as HTMLCanvasElement;
      }
      return originalCreateElement(tag);
    });
    try {
      const element: CanvasElement = {
        id: 'el-soft',
        type: 'SHAPE',
        x: 0,
        y: 0,
        width: 320,
        height: 40,
        rotation: 0,
        zIndex: 0,
        scaleX: 1,
        scaleY: 1,
        locked: false,
        visible: true,
        fill: '#f8fafc',
        stroke: '#cbd5e1',
        strokeWidth: 1,
        borderStyle: 'solid',
        opacity: 1,
        text: '',
        fontFamily: 'Arial',
        fontSize: 14,
        color: '#334155',
        textAlign: 'left',
        imageSrc: null,
        cornerRadius: 10,
        label: '',
        languageBar: {
          style: 'soft-buttons',
          languages: ['it', 'en', 'zh'],
          activeLanguage: 'it',
          showFlags: true,
          labelMode: 'full',
          activeColor: '#2563eb',
          activeTextColor: '#ffffff',
        },
      };
      const images = buildLanguageBarTabImages(element);
      expect(images).toHaveLength(3);
      // Sfondo tab inattiva soft-buttons (#f1f5f9) applicato sia a EN sia a CN.
      expect(fillStyles.filter(color => color === '#f1f5f9')).toHaveLength(2);
    } finally {
      createElementSpy.mockRestore();
    }
  });

  it('dimensioni non finite vengono sanificate con fallback sicuri', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      rect: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      clip: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn(() => ({ width: 20 })),
      fillText: vi.fn(),
      font: '',
      textBaseline: '',
      textAlign: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
    } as unknown as CanvasRenderingContext2D;
    const toDataURL = vi.fn(() => 'data:image/png;base64,stub');
    const getContext = vi.fn(() => ctx);
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = vi.spyOn(document, 'createElement');
    createElementSpy.mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        return {
          getContext,
          toDataURL,
          width: 0,
          height: 0,
        } as unknown as HTMLCanvasElement;
      }
      return originalCreateElement(tag);
    });
    try {
      const element: CanvasElement = {
        id: 'el-nan',
        type: 'SHAPE',
        x: 0,
        y: 0,
        width: Number.NaN,
        height: Number.POSITIVE_INFINITY,
        rotation: 0,
        zIndex: 0,
        scaleX: 1,
        scaleY: 1,
        locked: false,
        visible: true,
        fill: 'transparent',
        stroke: 'transparent',
        strokeWidth: 0,
        borderStyle: 'none',
        opacity: 1,
        text: '',
        fontFamily: 'Arial',
        fontSize: Number.NaN,
        color: '#0f172a',
        textAlign: 'left',
        imageSrc: null,
        cornerRadius: 0,
        label: '',
        languageBar: {
          style: 'flags-pipes',
          languages: ['it', 'en', 'zh'],
          activeLanguage: 'it',
          showFlags: true,
          labelMode: 'short',
          activeColor: '#2563eb',
          activeTextColor: '#ffffff',
        },
      };
      const images = buildLanguageBarTabImages(element);
      expect(images).toHaveLength(3);
      for (const image of images) {
        expect(Number.isFinite(image.width)).toBe(true);
        expect(Number.isFinite(image.height)).toBe(true);
        expect(image.width).toBeGreaterThan(0);
        expect(image.height).toBeGreaterThan(0);
      }
    } finally {
      createElementSpy.mockRestore();
    }
  });
});

describe('languageBarUsesContainerBackground', () => {
  it('restituisce true per stili senza sfondo proprio', () => {
    expect(languageBarUsesContainerBackground('flags-pipes')).toBe(true);
    expect(languageBarUsesContainerBackground('underline')).toBe(true);
    expect(languageBarUsesContainerBackground('pills')).toBe(false);
    expect(languageBarUsesContainerBackground('dark')).toBe(false);
    expect(languageBarUsesContainerBackground('soft-buttons')).toBe(false);
  });
});

describe('Toolbox — categoria Barra della lingua', () => {
  beforeEach(() => {
    resetStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('la categoria esiste e contiene i 5 preset', () => {
    const categories = toolboxCategories();
    expect(categories).toContain('Barra della lingua');
    expect(categories.indexOf('Barra della lingua')).toBe(
      categories.indexOf('Bottoni CTA') + 1,
    );

    const items = toolboxItemsByCategory('Barra della lingua');
    expect(items).toHaveLength(5);
    expect(items.map(i => i.id)).toEqual([
      'language-bar-flags-pipes',
      'language-bar-pills',
      'language-bar-underline',
      'language-bar-dark',
      'language-bar-soft-buttons',
    ]);
    for (const item of items) {
      expect(item.category).toBe('Barra della lingua');
      expect(item.type).toBe('SHAPE');
      expect(item.shapeType).toBe('language-bar');
      expect(item.languageBar).toBe(true);
      expect(item.defaults.languageBar).toBeDefined();
    }
  });

  it('totale item toolbox aggiornato (55 + 5)', () => {
    let total = 0;
    for (const category of toolboxCategories()) {
      total += toolboxItemsByCategory(category).length;
    }
    expect(total).toBe(60);
  });

  it('le anteprime mostrano IT, EN, CN con bandierine e separatori pipe', () => {
    const { container, unmount } = mountToolbox();
    clickCategoryHeader(container, 'Barra della lingua');

    const previews = container.querySelectorAll('[data-language-bar-preview]');
    expect(previews).toHaveLength(5);

    for (const preset of languageBarToolboxItems()) {
      const preview = container.querySelector(
        `[data-testid="language-bar-preview-${preset.id}"]`,
      );
      expect(preview, preset.id).not.toBeNull();
      expect(preview?.getAttribute('role')).toBe('img');
      expect(preview?.getAttribute('title')).toBe(`Anteprima: ${preset.label}`);
      expect(preview?.getAttribute('aria-label')).toBe(
        `Anteprima: ${preset.label}`,
      );
      const config = preset.defaults.languageBar!;
      // Bandierine IT/EN/CN presenti quando lo stile le prevede.
      if (config.showFlags) {
        expect(
          preview?.querySelectorAll(
            '[data-flag="it"], [data-flag="en"], [data-flag="zh"]',
          ),
        ).toHaveLength(3);
      }
      const short = config.labelMode === 'short';
      const labels = short
        ? ['IT', 'EN', 'CN']
        : ['Italiano', 'English', '中文'];
      for (const label of labels) {
        expect(preview?.textContent).toContain(label);
      }
      if (preset.id === 'language-bar-flags-pipes') {
        expect(preview?.textContent).toContain('|');
      }
    }

    unmount();
  });

  it('le card della barra lingua sono trascinabili e hanno aria-label corretto', () => {
    const { container, unmount } = mountToolbox();
    clickCategoryHeader(container, 'Barra della lingua');

    const cards = container.querySelectorAll(
      '[role="button"][aria-label^="Aggiungi "]',
    );
    for (const card of cards) {
      const label = card.getAttribute('aria-label') ?? '';
      if (label.includes('Barra della lingua')) {
        expect(card.getAttribute('tabindex')).toBe('0');
        expect(card.getAttribute('draggable')).toBe('true');
      }
    }

    unmount();
  });

  it('il click su ogni item inserisce uno SHAPE language-bar con config completa', () => {
    const { container, onAdd, unmount } = mountToolbox();
    clickCategoryHeader(container, 'Barra della lingua');

    const items = toolboxItemsByCategory('Barra della lingua');
    for (const item of items) {
      clickCard(container, `Aggiungi ${item.label} (Barra della lingua)`);
    }
    // Le barre della lingua si inseriscono direttamente nello store,
    // non passano da onAdd (come blocchi e box).
    expect(onAdd).not.toHaveBeenCalled();

    const state = useProjectStore.getState();
    expect(state.elements).toHaveLength(5);
    for (const [index, item] of items.entries()) {
      const element = state.elements[index];
      expect(element?.type).toBe('SHAPE');
      expect(element?.shapeType).toBe('language-bar');
      expect(element?.width).toBe(item.width);
      expect(element?.height).toBe(item.height);
      // La config inserita è quella del preset, indipendente per inserimento.
      expect(element?.languageBar).toEqual(item.defaults.languageBar);
      expect(element?.languageBar?.style).toBe(item.style);
      expect(element?.languageBar?.languages).toEqual(['it', 'en', 'zh']);
      expect(element?.languageBar?.activeLanguage).toBe('it');
      expect(element?.languageBar?.activeColor).toBe('#2563eb');
      expect(element?.languageBar?.activeTextColor).toBe('#ffffff');
      // Posizionamento centrato nella pagina (600 px di larghezza).
      expect(element?.x).toBeGreaterThanOrEqual(0);
    }

    unmount();
  });

  it('due inserimenti dello stesso item hanno configurazioni indipendenti', () => {
    const { container, unmount } = mountToolbox();
    clickCategoryHeader(container, 'Barra della lingua');

    const item = toolboxItemsByCategory('Barra della lingua')[0]!;
    clickCard(container, `Aggiungi ${item.label} (Barra della lingua)`);
    clickCard(container, `Aggiungi ${item.label} (Barra della lingua)`);

    const state = useProjectStore.getState();
    const bars = state.elements.filter(
      element => element.shapeType === 'language-bar',
    );
    expect(bars).toHaveLength(2);
    expect(bars[0]?.languageBar).not.toBe(bars[1]?.languageBar);
    expect(bars[0]?.languageBar).toEqual(bars[1]?.languageBar);

    // Modificare una config non deve intaccare l'altra.
    if (bars[0]?.languageBar) {
      bars[0].languageBar.activeLanguage = 'zh';
    }
    expect(bars[1]?.languageBar?.activeLanguage).toBe('it');

    unmount();
  });
});

describe('createElementFromToolboxItem — barra della lingua', () => {
  const theme = defaultTheme();

  it('clona profondamente languageBar per ogni inserimento', () => {
    const item = languageBarToolboxItems()[0]!;
    const element = createElementFromToolboxItem(item, 'el-1', 0, 0, theme);
    expect(element.type).toBe('SHAPE');
    expect(element.shapeType).toBe('language-bar');
    expect(element.languageBar).toEqual(item.defaults.languageBar);
    expect(element.languageBar).not.toBe(item.defaults.languageBar);
  });
});

describe('LanguageTabsBar — accessibilità e tastiera', () => {
  const tabsPage = {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10 as const,
    safeOutlook: false,
  };
  const tabsBarConfig: LanguageBarConfig = {
    style: 'flags-pipes',
    languages: ['it', 'en', 'zh'],
    activeLanguage: 'it',
    showFlags: true,
    labelMode: 'short',
    activeColor: '#2563eb',
    activeTextColor: '#ffffff',
  };

  function makeTabsBarElement(
    overrides: Partial<CanvasElement> = {},
  ): CanvasElement {
    return {
      id: 'tabs-bar-1',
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
      languageBar: { ...tabsBarConfig },
      ...overrides,
    };
  }

  function setupTabsProject(): void {
    useProjectStore.getState().setProject({
      elements: [makeTabsBarElement()],
      page: tabsPage,
    });
  }

  function mountTabs() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = ReactDOM.createRoot(container);
    act(() => {
      root.render(<LanguageTabsBar />);
    });
    return {
      container,
      unmount: () => {
        act(() => root.unmount());
        container.remove();
      },
    };
  }

  function pressTabKey(element: HTMLElement, key: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      element.dispatchEvent(event);
    });
    return event;
  }

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('espone tablist, tab con ARIA, roving tabIndex e type button', () => {
    setupTabsProject();
    const { container, unmount } = mountTabs();

    const tablist = container.querySelector('[role="tablist"]');
    expect(tablist).not.toBeNull();
    const tabs = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    );
    expect(tabs).toHaveLength(3);
    expect(tabs.every(tab => tab.getAttribute('type') === 'button')).toBe(true);
    expect(tabs.map(tab => tab.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
      'false',
    ]);
    expect(tabs.map(tab => tab.tabIndex)).toEqual([0, -1, -1]);
    for (const tab of tabs) {
      expect(tab.getAttribute('aria-label')).toMatch(/^Lingua /);
      expect(tab.id).toMatch(/^lookout-language-tab-/);
    }
    const copyButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="lookout-language-copy-button"]',
    );
    expect(copyButton?.getAttribute('type')).toBe('button');

    unmount();
  });

  it('naviga con ArrowRight/ArrowLeft/Home/End e attiva la lingua', () => {
    setupTabsProject();
    const { container, unmount } = mountTabs();
    const tabByCode = (code: string) =>
      container.querySelector<HTMLButtonElement>(
        `[data-testid="lookout-language-tab-${code}"]`,
      )!;

    const right = pressTabKey(tabByCode('it'), 'ArrowRight');
    expect(right.defaultPrevented).toBe(true);
    expect(useProjectStore.getState().activeLanguage).toBe('en');
    expect(tabByCode('en').getAttribute('aria-selected')).toBe('true');
    expect(tabByCode('en').tabIndex).toBe(0);
    expect(tabByCode('it').tabIndex).toBe(-1);
    expect(document.activeElement).toBe(tabByCode('en'));

    pressTabKey(tabByCode('en'), 'End');
    expect(useProjectStore.getState().activeLanguage).toBe('zh');
    expect(document.activeElement).toBe(tabByCode('zh'));

    pressTabKey(tabByCode('zh'), 'ArrowRight');
    expect(useProjectStore.getState().activeLanguage).toBe('it');
    expect(document.activeElement).toBe(tabByCode('it'));

    pressTabKey(tabByCode('it'), 'ArrowLeft');
    expect(useProjectStore.getState().activeLanguage).toBe('zh');

    pressTabKey(tabByCode('zh'), 'Home');
    expect(useProjectStore.getState().activeLanguage).toBe('it');

    unmount();
  });

  it('resetta la selezione copia quando la lingua target diventa attiva', () => {
    setupTabsProject();
    const { container, unmount } = mountTabs();
    const select = container.querySelector<HTMLSelectElement>(
      '[data-testid="lookout-language-copy-select"]',
    )!;
    const button = container.querySelector<HTMLButtonElement>(
      '[data-testid="lookout-language-copy-button"]',
    )!;
    act(() => {
      select.value = 'en';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(select.value).toBe('en');
    expect(button.disabled).toBe(false);

    const enTab = container.querySelector<HTMLButtonElement>(
      '[data-testid="lookout-language-tab-en"]',
    )!;
    act(() => {
      enTab.click();
    });
    expect(useProjectStore.getState().activeLanguage).toBe('en');
    expect(select.value).toBe('');
    expect(button.disabled).toBe(true);

    unmount();
  });
});
