/* LOOKOUT — utils/color (workstream W3).
 *
 * Copre normalizzazione HEX, conversioni HEX↔RGB e HSV↔RGB,
 * input invalido, parsing rgb()/rgba(), palette documento con
 * deduplicazione e helper geometrici puri usati dal ColorPicker.
 */

import { describe, expect, it } from 'vitest';
import {
  canvasPointToImagePoint,
  collectDocumentPalette,
  fitRect,
  flattenOnWhite,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  hsvToRgb,
  isValidHex,
  normalizeHex,
  normalizeHue,
  parseColorToHex,
  rgbToHex,
  rgbToHsv,
  rgbaToHex,
  svFromPoint,
} from '../utils/color';

describe('normalizeHex', () => {
  it('espande #rgb in #rrggbb minuscolo', () => {
    expect(normalizeHex('#F00')).toBe('#ff0000');
    expect(normalizeHex('#0f8')).toBe('#00ff88');
  });

  it('normalizza #rrggbb in minuscolo e rimuove spazi', () => {
    expect(normalizeHex('  #FFaA00 ')).toBe('#ffaa00');
  });

  it('accetta la forma senza cancelletto', () => {
    expect(normalizeHex('ff0000')).toBe('#ff0000');
    expect(normalizeHex('f00')).toBe('#ff0000');
  });

  it('rifiuta input invalidi', () => {
    expect(normalizeHex('')).toBeNull();
    expect(normalizeHex('#12')).toBeNull();
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('#1234567')).toBeNull();
    expect(normalizeHex('#12345678')).toBeNull();
    expect(normalizeHex('#gg0000')).toBeNull();
    expect(normalizeHex('#ff00zz')).toBeNull();
    expect(normalizeHex('red')).toBeNull();
    expect(normalizeHex('# ff0000')).toBeNull();
  });

  it('isValidHex riflette normalizeHex', () => {
    expect(isValidHex('#abc')).toBe(true);
    expect(isValidHex('#aabbcc')).toBe(true);
    expect(isValidHex('#abcd')).toBe(false);
    expect(isValidHex('')).toBe(false);
  });
});

describe('HEX ↔ RGB', () => {
  it('converte hex in canali rgb', () => {
    expect(hexToRgb('#ff0000')).toEqual({ r: 255, g: 0, b: 0 });
    expect(hexToRgb('#0F8')).toEqual({ r: 0, g: 255, b: 136 });
    expect(hexToRgb('#zzz')).toBeNull();
  });

  it('converte rgb in hex con clamp e arrotondamento', () => {
    expect(rgbToHex({ r: 255, g: 170, b: 0 })).toBe('#ffaa00');
    expect(rgbToHex({ r: 300, g: -5, b: 12.6 })).toBe('#ff000d');
    expect(rgbToHex({ r: 0, g: 0, b: 0 })).toBe('#000000');
  });

  it('round-trip hex → rgb → hex', () => {
    for (const hex of ['#000000', '#ffffff', '#3b82f6', '#123456', '#abcdef']) {
      const rgb = hexToRgb(hex);
      expect(rgb).not.toBeNull();
      expect(rgbToHex(rgb as { r: number; g: number; b: number })).toBe(hex);
    }
  });
});

