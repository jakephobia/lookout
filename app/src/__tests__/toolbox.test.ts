import { describe, expect, it } from 'vitest';
import {
  createBlockElementsFromToolboxItem,
  createBoxElementsFromToolboxItem,
  createButtonElement,
  createContainerElement,
  createDividerElement,
  createElementFromToolboxItem,
  createGroupElement,
  createImageElement,
  createShapeElement,
  createTextElement,
  defaultTheme,
  TOOLBOX_ITEMS,
  toolboxCategories,
  toolboxItemsByCategory,
} from '../store/elementFactory';

describe('Toolbox categories', () => {
  it('returns all 15 categories with Barra della lingua right after Bottoni CTA', () => {
    const categories = toolboxCategories();
    expect(categories).toHaveLength(15);
    expect(categories).toContain('Blocchi');
    expect(categories).toContain('Box');
    expect(categories).toContain('Bottoni CTA');
    expect(categories.indexOf('Barra della lingua')).toBe(
      categories.indexOf('Bottoni CTA') + 1,
    );
    expect(categories).toContain('Barra della lingua');
    expect(categories).toContain('Testo');
    expect(categories).toContain('Forme');
    expect(categories).toContain('Poligoni');
    expect(categories).toContain('Frecce');
    expect(categories).toContain('Banner');
    expect(categories).toContain('Stelle');
    expect(categories).toContain('Business');
    expect(categories).toContain('Callout');
    expect(categories).toContain('Media');
    expect(categories).toContain('Email');
    expect(categories).toContain('Struttura');
  });
});

