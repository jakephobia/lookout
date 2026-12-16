import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compileExport } from '../compiler/compileExport';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import {
  validateHtmlString,
  VALIDATION_CODES,
} from '../compiler/safeOutlookValidator';
import { applyVmlFallback } from '../compiler/vmlFallback';
import type { EmailLayoutNode, LayoutNode } from '../compiler/types';
import type { CanvasElement, PageSettings } from '../store/types';
import type { Project } from '../storage/types';
import { buildExportPack } from '../utils/exportPack';
import {
  buildRoundedBackgrounds,
  buildRoundedBackgroundsWithContent,
  createRoundedBackgroundDataUrl,
} from '../utils/roundedBackground';

function makePage(overrides: Partial<PageSettings> = {}): PageSettings {
  return {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: true,
    ...overrides,
  };
}

function makeProject(elements: CanvasElement[]): Project {
  return {
    id: 'rounded-project',
    name: 'Rounded background test',
    version: 1,
    data: { elements, page: makePage(), assets: [], presets: [] },
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
  };
}

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'el-1',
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
    text: '',
    content: '',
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
    label: '',
    ...overrides,
  };
}

function decodeMockDataUrl(url: string): string {
  const prefix = 'data:image/png;base64,';
  expect(url.startsWith(prefix)).toBe(true);
  return Buffer.from(url.slice(prefix.length), 'base64').toString('utf8');
}

interface CanvasMock {
  contexts: WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>;
  ops: WeakMap<HTMLCanvasElement, string[]>;
}

function installCanvasMock(): CanvasMock {
  const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
  const opsMap = new WeakMap<HTMLCanvasElement, string[]>();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    function getContextMock(this: HTMLCanvasElement, contextId: string) {
      if (contextId !== '2d') {
        return null;
      }
      const existing = contexts.get(this);
      if (existing) {
        return existing;
      }
      const ops: string[] = [];
      opsMap.set(this, ops);
      let dash = '';
      const ctx: Record<string, unknown> = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 0,
        font: '',
        textAlign: '',
        textBaseline: '',
        scale: (x: number, y: number) => {
          ops.push(`scale:${x},${y}`);
        },
        beginPath: () => {
          ops.push('beginPath');
        },
        moveTo: (x: number, y: number) => {
          ops.push(`moveTo:${x},${y}`);
        },
        lineTo: (x: number, y: number) => {
          ops.push(`lineTo:${x},${y}`);
        },
        quadraticCurveTo: (a: number, b: number, c: number, d: number) => {
          ops.push(`quad:${a},${b},${c},${d}`);
        },
        closePath: () => {
          ops.push('closePath');
        },
        fill: () => {
          ops.push(`fill:${String(ctx.fillStyle)}`);
        },
        stroke: () => {
          ops.push(
            `stroke:${String(ctx.strokeStyle)}:${String(ctx.lineWidth)}:${dash}`,
          );
        },
        setLineDash: (segments: number[]) => {
          dash = segments.join(',');
          ops.push(`dash:${dash}`);
        },
        save: () => {
          ops.push('save');
        },
        restore: () => {
          ops.push('restore');
        },
        clip: () => {
          ops.push('clip');
        },
        fillRect: (x: number, y: number, w: number, h: number) => {
          ops.push(`fillRect:${x},${y},${w},${h}:${String(ctx.fillStyle)}`);
        },
        fillText: (text: string, x: number, y: number, maxWidth?: number) => {
          ops.push(
            `fillText:${text}:${x},${y},${maxWidth ?? ''}:${String(
              ctx.fillStyle,
            )}`,
          );
        },
        measureText: (text: string) => ({ width: text.length * 8 }),
      };
      const typed = ctx as unknown as CanvasRenderingContext2D;
      contexts.set(this, typed);
      return typed;
    } as unknown as HTMLCanvasElement['getContext'],
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
    function toDataURLMock(this: HTMLCanvasElement) {
      const ops = opsMap.get(this) ?? [];
      const payload = `${this.width}x${this.height}|${ops.join('|')}`;
      return `data:image/png;base64,${Buffer.from(payload, 'utf8').toString(
        'base64',
      )}`;
    },
  );
  return { contexts, ops: opsMap };
}

function nonMsoBranch(html: string): string {
  return html.replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, '');
}

function decodeEmlHtmlPart(eml: string): string {
  const marker = 'Content-Type: text/html; charset="UTF-8"';
  const markerIndex = eml.indexOf(marker);
  expect(markerIndex).toBeGreaterThan(-1);
  const bodyStart = eml.indexOf('\r\n\r\n', markerIndex);
  expect(bodyStart).toBeGreaterThan(-1);
  const bodyEnd = eml.indexOf('\r\n--', bodyStart);
  expect(bodyEnd).toBeGreaterThan(bodyStart);
  const body = eml
    .slice(bodyStart + 4, bodyEnd)
    .split('\r\n')
    .join('');
  return Buffer.from(body, 'base64').toString('utf8');
}

