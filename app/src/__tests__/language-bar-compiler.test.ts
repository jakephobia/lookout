import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { applyVmlFallback } from '../compiler/vmlFallback';
import {
  validateHtmlString,
  validateOutlookCompatibility,
  VALIDATION_CODES,
} from '../compiler/safeOutlookValidator';
import { buildRoundedBackgrounds } from '../utils/roundedBackground';
import { buildExportPack } from '../utils/exportPack';
import type {
  CanvasElement,
  LanguageBarConfig,
  PageSettings,
} from '../store/types';
import type { Project } from '../storage/types';

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: true,
};

const DEFAULT_LANGUAGE_BAR: LanguageBarConfig = {
  style: 'flags-pipes',
  languages: ['it', 'en', 'zh'],
  activeLanguage: 'it',
  showFlags: true,
  labelMode: 'short',
  activeColor: '#2563eb',
  activeTextColor: '#ffffff',
};

function makeLanguageBarElement(
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return {
    id: 'lang-bar-1',
    type: 'SHAPE',
    shapeType: 'language-bar',
    x: 20,
    y: 20,
    width: 300,
    height: 40,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: '',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    fill: 'transparent',
    strokeWidth: 0,
    borderStyle: 'none',
    color: '#0f172a',
    fontFamily: 'Arial',
    fontSize: 15,
    fontWeight: 'bold',
    languageBar: { ...DEFAULT_LANGUAGE_BAR },
    ...overrides,
  };
}

function makeProject(elements: CanvasElement[]): Project {
  return {
    id: 'project-1',
    name: 'Test',
    version: 1,
    data: { elements, page: PAGE, assets: [], presets: [] },
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
  };
}

function renderLanguageBarProject(elements: CanvasElement[]): string {
  const project = makeProject(elements);
  const layout = buildLayoutTree(project);
  const emailLayout = buildEmailLayoutTree(layout, project.data.page.width);
  return applyVmlFallback(buildHtml(emailLayout, project.data.page));
}

/* ------------------------------------------------------------------ */
/* Mock canvas                                                        */
/* ------------------------------------------------------------------ */

function installCanvasMock(dataUri = 'data:image/png;base64,stubtab'): void {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 0,
        font: '',
        textAlign: '',
        textBaseline: '',
        scale: () => 0,
        beginPath: () => 0,
        moveTo: () => 0,
        lineTo: () => 0,
        quadraticCurveTo: () => 0,
        closePath: () => 0,
        fill: () => 0,
        stroke: () => 0,
        setLineDash: () => 0,
        save: () => 0,
        restore: () => 0,
        clip: () => 0,
        clearRect: () => 0,
        rect: () => 0,
        fillRect: () => 0,
        fillText: () => 0,
        measureText: (text: string) => ({ width: text.length * 8 }),
      }) as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
    () => dataUri,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

/* ------------------------------------------------------------------ */
/* Layout tree                                                        */
/* ------------------------------------------------------------------ */

describe('language bar — layout tree', () => {
  it('propaga languageBar nello LayoutNode per shapeType language-bar', () => {
    const element = makeLanguageBarElement();
    const project = makeProject([element]);
    const layout = buildLayoutTree(project);

    expect(layout).toHaveLength(1);
    expect(layout[0]!.languageBar).toEqual(element.languageBar);
    expect(layout[0]!.shapeType).toBe('language-bar');
    expect(layout[0]!.type).toBe('SHAPE');
  });

  it('esclude language-bar dai PNG di sfondo (nessun box composito)', () => {
    installCanvasMock();
    const element = makeLanguageBarElement();
    const project = makeProject([element]);
    const backgrounds = buildRoundedBackgrounds(project.data.elements);

    expect(backgrounds[element.id]).toBeUndefined();
  });
});

/* ------------------------------------------------------------------ */
/* HTML export — canvas disponibile (tab PNG)                         */
/* ------------------------------------------------------------------ */