describe('Toolbox items', () => {
  it('returns the 4 Outlook blocks for Blocchi category', () => {
    const items = toolboxItemsByCategory('Blocchi');
    expect(items).toHaveLength(4);
    expect(items.map(item => item.label)).toEqual([
      'Intestazione',
      'Apertura',
      'Due colonne',
      'Piè di pagina',
    ]);
    expect(items.map(item => item.id)).toEqual([
      'block-header',
      'block-hero',
      'block-two-columns',
      'block-footer',
    ]);
    items.forEach(item => {
      expect(item.category).toBe('Blocchi');
      expect(item.type).toBe('CONTAINER');
      expect(item.block).toBeDefined();
    });
  });

  it('returns the 7 generated Box presets in Box category', () => {
    const items = toolboxItemsByCategory('Box');
    expect(items).toHaveLength(7);
    expect(items.map(item => item.label)).toEqual([
      'Card arrotondata',
      'Box netto',
      'Box con bordo',
      'Box tratteggiato',
      'Pillola / Badge',
      'Banner / Striscia',
      'Box con barra accento',
    ]);
    expect(items.map(item => item.id)).toEqual([
      'box-card',
      'box-sharp',
      'box-bordered',
      'box-dashed',
      'box-pill',
      'box-banner',
      'box-accent',
    ]);
    items.forEach(item => {
      expect(item.category).toBe('Box');
      expect(item.type).toBe('CONTAINER');
      expect(item.box).toBeDefined();
      expect(item.block).toBeUndefined();
    });
  });

  it('returns the 6 CTA button presets in Bottoni CTA category', () => {
    const items = toolboxItemsByCategory('Bottoni CTA');
    expect(items).toHaveLength(6);
    expect(items.map(item => item.id)).toEqual([
      'cta-rounded',
      'cta-sharp',
      'cta-pill',
      'cta-outline',
      'cta-arrow',
      'cta-compact',
    ]);
    expect(items.map(item => item.label)).toEqual([
      'CTA arrotondato',
      'CTA rettangolare',
      'CTA pillola',
      'CTA contorno',
      'CTA con freccia',
      'CTA compatto',
    ]);
    items.forEach(item => {
      expect(item.category).toBe('Bottoni CTA');
      expect(item.type).toBe('BUTTON');
      expect(item.shapeType).toBe(item.id);
      expect(item.defaults.href).toBe('');
      expect(item.defaults.textAlign).toBe('center');
      expect(item.defaults.borderStyle).toBeDefined();
      expect(item.defaults.fill).toBeDefined();
      expect(item.defaults.stroke).toBeDefined();
      expect(item.defaults.label).toBeTruthy();
      expect(item.defaults.text).toBe(item.defaults.label);
    });
  });

  it('returns the 5 language bar presets in Barra della lingua category', () => {
    const items = toolboxItemsByCategory('Barra della lingua');
    expect(items).toHaveLength(5);
    expect(items.map(item => item.id)).toEqual([
      'language-bar-flags-pipes',
      'language-bar-pills',
      'language-bar-underline',
      'language-bar-dark',
      'language-bar-soft-buttons',
    ]);
    expect(items.map(item => item.label)).toEqual([
      'Bandierine | IT | EN | CN',
      'Pillole lingua',
      'Lingue sottolineate',
      'Barra scura',
      'Bottoni morbidi',
    ]);
    items.forEach(item => {
      expect(item.category).toBe('Barra della lingua');
      expect(item.type).toBe('SHAPE');
      expect(item.shapeType).toBe('language-bar');
      expect(item.languageBar).toBe(true);
      expect(item.defaults.languageBar).toMatchObject({
        style: item.style,
        languages: ['it', 'en', 'zh'],
        activeLanguage: 'it',
        labelMode: item.id === 'language-bar-flags-pipes' ? 'short' : 'full',
        activeColor: '#2563eb',
        activeTextColor: '#ffffff',
      });
    });
  });

  it('returns items for Testo category', () => {
    const items = toolboxItemsByCategory('Testo');
    expect(items).toHaveLength(3);
    expect(items[0]?.label).toBe('Titolo');
    expect(items[1]?.label).toBe('Sottotitolo');
    expect(items[2]?.label).toBe('Paragrafo');
    items.forEach(item => {
      expect(item.type).toBe('TEXT');
    });
  });

  it('returns items for Forme category', () => {
    const items = toolboxItemsByCategory('Forme');
    expect(items).toHaveLength(5);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Rettangolo');
    expect(labels).toContain('Quadrato');
    expect(labels).toContain('Cerchio');
    expect(labels).toContain('Ellisse');
    expect(labels).toContain('Linea');
  });

  it('returns items for Poligoni category', () => {
    const items = toolboxItemsByCategory('Poligoni');
    expect(items).toHaveLength(4);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Triangolo');
    expect(labels).toContain('Pentagono');
    expect(labels).toContain('Esagono');
    expect(labels).toContain('Ottagono');
  });

  it('returns items for Frecce category', () => {
    const items = toolboxItemsByCategory('Frecce');
    expect(items).toHaveLength(5);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Freccia Destra');
    expect(labels).toContain('Freccia Sinistra');
    expect(labels).toContain('Freccia Su');
    expect(labels).toContain('Freccia Giù');
    expect(labels).toContain('Freccia Doppia');
  });

  it('returns items for Banner category', () => {
    const items = toolboxItemsByCategory('Banner');
    expect(items).toHaveLength(3);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Ribbon');
    expect(labels).toContain('Chevron');
    expect(labels).toContain('Nastro');
  });

  it('returns items for Stelle category', () => {
    const items = toolboxItemsByCategory('Stelle');
    expect(items).toHaveLength(3);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Stella 5 punte');
    expect(labels).toContain('Stella 6 punte');
    expect(labels).toContain('Stella 8 punte');
  });

  it('returns items for Business category', () => {
    const items = toolboxItemsByCategory('Business');
    expect(items).toHaveLength(4);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Badge');
    expect(labels).toContain('Sigillo');
    expect(labels).toContain('Etichetta');
    expect(labels).toContain('Tag');
  });

  it('returns items for Callout category', () => {
    const items = toolboxItemsByCategory('Callout');
    expect(items).toHaveLength(3);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Balloon');
    expect(labels).toContain('Speech Bubble');
    expect(labels).toContain('Callout Rettangolare');
  });

  it('returns items for Media category', () => {
    const items = toolboxItemsByCategory('Media');
    expect(items).toHaveLength(3);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Immagine');
    expect(labels).toContain('GIF');
    expect(labels).toContain('SVG');
    items.forEach(item => {
      expect(item.type).toBe('IMAGE');
    });
  });

  it('returns items for Email category', () => {
    const items = toolboxItemsByCategory('Email');
    expect(items).toHaveLength(3);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Bottone CTA');
    expect(labels).toContain('Divider');
    expect(labels).toContain('Spacer');
    const types = items.map(i => i.type);
    expect(types).toContain('BUTTON');
    expect(types).toContain('DIVIDER');
  });

  it('returns items for Struttura category', () => {
    const items = toolboxItemsByCategory('Struttura');
    expect(items).toHaveLength(2);
    const labels = items.map(i => i.label);
    expect(labels).toContain('Gruppo');
    expect(labels).toContain('Container');
    const types = items.map(i => i.type);
    expect(types).toContain('GROUP');
    expect(types).toContain('CONTAINER');
  });

  it('all toolbox items have required fields', () => {
    const categories = toolboxCategories();
    for (const category of categories) {
      const items = toolboxItemsByCategory(category);
      for (const item of items) {
        expect(typeof item.id).toBe('string');
        expect(typeof item.label).toBe('string');
        expect([
          'TEXT',
          'IMAGE',
          'SHAPE',
          'BUTTON',
          'DIVIDER',
          'GROUP',
          'CONTAINER',
        ]).toContain(item.type);
        expect(typeof item.width).toBe('number');
        expect(typeof item.height).toBe('number');
        expect(item.defaults).toBeDefined();
      }
    }
  });
});