describe('buildRoundedBackgrounds — PNG per box e container', () => {
  beforeEach(() => {
    installCanvasMock();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('genera PNG per un CONTAINER con figli e per una SHAPE box con testo', () => {
    const container = makeElement({
      id: 'card',
      type: 'CONTAINER',
      x: 20,
      y: 20,
      width: 300,
      height: 100,
      fill: '#dbeafe',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 12,
    });
    const child = makeElement({
      id: 'card-text',
      type: 'TEXT',
      parentId: 'card',
      x: 40,
      y: 44,
      width: 260,
      height: 32,
      text: 'Contenuto',
    });
    const shape = makeElement({
      id: 'shape-box',
      type: 'SHAPE',
      shapeType: 'rect',
      x: 20,
      y: 160,
      width: 200,
      height: 60,
      text: 'Etichetta box',
      fill: '#fee2e2',
      stroke: '#ef4444',
      strokeWidth: 1,
      borderStyle: 'solid',
      cornerRadius: 8,
    });

    const { backgrounds, compositeIds } = buildRoundedBackgroundsWithContent([
      container,
      child,
      shape,
    ]);

    expect(backgrounds.card).toMatch(/^data:image\/png;base64,/);
    expect(backgrounds['shape-box']).toMatch(/^data:image\/png;base64,/);
    expect(backgrounds['card-text']).toBeUndefined();
    expect(compositeIds.card).toBe(true);
    expect(compositeIds['shape-box']).toBe(true);
    expect(compositeIds['card-text']).toBeUndefined();

    const cardOps = decodeMockDataUrl(backgrounds.card ?? '');
    expect(cardOps).toContain('scale:2,2');
    expect(cardOps).toContain('fill:#dbeafe');
    // Testo del figlio disegnato a coordinate relative al container
    // (child.x - container.x = 40 - 20 = 20), non assolute (40).
    expect(cardOps).toMatch(/fillText:Contenuto:20,/);
    expect(cardOps).toContain(':#1e293b');

    // La SHAPE box con testo genera un PNG composito con il testo centrato.
    const shapeOps = decodeMockDataUrl(backgrounds['shape-box'] ?? '');
    expect(shapeOps).toContain('scale:2,2');
    expect(shapeOps).toMatch(/fillText:Etichetta box:100,30,180:/);
    expect(shapeOps).toContain(':#1e293b');
    const expectedShapePng = createRoundedBackgroundDataUrl({
      width: 200,
      height: 60,
      radius: 8,
      fill: '#fee2e2',
      stroke: '#ef4444',
      strokeWidth: 1,
      borderStyle: 'solid',
      text: 'Etichetta box',
      fontFamily: 'Arial',
      fontSize: 16,
      fontWeight: 'normal',
      color: '#1e293b',
      textAlign: 'center',
      lineHeight: 1.2,
    });
    expect(backgrounds['shape-box']).toBe(expectedShapePng);
  });

  it('container con figlio non-TEXT non viene composto', () => {
    const container = makeElement({
      id: 'card-with-image',
      type: 'CONTAINER',
      x: 20,
      y: 20,
      width: 300,
      height: 120,
      fill: '#dbeafe',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 12,
    });
    const image = makeElement({
      id: 'card-image',
      type: 'IMAGE',
      parentId: 'card-with-image',
      x: 40,
      y: 44,
      width: 120,
      height: 60,
      src: 'https://example.com/foto.png',
    });
    const result = buildRoundedBackgroundsWithContent([container, image]);
    expect(result.backgrounds['card-with-image']).toMatch(
      /^data:image\/png;base64,/,
    );
    expect(result.compositeIds['card-with-image']).toBeUndefined();
    expect(result.compositeIds['card-image']).toBeUndefined();
  });

  it('container vuoto con TEXT sovrapposto (overlay) genera PNG composito', () => {
    const band = makeElement({
      id: 'band-overlay',
      type: 'CONTAINER',
      x: 20,
      y: 40,
      width: 560,
      height: 80,
      fill: '#1e3a8a',
      strokeWidth: 0,
      cornerRadius: 8,
    });
    const text = makeElement({
      id: 'band-overlay-text',
      type: 'TEXT',
      x: 420,
      y: 64,
      width: 130,
      height: 24,
      text: 'Diritti riservati',
      color: '#ffffff',
      textAlign: 'right',
    });
    const result = buildRoundedBackgroundsWithContent([band, text]);
    expect(result.compositeIds['band-overlay']).toBe(true);
    const ops = decodeMockDataUrl(result.backgrounds['band-overlay'] ?? '');
    // relative: x = 420 - 20 = 400; allineato a destra su 400 + 130 = 530.
    // Il mock misura 8px/char: il testo va a capo sulla larghezza del figlio.
    expect(ops).toMatch(/fillText:Diritti:530,/);
    expect(ops).toMatch(/fillText:riservati:530,/);
    expect(ops).toContain(':#ffffff');
  });

  it('testo con richText: disegna i run con stile e colore', () => {
    const container = makeElement({
      id: 'rich-card',
      type: 'CONTAINER',
      x: 10,
      y: 10,
      width: 260,
      height: 80,
      fill: '#ffffff',
      stroke: '#cbd5e1',
      strokeWidth: 1,
      cornerRadius: 8,
    });
    const child = makeElement({
      id: 'rich-text',
      type: 'TEXT',
      parentId: 'rich-card',
      x: 30,
      y: 30,
      width: 200,
      height: 30,
      text: 'Ciao mondo',
      richText: [
        { text: 'Ciao ', bold: true, color: '#dc2626' },
        { text: 'mondo', color: '#2563eb' },
      ],
    });
    const result = buildRoundedBackgroundsWithContent([container, child]);
    expect(result.compositeIds['rich-card']).toBe(true);
    const ops = decodeMockDataUrl(result.backgrounds['rich-card'] ?? '');
    expect(ops).toContain('fillText:Ciao ');
    expect(ops).toContain(':#dc2626');
    expect(ops).toContain('fillText:mondo');
    expect(ops).toContain(':#2563eb');
  });

  it('bordo, stile bordo, raggio e riempimento trasparente cambiano il PNG', () => {
    const base = { width: 160, height: 60, fill: '#ffffff' };
    const radius0 = createRoundedBackgroundDataUrl({ ...base, radius: 0 });
    const radius16 = createRoundedBackgroundDataUrl({ ...base, radius: 16 });
    const bordered = createRoundedBackgroundDataUrl({
      ...base,
      radius: 8,
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
    });
    const dashed = createRoundedBackgroundDataUrl({
      ...base,
      radius: 8,
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'dashed',
    });
    const dotted = createRoundedBackgroundDataUrl({
      ...base,
      radius: 8,
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'dotted',
    });
    const transparent = createRoundedBackgroundDataUrl({
      width: 160,
      height: 60,
      radius: 8,
      fill: 'transparent',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
    });
    const urls = [radius0, radius16, bordered, dashed, dotted, transparent];
    urls.forEach(url => expect(url).toMatch(/^data:image\/png;base64,/));
    expect(new Set(urls).size).toBe(urls.length);
    expect(decodeMockDataUrl(dotted ?? '')).toContain('dash:2,2');
    expect(decodeMockDataUrl(dashed ?? '')).toContain('dash:6,4');
  });

  it('genera il PNG anche con riempimento trasparente e bordo visibile, e per badge a pillola', () => {
    const transparent = makeElement({
      id: 'outline',
      type: 'SHAPE',
      shapeType: 'rect',
      width: 180,
      height: 56,
      fill: 'transparent',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 10,
    });
    const invisible = makeElement({
      id: 'ghost',
      type: 'SHAPE',
      shapeType: 'rect',
      width: 180,
      height: 56,
      fill: 'transparent',
      strokeWidth: 0,
      borderStyle: 'none',
      cornerRadius: 10,
    });
    const badge = makeElement({
      id: 'badge',
      type: 'SHAPE',
      shapeType: 'badge',
      width: 120,
      height: 40,
      fill: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 0,
    });

    const backgrounds = buildRoundedBackgrounds([
      transparent,
      invisible,
      badge,
    ]);

    expect(backgrounds.outline).toMatch(/^data:image\/png;base64,/);
    expect(backgrounds.ghost).toBeUndefined();
    expect(backgrounds.badge).toMatch(/^data:image\/png;base64,/);
    // Il badge senza cornerRadius usa il raggio massimo (pillola).
    const rectSame = createRoundedBackgroundDataUrl({
      width: 120,
      height: 40,
      radius: 0,
      fill: '#2563eb',
    });
    expect(backgrounds.badge).not.toBe(rectSame);
  });

  it('la barra accento laterale viene disegnata nel PNG del box', () => {
    const accentBox = makeElement({
      id: 'accent',
      type: 'CONTAINER',
      shapeType: 'box-accent-left',
      width: 220,
      height: 60,
      fill: '#eff6ff',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 8,
    });
    const plainBox = makeElement({
      id: 'plain',
      type: 'CONTAINER',
      shapeType: 'box-card',
      width: 220,
      height: 60,
      fill: '#eff6ff',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 8,
    });

    const backgrounds = buildRoundedBackgrounds([accentBox, plainBox]);
    const accentUrl = backgrounds.accent;
    const plainUrl = backgrounds.plain;

    expect(accentUrl).toMatch(/^data:image\/png;base64,/);
    expect(plainUrl).toMatch(/^data:image\/png;base64,/);
    expect(accentUrl).not.toBe(plainUrl);
    expect(decodeMockDataUrl(accentUrl ?? '')).toContain(
      'fillRect:0,0,6,60:#2563eb',
    );
  });

  it('genera PNG per un GROUP con box visibile e lo ignora se trasparente', () => {
    const group = makeElement({
      id: 'group-box',
      type: 'GROUP',
      shapeType: 'group',
      width: 240,
      height: 80,
      fill: '#dcfce7',
      stroke: '#16a34a',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 10,
    });
    const emptyGroup = makeElement({
      id: 'group-empty',
      type: 'GROUP',
      shapeType: 'group',
      width: 240,
      height: 80,
      fill: 'transparent',
      stroke: '#94a3b8',
      strokeWidth: 0,
      borderStyle: 'dashed',
      cornerRadius: 0,
    });

    const backgrounds = buildRoundedBackgrounds([group, emptyGroup]);
    expect(backgrounds['group-box']).toMatch(/^data:image\/png;base64,/);
    expect(backgrounds['group-empty']).toBeUndefined();
  });

  it('non genera PNG per forme non-box (es. cerchio) né per elementi nascosti', () => {
    const circle = makeElement({
      id: 'circle',
      type: 'SHAPE',
      shapeType: 'circle',
      width: 100,
      height: 100,
      fill: '#fde68a',
      stroke: '#f59e0b',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 50,
    });
    const hidden = makeElement({
      id: 'hidden',
      type: 'CONTAINER',
      width: 200,
      height: 80,
      fill: '#dbeafe',
      cornerRadius: 10,
      visible: false,
    });

    const backgrounds = buildRoundedBackgrounds([circle, hidden]);
    expect(backgrounds.circle).toBeUndefined();
    expect(backgrounds.hidden).toBeUndefined();
  });

  it('genera sempre il PNG per i BUTTON: rettangolare (radius 0), pillola, outline trasparente e bordi dashed/dotted', () => {
    const rect = makeElement({
      id: 'btn-rect',
      type: 'BUTTON',
      width: 200,
      height: 48,
      text: 'Acquista',
      label: 'Acquista',
      fill: '#2563eb',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 0,
      color: '#ffffff',
      fontFamily: 'Georgia',
      fontSize: 18,
      fontWeight: 'bold',
    });
    const pill = makeElement({
      id: 'btn-pill',
      type: 'BUTTON',
      width: 200,
      height: 48,
      text: 'Pillola',
      label: 'Pillola',
      fill: '#0f172a',
      cornerRadius: 24,
    });
    const pillShape = makeElement({
      id: 'btn-pill-shape',
      type: 'BUTTON',
      shapeType: 'pill',
      width: 200,
      height: 48,
      text: 'Pillola shape',
      label: 'Pillola shape',
      fill: '#0f172a',
      cornerRadius: 0,
    });
    const outline = makeElement({
      id: 'btn-outline',
      type: 'BUTTON',
      width: 200,
      height: 48,
      text: 'Scopri',
      label: 'Scopri',
      fill: 'transparent',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 12,
      color: '#2563eb',
    });
    const dashed = makeElement({
      id: 'btn-dashed',
      type: 'BUTTON',
      width: 200,
      height: 48,
      text: 'Tratteggio',
      label: 'Tratteggio',
      fill: 'transparent',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'dashed',
      cornerRadius: 12,
    });
    const dotted = makeElement({
      id: 'btn-dotted',
      type: 'BUTTON',
      width: 200,
      height: 48,
      text: 'Puntini',
      label: 'Puntini',
      fill: '#ffffff',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'dotted',
      cornerRadius: 12,
    });
    const hidden = makeElement({
      id: 'btn-hidden',
      type: 'BUTTON',
      width: 200,
      height: 48,
      text: 'Nascosto',
      label: 'Nascosto',
      fill: '#2563eb',
      cornerRadius: 0,
      visible: false,
    });

    const backgrounds = buildRoundedBackgrounds([
      rect,
      pill,
      pillShape,
      outline,
      dashed,
      dotted,
      hidden,
    ]);

    for (const id of [
      'btn-rect',
      'btn-pill',
      'btn-pill-shape',
      'btn-outline',
      'btn-dashed',
      'btn-dotted',
    ]) {
      expect(backgrounds[id]).toMatch(/^data:image\/png;base64,/);
    }
    expect(backgrounds['btn-hidden']).toBeUndefined();

    // Tutti i campi dell'elemento (testo, font, colori) sono passati al PNG.
    const expectedRect = createRoundedBackgroundDataUrl({
      width: 200,
      height: 48,
      radius: 0,
      fill: '#2563eb',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      text: 'Acquista',
      fontFamily: 'Georgia',
      fontSize: 18,
      fontWeight: 'bold',
      color: '#ffffff',
    });
    expect(backgrounds['btn-rect']).toBe(expectedRect);

    const rectOps = decodeMockDataUrl(backgrounds['btn-rect'] ?? '');
    expect(rectOps).toContain('quad:200,0,200,0');
    expect(rectOps).toContain('fill:#2563eb');
    expect(rectOps).toContain('fillText:Acquista');
    expect(rectOps).toContain(':#ffffff');

    // Pillola: raggio clampato al lato corto/2, anche se shapeType è pill e
    // cornerRadius è 0.
    const pillOps = decodeMockDataUrl(backgrounds['btn-pill'] ?? '');
    const pillShapeOps = decodeMockDataUrl(backgrounds['btn-pill-shape'] ?? '');
    expect(pillOps).toContain('quad:200,0,200,24');
    expect(pillShapeOps).toContain('quad:200,0,200,24');
    expect(pillOps).not.toBe(rectOps);

    // Outline trasparente: nessun riempimento di sfondo, bordo e testo visibili.
    const outlineOps = decodeMockDataUrl(backgrounds['btn-outline'] ?? '');
    expect(outlineOps).not.toContain('fill:#');
    expect(outlineOps).not.toContain('fill:transparent');
    expect(outlineOps).toContain('stroke:#2563eb:2:');
    expect(outlineOps).toContain('fillText:Scopri:');
    expect(outlineOps).toContain(':#2563eb');

    expect(decodeMockDataUrl(backgrounds['btn-dashed'] ?? '')).toContain(
      'dash:6,4',
    );
    expect(decodeMockDataUrl(backgrounds['btn-dotted'] ?? '')).toContain(
      'dash:2,2',
    );
  });

  it('in jsdom senza canvas 2D restituisce null/mappa vuota (fallback CSS/VML)', () => {
    vi.restoreAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => null) as unknown as HTMLCanvasElement['getContext'],
    );
    const element = makeElement({
      id: 'card',
      type: 'CONTAINER',
      width: 200,
      height: 80,
      fill: '#dbeafe',
      cornerRadius: 12,
    });
    expect(
      createRoundedBackgroundDataUrl({
        width: 200,
        height: 80,
        radius: 12,
        fill: '#dbeafe',
      }),
    ).toBeNull();
    expect(buildRoundedBackgrounds([element])).toEqual({});
  });
});

