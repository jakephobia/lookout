import { describe, expect, it } from 'vitest';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml, sanitizeCssForOutlook } from '../compiler/htmlBuilder';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { compileExport } from '../compiler/compileExport';
import {
  computeOverlayFallbackColor,
  findOverlayGroups,
  overlayOverlapRatio,
  type OverlayNodeLike,
} from '../compiler/overlayGroups';
import {
  getGlobalStatus,
  validateHtmlString,
  validateOutlookCompatibility,
  VALIDATION_CODES,
} from '../compiler/safeOutlookValidator';
import { applyVmlFallback } from '../compiler/vmlFallback';
import type { CanvasElement, PageSettings } from '../store/types';
import type { Project } from '../storage/types';

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'text-1',
    type: 'TEXT',
    x: 20,
    y: 30,
    width: 200,
    height: 40,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: 'Testo',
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
    id: 'overlay-project',
    name: 'Overlay test',
    version: 1,
    data: { elements, page: makePage(), assets: [], presets: [] },
    createdAt: '2026-12-14T00:00:00.000Z',
    updatedAt: '2026-12-14T00:00:00.000Z',
  };
}

function renderHtml(elements: CanvasElement[]): string {
  const project = makeProject(elements);
  return applyVmlFallback(
    buildHtml(
      buildEmailLayoutTree(buildLayoutTree(project), project.data.page.width),
      project.data.page,
    ),
  );
}

function makeImage(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return makeElement({
    id: 'banner',
    type: 'IMAGE',
    x: 40,
    y: 80,
    width: 520,
    height: 220,
    fill: '#ffffff',
    stroke: '#cbd5e1',
    color: '#1e293b',
    fontFamily: 'Calibri',
    fontSize: 16,
    textAlign: 'left',
    src: 'https://placehold.co/520x220/1e293b/ffffff.png?text=SFONDO+IMMAGINE',
    alt: 'Banner di sfondo con testo SFONDO IMMAGINE',
    ...overrides,
  });
}

/** Replica del Test 06 (immagine banner + titolo/sottotitolo/paragrafo/pulsante). */
function test06Elements(): CanvasElement[] {
  return [
    makeElement({
      id: 'heading',
      x: 40,
      y: 24,
      width: 520,
      height: 36,
      zIndex: 0,
      text: 'Test 06 — Immagine con testo sovrapposto',
      fontSize: 22,
      fontWeight: 'bold',
      textAlign: 'center',
      color: '#0f172a',
    }),
    makeImage({ zIndex: 1 }),
    makeElement({
      id: 'overlay-title',
      x: 90,
      y: 100,
      width: 420,
      height: 40,
      zIndex: 2,
      text: 'Titolo sopra l’immagine',
      fontSize: 24,
      fontWeight: 'bold',
      textAlign: 'center',
      color: '#ffffff',
    }),
    makeElement({
      id: 'overlay-subtitle',
      x: 110,
      y: 146,
      width: 380,
      height: 28,
      zIndex: 3,
      text: 'Sottotitolo sovrapposto al banner',
      fontSize: 14,
      textAlign: 'center',
      color: '#e2e8f0',
    }),
    makeElement({
      id: 'overlay-paragraph',
      x: 110,
      y: 176,
      width: 380,
      height: 36,
      zIndex: 4,
      text: 'Paragrafo di prova sovrapposto all’immagine.',
      fontSize: 12,
      textAlign: 'center',
      color: '#cbd5e1',
    }),
    makeElement({
      id: 'overlay-button',
      type: 'BUTTON',
      x: 210,
      y: 220,
      width: 180,
      height: 42,
      zIndex: 5,
      text: 'Scopri di più',
      label: 'Scopri di più',
      href: 'https://example.com/test-06',
      fill: '#2563eb',
      color: '#ffffff',
      fontFamily: 'Calibri',
      fontSize: 14,
      fontWeight: 'bold',
      stroke: '#94a3b8',
      strokeWidth: 1,
      borderStyle: 'solid',
      cornerRadius: 8,
    }),
    makeElement({
      id: 'control-text',
      x: 40,
      y: 302,
      width: 520,
      height: 60,
      zIndex: 6,
      text: 'Testo di controllo sotto l’immagine',
      fontSize: 13,
      color: '#0f172a',
    }),
    makeElement({
      id: 'footer-text',
      x: 40,
      y: 376,
      width: 520,
      height: 24,
      zIndex: 7,
      text: 'Fine Test 06',
      fontSize: 12,
      color: '#64748b',
    }),
  ];
}

