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
} from '../presets/presets';
import type { CanvasElement } from '../store/types';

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
      expect(preset.children.length).toBeGreaterThan(0);
    }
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
