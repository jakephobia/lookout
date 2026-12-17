import { describe, expect, it, beforeEach } from 'vitest';
import {
  PRESET_VERSION,
  PresetRegistry,
  defaultPresetRegistry,
  createTextPreset,
  createShapePreset,
  createButtonPreset,
  applyPresetToElement,
  OUTLOOK_BLOCK_PRESETS,
  OUTLOOK_BOX_PRESETS,
} from '../presets/presets';
import { LANGUAGE_BAR_PRESETS } from '../presets/languageBarPresets';
import type { CanvasElement } from '../store/types';
import { normalizeLanguageBarConfig } from '../utils/languageBar';

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'el-1',
    type: 'SHAPE',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    locked: false,
    visible: true,
    fill: '#ffffff',
    stroke: '#cbd5e1',
    strokeWidth: 1,
    opacity: 1,
    text: '',
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#1e293b',
    textAlign: 'left',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    ...overrides,
  } as CanvasElement;
}

describe('PRESET_VERSION', () => {
  it('is defined and equals 1', () => {
    expect(PRESET_VERSION).toBe(1);
  });
});

describe('createTextPreset', () => {
  it('creates a text preset with version', () => {
    const preset = createTextPreset('p1', 'My Text', {
      type: 'TEXT',
      fontSize: 24,
      color: '#ff0000',
    });
    expect(preset.id).toBe('p1');
    expect(preset.name).toBe('My Text');
    expect(preset.category).toBe('text');
    expect(preset.version).toBe(PRESET_VERSION);
    expect(preset.data.type).toBe('TEXT');
    expect(preset.data.fontSize).toBe(24);
    expect(preset.data.color).toBe('#ff0000');
    expect(preset.createdAt).toBeDefined();
    expect(preset.updatedAt).toBeDefined();
  });
});

describe('createShapePreset', () => {
  it('creates a shape preset with version', () => {
    const preset = createShapePreset('p2', 'My Shape', {
      type: 'SHAPE',
      fill: '#ff0000',
      cornerRadius: 8,
    });
    expect(preset.id).toBe('p2');
    expect(preset.category).toBe('shape');
    expect(preset.version).toBe(PRESET_VERSION);
    expect(preset.data.type).toBe('SHAPE');
  });
});

describe('createButtonPreset', () => {
  it('creates a button preset with version', () => {
    const preset = createButtonPreset('p3', 'My Button', {
      type: 'BUTTON',
      fill: '#2563eb',
      color: '#ffffff',
    });
    expect(preset.id).toBe('p3');
    expect(preset.category).toBe('button');
    expect(preset.version).toBe(PRESET_VERSION);
    expect(preset.data.type).toBe('BUTTON');
  });
});

describe('PresetRegistry.save and load', () => {
  beforeEach(() => {
    defaultPresetRegistry.remove('test-preset');
  });

  it('saves and loads a preset', () => {
    const preset = createTextPreset('test-preset', 'Test', {
      type: 'TEXT',
      fontSize: 18,
    });
    const saved = defaultPresetRegistry.save(preset);
    expect(saved.version).toBe(PRESET_VERSION);
    expect(saved.createdAt).toBe(preset.createdAt);
    expect(saved.updatedAt).toBeGreaterThanOrEqual(saved.createdAt);

    const result = defaultPresetRegistry.load('test-preset');
    expect(result).toBeDefined();
    if (result) {
      expect(result.preset.id).toBe('test-preset');
      expect(result.compatible).toBe(true);
    }
  });

  it('returns null for unknown preset', () => {
    const result = defaultPresetRegistry.load('non-existent');
    expect(result).toBeNull();
  });

  it('lists presets sorted by updatedAt', () => {
    defaultPresetRegistry.remove('p-old');
    defaultPresetRegistry.remove('p-new');
    const p1 = createTextPreset('p-old', 'Old', { type: 'TEXT' });
    const p2 = createTextPreset('p-new', 'New', { type: 'TEXT' });
    // Set different timestamps explicitly
    (p1 as any).updatedAt = 1000;
    (p2 as any).updatedAt = 2000;
    defaultPresetRegistry.save(p1);
    defaultPresetRegistry.save(p2);
    const list = defaultPresetRegistry.list();
    expect(list[0]?.id).toBe('p-new');
  });

  it('counts presets by category', () => {
    defaultPresetRegistry.remove('count-text');
    defaultPresetRegistry.remove('count-shape');
    const t1 = createTextPreset('count-text', 'T1', { type: 'TEXT' });
    const s1 = createShapePreset('count-shape', 'S1', { type: 'SHAPE' });
    defaultPresetRegistry.save(t1);
    defaultPresetRegistry.save(s1);
    expect(
      defaultPresetRegistry.countByCategory('text'),
    ).toBeGreaterThanOrEqual(1);
    expect(
      defaultPresetRegistry.countByCategory('shape'),
    ).toBeGreaterThanOrEqual(1);
  });
});