describe('Rilevamento gruppi overlay', () => {
  it('calcola la frazione di sovrapposizione e usa la soglia 60%', () => {
    const image: OverlayNodeLike = {
      id: 'img',
      type: 'IMAGE',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      zIndex: 0,
      src: 'https://cdn.example.com/bg.png',
    };
    const inside: OverlayNodeLike = {
      id: 'in',
      type: 'TEXT',
      x: 10,
      y: 10,
      width: 50,
      height: 20,
      zIndex: 1,
    };
    const outside: OverlayNodeLike = {
      id: 'out',
      type: 'TEXT',
      x: 90,
      y: 90,
      width: 100,
      height: 100,
      zIndex: 2,
    };
    expect(overlayOverlapRatio(image, inside)).toBe(1);
    expect(overlayOverlapRatio(image, outside)).toBeCloseTo(0.01, 2);

    const groups = findOverlayGroups([image, inside, outside]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.image.id).toBe('img');
    expect(groups[0]?.contained.map(node => node.id)).toEqual(['in']);
  });

  it('raggruppa solo TEXT/BUTTON/SHAPE e ignora immagini senza src valido', () => {
    const image: OverlayNodeLike = {
      id: 'img',
      type: 'IMAGE',
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      zIndex: 0,
      src: 'https://cdn.example.com/bg.png',
    };
    const button: OverlayNodeLike = {
      id: 'btn',
      type: 'BUTTON',
      x: 20,
      y: 20,
      width: 80,
      height: 30,
      zIndex: 1,
    };
    const container: OverlayNodeLike = {
      id: 'box',
      type: 'CONTAINER',
      x: 10,
      y: 10,
      width: 50,
      height: 50,
      zIndex: 2,
    };
    const invalidImage: OverlayNodeLike = {
      id: 'local',
      type: 'IMAGE',
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      zIndex: 3,
      src: 'asset://local',
    };
    const groups = findOverlayGroups([image, button, container, invalidImage]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.contained.map(node => node.id)).toEqual(['btn']);
  });

  it('buildLayoutTree crea il nodo composito, ordina i figli per zIndex e rimuove i fratelli consumati', () => {
    const image = makeImage({ zIndex: 2 });
    const highText = makeElement({
      id: 'high',
      x: 90,
      y: 100,
      width: 300,
      height: 40,
      zIndex: 5,
      color: '#ffffff',
      text: 'Alto',
    });
    const lowText = makeElement({
      id: 'low',
      x: 90,
      y: 150,
      width: 300,
      height: 40,
      zIndex: 1,
      color: '#e2e8f0',
      text: 'Basso',
    });
    const outside = makeElement({
      id: 'outside',
      x: 40,
      y: 320,
      width: 300,
      height: 30,
      zIndex: 6,
      text: 'Fuori',
    });
    const layout = buildLayoutTree(
      makeProject([highText, lowText, image, outside]),
    );

    expect(layout.map(node => node.id)).toEqual(['banner', 'outside']);
    const block = layout[0];
    expect(block?.overlay).toEqual({
      backgroundSrc:
        'https://placehold.co/520x220/1e293b/ffffff.png?text=SFONDO+IMMAGINE',
      backgroundAlt: 'Banner di sfondo con testo SFONDO IMMAGINE',
      fallbackColor: '#1e293b',
    });
    expect(block?.x).toBe(40);
    expect(block?.y).toBe(80);
    expect(block?.width).toBe(520);
    expect(block?.height).toBe(220);
    expect(block?.children.map(child => child.id)).toEqual(['low', 'high']);
  });

  it('rileva overlay anche tra figli dello stesso container', () => {
    const container = makeElement({
      id: 'container',
      type: 'CONTAINER',
      x: 20,
      y: 20,
      width: 560,
      height: 300,
    });
    const image = makeImage({
      id: 'container-image',
      parentId: 'container',
      x: 40,
      y: 40,
      width: 520,
      height: 220,
    });
    const text = makeElement({
      id: 'container-text',
      parentId: 'container',
      x: 100,
      y: 100,
      width: 300,
      height: 40,
      color: '#ffffff',
    });

    const layout = buildLayoutTree(makeProject([container, image, text]));
    const containerNode = layout[0];
    expect(containerNode?.children).toHaveLength(1);
    expect(containerNode?.children[0]?.overlay).toBeDefined();
    expect(containerNode?.children[0]?.children.map(c => c.id)).toEqual([
      'container-text',
    ]);
  });
});

