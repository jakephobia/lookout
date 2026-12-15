import { describe, expect, it } from 'vitest';
import { mappingByTab } from '../components/PropertiesPanel';
import { ELEMENT_CSS_MAP, elementToInlineCss } from '../utils/elementCss';
import type { CanvasElement, ElementType } from '../store/types';

/**
 * Elenco esplicito e indipendente delle proprietà stilistiche attese su
 * CanvasElement. Non deriva da ELEMENT_CSS_MAP: se una proprietà manca dal
 * mapping (o ne compare una non prevista) il test fallisce.
 */
const EXPECTED_STYLE_PROPERTIES = [
  'width',
  'height',
  'x',
  'y',
  'zIndex',
  'rotation',
  'visible',
  'fill',
  'stroke',
  'strokeWidth',
  'borderStyle',
  'cornerRadius',
  'opacity',
  'color',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'textAlign',
  'lineHeight',
  'letterSpacing',
  'locked',
  'fit',
] as const;

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'test-1',
    type: 'SHAPE' as ElementType,
    x: 10,
    y: 20,
    width: 100,
    height: 50,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    locked: false,
    visible: true,
    fill: '#ff0000',
    stroke: '#00ff00',
    strokeWidth: 2,
    opacity: 0.8,
    text: 'Hello',
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#000000',
    textAlign: 'center',
    lineHeight: 1.5,
    letterSpacing: 1,
    imageSrc: null,
    cornerRadius: 4,
    label: '',
    borderStyle: 'solid',
    ...overrides,
  };
}

describe('ELEMENT_CSS_MAP coverage', () => {
  it('maps exactly the expected style properties, one CSS mapping each', () => {
    const mappedProperties = ELEMENT_CSS_MAP.map(mapping =>
      String(mapping.elementProperty),
    ).sort();
    expect(mappedProperties).toEqual([...EXPECTED_STYLE_PROPERTIES].sort());

    for (const prop of EXPECTED_STYLE_PROPERTIES) {
      const matches = ELEMENT_CSS_MAP.filter(
        mapping => mapping.elementProperty === prop,
      );
      expect(matches).toHaveLength(1);
    }
  });

  it('assigns every CSS mapping to exactly one PropertiesPanel tab', () => {
    const byTab = mappingByTab();
    const allMappings = Object.values(byTab).flat();

    expect(allMappings).toHaveLength(ELEMENT_CSS_MAP.length);

    for (const mapping of ELEMENT_CSS_MAP) {
      const tabs = Object.entries(byTab).filter(([, mappings]) =>
        mappings.includes(mapping),
      );
      expect(tabs).toHaveLength(1);
    }
  });

  it('elementToInlineCss produces CSS for all mapped properties', () => {
    const element = makeElement();
    const css = elementToInlineCss(element);
    // Should have position, width, height, left, top, etc.
    expect(css.position).toBe('relative');
    expect(css.width).toBe('100px');
    expect(css.height).toBe('50px');
    expect(css.left).toBe('10px');
    expect(css.top).toBe('20px');
    expect(css['background-color']).toBe('#ff0000');
    expect(css['border-color']).toBe('#00ff00');
    expect(css['border-width']).toBe('2px');
    expect(css['border-style']).toBe('solid');
    expect(css['border-radius']).toBe('4px');
    expect(css.opacity).toBe('0.8');
    expect(css.color).toBe('#000000');
    expect(css['font-family']).toBe('Arial');
    expect(css['font-size']).toBe('16px');
    // fontWeight defaults to undefined in baseElement, so it's skipped
    expect(css['text-align']).toBe('center');
    expect(css['line-height']).toBe('1.5');
    expect(css['letter-spacing']).toBe('1px');
    expect(css.transform).toBe('rotate(0deg)');
    expect(css['z-index']).toBe('0');
    expect(css.display).toBe('block');
    expect(css['pointer-events']).toBe('auto');
  });

  it('hides element when visible is false', () => {
    const element = makeElement({ visible: false });
    const css = elementToInlineCss(element);
    expect(css.display).toBe('none');
  });

  it('skips transparent fill for TEXT elements', () => {
    const element = makeElement({ type: 'TEXT', fill: 'transparent' });
    const css = elementToInlineCss(element);
    expect(css['background-color']).toBeUndefined();
  });

  it('skips border-style when none', () => {
    const element = makeElement({ borderStyle: 'none' });
    const css = elementToInlineCss(element);
    expect(css['border-style']).toBeUndefined();
  });

  it('sanitizes CSS declaration injection from element values', () => {
    const element = makeElement({
      color: 'red;position:fixed',
      fontFamily: 'Arial;background:url(javascript:alert(1))',
    });
    const css = elementToInlineCss(element);

    expect(css.color).toBe('redposition:fixed');
    expect(css['font-family']).not.toContain(';');
    expect(css['font-family']).not.toContain('javascript');
  });

  it('applies the canvas scale to exported dimensions and glyph metrics', () => {
    const element = makeElement({
      width: 100,
      height: 50,
      fontSize: 20,
      letterSpacing: 1,
      scaleX: 2,
      scaleY: 1.5,
    });
    const css = elementToInlineCss(element);

    expect(css.width).toBe('200px');
    expect(css.height).toBe('75px');
    // Il font NON segue la scala del box (evita testo stirato).
    expect(css['font-size']).toBe('20px');
    expect(css['letter-spacing']).toBe('1px');
  });

  it('maps all ElementType variants', () => {
    const types: ElementType[] = [
      'TEXT',
      'IMAGE',
      'SHAPE',
      'BUTTON',
      'DIVIDER',
      'GROUP',
      'CONTAINER',
    ];
    for (const type of types) {
      const element = makeElement({ type });
      const css = elementToInlineCss(element);
      expect(css).toBeDefined();
      expect(css.position).toBe('relative');
    }
  });
});