describe('Toolbox item count', () => {
  it('has 60 total items across all categories', () => {
    const categories = toolboxCategories();
    let total = 0;
    for (const category of categories) {
      total += toolboxItemsByCategory(category).length;
    }
    expect(total).toBe(60);
  });
});

describe('Toolbox nuovi elementi: bordo 0 di default', () => {
  const theme = defaultTheme();

  it('crea forme, bottoni, immagini, gruppi, container e blocchi con strokeWidth 0', () => {
    const exceptions = new Set([
      'shape-line',
      'email-divider',
      'cta-outline',
      'language-bar-pills',
      'language-bar-soft-buttons',
    ]);
    for (const item of TOOLBOX_ITEMS) {
      if (exceptions.has(item.id) || item.block || item.box) {
        continue;
      }
      const element = createElementFromToolboxItem(
        item,
        `el-${item.id}`,
        0,
        0,
        theme,
      );
      expect(element.strokeWidth, item.id).toBe(0);
    }
  });

  it('i box hanno bordo 1 solo per con bordo/tratteggiato, 0 per gli altri, e figlio con parentId corretto', () => {
    for (const item of toolboxItemsByCategory('Box')) {
      const [root, child] = createBoxElementsFromToolboxItem(
        item,
        `el-${item.id}`,
        10,
        20,
        theme,
      );
      expect(root, item.id).toBeDefined();
      expect(root?.type).toBe('CONTAINER');
      expect(root?.parentId).toBeUndefined();
      expect(root?.x).toBe(10);
      expect(root?.y).toBe(20);
      expect(root?.width).toBe(item.width);
      expect(root?.height).toBe(item.height);
      expect(root?.shapeType).toBe(item.shapeType);
      const expectedBorder =
        item.id === 'box-bordered' || item.id === 'box-dashed' ? 1 : 0;
      expect(root?.strokeWidth, item.id).toBe(expectedBorder);
      expect(root?.fill, item.id).toBeDefined();
      expect(root?.stroke, item.id).toBeDefined();
      expect(root?.borderStyle, item.id).toBeDefined();
      expect(root?.cornerRadius, item.id).toBeGreaterThanOrEqual(0);
      if (item.id === 'box-dashed') {
        expect(root?.borderStyle).toBe('dashed');
      }
      if (item.id === 'box-bordered') {
        expect(root?.borderStyle).toBe('solid');
      }
      expect(child, item.id).toBeDefined();
      expect(child?.id).toBe(`el-${item.id}-text`);
      expect(child?.type).toBe('TEXT');
      expect(child?.parentId).toBe(root?.id);
      expect(child?.strokeWidth, item.id).toBe(0);
      // Il figlio testuale è già posizionato dentro il box con padding.
      expect(child!.x).toBeGreaterThan(10);
      expect(child!.y).toBeGreaterThan(20);
      expect(child!.x + child!.width).toBeLessThanOrEqual(
        (root?.x ?? 0) + (root?.width ?? 0),
      );
      expect(child!.y + child!.height).toBeLessThanOrEqual(
        (root?.y ?? 0) + (root?.height ?? 0),
      );
      expect(child?.fill).toBe('transparent');
    }
  });

  it('blocchi e box restano multi-elemento: createElementFromToolboxItem ritorna la radice', () => {
    const boxItem = TOOLBOX_ITEMS.find(item => item.id === 'box-card')!;
    const root = createElementFromToolboxItem(boxItem, 'root-box', 0, 0, theme);
    expect(root.id).toBe('root-box');
    expect(root.type).toBe('CONTAINER');
    expect(root.shapeType).toBe('box-card');

    const blockItem = TOOLBOX_ITEMS.find(item => item.id === 'block-header')!;
    const elements = createBlockElementsFromToolboxItem(
      blockItem,
      'root-block',
      0,
      0,
      theme,
    );
    expect(elements.length).toBeGreaterThan(1);
  });

  it('mantiene visibili le linee (stroke 2), i divider (stroke 1) e la CTA contorno (stroke 2)', () => {
    const line = TOOLBOX_ITEMS.find(item => item.id === 'shape-line');
    const divider = TOOLBOX_ITEMS.find(item => item.id === 'email-divider');
    const outline = TOOLBOX_ITEMS.find(item => item.id === 'cta-outline');
    expect(line?.defaults.strokeWidth).toBe(2);
    expect(divider?.defaults.strokeWidth).toBe(1);
    expect(outline?.defaults.strokeWidth).toBe(2);
    expect(line?.defaults.strokeWidth).toBeGreaterThan(0);
    expect(divider?.defaults.strokeWidth).toBeGreaterThan(0);
    expect(outline?.defaults.strokeWidth).toBeGreaterThan(0);
  });

  it('createElementFromToolboxItem preserva i default completi dei bottoni CTA', () => {
    const expected: Record<
      string,
      {
        width: number;
        height: number;
        fill: string;
        stroke: string;
        strokeWidth: number;
        cornerRadius: number;
        color: string;
        fontSize: number;
        text: string;
      }
    > = {
      'cta-rounded': {
        width: 220,
        height: 56,
        fill: '#2563eb',
        stroke: '#2563eb',
        strokeWidth: 0,
        cornerRadius: 10,
        color: '#ffffff',
        fontSize: 16,
        text: 'Scopri di più',
      },
      'cta-sharp': {
        width: 220,
        height: 56,
        fill: '#1e293b',
        stroke: '#1e293b',
        strokeWidth: 0,
        cornerRadius: 0,
        color: '#ffffff',
        fontSize: 16,
        text: 'Scopri di più',
      },
      'cta-pill': {
        width: 220,
        height: 56,
        fill: '#0f766e',
        stroke: '#0f766e',
        strokeWidth: 0,
        cornerRadius: 28,
        color: '#ffffff',
        fontSize: 16,
        text: 'Scopri di più',
      },
      'cta-outline': {
        width: 220,
        height: 56,
        fill: 'transparent',
        stroke: '#2563eb',
        strokeWidth: 2,
        cornerRadius: 10,
        color: '#2563eb',
        fontSize: 16,
        text: 'Scopri di più',
      },
      'cta-arrow': {
        width: 240,
        height: 56,
        fill: '#2563eb',
        stroke: '#2563eb',
        strokeWidth: 0,
        cornerRadius: 28,
        color: '#ffffff',
        fontSize: 16,
        text: 'Scopri di più →',
      },
      'cta-compact': {
        width: 156,
        height: 44,
        fill: '#be123c',
        stroke: '#be123c',
        strokeWidth: 0,
        cornerRadius: 6,
        color: '#ffffff',
        fontSize: 14,
        text: 'Iscriviti ora',
      },
    };
    for (const item of toolboxItemsByCategory('Bottoni CTA')) {
      const element = createElementFromToolboxItem(
        item,
        `el-${item.id}`,
        12,
        34,
        theme,
      );
      const spec = expected[item.id]!;
      expect(element, item.id).toMatchObject({
        id: `el-${item.id}`,
        type: 'BUTTON',
        x: 12,
        y: 34,
        width: spec.width,
        height: spec.height,
        fill: spec.fill,
        stroke: spec.stroke,
        strokeWidth: spec.strokeWidth,
        cornerRadius: spec.cornerRadius,
        color: spec.color,
        fontSize: spec.fontSize,
        fontWeight: 'bold',
        borderStyle: 'solid',
        textAlign: 'center',
        label: spec.text,
        text: spec.text,
        href: '',
      });
    }
  });

  it('email-cta resta coerente con href vuoto di default', () => {
    const emailCta = TOOLBOX_ITEMS.find(item => item.id === 'email-cta')!;
    const element = createElementFromToolboxItem(
      emailCta,
      'el-email-cta',
      0,
      0,
      theme,
    );
    expect(element.type).toBe('BUTTON');
    expect(element.href).toBe('');
    expect(element.label).toBe("Chiama all'azione");
  });

  it('gli elementi testo non mostrano bordo', () => {
    for (const item of toolboxItemsByCategory('Testo')) {
      const element = createElementFromToolboxItem(
        item,
        `el-${item.id}`,
        0,
        0,
        theme,
      );
      expect(element.strokeWidth, item.id).toBe(0);
      expect(element.borderStyle, item.id).toBe('none');
    }
  });

  it('le factory dirette creano elementi con bordo 0 (tranne il divider)', () => {
    const created = [
      createTextElement('t', 0, 0, theme),
      createShapeElement('s', 0, 0, theme),
      createButtonElement('b', 0, 0, theme),
      createImageElement('i', 0, 0, theme),
      createGroupElement('g', 0, 0, theme),
      createContainerElement('c', 0, 0, theme),
    ];
    for (const element of created) {
      expect(element.strokeWidth, element.type).toBe(0);
    }
    expect(createDividerElement('d', 0, 0, theme).strokeWidth).toBe(1);
  });
});