describe('Colore di fallback per contrasto', () => {
  it('usa fondo scuro con testi chiari e fondo bianco con testi scuri', () => {
    expect(
      computeOverlayFallbackColor([
        { type: 'TEXT', css: { color: '#ffffff' } },
        { type: 'TEXT', css: { color: '#e2e8f0' } },
        { type: 'BUTTON', css: { color: '#ffffff' } },
      ]),
    ).toBe('#1e293b');
    expect(
      computeOverlayFallbackColor([
        { type: 'TEXT', css: { color: '#0f172a' } },
        { type: 'TEXT', css: { color: '#334155' } },
      ]),
    ).toBe('#ffffff');
  });

  it('usa fondo scuro con testi verdi/ciano/chiari (caso reale Outlook.com)', () => {
    expect(
      computeOverlayFallbackColor([
        { type: 'TEXT', css: { color: '#22c55e' } },
        { type: 'TEXT', css: { color: '#22d3ee' } },
        { type: 'TEXT', css: { color: '#e2e8f0' } },
      ]),
    ).toBe('#1e293b');
  });

  it('include il fill dei pulsanti quando non ci sono colori testo', () => {
    expect(
      computeOverlayFallbackColor([
        { type: 'BUTTON', css: { 'background-color': '#1e293b' } },
      ]),
    ).toBe('#ffffff');
  });
});

