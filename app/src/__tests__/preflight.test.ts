import { describe, expect, it } from 'vitest';
import type { CanvasElement, PageSettings } from '../store/types';
import {
  PREFLIGHT_THRESHOLDS,
  estimateImageBytes,
  evaluateGmailBudget,
  formatByteSize,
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

describe('budget Gmail — soglia 102 KB', () => {
  const budgetBytes = PREFLIGHT_THRESHOLDS.gmailBudgetBytes;

  it('usa una soglia di circa 102 KB', () => {
    expect(budgetBytes).toBe(102 * 1024);
  });

  it('considera l’HTML nel limite a 102 KB e avvisa sopra', () => {
    const atLimit = 'x'.repeat(budgetBytes);
    const overLimit = 'x'.repeat(budgetBytes + 1);
    const atReport = evaluateGmailBudget({ elements: [], html: atLimit });
    expect(atReport.htmlBytes).toBe(budgetBytes);
    expect(atReport.htmlOverBudget).toBe(false);
    expect(atReport.overBudget).toBe(false);
    expect(atReport.suggestions).toEqual([]);
    expect(
      runPreflight({
        elements: [],
        page: makePage(),
        html: atLimit,
      }).some(issue => issue.code === 'GMAIL_HTML_BUDGET'),
    ).toBe(false);

    const overReport = evaluateGmailBudget({ elements: [], html: overLimit });
    expect(overReport.htmlBytes).toBe(budgetBytes + 1);
    expect(overReport.htmlOverBudget).toBe(true);
    expect(overReport.overBudget).toBe(true);
    expect(overReport.suggestions.length).toBeGreaterThan(0);

    const issues = runPreflight({
      elements: [],
      page: makePage(),
      html: overLimit,
    });
    const warning = issues.find(issue => issue.code === 'GMAIL_HTML_BUDGET');
    expect(warning).toMatchObject({
      severity: 'warning',
      elementId: null,
      target: 'page',
    });
    expect(warning?.title).toContain('Gmail');
  });

  it('considera le immagini nel limite a 102 KB e avvisa sopra', () => {
    const image = makeElement({
      id: 'img-budget',
      type: 'IMAGE',
      alt: 'Foto',
      assetId: 'asset-budget',
      src: '',
      imageSrc: null,
    });
    const atReport = evaluateGmailBudget({
      elements: [image],
      assetBytesById: { 'asset-budget': budgetBytes },
    });
    expect(atReport.imageBytes).toBe(budgetBytes);
    expect(atReport.imagesOverBudget).toBe(false);
    expect(atReport.overBudget).toBe(false);

    const overReport = evaluateGmailBudget({
      elements: [image],
      assetBytesById: { 'asset-budget': budgetBytes + 1 },
    });
    expect(overReport.imageBytes).toBe(budgetBytes + 1);
    expect(overReport.imagesOverBudget).toBe(true);
    expect(overReport.overBudget).toBe(true);
    expect(overReport.suggestions.length).toBeGreaterThan(0);

    const issues = runPreflight({
      elements: [image],
      page: makePage(),
      assetBytesById: { 'asset-budget': budgetBytes + 1 },
    });
    const warning = issues.find(issue => issue.code === 'GMAIL_IMAGE_BUDGET');
    expect(warning).toMatchObject({
      severity: 'warning',
      elementId: null,
      target: 'page',
    });
    expect(warning?.title).toContain('Gmail');
  });

  it('somma più immagini e avvisa se il totale supera 102 KB', () => {
    const first = makeElement({
      id: 'img-one',
      type: 'IMAGE',
      alt: 'Foto uno',
      assetId: 'asset-one',
      src: '',
      imageSrc: null,
    });
    const second = makeElement({
      id: 'img-two',
      type: 'IMAGE',
      alt: 'Foto due',
      assetId: 'asset-two',
      src: '',
      imageSrc: null,
    });
    const report = evaluateGmailBudget({
      elements: [first, second],
      assetBytesById: {
        'asset-one': 60 * 1024,
        'asset-two': 60 * 1024,
      },
    });
    expect(report.imageBytes).toBe(120 * 1024);
    expect(report.imagesOverBudget).toBe(true);
  });

  it('non blocca mai l’export con safeOutlook attivo', () => {
    const image = makeElement({
      id: 'img-over-budget',
      type: 'IMAGE',
      alt: 'Foto',
      assetId: 'asset-over',
      src: '',
      imageSrc: null,
    });
    const issues = runPreflight({
      elements: [image],
      page: makePage({ safeOutlook: true }),
      html: 'x'.repeat(budgetBytes + 1),
      assetBytesById: { 'asset-over': budgetBytes + 1 },
    });
    expect(
      issues.filter(
        issue =>
          issue.code === 'GMAIL_HTML_BUDGET' ||
          issue.code === 'GMAIL_IMAGE_BUDGET',
      ),
    ).toHaveLength(2);
    expect(issues.every(issue => issue.severity === 'warning')).toBe(true);
    expect(isPreflightExportBlocked(issues, true)).toBe(false);
    expect(isPreflightExportBlocked(issues, false)).toBe(false);
    expect(hasBlockingPreflightIssues(issues)).toBe(false);
  });

  it('non cambia il blocco degli errori esistenti', () => {
    const image = makeElement({
      id: 'img-no-alt',
      type: 'IMAGE',
      alt: '',
      assetId: 'asset-over',
      src: '',
      imageSrc: null,
    });
    const issues = runPreflight({
      elements: [image],
      page: makePage({ safeOutlook: true }),
      html: 'x'.repeat(budgetBytes + 1),
      assetBytesById: { 'asset-over': budgetBytes + 1 },
    });
    expect(issues.some(issue => issue.code === 'GMAIL_IMAGE_BUDGET')).toBe(
      true,
    );
    expect(isPreflightExportBlocked(issues, true)).toBe(true);
  });

  it('gestisce asset mancanti o pesi non validi senza crash', () => {
    const missing = makeElement({
      id: 'img-missing',
      type: 'IMAGE',
      alt: 'Foto',
      assetId: 'asset-missing',
      src: '',
      imageSrc: null,
    });
    const remote = makeElement({
      id: 'img-remote',
      type: 'IMAGE',
      alt: 'Foto remota',
      src: 'https://cdn.example.com/a.png',
      imageSrc: null,
    });
    const report = evaluateGmailBudget({
      elements: [missing, remote],
      html: '',
      assetBytesById: { 'asset-missing': Number.NaN },
    });
    expect(report.imageBytes).toBe(0);
    expect(report.unmeasuredImageCount).toBe(2);
    expect(report.imagesOverBudget).toBe(false);
    const issues = runPreflight({
      elements: [missing, remote],
      page: makePage(),
      assetBytesById: { 'asset-missing': Number.NaN },
    });
    expect(issues.some(issue => issue.code === 'GMAIL_IMAGE_BUDGET')).toBe(
      false,
    );
  });

  it('formatta le dimensioni in unità leggibili', () => {
    expect(formatByteSize(budgetBytes)).toBe('102 KB');
    expect(formatByteSize(0)).toBe('0 KB');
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

describe('runPreflight — vertical gap warning', () => {
  it('segnala VERTICAL_GAP come warning (non errore) per spazi > soglia', () => {
    const elements = [
      makeElement({ id: 'a', x: 0, y: 0, width: 100, height: 100 }),
      makeElement({ id: 'b', x: 0, y: 200, width: 100, height: 100 }),
    ];
    const issues = runPreflight({ elements, page: makePage() });
    const gapIssue = issues.find(issue => issue.code === 'VERTICAL_GAP');
    expect(gapIssue).toBeDefined();
    expect(gapIssue!.severity).toBe('warning');
    expect(gapIssue!.elementId).toBeNull();
    expect(gapIssue!.target).toBe('page');
    expect(gapIssue!.title).toContain('100 px');
    expect(gapIssue!.title).toContain('Compatta spazi vuoti');
  });

  it('non segnala VERTICAL_GAP quando gli elementi sono affiancati stessa riga', () => {
    const elements = [
      makeElement({ id: 'a', x: 0, y: 0, width: 100, height: 100 }),
      makeElement({ id: 'b', x: 120, y: 0, width: 100, height: 100 }),
      makeElement({ id: 'c', x: 0, y: 130, width: 100, height: 100 }),
    ];
    const issues = runPreflight({ elements, page: makePage() });
    expect(issues.some(issue => issue.code === 'VERTICAL_GAP')).toBe(false);
  });

  it('non segnala VERTICAL_GAP quando il gap è sotto soglia', () => {
    const elements = [
      makeElement({ id: 'a', x: 0, y: 0, width: 100, height: 100 }),
      makeElement({ id: 'b', x: 0, y: 130, width: 100, height: 100 }),
    ];
    const issues = runPreflight({ elements, page: makePage() });
    expect(issues.some(issue => issue.code === 'VERTICAL_GAP')).toBe(false);
  });

  it('VERTICAL_GAP non blocca l export (solo warning)', () => {
    const elements = [
      makeElement({ id: 'a', x: 0, y: 0, width: 100, height: 100 }),
      makeElement({ id: 'b', x: 0, y: 200, width: 100, height: 100 }),
    ];
    const issues = runPreflight({ elements, page: makePage() });
    expect(issues.some(issue => issue.code === 'VERTICAL_GAP')).toBe(true);
    expect(isPreflightExportBlocked(issues, true)).toBe(false);
    expect(hasBlockingPreflightIssues(issues)).toBe(false);
  });
});