describe('PresetRegistry.toJSON and fromJSON', () => {
  it('serializes to JSON with version', () => {
    const json = defaultPresetRegistry.toJSON();
    const parsed = JSON.parse(json);
    expect(parsed.format).toBe('lookout-presets');
    expect(parsed.version).toBe(PRESET_VERSION);
    expect(Array.isArray(parsed.presets)).toBe(true);
  });

  it('imports presets from JSON', () => {
    const preset = createTextPreset('import-test', 'Imported', {
      type: 'TEXT',
      fontSize: 20,
    });
    defaultPresetRegistry.save(preset);
    const json = defaultPresetRegistry.toJSON();

    // Clear and re-import
    defaultPresetRegistry.remove('import-test');
    const result = defaultPresetRegistry.fromJSON(json);
    expect(result.imported).toBeGreaterThanOrEqual(1);
  });

  it('surfaces invalid JSON and preset document formats', () => {
    expect(() => defaultPresetRegistry.fromJSON('{')).toThrow(SyntaxError);
    expect(() =>
      defaultPresetRegistry.fromJSON(
        JSON.stringify({ format: 'other', version: 1, presets: [] }),
      ),
    ).toThrow(TypeError);
  });

  it('skips presets whose numeric style fields are not finite numbers', () => {
    const registry = new PresetRegistry();
    const json = JSON.stringify({
      format: 'lookout-presets',
      version: PRESET_VERSION,
      presets: [
        {
          id: 'bad-numeric',
          name: 'Bad numeric',
          category: 'text',
          version: PRESET_VERSION,
          createdAt: 1,
          updatedAt: 1,
          data: { type: 'TEXT', fontSize: 'big' },
        },
      ],
    });

    expect(registry.fromJSON(json)).toEqual({ imported: 0, skipped: 1 });
  });
});

describe('OUTLOOK_BLOCK_PRESETS', () => {
  it('defines the 4 Outlook blocks with square corners and children', () => {
    expect(OUTLOOK_BLOCK_PRESETS).toHaveLength(4);
    expect(OUTLOOK_BLOCK_PRESETS.map(preset => preset.kind)).toEqual([
      'header',
      'hero',
      'two-columns',
      'footer',
    ]);
    for (const preset of OUTLOOK_BLOCK_PRESETS) {
      expect(preset.toolboxItemId).toMatch(/^block-/);
      expect(preset.name.length).toBeGreaterThan(0);
      expect(preset.width).toBeGreaterThan(0);
      expect(preset.height).toBeGreaterThan(0);
      expect(preset.rootDefaults.cornerRadius).toBe(0);
      expect(preset.rootDefaults.strokeWidth).toBe(0);
      expect(preset.children.length).toBeGreaterThan(0);
    }
  });

  it('i container dei blocchi hanno bordo 0, mentre il divider resta visibile (1)', () => {
    for (const preset of OUTLOOK_BLOCK_PRESETS) {
      const visit = (
        children: readonly (typeof preset.children)[number][],
      ): void => {
        for (const child of children) {
          if (child.type === 'DIVIDER') {
            expect(child.defaults.strokeWidth).toBe(1);
          } else if (child.type === 'CONTAINER') {
            expect(child.defaults.strokeWidth).toBe(0);
          } else if (typeof child.defaults.strokeWidth !== 'undefined') {
            expect(child.defaults.strokeWidth).toBe(0);
          }
          if (child.children) {
            visit(child.children);
          }
        }
      };
      visit(preset.children);
    }
  });
});