describe('Rendering HTML composito overlay', () => {
  it('emette fallback CSS con immagine di sfondo e testo preservato', () => {
    const elements = [
      makeImage(),
      makeElement({
        id: 'title',
        x: 90,
        y: 100,
        width: 420,
        height: 40,
        zIndex: 2,
        text: 'Titolo sovrapposto',
        fontSize: 24,
        fontWeight: 'bold',
        color: '#ffffff',
        textAlign: 'center',
      }),
    ];
    const html = renderHtml(elements);

    expect(html).toContain('class="lk-overlay"');
    expect(html).toContain('background-color:#1e293b');
    expect(html).toContain(
      "background-image:url('https://placehold.co/520x220/1e293b/ffffff.png?text=SFONDO+IMMAGINE')",
    );
    expect(html).toContain('background-size:cover');
    expect(html).toContain('background-position:center');
    expect(html).toContain('background-repeat:no-repeat');
    expect(html).toContain('width:520px;height:220px');
    expect(html).toContain('Titolo sovrapposto');
    // L'immagine di sfondo non è più emessa come <img> separato.
    expect(html).not.toMatch(/<img[^>]*placehold/i);
    // La cella esterna è solo layout: niente background duplicato sulla td.
    const overlayTd = html.match(/<td class="lk-cell"[^>]*>/)?.[0] ?? '';
    expect(overlayTd).toContain('width="520"');
    expect(overlayTd).toContain('style="width:520px;height:220px"');
    expect(overlayTd).not.toMatch(/background|border|color|font/i);
  });

  it('ramo MSO dell’overlay senza commenti condizionali annidati (Test 06)', () => {
    const project = makeProject(test06Elements());
    const { html } = compileExport(test06Elements(), project.data.page);
    const start = html.indexOf('<!--[if mso]><v:rect');
    expect(start).toBeGreaterThanOrEqual(0);
    const end = html.indexOf('<![endif]-->', start);
    expect(end).toBeGreaterThan(start);

    const msoBlock = html.slice(start + '<!--[if mso]>'.length, end);
    expect(msoBlock).toContain('</v:textbox></v:rect>');
    expect(msoBlock).not.toContain('<!--');
    expect(msoBlock).not.toContain('-->');

    const inner =
      msoBlock.match(
        /<v:textbox inset="0,0,0,0">([\s\S]*?)<\/v:textbox>/,
      )?.[1] ?? '';
    expect(inner).not.toBe('');
    expect(inner).not.toContain('<!--');
    expect(inner).not.toContain('-->');
    expect(inner).not.toMatch(/<v:/);
    expect(inner).toContain('href="https://example.com/test-06"');
    expect(inner).toContain('>Scopri di più</a>');
    expect(inner).toContain('Titolo sopra l’immagine');
    // Un solo blocco overlay visibile nel ramo non-MSO.
    expect(html.match(/class="lk-overlay"/g) ?? []).toHaveLength(1);
    expect(html.match(/<v:roundrect\b/g) ?? []).toHaveLength(1);
  });

  it('neutralizza la sequenza di chiusura commento nei testi dell’overlay MSO', () => {
    const html = renderHtml([
      makeImage(),
      makeElement({
        id: 'title',
        x: 90,
        y: 100,
        width: 420,
        height: 40,
        zIndex: 1,
        text: 'Testo --> con freccia',
        color: '#ffffff',
      }),
    ]);
    const start = html.indexOf('<!--[if mso]><v:rect');
    const end = html.indexOf('<![endif]-->', start);
    const msoBlock = html.slice(start + '<!--[if mso]>'.length, end);
    expect(msoBlock).toBeTruthy();
    expect(msoBlock).not.toContain('-->');
    expect(msoBlock).not.toContain('<!--');
    expect(html).toContain('Testo --&gt; con freccia');
  });

  it('overlay non-MSO: pulsante e forma usano td annidate dentro lk-overlay', () => {
    const elements = [
      makeImage(),
      makeElement({
        id: 'overlay-shape',
        type: 'SHAPE',
        x: 120,
        y: 140,
        width: 180,
        height: 48,
        zIndex: 1,
        text: 'Badge',
        fill: '#dbeafe',
        stroke: '#2563eb',
        strokeWidth: 2,
        borderStyle: 'solid',
        cornerRadius: 12,
        shapeType: 'rect',
      }),
      makeElement({
        id: 'overlay-button',
        type: 'BUTTON',
        x: 210,
        y: 220,
        width: 180,
        height: 42,
        zIndex: 2,
        text: 'Scopri',
        label: 'Scopri',
        href: 'https://example.com/overlay',
        fill: '#2563eb',
        color: '#ffffff',
        borderStyle: 'solid',
        stroke: '#0f172a',
        strokeWidth: 1,
        cornerRadius: 8,
      }),
    ];
    const project = makeProject(elements);
    const { html } = compileExport(elements, project.data.page);

    expect(html).toContain('class="lk-overlay"');
    expect(html).toContain('class="lk-shape-table"');
    expect(html).toContain(
      'width="180" height="48" align="center" valign="middle" style="width:180px;height:48px;background-color:#dbeafe',
    );
    expect(html).toContain('>Badge</td></tr></table>');
    expect(html).toContain('class="lk-button-table"');
    expect(html).toContain(
      'width="180" height="42" align="center" valign="middle" style="width:180px;height:42px;background-color:#2563eb;border-color:#0f172a;border-width:1px;border-style:solid;border-radius:8px',
    );
    expect(html).toContain(
      '<a href="https://example.com/overlay" style="display:inline-block;text-decoration:none;color:#ffffff;',
    );
    expect(html).toContain('>Scopri</a>');
    // Un VML per shape (roundrect) e uno per il pulsante: nessun VML extra
    // dalle td annidate del fallback.
    expect(html.match(/<v:roundrect\b/g) ?? []).toHaveLength(2);
    expect(html.match(/class="lk-overlay"/g) ?? []).toHaveLength(1);
    expect(
      validateHtmlString(html).filter(
        issue =>
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('emette VML v:rect con v:fill tile e textbox per Outlook classico', () => {
    const html = renderHtml([
      makeImage(),
      makeElement({
        id: 'title',
        x: 90,
        y: 100,
        width: 420,
        height: 40,
        zIndex: 1,
        text: 'Titolo MSO',
        color: '#ffffff',
      }),
    ]);

    const vml =
      html.match(
        /<!--\[if mso\]>(<v:rect\b[\s\S]*?<\/v:rect>)<!\[endif\]-->/,
      )?.[1] ?? '';
    expect(vml).toContain(
      'style="width:520px;height:220px" filled="true" fillcolor="#1e293b"',
    );
    expect(vml).toContain(
      '<v:fill type="tile" src="https://placehold.co/520x220/1e293b/ffffff.png?text=SFONDO+IMMAGINE" />',
    );
    expect(vml).toContain('<v:textbox inset="0,0,0,0">');
    expect(vml).toContain('Titolo MSO');
    expect(html).toContain('<!--[if !mso]><!--><div class="lk-overlay"');
    // Un solo v:rect overlay, non duplicato da applyVmlFallback.
    expect(html.match(/<v:rect\b[^>]*filled="true"/g) ?? []).toHaveLength(1);
  });

  it('sanitizeCssForOutlook preserva le proprietà background del blocco overlay', () => {
    const cleaned = sanitizeCssForOutlook(
      {
        'background-color': '#1e293b',
        'background-image': "url('https://cdn.example.com/bg.png')",
        'background-size': 'cover',
        'background-position': 'center',
        'background-repeat': 'no-repeat',
      },
      { dropDisplay: true, allowOverlayBackground: true },
    );
    expect(cleaned['background-color']).toBe('#1e293b');
    expect(cleaned['background-image']).toBe(
      "url('https://cdn.example.com/bg.png')",
    );
    expect(cleaned['background-size']).toBe('cover');
    expect(cleaned['background-position']).toBe('center');
    expect(cleaned['background-repeat']).toBe('no-repeat');
  });

  it('non altera un’immagine senza elementi sovrapposti', () => {
    const html = renderHtml([makeImage()]);
    expect(html).toContain('<img src="https://placehold.co/');
    expect(html).toContain('width="520" height="220" border="0"');
    expect(html).not.toContain('lk-overlay');
    expect(html).not.toContain('<v:rect');
  });

  it('non crea overlay quando il src immagine non è esportabile', () => {
    const image = makeImage({ src: 'asset://local-banner' });
    const text = makeElement({
      id: 'inside-text',
      x: 90,
      y: 100,
      width: 300,
      height: 40,
      color: '#ffffff',
      text: 'Testo dentro',
    });
    const layout = buildLayoutTree(makeProject([image, text]));
    expect(layout).toHaveLength(2);
    expect(layout.find(node => node.id === 'banner')?.overlay).toBeUndefined();

    const html = renderHtml([image, text]);
    expect(html).not.toContain('lk-overlay');
    expect(html).not.toMatch(/<img/);
    expect(html).toContain('Testo dentro');
  });
});

describe('Test 06 — validazione e blocco composito', () => {
  it('nessun OVERLAP_NOT_SUPPORTED e HTML valido con blocco composito', () => {
    const elements = test06Elements();
    const project = makeProject(elements);
    const issues = validateOutlookCompatibility(project);
    const result = compileExport(elements, project.data.page);

    expect(
      issues.some(
        issue => issue.code === VALIDATION_CODES.OVERLAP_NOT_SUPPORTED,
      ),
    ).toBe(false);
    expect(
      result.issues.some(
        issue => issue.code === VALIDATION_CODES.OVERLAP_NOT_SUPPORTED,
      ),
    ).toBe(false);
    // Warning residuo atteso: border-radius del pulsante (VML fallback).
    expect(
      issues.some(
        issue =>
          issue.code === VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED &&
          issue.type === 'WARNING',
      ),
    ).toBe(true);
    expect(getGlobalStatus(issues)).toBe('PARTIAL');

    const htmlIssues = validateHtmlString(result.html);
    expect(
      htmlIssues.filter(
        issue =>
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED' ||
          issue.code === VALIDATION_CODES.URL_NOT_ALLOWED,
      ),
    ).toHaveLength(0);

    expect(result.html).toContain('class="lk-overlay"');
    expect(result.html).toContain('background-color:#1e293b');
    expect(result.html).toContain('background-size:cover');
    expect(result.html).toContain('background-position:center');
    expect(result.html).toContain('v:fill type="tile"');
    expect(result.html).toContain('<v:textbox inset="0,0,0,0">');
    for (const text of [
      'Titolo sopra l’immagine',
      'Sottotitolo sovrapposto al banner',
      'Paragrafo di prova sovrapposto all’immagine.',
      'Scopri di più',
    ]) {
      expect(result.html).toContain(text);
    }
    // I testi overlay compaiono prima del testo di controllo; l'immagine di
    // sfondo non è più un <img> separato.
    expect(result.html.indexOf('class="lk-overlay"')).toBeLessThan(
      result.html.indexOf('Testo di controllo sotto'),
    );
    expect(result.html).not.toMatch(/<img[^>]*placehold/i);
    // Il blocco occupa il rettangolo dell'immagine (520x220).
    expect(result.html).toContain(
      'style="width:520px;height:220px" filled="true" fillcolor="#1e293b"',
    );
  });

  it('mantiene il warning OVERLAP_NOT_SUPPORTED per overlap non gestiti', () => {
    const first = makeElement({ id: 'a', x: 10, y: 10 });
    const second = makeElement({ id: 'b', x: 20, y: 20 });
    const issues = validateOutlookCompatibility(makeProject([first, second]));
    expect(
      issues.some(
        issue => issue.code === VALIDATION_CODES.OVERLAP_NOT_SUPPORTED,
      ),
    ).toBe(true);
  });
});

describe('Overlay con sfondo forma/container', () => {
  function makeCardBackground(
    overrides: Partial<CanvasElement> = {},
  ): CanvasElement {
    return makeElement({
      id: 'card-pink',
      type: 'SHAPE',
      shapeType: 'rect',
      x: 40,
      y: 80,
      width: 520,
      height: 180,
      zIndex: 1,
      text: '',
      fill: '#fce7f3',
      stroke: '#f472b6',
      strokeWidth: 2,
      borderStyle: 'solid',
      cornerRadius: 14,
      ...overrides,
    });
  }

  it('rileva SHAPE box con testi contenuti e renderizza un blocco composito', () => {
    const background = makeCardBackground();
    const title = makeElement({
      id: 'card-title',
      x: 70,
      y: 100,
      width: 460,
      height: 34,
      zIndex: 3,
      text: 'Titolo card',
      fontSize: 20,
      fontWeight: 'bold',
      color: '#831843',
    });
    const date = makeElement({
      id: 'card-date',
      x: 70,
      y: 140,
      width: 460,
      height: 22,
      zIndex: 2,
      text: '12 dicembre 2026',
      fontSize: 12,
      color: '#be185d',
    });
    const paragraph = makeElement({
      id: 'card-paragraph',
      x: 70,
      y: 176,
      width: 460,
      height: 50,
      zIndex: 4,
      text: 'Paragrafo dentro la card rosa.',
      fontSize: 14,
      color: '#831843',
    });
    const outside = makeElement({
      id: 'outside',
      x: 40,
      y: 320,
      width: 520,
      height: 30,
      zIndex: 5,
      text: 'Fuori dalla card',
    });

    const project = makeProject([background, title, date, paragraph, outside]);
    const layout = buildLayoutTree(project);
    expect(layout.map(node => node.id)).toEqual(['card-pink', 'outside']);
    const block = layout[0];
    expect(block?.overlay).toMatchObject({
      backgroundType: 'shape',
      background: {
        backgroundColor: '#fce7f3',
        borderColor: '#f472b6',
        borderWidth: '2px',
        borderStyle: 'solid',
        cornerRadius: '14px',
      },
    });
    expect(block?.children.map(child => child.id)).toEqual([
      'card-date',
      'card-title',
      'card-paragraph',
    ]);

    const html = renderHtml([background, title, date, paragraph, outside]);
    expect(html.match(/class="lk-overlay"/g) ?? []).toHaveLength(1);
    expect(html).toContain(
      'background-color:#fce7f3;border-color:#f472b6;border-width:2px;border-style:solid;border-radius:14px;box-sizing:border-box',
    );
    const overlayBlock =
      html.match(
        /<table[^>]*class="lk-overlay">[\s\S]*?<\/table><!--<!\[endif\]-->/,
      )?.[0] ?? '';
    expect(overlayBlock).toContain('Titolo card');
    expect(overlayBlock).toContain('12 dicembre 2026');
    expect(overlayBlock).toContain('Paragrafo dentro la card rosa.');
    // Il testo di controllo resta fuori dal blocco composito.
    expect(html.indexOf('Fuori dalla card')).toBeGreaterThan(
      html.indexOf('class="lk-overlay"'),
    );

    const start = html.indexOf('<!--[if mso]><v:roundrect');
    expect(start).toBeGreaterThanOrEqual(0);
    const end = html.indexOf('<![endif]-->', start);
    const msoBlock = html.slice(start + '<!--[if mso]>'.length, end);
    expect(msoBlock).toContain('fillcolor="#fce7f3"');
    expect(msoBlock).toContain('stroked="true"');
    expect(msoBlock).toContain('strokecolor="#f472b6"');
    expect(msoBlock).toContain('strokeweight="2px"');
    expect(msoBlock).toContain('arcsize="');
    expect(msoBlock).toContain('<v:textbox inset="0,0,0,0">');
    expect(msoBlock).toContain('Titolo card');
    expect(msoBlock).not.toContain('<!--');
    expect(msoBlock).not.toContain('-->');
    expect(
      validateHtmlString(html).filter(
        issue =>
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED' ||
          issue.code === VALIDATION_CODES.URL_NOT_ALLOWED,
      ),
    ).toHaveLength(0);
  });

  it('tratta un CONTAINER vuoto come sfondo composito', () => {
    const band = makeElement({
      id: 'band',
      type: 'CONTAINER',
      x: 20,
      y: 40,
      width: 560,
      height: 80,
      zIndex: 1,
      text: '',
      fill: '#1e3a8a',
      stroke: '#172554',
      strokeWidth: 1,
      borderStyle: 'solid',
      cornerRadius: 0,
    });
    const text = makeElement({
      id: 'band-text',
      x: 420,
      y: 64,
      width: 130,
      height: 24,
      zIndex: 2,
      text: 'Diritti riservati',
      color: '#ffffff',
      textAlign: 'right',
    });

    const layout = buildLayoutTree(makeProject([band, text]));
    expect(layout).toHaveLength(1);
    expect(layout[0]?.overlay?.backgroundType).toBe('container');
    expect(layout[0]?.children.map(child => child.id)).toEqual(['band-text']);

    const html = renderHtml([band, text]);
    expect(html).toContain('class="lk-overlay"');
    expect(html).toContain('background-color:#1e3a8a');
    expect(html).toContain('text-align:right');
    expect(html).toContain('color:#ffffff');
    expect(html).toContain('Diritti riservati');
    expect(html).toContain('<!--[if mso]><v:rect ');
    expect(html).not.toContain('<v:roundrect');
  });

  it('footer blu navy con testi bianchi allineati a destra dentro lo sfondo', () => {
    const footer = makeElement({
      id: 'footer-bg',
      type: 'SHAPE',
      shapeType: 'square',
      x: 20,
      y: 500,
      width: 560,
      height: 90,
      zIndex: 1,
      text: '',
      fill: '#0f172a',
      stroke: '#0f172a',
      strokeWidth: 0,
      borderStyle: 'none',
      cornerRadius: 0,
    });
    const link = makeElement({
      id: 'footer-link',
      type: 'BUTTON',
      x: 360,
      y: 530,
      width: 190,
      height: 36,
      zIndex: 3,
      text: 'Disiscriviti',
      label: 'Disiscriviti',
      href: 'https://example.com/unsubscribe',
      fill: '#ffffff',
      color: '#0f172a',
      borderStyle: 'none',
      strokeWidth: 0,
      cornerRadius: 6,
    });
    const note = makeElement({
      id: 'footer-note',
      x: 40,
      y: 536,
      width: 280,
      height: 24,
      zIndex: 2,
      text: 'Ricevi questa email perché sei iscritto.',
      color: '#ffffff',
      fontSize: 12,
      textAlign: 'right',
    });

    const project = makeProject([footer, link, note]);
    expect(
      validateOutlookCompatibility(project).some(
        issue => issue.code === VALIDATION_CODES.OVERLAP_NOT_SUPPORTED,
      ),
    ).toBe(false);

    const html = renderHtml([footer, link, note]);
    expect(html.match(/class="lk-overlay"/g) ?? []).toHaveLength(1);
    expect(html).toContain('background-color:#0f172a');
    expect(html).toContain('class="lk-button-table"');
    expect(html).toContain('href="https://example.com/unsubscribe"');
    expect(html).toContain('text-align:right');
    expect(html).toContain('Ricevi questa email perché sei iscritto.');
    const overlayBlock =
      html.match(
        /<table[^>]*class="lk-overlay">[\s\S]*?<\/table><!--<!\[endif\]-->/,
      )?.[0] ?? '';
    expect(overlayBlock).toContain('Ricevi questa email perché sei iscritto.');
    expect(overlayBlock).toContain('Disiscriviti');
    expect(
      validateHtmlString(html).filter(
        issue =>
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('lascia invariata una forma box che non contiene testi', () => {
    const shape = makeElement({
      id: 'empty-box',
      type: 'SHAPE',
      shapeType: 'rect',
      x: 40,
      y: 40,
      width: 200,
      height: 80,
      zIndex: 1,
      text: '',
      fill: '#fce7f3',
      stroke: '#f472b6',
      strokeWidth: 1,
      borderStyle: 'solid',
    });
    const outside = makeElement({
      id: 'far-text',
      x: 40,
      y: 200,
      width: 200,
      height: 30,
      zIndex: 2,
      text: 'Lontano',
    });

    const layout = buildLayoutTree(makeProject([shape, outside]));
    expect(layout.map(node => node.id)).toEqual(['empty-box', 'far-text']);
    expect(layout[0]?.overlay).toBeUndefined();
    const html = renderHtml([shape, outside]);
    expect(html).not.toContain('lk-overlay');
    expect(html).toContain('class="lk-shape-table"');
    expect(html).toContain('Lontano');
  });

  it('non raggruppa una forma a glifo come sfondo', () => {
    const star = makeElement({
      id: 'star',
      type: 'SHAPE',
      shapeType: 'star-5',
      x: 40,
      y: 40,
      width: 120,
      height: 120,
      zIndex: 1,
      text: '',
      fill: '#fde68a',
      stroke: '#f59e0b',
      strokeWidth: 1,
      borderStyle: 'solid',
    });
    const text = makeElement({
      id: 'star-text',
      x: 60,
      y: 80,
      width: 80,
      height: 20,
      zIndex: 2,
      text: 'Sopra',
    });
    const layout = buildLayoutTree(makeProject([star, text]));
    expect(layout).toHaveLength(2);
    expect(layout.some(node => node.overlay)).toBe(false);
    expect(
      validateOutlookCompatibility(makeProject([star, text])).some(
        issue => issue.code === VALIDATION_CODES.OVERLAP_NOT_SUPPORTED,
      ),
    ).toBe(true);
  });
});