describe('language bar — HTML export (canvas/tab immagini)', () => {
  it("genera un link e un'immagine tab per ogni lingua visibile", () => {
    installCanvasMock();
    const html = renderLanguageBarProject([makeLanguageBarElement()]);

    expect(html).toContain('href="#lang-it"');
    expect(html).toContain('href="#lang-en"');
    expect(html).toContain('href="#lang-zh"');
    expect(html).toContain('class="lk-lang-tab-img"');
    expect(html).toContain('src="data:image/png;base64,stubtab"');
    expect(html.match(/<a href="#lang-/g)).toHaveLength(3);
    expect(html.match(/class="lk-lang-tab-img"/g)).toHaveLength(3);
  });

  it('non genera link per lingue rimosse dalla config', () => {
    installCanvasMock();
    const html = renderLanguageBarProject([
      makeLanguageBarElement({
        languageBar: { ...DEFAULT_LANGUAGE_BAR, languages: ['it', 'zh'] },
      }),
    ]);

    expect(html).toContain('href="#lang-it"');
    expect(html).toContain('href="#lang-zh"');
    expect(html).not.toContain('href="#lang-en"');
    expect(html.match(/<a href="#lang-/g)).toHaveLength(2);
  });

  it('5 stili producono markup e immagini tab coerenti', () => {
    installCanvasMock();
    const styles = [
      'flags-pipes',
      'pills',
      'underline',
      'dark',
      'soft-buttons',
    ] as const;

    for (const style of styles) {
      const html = renderLanguageBarProject([
        makeLanguageBarElement({
          languageBar: { ...DEFAULT_LANGUAGE_BAR, style },
        }),
      ]);
      expect(html, `stile ${style}`).toContain('href="#lang-it"');
      expect(html, `stile ${style}`).toContain('class="lk-lang-tab-img"');
      expect(html, `stile ${style}`).toContain('src="data:image/png;base64,');
    }
  });

  it('emette separatori | per lo stile flags-pipes', () => {
    installCanvasMock();
    const html = renderLanguageBarProject([makeLanguageBarElement()]);

    expect(html).toContain('|');
    // Celle separatore presenti tra i tab
    expect(/<td width="2"[^>]*>\|<\/td>/.test(html)).toBe(true);
  });

  it('non emette VML, SVG, flex né grid', () => {
    installCanvasMock();
    const html = renderLanguageBarProject([makeLanguageBarElement()]);

    expect(html).not.toContain('<v:');
    expect(html).not.toContain('<svg');
    expect(html).not.toMatch(/display:\s*(flex|grid)/);
  });
});

/* ------------------------------------------------------------------ */
/* HTML export — senza canvas (fallback testo + bandierina)           */
/* ------------------------------------------------------------------ */

describe('language bar — HTML export (fallback senza canvas)', () => {
  it('genera link #lang-* con bandierina e testo, senza crash', () => {
    // jsdom senza mock canvas: getContext('2d') è null → fallback
    const html = renderLanguageBarProject([makeLanguageBarElement()]);

    expect(html).toContain('href="#lang-it"');
    expect(html).toContain('href="#lang-en"');
    expect(html).toContain('href="#lang-zh"');
    // Bandierine statiche + dimensioni attributo
    expect(html).toContain('data:image/png;base64,');
    expect(html).toContain('width="18" height="12"');
    // Etichette short mode
    expect(html).toContain('IT');
    expect(html).toContain('EN');
    expect(html).toContain('CN');
    // Nessuna immagine tab canvas
    expect(html).not.toContain('class="lk-lang-tab-img"');
    // Nessun VML/SVG/flex/grid
    expect(html).not.toContain('<v:');
    expect(html).not.toContain('<svg');
    expect(html).not.toMatch(/display:\s*(flex|grid)/);
  });

  it('filtra le lingue non selezionate', () => {
    const html = renderLanguageBarProject([
      makeLanguageBarElement({
        languageBar: { ...DEFAULT_LANGUAGE_BAR, languages: ['it'] },
      }),
    ]);

    expect(html).toContain('href="#lang-it"');
    expect(html).not.toContain('href="#lang-en"');
    expect(html).not.toContain('href="#lang-zh"');
    expect(html.match(/<a href="#lang-/g)).toHaveLength(1);
  });

  it('escaping corretto e alt brevi', () => {
    const html = renderLanguageBarProject([makeLanguageBarElement()]);
    // L'alt delle immagini tab non è usato nel fallback, ma i label sono escapati.
    // Verifica assenza di marcatori non sicuri.
    expect(html).not.toMatch(/javascript:|<script/i);
    // Ogni ancora ha un href interno valido
    const hrefs = html.match(/href="(#lang-[a-z]+)"/g) ?? [];
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) {
      expect(href).toMatch(/^href="#lang-(it|en|zh|fr|de|es)"$/);
    }
  });
});

/* ------------------------------------------------------------------ */
/* Normalizzazione config                                             */
/* ------------------------------------------------------------------ */

describe('language bar — normalizzazione config', () => {
  it('lingue vuote fanno fallback a it', () => {
    const html = renderLanguageBarProject([
      makeLanguageBarElement({
        languageBar: { ...DEFAULT_LANGUAGE_BAR, languages: [] },
      }),
    ]);

    expect(html).toContain('href="#lang-it"');
    expect(html).not.toContain('href="#lang-en"');
    expect(html.match(/<a href="#lang-/g)).toHaveLength(1);
  });

  it('activeLanguage non visibile cade sulla prima visibile', () => {
    const html = renderLanguageBarProject([
      makeLanguageBarElement({
        languageBar: {
          ...DEFAULT_LANGUAGE_BAR,
          languages: ['en', 'zh'],
          activeLanguage: 'it',
        },
      }),
    ]);

    expect(html).toContain('href="#lang-en"');
    expect(html).not.toContain('href="#lang-it"');
  });
});

/* ------------------------------------------------------------------ */
/* Validazione Outlook-safe                                           */
/* ------------------------------------------------------------------ */

describe('language bar — validazione', () => {
  it('non produce errori di validazione sugli href #lang-*', () => {
    const html = renderLanguageBarProject([makeLanguageBarElement()]);
    const issues = validateHtmlString(html);

    expect(issues.some(i => i.code === VALIDATION_CODES.URL_NOT_ALLOWED)).toBe(
      false,
    );
    expect(
      issues.some(i => i.code === VALIDATION_CODES.ATTRIBUTE_NOT_ALLOWED),
    ).toBe(false);
    expect(issues.some(i => i.code === VALIDATION_CODES.TAG_NOT_ALLOWED)).toBe(
      false,
    );
  });

  it('bgcolor della tabella barra lingua è whitelisted', () => {
    installCanvasMock();
    const html = renderLanguageBarProject([
      makeLanguageBarElement({ fill: '#2563eb' }),
    ]);
    expect(html).toContain('bgcolor="#2563eb"');
    const issues = validateHtmlString(html);
    expect(
      issues.some(i => i.code === VALIDATION_CODES.ATTRIBUTE_NOT_ALLOWED),
    ).toBe(false);
    expect(issues.some(i => i.code === VALIDATION_CODES.TAG_NOT_ALLOWED)).toBe(
      false,
    );
  });

  it('border-radius della barra lingua produce warning non bloccante', () => {
    const element = makeLanguageBarElement({ cornerRadius: 8 });
    const issues = validateOutlookCompatibility(makeProject([element]));
    const warning = issues.find(
      i =>
        i.elementId === element.id &&
        i.code === VALIDATION_CODES.BORDER_RADIUS_NOT_SUPPORTED,
    );
    expect(warning).toBeDefined();
    expect(warning!.type).toBe('WARNING');
    expect(
      issues.some(i => i.elementId === element.id && i.type === 'ERROR'),
    ).toBe(false);
  });

  it('validateOutlookCompatibility non segnala URL_NOT_ALLOWED per la barra', () => {
    const element = makeLanguageBarElement();
    const project = makeProject([element]);
    const issues = validateOutlookCompatibility(project);

    expect(
      issues.some(
        i =>
          i.code === VALIDATION_CODES.URL_NOT_ALLOWED &&
          i.elementId === element.id,
      ),
    ).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
/* Export pack / EML                                                  */
/* ------------------------------------------------------------------ */

describe('language bar — export pack (EML con CID)', () => {
  it("l'EML contiene parti immagine CID e link #lang-*", () => {
    installCanvasMock();
    const element = makeLanguageBarElement();
    const pack = buildExportPack({ elements: [element], page: PAGE });

    // L'HTML del pacchetto (non base64) contiene i link interni e le tab immagini
    expect(pack.html).toContain('#lang-it');
    expect(pack.html).toContain('#lang-en');
    expect(pack.html).toContain('#lang-zh');
    expect(pack.html).toContain('class="lk-lang-tab-img"');
    // Il .eml è multipart/related: le immagini sono parti con Content-ID
    expect(pack.eml).toContain('Content-ID:');
    expect(pack.eml).toContain('multipart/related');
    expect(pack.attachedImageCount).toBeGreaterThan(0);
  });
});