describe('HSV ↔ RGB', () => {
  it('rgb primari in hsv', () => {
    expect(rgbToHsv({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, v: 100 });
    expect(rgbToHsv({ r: 0, g: 255, b: 0 })).toEqual({
      h: 120,
      s: 100,
      v: 100,
    });
    expect(rgbToHsv({ r: 0, g: 0, b: 255 })).toEqual({
      h: 240,
      s: 100,
      v: 100,
    });
  });

  it('grigi, nero e bianco hanno saturazione 0', () => {
    expect(rgbToHsv({ r: 255, g: 255, b: 255 })).toEqual({
      h: 0,
      s: 0,
      v: 100,
    });
    expect(rgbToHsv({ r: 0, g: 0, b: 0 })).toEqual({ h: 0, s: 0, v: 0 });
    const gray = rgbToHsv({ r: 128, g: 128, b: 128 });
    expect(gray.s).toBe(0);
    expect(gray.h).toBe(0);
  });

  it('convertenze hsv → rgb per i settori principali', () => {
    expect(hsvToRgb({ h: 0, s: 100, v: 100 })).toEqual({ r: 255, g: 0, b: 0 });
    expect(hsvToRgb({ h: 60, s: 100, v: 100 })).toEqual({
      r: 255,
      g: 255,
      b: 0,
    });
    expect(hsvToRgb({ h: 180, s: 100, v: 100 })).toEqual({
      r: 0,
      g: 255,
      b: 255,
    });
    expect(hsvToRgb({ h: 300, s: 100, v: 100 })).toEqual({
      r: 255,
      g: 0,
      b: 255,
    });
  });

  it('gestisce wrapping della hue e clamp di s/v', () => {
    expect(normalizeHue(-60)).toBe(300);
    expect(normalizeHue(360)).toBe(0);
    expect(normalizeHue(725)).toBe(5);
    expect(hsvToHex({ h: 360, s: 100, v: 100 })).toBe('#ff0000');
    expect(hsvToHex({ h: -120, s: 100, v: 100 })).toBe('#0000ff');
    expect(hsvToHex({ h: 0, s: 150, v: 150 })).toBe('#ff0000');
  });

  it('round-trip hex → hsv → hex su campioni noti', () => {
    for (const hex of [
      '#ff0000',
      '#00ff00',
      '#0000ff',
      '#ffffff',
      '#000000',
      '#808080',
      '#3b82f6',
      '#f59e0b',
      '#10b981',
      '#ef4444',
    ]) {
      const hsv = hexToHsv(hex);
      expect(hsv).not.toBeNull();
      expect(hsvToHex(hsv as { h: number; s: number; v: number })).toBe(hex);
    }
    expect(hexToHsv('#zzz')).toBeNull();
  });
});

describe('alpha appianata sul bianco', () => {
  it('flattenOnWhite mescola verso il bianco', () => {
    expect(flattenOnWhite(0, 0, 0, 0)).toEqual({ r: 255, g: 255, b: 255 });
    expect(flattenOnWhite(0, 0, 0, 1)).toEqual({ r: 0, g: 0, b: 0 });
    expect(flattenOnWhite(255, 0, 0, 0.5)).toEqual({ r: 255, g: 128, b: 128 });
    expect(flattenOnWhite(10, 20, 30, 5)).toEqual({ r: 10, g: 20, b: 30 });
  });

  it('rgbaToHex produce solo #rrggbb', () => {
    expect(rgbaToHex(255, 0, 0, 0.5)).toBe('#ff8080');
    expect(rgbaToHex(255, 0, 0, 1)).toBe('#ff0000');
  });
});

describe('parseColorToHex', () => {
  it('parsifica hex nelle forme supportate', () => {
    expect(parseColorToHex('#F00')).toBe('#ff0000');
    expect(parseColorToHex('#FFAA00')).toBe('#ffaa00');
  });

  it('parsifica rgb() e rgba() appianando sul bianco', () => {
    expect(parseColorToHex('rgb(255, 0, 0)')).toBe('#ff0000');
    expect(parseColorToHex('rgba(255, 0, 0, 0.5)')).toBe('#ff8080');
    expect(parseColorToHex('rgb(100%, 0%, 0%)')).toBe('#ff0000');
    expect(parseColorToHex('rgb(255 0 0 / 50%)')).toBe('#ff8080');
  });

  it('scarta transparent, vuoti e valori ignoti', () => {
    const missing: { value?: string } = {};
    expect(parseColorToHex('transparent')).toBeNull();
    expect(parseColorToHex('')).toBeNull();
    expect(parseColorToHex(missing.value)).toBeNull();
    expect(parseColorToHex(null)).toBeNull();
    expect(parseColorToHex('url(#gradient)')).toBeNull();
    expect(parseColorToHex('rgb(1, 2)')).toBeNull();
  });
});

describe('collectDocumentPalette', () => {
  it('deduplica fill/stroke/color e sfondo pagina, in ordine stabile', () => {
    const palette = collectDocumentPalette(
      [
        { fill: '#FF0000', stroke: '#00ff00', color: '#0000ff' },
        { fill: '#ff0000', stroke: 'rgb(0, 255, 0)', color: 'transparent' },
        { stroke: '#0000FF', color: '#ffffff' },
      ],
      '#abcdef',
    );
    expect(palette).toEqual([
      '#abcdef',
      '#ff0000',
      '#00ff00',
      '#0000ff',
      '#ffffff',
    ]);
  });

  it('ignora valori invalidi e gestisce liste vuote', () => {
    expect(collectDocumentPalette([])).toEqual([]);
    expect(
      collectDocumentPalette([{ fill: 'transparent', color: 'n/a' }], ''),
    ).toEqual([]);
    expect(collectDocumentPalette([], '#fff')).toEqual(['#ffffff']);
  });
});

describe('helper geometrici puri', () => {
  it('svFromPoint mappa gli angoli e clampa fuori bounds', () => {
    expect(svFromPoint(0, 0, 100, 50)).toEqual({ saturation: 0, value: 100 });
    expect(svFromPoint(100, 50, 100, 50)).toEqual({
      saturation: 100,
      value: 0,
    });
    expect(svFromPoint(50, 25, 100, 50)).toEqual({ saturation: 50, value: 50 });
    expect(svFromPoint(200, -10, 100, 50)).toEqual({
      saturation: 100,
      value: 100,
    });
    expect(svFromPoint(10, 10, 0, 0)).toEqual({ saturation: 0, value: 100 });
  });

  it('fitRect centra in modalità contain', () => {
    expect(fitRect(100, 50, 200, 200)).toEqual({
      x: 0,
      y: 50,
      width: 200,
      height: 100,
    });
    expect(fitRect(50, 100, 200, 200)).toEqual({
      x: 50,
      y: 0,
      width: 100,
      height: 200,
    });
    expect(fitRect(0, 10, 100, 100)).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
  });

  it('canvasPointToImagePoint converte e clampa nel pixel', () => {
    const drawn = { x: 10, y: 10, width: 100, height: 100 };
    expect(canvasPointToImagePoint({ x: 10, y: 10 }, drawn, 200, 200)).toEqual({
      x: 0,
      y: 0,
    });
    expect(canvasPointToImagePoint({ x: 60, y: 35 }, drawn, 200, 200)).toEqual({
      x: 100,
      y: 50,
    });
    expect(
      canvasPointToImagePoint({ x: 999, y: 999 }, drawn, 200, 200),
    ).toEqual({
      x: 199,
      y: 199,
    });
  });
});