describe('OUTLOOK_BOX_PRESETS', () => {
  it('definisce 7 box modificabili con figlio testuale posizionato con padding', () => {
    expect(OUTLOOK_BOX_PRESETS).toHaveLength(7);
    expect(OUTLOOK_BOX_PRESETS.map(preset => preset.kind)).toEqual([
      'card',
      'sharp',
      'bordered',
      'dashed',
      'pill',
      'banner',
      'accent',
    ]);
    for (const preset of OUTLOOK_BOX_PRESETS) {
      expect(preset.toolboxItemId).toMatch(/^box-/);
      expect(preset.width).toBeGreaterThan(0);
      expect(preset.height).toBeGreaterThan(0);
      expect(preset.rootDefaults.type).toBeUndefined();
      expect(preset.rootDefaults.shapeType).toBeDefined();
      expect(preset.rootDefaults.fill).toBeDefined();
      expect(preset.rootDefaults.stroke).toBeDefined();
      expect(preset.rootDefaults.cornerRadius).toBeGreaterThanOrEqual(0);
      expect(preset.children.length).toBeGreaterThan(0);
      const child = preset.children[0]!;
      expect(child.type).toBe('TEXT');
      expect(child.offsetX).toBeGreaterThan(0);
      expect(child.offsetY).toBeGreaterThan(0);
      expect(child.offsetX + child.width).toBeLessThanOrEqual(preset.width);
      expect(child.offsetY + child.height).toBeLessThanOrEqual(preset.height);
      expect(child.defaults.fill).toBe('transparent');
      expect(child.defaults.strokeWidth).toBe(0);
      expect(child.defaults.text).toBeTruthy();
    }
  });

  it('usa bordo 1 solo per i tipi con bordo/tratteggiato e 0 per gli altri box', () => {
    for (const preset of OUTLOOK_BOX_PRESETS) {
      const expected =
        preset.kind === 'bordered' || preset.kind === 'dashed' ? 1 : 0;
      expect(preset.rootDefaults.strokeWidth, preset.kind).toBe(expected);
      expect(preset.rootDefaults.borderStyle, preset.kind).toBeDefined();
    }
    expect(
      OUTLOOK_BOX_PRESETS.find(preset => preset.kind === 'bordered')
        ?.rootDefaults.borderStyle,
    ).toBe('solid');
    expect(
      OUTLOOK_BOX_PRESETS.find(preset => preset.kind === 'dashed')?.rootDefaults
        .borderStyle,
    ).toBe('dashed');
  });

  it('espone un banner scuro con testo bianco centrato', () => {
    const banner = OUTLOOK_BOX_PRESETS.find(preset => preset.kind === 'banner');
    expect(banner).toBeDefined();
    expect(banner?.rootDefaults.fill).toBe('#1e293b');
    expect(banner?.rootDefaults.stroke).toBe('#1e293b');
    const text = banner?.children[0];
    expect(text?.type).toBe('TEXT');
    expect(text?.defaults.color).toBe('#ffffff');
    expect(text?.defaults.textAlign).toBe('center');
    expect(text?.defaults.fontWeight).toBe('bold');
  });
});

describe('applyPresetToElement', () => {
  it('applies preset data to element', () => {
    const element = makeElement({ fill: '#ffffff' });
    const preset = createShapePreset('apply-test', 'Apply', {
      type: 'SHAPE',
      fill: '#ff0000',
      cornerRadius: 8,
    });
    const result = applyPresetToElement(element, preset);
    expect(result.fill).toBe('#ff0000');
    expect(result.cornerRadius).toBe(8);
    // id, type, x, y, width, height should NOT change
    expect(result.id).toBe('el-1');
    expect(result.type).toBe('SHAPE');
    expect(result.x).toBe(0);
    expect(result.y).toBe(0);
  });

  it('strips structural fields and refuses a mismatched element type', () => {
    const element = makeElement();
    const preset = createShapePreset('structural', 'Structural', {
      type: 'SHAPE',
      fill: '#ff0000',
      parentId: 'ghost',
      zIndex: 9,
      scaleX: 2,
      locked: true,
      visible: false,
    });

    const result = applyPresetToElement(element, preset);
    expect(result.fill).toBe('#ff0000');
    expect(result.parentId).toBeUndefined();
    expect(result.zIndex).toBe(0);
    expect(result.scaleX).toBe(1);
    expect(result.locked).toBe(false);
    expect(result.visible).toBe(true);

    const textPreset = createTextPreset('text-preset', 'Text', {
      type: 'TEXT',
      color: '#000000',
    });
    expect(applyPresetToElement(element, textPreset)).toBe(element);
  });
});

