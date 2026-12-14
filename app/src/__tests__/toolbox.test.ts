import { describe, expect, it } from 'vitest';
import {
  toolboxCategories,
  toolboxItemsByCategory,
} from '../store/elementFactory';

describe('Toolbox categories', () => {
  it('returns all 12 categories', () => {
    const categories = toolboxCategories();
    expect(categories).toHaveLength(12);
    expect(categories).toContain('Blocchi');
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
  it('has 42 total items across all categories', () => {
    const categories = toolboxCategories();
    let total = 0;
    for (const category of categories) {
      total += toolboxItemsByCategory(category).length;
    }
    expect(total).toBe(42);
  });
});
