import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeFontFamily } from '../compiler/cssRules';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import {
  getGlobalStatus,
  validateHtmlString,
  validateOutlookCompatibility,
  VALIDATION_CODES,
} from '../compiler/safeOutlookValidator';
import { applyVmlFallback } from '../compiler/vmlFallback';
import type { CanvasElement, PageSettings } from '../store/types';
import type { Project } from '../storage/types';

const FIXTURE_DIR = join(process.cwd(), 'src', '__tests__', 'fixtures');

const scriptUrl = (payload: string): string => `java${'script:'}${payload}`;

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

function makePage(): PageSettings {
  return {
    width: 800,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
}

function makeProject(elements: CanvasElement[], page: PageSettings): Project {
  return {
    id: 'golden-project',
    name: 'Golden export fixture',
    version: 1,
    data: { elements, page, assets: [], presets: [] },
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
  };
}

/**
 * Fixture legacy/current: stessi contenuti, campi legacy (`text`, `label`,
 * `imageSrc`) vs campi correnti (`content`, `text`, `src`). L'output semantico
 * deve restare identico.
 */
function showcaseElements(useLegacyFields: boolean): CanvasElement[] {
  const text = (value: string): Partial<CanvasElement> => {
    if (useLegacyFields) {
      return { text: value };
    }
    return { text: '', content: value };
  };
  return [
    makeElement({
      id: 'btn-safe',
      type: 'BUTTON',
      x: 20,
      y: 20,
      width: 200,
      height: 40,
      zIndex: 0,
      href: 'https://example.com/offerta',
      ...(useLegacyFields
        ? { label: 'Scopri' }
        : { label: '', text: 'Scopri' }),
    }),
    makeElement({
      id: 'btn-danger',
      type: 'BUTTON',
      x: 260,
      y: 20,
      width: 200,
      height: 40,
      zIndex: 1,
      href: scriptUrl('alert(1)'),
      ...(useLegacyFields
        ? { label: 'Pericoloso' }
        : { label: '', text: 'Pericoloso' }),
    }),
    makeElement({
      id: 'img-https',
      type: 'IMAGE',
      x: 20,
      y: 90,
      width: 120,
      height: 80,
      zIndex: 2,
      alt: 'Promo',
      ...(useLegacyFields
        ? { src: '', imageSrc: 'https://cdn.example.com/promo.png' }
        : { src: 'https://cdn.example.com/promo.png', imageSrc: null }),
    }),
    makeElement({
      id: 'img-data',
      type: 'IMAGE',
      x: 160,
      y: 90,
      width: 120,
      height: 80,
      zIndex: 3,
      alt: 'Data URI',
      ...(useLegacyFields
        ? { src: '', imageSrc: 'data:image/png;base64,iVBORw0KGgo=' }
        : { src: 'data:image/png;base64,iVBORw0KGgo=', imageSrc: null }),
    }),
    makeElement({
      id: 'img-asset',
      type: 'IMAGE',
      x: 300,
      y: 90,
      width: 120,
      height: 80,
      zIndex: 4,
      alt: 'Asset locale',
      src: '',
      imageSrc: null,
      assetId: 'asset-1',
    }),
    makeElement({
      id: 'text-left',
      type: 'TEXT',
      x: 20,
      y: 220,
      width: 200,
      height: 40,
      zIndex: 5,
      ...text('LEFT'),
    }),
    makeElement({
      id: 'text-right',
      type: 'TEXT',
      x: 400,
      y: 220,
      width: 200,
      height: 40,
      zIndex: 6,
      ...text('RIGHT'),
    }),
    makeElement({
      id: 'container-outer',
      type: 'CONTAINER',
      x: 20,
      y: 300,
      width: 600,
      height: 160,
      zIndex: 7,
      fill: '#f1f5f9',
      stroke: '#cbd5e1',
      strokeWidth: 1,
      borderStyle: 'solid',
      cornerRadius: 12,
    }),
    makeElement({
      id: 'container-inner',
      type: 'CONTAINER',
      parentId: 'container-outer',
      x: 40,
      y: 340,
      width: 400,
      height: 80,
      zIndex: 8,
      fill: '#e2e8f0',
      borderStyle: 'none',
      strokeWidth: 0,
      cornerRadius: 10,
    }),
    makeElement({
      id: 'nested-text',
      type: 'TEXT',
      parentId: 'container-inner',
      x: 60,
      y: 370,
      width: 200,
      height: 40,
      zIndex: 9,
      ...text('Nested'),
    }),
  ];
}

function buildShowcaseHtml(useLegacyFields: boolean): string {
  const project = makeProject(showcaseElements(useLegacyFields), makePage());
  const layout = buildLayoutTree(project);
  const emailLayout = buildEmailLayoutTree(layout, project.data.page.width);
  return applyVmlFallback(buildHtml(emailLayout, project.data.page));
}

function normalizeHtml(html: string): string {
  return html
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .join('\n');
}

function expectGolden(actual: string, fixtureName: string): void {
  const fixturePath = join(FIXTURE_DIR, fixtureName);
  if (process.env.UPDATE_GOLDEN === '1') {
    mkdirSync(dirname(fixturePath), { recursive: true });
    writeFileSync(fixturePath, actual, 'utf8');
    return;
  }
  const expected = readFileSync(fixturePath, 'utf8')
    .replace(/\r\n/g, '\n')
    .trimEnd();
  expect(actual).toBe(expected);
}

describe('D4 golden export — fixture legacy/current', () => {
  it('legacy e current producono lo stesso HTML semantico', () => {
    const legacyHtml = normalizeHtml(buildShowcaseHtml(true));
    const currentHtml = normalizeHtml(buildShowcaseHtml(false));

    expect(legacyHtml).toBe(currentHtml);
    expectGolden(legacyHtml, 'export-legacy.html');
    expectGolden(currentHtml, 'export-current.html');
  });

  it('l’HTML golden rispetta i casi richiesti e non contiene asset locali', () => {
    const html = buildShowcaseHtml(false);
    const normalized = normalizeHtml(html);

    // Shell Outlook Desktop: lang, namespace VML/Word e meta dedicati.
    expect(normalized).toMatch(/<html lang="it"/);
    expect(normalized).toContain('xmlns:v="urn:schemas-microsoft-com:vml"');
    expect(normalized).toContain(
      'xmlns:o="urn:schemas-microsoft-com:office:office"',
    );
    expect(normalized).toContain(
      'xmlns:w="urn:schemas-microsoft-com:office:word"',
    );
    expect(normalized).toContain(
      'http-equiv="X-UA-Compatible" content="IE=edge"',
    );
    expect(normalized).toContain('name="color-scheme" content="light only"');
    expect(normalized).toContain(
      'name="supported-color-schemes" content="light only"',
    );
    expect(normalized).toContain(':root { color-scheme: only light; }');
    // OfficeDocumentSettings a 96 DPI: solo nel conditional MSO.
    expect(normalized).toContain('<o:OfficeDocumentSettings>');
    expect(normalized).toContain('<o:AllowPNG/>');
    expect(normalized).toContain('<o:PixelsPerInch>96</o:PixelsPerInch>');
    expect(normalized).not.toMatch(/prefers-color-scheme\s*:\s*dark/i);
    expect(normalized).toContain('-webkit-text-size-adjust:100%');

    // Link https conservato, href pericoloso sanificato.
    expect(normalized).toContain('href="https://example.com/offerta"');
    expect(normalized).toContain('href="#"');
    expect(normalized).not.toMatch(/javascript:/i);

    // Immagine https esportata con attributi numerici richiesti da Outlook;
    // data URI e asset locale omessi.
    expect(normalized).toContain('src="https://cdn.example.com/promo.png"');
    expect(normalized).toContain('width="120" height="80" border="0"');
    expect(normalized).not.toContain('data:image/png;base64,iVBOR');
    expect(normalized).not.toContain('asset-1');
    expect(normalized).not.toMatch(/blob:|asset:/i);
    expect(normalized.match(/<img\b/g) ?? []).toHaveLength(1);
    expect(normalized).toContain('font-family:Arial, Helvetica, sans-serif');
    expect(normalized).toContain('mso-line-height-rule:exactly');

    // Nessun display sugli elementi tabellari (rompe il layout Word).
    for (const tag of normalized.match(/<table\b[^>]*>/g) ?? []) {
      expect(tag).not.toMatch(/display\s*:/i);
    }
    for (const tag of normalized.match(/<td\b[^>]*>/g) ?? []) {
      expect(tag).not.toMatch(/display\s*:/i);
    }

    // Chunk 3: classi stabili e media query mobile dentro il conditional
    // non-MSO (Outlook Desktop non le vede).
    expect(normalized).toContain('class="lk-container"');
    expect(normalized).toContain('class="lk-row"');
    expect(normalized).toContain('class="lk-cell"');
    expect(normalized).toContain('class="lk-img"');
    expect(normalized).toContain('@media only screen and (max-width: 620px)');
    expect(normalized).toContain('.lk-container { width: 100% !important; }');

    // Celle affiancate, VML, nesting e page 800.
    expect(normalized).toContain('LEFT');
    expect(normalized).toContain('RIGHT');
    expect(normalized).toContain('v:roundrect');
    expect(normalized).toContain('Nested');
    expect(normalized).toContain('width="800"');

    // Bottoni bulletproof: VML con href/anchorlock + fallback HTML.
    expect(normalized.match(/<w:anchorlock\/>/g) ?? []).toHaveLength(2);
    expect(normalized.match(/<v:roundrect[^>]*href="/g) ?? []).toHaveLength(2);
    expect(normalized).toContain('display:inline-block');
    // Nessun VML con dimensioni percentuali (inaffidabili in Word).
    for (const tag of normalized.match(/<v:(?:roundrect|rect)\b[^>]*>/g) ??
      []) {
      expect(tag).not.toMatch(/(?:width|height)\s*:\s*100%/i);
    }

    // Il post-build validator non trova violazioni tag/attributi/URL.
    const htmlErrors = validateHtmlString(html).filter(
      issue =>
        issue.code === VALIDATION_CODES.URL_NOT_ALLOWED ||
        issue.code === 'TAG_NOT_ALLOWED' ||
        issue.code === 'ATTRIBUTE_NOT_ALLOWED',
    );
    expect(htmlErrors).toHaveLength(0);
  });

  it('i pulsanti golden usano td annidate con box e anchor solo testo', () => {
    const normalized = normalizeHtml(buildShowcaseHtml(false));
    expect(normalized.match(/class="lk-button-table"/g) ?? []).toHaveLength(2);
    expect(normalized).toContain(
      'width="200" height="40" align="center" valign="middle"',
    );
    expect(normalized).toContain(
      'style="width:200px;height:40px;background-color:#ffffff;border-radius:0px;box-sizing:border-box;text-align:center;vertical-align:middle"',
    );
    expect(normalized).toContain(
      '<a href="https://example.com/offerta" style="display:inline-block;text-decoration:none;color:#1e293b;',
    );
    expect(normalized).not.toContain('background-color:#ffffff;color:#1e293b');
  });

  it('avvolge OfficeDocumentSettings in <xml> solo dentro il conditional MSO', () => {
    const normalized = normalizeHtml(buildShowcaseHtml(false));
    const msoBlock =
      normalized.match(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/)?.[0] ?? '';

    expect(msoBlock).toMatch(
      /<xml>\s*<o:OfficeDocumentSettings>[\s\S]*?<o:AllowPNG\/>[\s\S]*?<o:PixelsPerInch>96<\/o:PixelsPerInch>[\s\S]*?<\/o:OfficeDocumentSettings>\s*<\/xml>/,
    );
    expect(normalized.match(/<xml>/g) ?? []).toHaveLength(1);
    expect(normalized.match(/<\/xml>/g) ?? []).toHaveLength(1);
    expect(
      normalized.replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, ''),
    ).not.toMatch(/<\/?xml\b/i);
  });

  it('il report distingue href pericoloso, data URI e asset locale', () => {
    const project = makeProject(showcaseElements(false), makePage());
    const issues = validateOutlookCompatibility(project);
    const codes = issues.map(issue => issue.code);

    expect(codes).toContain(VALIDATION_CODES.URL_NOT_ALLOWED);
    expect(codes).toContain(VALIDATION_CODES.DATA_URI_IMAGE_NOT_EXPORTABLE);
    expect(codes).toContain(VALIDATION_CODES.ASSET_URL_NOT_RESOLVABLE);
    expect(getGlobalStatus(issues)).toBe('UNSAFE');
  });
});

describe('W16 — font fallback D14', () => {
  it('aggiunge stack safe per Helvetica, Courier New e Segoe UI', () => {
    expect(normalizeFontFamily('Helvetica')).toBe(
      'Helvetica, Arial, sans-serif',
    );
    expect(normalizeFontFamily('Courier New')).toBe(
      "'Courier New', Courier, monospace",
    );
    expect(normalizeFontFamily('Segoe UI')).toBe(
      "'Segoe UI', Tahoma, sans-serif",
    );
  });

  it('accetta il nome quotato e lascia invariati font fuori whitelist o stack espliciti', () => {
    expect(normalizeFontFamily("'Segoe UI'")).toBe(
      "'Segoe UI', Tahoma, sans-serif",
    );
    expect(normalizeFontFamily('Comic Sans MS')).toBe('Comic Sans MS');
    expect(normalizeFontFamily('Arial, sans-serif')).toBe('Arial, sans-serif');
  });
});
