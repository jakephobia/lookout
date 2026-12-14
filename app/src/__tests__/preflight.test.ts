import { describe, expect, it } from 'vitest';
import type { CanvasElement, PageSettings } from '../store/types';
import {
  PREFLIGHT_THRESHOLDS,
  estimateImageBytes,
  getContrastRatio,
  getHtmlByteSize,
  hasBlockingPreflightIssues,
  isPreflightExportBlocked,
  runPreflight,
  type PreflightIssue,
} from '../utils/preflight';

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'el-1',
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

describe('runPreflight — immagini e link', () => {
  it('segnala come errore un’immagine senza descrizione', () => {
    const image = makeElement({
      id: 'img-1',
      type: 'IMAGE',
      alt: '',
      src: 'https://cdn.example.com/a.png',
      imageSrc: null,
    });
    const issues = runPreflight({
      elements: [image],
      page: makePage(),
    });

    const alt = issues.find(issue => issue.code === 'MISSING_ALT');
    expect(alt).toMatchObject({
      severity: 'error',
      elementId: 'img-1',
      target: 'element',
    });
  });

  it('ignora le immagini nascoste', () => {
    const image = makeElement({
      id: 'img-hidden',
      type: 'IMAGE',
      alt: '',
      visible: false,
      src: 'https://cdn.example.com/a.png',
      imageSrc: null,
    });
    expect(runPreflight({ elements: [image], page: makePage() })).toHaveLength(
      0,
    );
  });

  it('segnala link vuoti o "#" e accetta un indirizzo valido', () => {
    const empty = makeElement({
      id: 'btn-empty',
      type: 'BUTTON',
      href: '   ',
      text: 'Acquista',
    });
    const hash = makeElement({
      id: 'btn-hash',
      type: 'BUTTON',
      href: '#',
      text: 'Scopri',
    });
    const valid = makeElement({
      id: 'btn-ok',
      type: 'BUTTON',
      href: 'https://example.com/offerta',
      text: 'Vai',
    });

    const issues = runPreflight({
      elements: [empty, hash, valid],
      page: makePage(),
    });
    const links = issues.filter(issue => issue.code === 'EMPTY_LINK');
    expect(links.map(issue => issue.elementId)).toEqual([
      'btn-empty',
      'btn-hash',
    ]);
    expect(links.every(issue => issue.severity === 'error')).toBe(true);
  });
});

describe('runPreflight — contrasto testo/sfondo', () => {
  it('calcola il rapporto WCAG tra due colori', () => {
    expect(getContrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(getContrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(getContrastRatio('non-un-colore', '#ffffff')).toBeNull();
  });

  it('segnala come avviso un contrasto insufficiente', () => {
    const text = makeElement({
      id: 'text-low',
      color: '#777777',
    });
    const issues = runPreflight({ elements: [text], page: makePage() });
    const contrast = issues.find(issue => issue.code === 'LOW_CONTRAST');
    expect(contrast).toMatchObject({
      severity: 'warning',
      elementId: 'text-low',
      target: 'element',
    });
  });

  it('non segnala un testo con contrasto sufficiente', () => {
    const text = makeElement({ id: 'text-ok', color: '#1e293b' });
    expect(runPreflight({ elements: [text], page: makePage() })).toHaveLength(
      0,
    );
  });

  it('usa lo sfondo del container padre per i testi annidati', () => {
    const container = makeElement({
      id: 'container-dark',
      type: 'CONTAINER',
      fill: '#111111',
    });
    const text = makeElement({
      id: 'child-text',
      parentId: 'container-dark',
      color: '#222222',
    });
    const issues = runPreflight({
      elements: [container, text],
      page: makePage(),
    });
    expect(
      issues.some(
        issue =>
          issue.code === 'LOW_CONTRAST' && issue.elementId === 'child-text',
      ),
    ).toBe(true);
  });

  it('applica la soglia più permissiva ai testi grandi', () => {
    const large = makeElement({
      id: 'text-large',
      color: '#767676',
      fontSize: 24,
    });
    // #767676 su bianco: circa 4.54 → sotto 4.5? No, sopra; usiamo #8a8a8a.
    const lowLarge = { ...large, color: '#8a8a8a' };
    expect(runPreflight({ elements: [large], page: makePage() })).toHaveLength(
      0,
    );
    expect(
      runPreflight({ elements: [lowLarge], page: makePage() }).some(
        issue => issue.code === 'LOW_CONTRAST',
      ),
    ).toBe(false);
    const veryLowLarge = { ...large, color: '#bbbbbb' };
    expect(
      runPreflight({ elements: [veryLowLarge], page: makePage() }).some(
        issue => issue.code === 'LOW_CONTRAST',
      ),
    ).toBe(true);
  });
});

describe('runPreflight — immagini pesanti e dimensione HTML', () => {
  it('stima i byte di una data URI base64', () => {
    expect(estimateImageBytes('data:image/png;base64,AAAA')).toBe(3);
    expect(estimateImageBytes('https://cdn.example.com/a.png')).toBeNull();
  });

  it('segnala come avviso un’immagine oltre la soglia', () => {
    const heavy = makeElement({
      id: 'img-heavy',
      type: 'IMAGE',
      alt: 'Foto',
      assetId: 'asset-heavy',
      src: '',
      imageSrc: null,
    });
    const issues = runPreflight({
      elements: [heavy],
      page: makePage(),
      assetBytesById: {
        'asset-heavy': PREFLIGHT_THRESHOLDS.maxImageBytes + 1,
      },
    });
    const warning = issues.find(issue => issue.code === 'HEAVY_IMAGE');
    expect(warning).toMatchObject({
      severity: 'warning',
      elementId: 'img-heavy',
      target: 'element',
    });
  });

  it('segnala come avviso un HTML oltre la soglia', () => {
    const html = 'x'.repeat(PREFLIGHT_THRESHOLDS.maxHtmlBytes + 1);
    const issues = runPreflight({
      elements: [],
      page: makePage(),
      html,
    });
    const warning = issues.find(issue => issue.code === 'HTML_TOO_LARGE');
    expect(warning).toMatchObject({
      severity: 'warning',
      elementId: null,
      target: 'page',
    });
    expect(getHtmlByteSize(html)).toBe(html.length);
  });
});

describe('isPreflightExportBlocked — condizione di blocco', () => {
  const error: PreflightIssue = {
    id: 'MISSING_ALT:img',
    code: 'MISSING_ALT',
    severity: 'error',
    title: 'Immagine senza descrizione.',
    suggestion: 'Aggiungi una descrizione.',
    elementId: 'img',
    target: 'element',
  };
  const warning: PreflightIssue = {
    ...error,
    id: 'HEAVY_IMAGE:img',
    code: 'HEAVY_IMAGE',
    severity: 'warning',
  };

  it('blocca solo con safeOutlook attivo e almeno un errore', () => {
    expect(isPreflightExportBlocked([error], true)).toBe(true);
    expect(isPreflightExportBlocked([warning, error], true)).toBe(true);
  });

  it('non blocca con safeOutlook spento', () => {
    expect(isPreflightExportBlocked([error], false)).toBe(false);
  });

  it('non blocca con soli avvisi', () => {
    expect(isPreflightExportBlocked([warning], true)).toBe(false);
    expect(isPreflightExportBlocked([], true)).toBe(false);
  });

  it('distingue gli errori bloccanti dagli avvisi', () => {
    expect(hasBlockingPreflightIssues([error])).toBe(true);
    expect(hasBlockingPreflightIssues([warning])).toBe(false);
  });
});