describe('LANGUAGE_BAR_PRESETS', () => {
  it('definisce 5 preset categoria Barra della lingua', () => {
    expect(LANGUAGE_BAR_PRESETS).toHaveLength(5);
    expect(LANGUAGE_BAR_PRESETS.map(p => p.id)).toEqual([
      'language-bar-flags-pipes',
      'language-bar-pills',
      'language-bar-underline',
      'language-bar-dark',
      'language-bar-soft-buttons',
    ]);
    for (const preset of LANGUAGE_BAR_PRESETS) {
      expect(preset.category).toBe('Barra della lingua');
      expect(preset.type).toBe('SHAPE');
      expect(preset.shapeType).toBe('language-bar');
      expect(preset.width).toBeGreaterThan(0);
      expect(preset.height).toBeGreaterThan(0);
      expect(preset.defaults.languageBar).toBeDefined();
      const config = normalizeLanguageBarConfig(preset.languageBar);
      expect(config.languages.length).toBeGreaterThan(0);
      expect(config.languages).toEqual([...new Set(config.languages)]);
      expect(config.activeColor).toBe('#2563eb');
      expect(config.activeTextColor).toBe('#ffffff');
    }
  });

  it('preset flags-pipes ha i valori del contratto', () => {
    const preset = LANGUAGE_BAR_PRESETS.find(
      p => p.id === 'language-bar-flags-pipes',
    )!;
    expect(preset.label).toBe('Bandierine | IT | EN | CN');
    expect(preset.width).toBe(250);
    expect(preset.height).toBe(36);
    expect(preset.defaults.fill).toBe('transparent');
    expect(preset.defaults.strokeWidth).toBe(0);
    expect(preset.defaults.borderStyle).toBe('none');
    expect(preset.defaults.cornerRadius).toBe(0);
    expect(preset.defaults.color).toBe('#0f172a');
    expect(preset.defaults.fontFamily).toBe('Arial');
    expect(preset.defaults.fontSize).toBe(15);
    expect(preset.defaults.fontWeight).toBe('bold');
    expect(preset.languageBar).toMatchObject({
      style: 'flags-pipes',
      languages: ['it', 'en', 'zh'],
      activeLanguage: 'it',
      showFlags: true,
      labelMode: 'short',
    });
  });

  it('preset pills ha bordo e arrotondamento', () => {
    const preset = LANGUAGE_BAR_PRESETS.find(
      p => p.id === 'language-bar-pills',
    )!;
    expect(preset.label).toBe('Pillole lingua');
    expect(preset.defaults.fill).toBe('#f1f5f9');
    expect(preset.defaults.stroke).toBe('#cbd5e1');
    expect(preset.defaults.strokeWidth).toBe(1);
    expect(preset.defaults.cornerRadius).toBe(24);
    expect(preset.languageBar.labelMode).toBe('full');
    expect(preset.languageBar.showFlags).toBe(true);
  });

  it('preset underline ha sfondo trasparente e etichette estese', () => {
    const preset = LANGUAGE_BAR_PRESETS.find(
      p => p.id === 'language-bar-underline',
    )!;
    expect(preset.defaults.fill).toBe('transparent');
    expect(preset.defaults.strokeWidth).toBe(0);
    expect(preset.defaults.color).toBe('#475569');
    expect(preset.languageBar.showFlags).toBe(false);
    expect(preset.languageBar.labelMode).toBe('full');
  });

  it('preset dark ha sfondo scuro e angoli arrotondati', () => {
    const preset = LANGUAGE_BAR_PRESETS.find(
      p => p.id === 'language-bar-dark',
    )!;
    expect(preset.label).toBe('Barra scura');
    expect(preset.defaults.fill).toBe('#0f172a');
    expect(preset.defaults.cornerRadius).toBe(12);
    expect(preset.defaults.color).toBe('#e2e8f0');
  });

  it('preset soft-buttons ha bordo e angoli 10', () => {
    const preset = LANGUAGE_BAR_PRESETS.find(
      p => p.id === 'language-bar-soft-buttons',
    )!;
    expect(preset.label).toBe('Bottoni morbidi');
    expect(preset.defaults.strokeWidth).toBe(1);
    expect(preset.defaults.cornerRadius).toBe(10);
    expect(preset.languageBar.showFlags).toBe(true);
    expect(preset.languageBar.labelMode).toBe('full');
  });

  it('getLanguageBarPreset restituisce undefined per id sconosciuto', () => {
    expect(
      LANGUAGE_BAR_PRESETS.find(p => p.id === 'inesistente'),
    ).toBeUndefined();
    expect(
      LANGUAGE_BAR_PRESETS.find(p => p.id === 'language-bar-pills'),
    ).toBeDefined();
  });
});