describe('Compiler/export — PNG per box e fallback MSO', () => {
  beforeEach(() => {
    installCanvasMock();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('compileExport: SHAPE box con testo usa una <img> reale con il testo solo in alt', () => {
    const shape = makeElement({
      id: 'box-png',
      type: 'SHAPE',
      shapeType: 'rect',
      x: 20,
      y: 20,
      width: 240,
      height: 64,
      text: 'Box PNG',
      fill: '#fee2e2',
      stroke: '#dc2626',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 14,
      color: '#7f1d1d',
      fontSize: 18,
    });
    const result = compileExport([shape], makePage());

    expect(result.html).toContain('data:image/png;base64,');
    expect(result.html).toContain('class="lk-box-img"');
    expect(result.html).toContain(
      'alt="Box PNG" width="240" height="64" border="0" class="lk-box-img" style="display:block;width:240px;height:64px;border:0"',
    );
    // Il testo compare solo nell'alt, non come td/div duplicato.
    expect(result.html.split('Box PNG')).toHaveLength(2);
    expect(result.html).not.toContain('class="lk-shape-table"');
    expect(result.html).not.toContain('background-image');
    expect(result.html).not.toContain('<v:roundrect');
    expect(result.html).not.toContain('<v:');
    expect(result.html).not.toContain('<svg');
    expect(result.html).not.toContain('clip-path');
    expect(result.html).not.toContain('background-color:#fee2e2');
    expect(result.html).not.toContain('border-radius:14px');

    expect(result.issues.filter(issue => issue.type === 'ERROR')).toHaveLength(
      0,
    );
    expect(
      validateHtmlString(result.html).filter(
        issue =>
          issue.code === VALIDATION_CODES.URL_NOT_ALLOWED ||
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('compileExport: Card/CONTAINER con figlio TEXT usa <img> reale, senza background-image né VML', () => {
    const container = makeElement({
      id: 'card-png',
      type: 'CONTAINER',
      shapeType: 'box-card',
      x: 20,
      y: 20,
      width: 400,
      height: 120,
      fill: '#dbeafe',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 12,
    });
    const child = makeElement({
      id: 'card-text',
      type: 'TEXT',
      parentId: 'card-png',
      x: 40,
      y: 44,
      width: 360,
      height: 40,
      text: 'Testo modificabile',
      fontSize: 18,
      color: '#1e3a8a',
    });
    const result = compileExport([container, child], makePage());

    expect(result.html).toContain('<img src="data:image/png;base64,');
    expect(result.html).toContain(
      'alt="Testo modificabile" width="400" height="120" border="0" class="lk-box-img" style="display:block;width:400px;height:120px;border:0"',
    );
    // Il testo del figlio compare solo nell'alt (niente div/td duplicato).
    expect(result.html.split('Testo modificabile')).toHaveLength(2);
    expect(result.html).not.toContain('>Testo modificabile<');
    expect(result.html).not.toContain('class="lk-box-table"');
    expect(result.html).not.toContain('background-image');
    expect(result.html).not.toContain('<v:roundrect');
    expect(result.html).not.toContain('<v:');
    expect(result.html).not.toContain('<svg');
    expect(result.html).not.toContain('background-color:#dbeafe');
    expect(result.html).not.toContain('border-radius:12px');

    expect(result.issues.filter(issue => issue.type === 'ERROR')).toHaveLength(
      0,
    );
    expect(
      validateHtmlString(result.html).filter(
        issue =>
          issue.code === VALIDATION_CODES.URL_NOT_ALLOWED ||
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('compileExport: container con figlio non-TEXT resta sul fallback overlay HTML/VML', () => {
    const container = makeElement({
      id: 'card-mixed',
      type: 'CONTAINER',
      shapeType: 'box-card',
      x: 20,
      y: 20,
      width: 400,
      height: 120,
      fill: '#dbeafe',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 12,
    });
    const image = makeElement({
      id: 'card-mixed-image',
      type: 'IMAGE',
      parentId: 'card-mixed',
      x: 40,
      y: 44,
      width: 120,
      height: 60,
      src: 'https://example.com/foto.png',
    });
    const result = compileExport([container, image], makePage());
    expect(result.html).toContain('class="lk-box-table"');
    expect(result.html).toContain("background-image:url('data:image/png");
    expect(result.html).toContain('<v:roundrect');
    expect(result.html).toContain('src="https://example.com/foto.png"');
    expect(result.html).not.toContain('class="lk-box-img"');
  });

  it('compileExport: overlay CONTAINER vuoto con TEXT sovrapposto usa <img> composita', () => {
    const band = makeElement({
      id: 'band',
      type: 'CONTAINER',
      x: 20,
      y: 40,
      width: 560,
      height: 80,
      fill: '#1e3a8a',
      strokeWidth: 0,
      cornerRadius: 0,
    });
    const text = makeElement({
      id: 'band-text',
      type: 'TEXT',
      x: 420,
      y: 64,
      width: 130,
      height: 24,
      text: 'Diritti riservati',
      color: '#ffffff',
      textAlign: 'right',
    });
    const result = compileExport([band, text], makePage());
    expect(result.html).toContain('class="lk-box-img"');
    expect(result.html).toContain('alt="Diritti riservati"');
    expect(result.html).toContain('width="560" height="80"');
    expect(result.html).toContain('src="data:image/png;base64,');
    expect(result.html).not.toContain('background-image');
    expect(result.html).not.toContain('<v:rect');
    expect(result.html).not.toContain('<v:roundrect');
  });

  it('compileExport: CTA con PNG usa solo anchor + img, senza VML condizionale né errore URL', () => {
    const button = makeElement({
      id: 'cta-png',
      type: 'BUTTON',
      x: 20,
      y: 20,
      width: 200,
      height: 48,
      text: 'Acquista',
      label: 'Acquista',
      href: 'https://example.com/buy',
      fill: '#2563eb',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 24,
      color: '#ffffff',
    });
    const result = compileExport([button], makePage());

    expect(result.html).toContain(
      '<a href="https://example.com/buy" style="display:inline-block;text-decoration:none;"><img src="data:image/png;base64,',
    );
    expect(result.html).toContain('alt="Acquista"');
    expect(result.html).toContain(
      'width="200" height="48" border="0" class="lk-button-img"',
    );
    expect(result.html).toContain(
      'style="display:block;width:200px;height:48px;border:0"',
    );
    // Nessun ramo MSO/VML né fallback tabellare per il bottone.
    expect(result.html).not.toContain('<v:roundrect');
    expect(result.html).not.toContain('class="lk-button-table"');
    expect(
      result.issues.some(
        issue => issue.code === VALIDATION_CODES.URL_NOT_ALLOWED,
      ),
    ).toBe(false);
    expect(
      validateHtmlString(result.html).filter(
        issue =>
          issue.code === VALIDATION_CODES.URL_NOT_ALLOWED ||
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('compileExport: BUTTON rettangolare (cornerRadius 0) genera comunque PNG e link immagine', () => {
    const button = makeElement({
      id: 'cta-rect',
      type: 'BUTTON',
      x: 20,
      y: 20,
      width: 220,
      height: 48,
      text: 'Vai al sito',
      label: 'Vai al sito',
      href: 'https://example.com',
      fill: '#2563eb',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 0,
      color: '#ffffff',
    });
    const backgrounds = buildRoundedBackgrounds([button]);
    expect(backgrounds['cta-rect']).toMatch(/^data:image\/png;base64,/);
    expect(decodeMockDataUrl(backgrounds['cta-rect'] ?? '')).toContain(
      'quad:220,0,220,0',
    );

    const result = compileExport([button], makePage());
    expect(result.html).toContain(
      '<a href="https://example.com" style="display:inline-block;text-decoration:none;"><img src="data:image/png;base64,',
    );
    expect(result.html).toContain('alt="Vai al sito"');
    expect(result.html).toContain('class="lk-button-img"');
    expect(result.html).not.toContain('<v:roundrect');
    expect(result.html).not.toContain('class="lk-button-table"');
    expect(result.issues.filter(issue => issue.type === 'ERROR')).toHaveLength(
      0,
    );
    expect(
      validateHtmlString(result.html).filter(
        issue =>
          issue.code === VALIDATION_CODES.URL_NOT_ALLOWED ||
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('compileExport: CTA con contorno trasparente genera PNG con bordo e link immagine', () => {
    const button = makeElement({
      id: 'cta-outline',
      type: 'BUTTON',
      x: 20,
      y: 20,
      width: 200,
      height: 48,
      text: 'Scopri',
      label: 'Scopri',
      href: 'https://example.com/scopri',
      fill: 'transparent',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 12,
      color: '#2563eb',
    });
    const backgrounds = buildRoundedBackgrounds([button]);
    expect(backgrounds['cta-outline']).toMatch(/^data:image\/png;base64,/);
    const decoded = decodeMockDataUrl(backgrounds['cta-outline'] ?? '');
    expect(decoded).not.toContain('fill:#');
    expect(decoded).toContain('stroke:#2563eb:2:');
    expect(decoded).toContain('fillText:Scopri:');
    expect(decoded).toContain(':#2563eb');

    const result = compileExport([button], makePage());
    expect(result.html).toContain(
      '<a href="https://example.com/scopri" style="display:inline-block;text-decoration:none;"><img src="data:image/png;base64,',
    );
    expect(result.html).toContain('alt="Scopri"');
    expect(result.html).not.toContain('<v:roundrect');
    expect(result.html).not.toContain('class="lk-button-table"');
    expect(
      validateHtmlString(result.html).filter(
        issue =>
          issue.code === VALIDATION_CODES.URL_NOT_ALLOWED ||
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('compileExport: href pericolosi restano neutralizzati a # anche nel ramo PNG', () => {
    const javaScheme = `java${'script:'}`;
    const vbScheme = `vb${'script:'}`;
    const dangerousHrefs = [
      `${javaScheme}alert(1)`,
      'data:text/html,<script>alert(1)</script>',
      `${vbScheme}msgbox(1)`,
    ];
    const buttons = dangerousHrefs.map((href, index) =>
      makeElement({
        id: `cta-bad-${index}`,
        type: 'BUTTON',
        x: 20,
        y: 20 + index * 70,
        width: 200,
        height: 48,
        text: `Clic ${index}`,
        label: `Clic ${index}`,
        href,
        fill: '#dc2626',
        cornerRadius: 8,
      }),
    );
    const result = compileExport(buttons, makePage());

    expect(
      result.html.match(
        /<a href="#" style="display:inline-block;text-decoration:none;"><img src="data:image\/png;base64,/g,
      ) ?? [],
    ).toHaveLength(dangerousHrefs.length);
    expect(result.html.toLowerCase()).not.toContain(javaScheme.toLowerCase());
    expect(result.html.toLowerCase()).not.toContain(vbScheme.toLowerCase());
    expect(result.html.toLowerCase()).not.toContain('data:text/html');
    expect(result.html).not.toContain('<v:roundrect');
    expect(
      validateHtmlString(result.html).filter(
        issue => issue.code === VALIDATION_CODES.URL_NOT_ALLOWED,
      ),
    ).toHaveLength(0);
  });

  it('renderButton usa il PNG anche in plainMso (dentro container VML), senza v:roundrect del bottone', () => {
    const buttonPng = createRoundedBackgroundDataUrl({
      width: 200,
      height: 48,
      radius: 8,
      fill: '#2563eb',
      text: 'Acquista',
      color: '#ffffff',
    });
    const containerPng = createRoundedBackgroundDataUrl({
      width: 300,
      height: 120,
      radius: 12,
      fill: '#dbeafe',
    });
    expect(buttonPng).toMatch(/^data:image\/png;base64,/);
    expect(containerPng).toMatch(/^data:image\/png;base64,/);
    if (!buttonPng || !containerPng) {
      throw new Error('PNG non generato');
    }
    const buttonNode: LayoutNode = {
      id: 'btn-plain-mso',
      type: 'BUTTON',
      x: 20,
      y: 20,
      width: 200,
      height: 48,
      zIndex: 1,
      css: {
        width: '200px',
        height: '48px',
        'background-color': '#2563eb',
        'border-radius': '8px',
      },
      children: [],
      depth: 1,
      isContainer: false,
      text: 'Acquista',
      href: 'https://example.com/buy',
      roundedBackgroundSrc: buttonPng,
    };
    const containerNode: LayoutNode = {
      id: 'card-plain-mso',
      type: 'CONTAINER',
      x: 0,
      y: 0,
      width: 300,
      height: 120,
      zIndex: 0,
      css: {
        width: '300px',
        height: '120px',
        'background-color': '#dbeafe',
        'border-radius': '12px',
      },
      children: [buttonNode],
      depth: 0,
      isContainer: true,
      roundedBackgroundSrc: containerPng,
    };
    const tree: EmailLayoutNode[] = [
      {
        id: 'card-plain-mso',
        type: 'CONTAINER',
        columnCount: 1,
        rows: [{ nodes: [{ node: containerNode, colspan: 1, rowspan: 1 }] }],
      },
    ];
    const html = buildHtml(tree, makePage());

    // Ramo non-MSO + ramo MSO plainMso: entrambi usano anchor + img.
    expect(
      html.match(
        /<a href="https:\/\/example\.com\/buy" style="display:inline-block;text-decoration:none;"><img src="data:image\/png;base64,/g,
      ) ?? [],
    ).toHaveLength(2);
    // Solo il container ha il VML; il bottone non genera v:roundrect con href.
    expect(html).not.toMatch(/<v:roundrect\b[^>]*href=/);
    expect(html.match(/<v:roundrect\b/g) ?? []).toHaveLength(1);
    expect(html).not.toContain('class="lk-button-table"');
    expect(
      validateHtmlString(html).filter(
        issue =>
          issue.code === VALIDATION_CODES.URL_NOT_ALLOWED ||
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('buildExportPack include il PNG del box in HTML e nel body .eml', () => {
    const container = makeElement({
      id: 'card-pack',
      type: 'CONTAINER',
      shapeType: 'box-card',
      x: 20,
      y: 20,
      width: 400,
      height: 100,
      fill: '#fce7f3',
      stroke: '#f472b6',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 12,
    });
    const child = makeElement({
      id: 'card-pack-text',
      type: 'TEXT',
      parentId: 'card-pack',
      x: 40,
      y: 42,
      width: 360,
      height: 36,
      text: 'Contenuto nel pacchetto',
    });

    const pack = buildExportPack({
      elements: [container, child],
      page: makePage(),
      generatedAt: '2026-12-16T10:00:00.000Z',
    });

    expect(pack.html).toContain('data:image/png;base64,');
    expect(pack.html).toContain('class="lk-box-img"');
    expect(pack.html).toContain('alt="Contenuto nel pacchetto"');
    expect(pack.html).not.toContain('class="lk-box-table"');
    expect(pack.html).not.toContain('background-image');
    expect(pack.warnings).toEqual([]);

    // Il pack.html mantiene la data URI; l'EML multipart la sostituisce con
    // un riferimento cid: e allega il PNG come parte inline.
    expect(pack.eml).toContain('Content-Type: multipart/related');
    const decoded = decodeEmlHtmlPart(pack.eml);
    expect(decoded).toContain('class="lk-box-img"');
    expect(decoded).toContain('alt="Contenuto nel pacchetto"');
    expect(decoded).not.toContain('data:image/png;base64,');
    expect(decoded).toMatch(
      /<img src="cid:[^"]+" alt="Contenuto nel pacchetto" width="400" height="100"[^>]*class="lk-box-img"/,
    );
    expect(pack.eml).toMatch(/Content-ID: <[^>]+>/);
  });

  it('buildExportPack include PNG e link CTA in HTML e nel body .eml (rettangolare e outline)', () => {
    const rectButton = makeElement({
      id: 'cta-pack-rect',
      type: 'BUTTON',
      x: 20,
      y: 20,
      width: 200,
      height: 48,
      text: 'Acquista ora',
      label: 'Acquista ora',
      href: 'https://example.com',
      fill: '#2563eb',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 0,
      color: '#ffffff',
    });
    const outlineButton = makeElement({
      id: 'cta-pack-outline',
      type: 'BUTTON',
      x: 20,
      y: 100,
      width: 200,
      height: 48,
      text: 'Scopri',
      label: 'Scopri',
      href: 'https://example.com/scopri',
      fill: 'transparent',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 12,
      color: '#2563eb',
    });

    const pack = buildExportPack({
      elements: [rectButton, outlineButton],
      page: makePage(),
      generatedAt: '2026-12-16T10:00:00.000Z',
    });

    expect(pack.html).toContain(
      '<a href="https://example.com" style="display:inline-block;text-decoration:none;"><img src="data:image/png;base64,',
    );
    expect(pack.html).toContain(
      '<a href="https://example.com/scopri" style="display:inline-block;text-decoration:none;"><img src="data:image/png;base64,',
    );
    expect(pack.html).toContain('class="lk-button-img"');
    expect(pack.html).toContain('alt="Acquista ora"');
    expect(pack.html).toContain('alt="Scopri"');
    expect(pack.html).not.toContain('<v:roundrect');
    expect(pack.html).not.toContain('class="lk-button-table"');
    expect(pack.warnings).toEqual([]);

    expect(pack.eml).toContain('Content-Type: multipart/related');
    const decoded = decodeEmlHtmlPart(pack.eml);
    expect(decoded).not.toContain('data:image/png;base64,');
    expect(decoded).toMatch(
      /<img src="cid:[^"]+" alt="Acquista ora" width="200" height="48"[^>]*class="lk-button-img"/,
    );
    expect(decoded).toMatch(
      /<img src="cid:[^"]+" alt="Scopri" width="200" height="48"[^>]*class="lk-button-img"/,
    );
    expect(decoded).toContain('href="https://example.com"');
    expect(decoded).toContain('href="https://example.com/scopri"');
    expect(decoded).toContain('class="lk-button-img"');
  });

  it('compileExport: SHAPE box senza testo usa il PNG nel ramo non-MSO', () => {
    const shape = makeElement({
      id: 'box-empty',
      type: 'SHAPE',
      shapeType: 'rect',
      x: 20,
      y: 20,
      width: 180,
      height: 56,
      text: '',
      fill: '#dbeafe',
      stroke: '#2563eb',
      strokeWidth: 2,
      borderStyle: 'dotted',
      cornerRadius: 0,
    });
    const result = compileExport([shape], makePage());
    const nonMso = nonMsoBranch(result.html);

    expect(nonMso).toContain('class="lk-shape-table"');
    expect(nonMso).toContain("background-image:url('data:image/png");
    expect(nonMso).not.toContain('<svg');
    expect(nonMso).not.toContain('<v:');
    expect(nonMso).not.toContain('background-color:#dbeafe');
    expect(result.html).toContain('<v:rect');
  });

  it('compileExport: GROUP con box visibile usa il PNG nel ramo non-MSO', () => {
    const group = makeElement({
      id: 'group-box',
      type: 'GROUP',
      shapeType: 'group',
      x: 20,
      y: 20,
      width: 240,
      height: 80,
      fill: '#dcfce7',
      stroke: '#16a34a',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 10,
    });
    const result = compileExport([group], makePage());
    const nonMso = nonMsoBranch(result.html);

    expect(nonMso).toContain('class="lk-box-table"');
    expect(nonMso).toContain("background-image:url('data:image/png");
    expect(nonMso).not.toContain('<v:');
    expect(result.html).toContain('<v:roundrect');
    expect(
      validateHtmlString(result.html).filter(
        issue =>
          issue.code === VALIDATION_CODES.URL_NOT_ALLOWED ||
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('compileExport: testo senza box non genera PNG e resta invariato', () => {
    const text = makeElement({
      id: 'plain-text',
      type: 'TEXT',
      x: 20,
      y: 20,
      width: 240,
      height: 32,
      text: 'Solo testo',
      color: '#0f172a',
    });
    expect(buildRoundedBackgrounds([text])).toEqual({});
    const result = compileExport([text], makePage());
    expect(result.html).not.toContain('data:image/png');
    expect(result.html).toContain('Solo testo');
    expect(result.html).not.toContain('lk-shape-table');
  });

  it('senza canvas il compiler mantiene il fallback CSS/VML senza data URI', () => {
    vi.restoreAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => null) as unknown as HTMLCanvasElement['getContext'],
    );
    const container = makeElement({
      id: 'card-css',
      type: 'CONTAINER',
      shapeType: 'box-card',
      width: 300,
      height: 100,
      fill: '#dbeafe',
      stroke: '#2563eb',
      strokeWidth: 1,
      borderStyle: 'solid',
      cornerRadius: 12,
    });
    const child = makeElement({
      id: 'card-css-text',
      type: 'TEXT',
      parentId: 'card-css',
      x: 40,
      y: 42,
      width: 220,
      height: 32,
      text: 'Fallback CSS',
    });
    const project = makeProject([container, child]);
    const html = applyVmlFallback(
      buildHtml(
        buildEmailLayoutTree(buildLayoutTree(project), 600),
        makePage(),
      ),
    );
    expect(html).toContain('background-color:#dbeafe');
    expect(html).toContain('border-radius:12px');
    expect(html).not.toContain('data:image/png');
    expect(html).toContain('Fallback CSS');

    const shapeResult = compileExport(
      [
        makeElement({
          id: 'shape-css',
          type: 'SHAPE',
          shapeType: 'rect',
          width: 200,
          height: 60,
          text: 'Box fallback',
          fill: '#fee2e2',
          stroke: '#dc2626',
          strokeWidth: 2,
          borderStyle: 'dashed',
          cornerRadius: 10,
        }),
      ],
      makePage(),
    );
    expect(shapeResult.html).not.toContain('data:image/png');
    expect(shapeResult.html).toContain('class="lk-shape-table"');
    expect(shapeResult.html).toContain('background-color:#fee2e2');
    expect(shapeResult.html).toContain('border-radius:10px');
    expect(shapeResult.html).toContain('>Box fallback</td>');
    expect(shapeResult.html).toContain('<v:roundrect');
  });

  it('compileExport: accorcia e normalizza l’alt dei box compositi per Outlook', () => {
    const longText =
      'Gentili, parola con accenti à è ì e apostrofo ’ dentro il box. '.repeat(
        12,
      );
    const container = makeElement({
      id: 'long-alt-box',
      type: 'CONTAINER',
      shapeType: 'box-card',
      x: 20,
      y: 20,
      width: 400,
      height: 200,
      fill: '#eff6ff',
      strokeWidth: 0,
      cornerRadius: 8,
    });
    const child = makeElement({
      id: 'long-alt-text',
      type: 'TEXT',
      parentId: 'long-alt-box',
      x: 40,
      y: 40,
      width: 360,
      height: 140,
      text: longText,
      fontSize: 15,
      color: '#1e293b',
    });

    const result = compileExport([container, child], makePage());
    const imgTag =
      result.html.match(/<img\b[^>]*class="lk-box-img"[^>]*>/)?.[0] ?? '';
    const altMatch = imgTag.match(/alt="([^"]*)"/);
    const alt = altMatch?.[1] ?? '';

    expect(imgTag).not.toBe('');
    expect(altMatch).not.toBeNull();
    expect(alt.length).toBeLessThanOrEqual(140);
    expect(alt.startsWith('Gentili,')).toBe(true);
    expect(alt.endsWith('…')).toBe(true);
    expect(alt).not.toContain('’');
    const tagWithoutSrc = imgTag.replace(/src="[^"]*"/, 'src=""');
    expect(tagWithoutSrc.length).toBeLessThan(500);
  });

  it('testo figlio senza lineHeight usa lo stesso default Konva (1) nel PNG', () => {
    const container = makeElement({
      id: 'lh-box',
      type: 'CONTAINER',
      shapeType: 'box-card',
      x: 20,
      y: 20,
      width: 400,
      height: 120,
      fill: '#eff6ff',
      strokeWidth: 0,
      cornerRadius: 8,
    });
    const child = makeElement({
      id: 'lh-text',
      type: 'TEXT',
      parentId: 'lh-box',
      x: 30,
      y: 30,
      width: 360,
      height: 100,
      text: 'Prima riga\nSeconda riga',
      fontSize: 16,
      lineHeight: 1,
      color: '#111827',
    });
    delete child.lineHeight;

    const result = buildRoundedBackgroundsWithContent([container, child]);
    const ops = decodeMockDataUrl(result.backgrounds['lh-box'] ?? '');
    const ys = [
      ...ops.matchAll(/fillText:(?:Prima riga|Seconda riga):[^,]+,([^,]+),/g),
    ].map(match => Number(match[1]));
    const firstY = ys[0] ?? 0;
    const secondY = ys[1] ?? 0;

    expect(ys).toHaveLength(2);
    expect(secondY - firstY).toBe(16);
  });
});
