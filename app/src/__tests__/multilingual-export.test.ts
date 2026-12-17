/* LOOKOUT — Test: export multilingua (Idea 1).
 *
 * Copre: combinazione pagine visibili in un unico HTML con ancore lang-*,
 * niente html/body duplicati, pagine mancanti/vuote senza crash, EML
 * multipart/related con CID per immagini tab/box/CTA e link interni.
 */

import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExportPanel } from '../components/ExportPanel';
import { ProjectRepository } from '../storage/projectRepository';
import { useProjectStore } from '../store/useProjectStore';
import type {
  CanvasElement,
  LanguageBarConfig,
  PageSettings,
} from '../store/types';
import {
  compileMultilingualExport,
  mergeCompiledLanguageHtml,
  type LanguagePageEntry,
} from '../utils/multilingualExport';
import {
  EXPORT_PACK_EML_FILENAME,
  EXPORT_PACK_HTML_FILENAME,
  EXPORT_PACK_README_FILENAME,
  buildExportPack,
  type ExportPack,
  type ExportPackFileKind,
} from '../utils/exportPack';

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: true,
};

const GENERATED_AT = '2026-12-17T10:00:00.000Z';

const BAR_CONFIG: LanguageBarConfig = {
  style: 'flags-pipes',
  languages: ['it', 'en', 'zh'],
  activeLanguage: 'it',
  showFlags: true,
  labelMode: 'short',
  activeColor: '#2563eb',
  activeTextColor: '#ffffff',
};

function makeElement(
  id: string,
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return {
    id,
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

function makeLanguageBar(
  id = 'lang-bar-1',
  config: Partial<LanguageBarConfig> = {},
): CanvasElement {
  return makeElement(id, {
    type: 'SHAPE',
    shapeType: 'language-bar',
    width: 300,
    height: 40,
    text: '',
    label: '',
    fill: 'transparent',
    languageBar: { ...BAR_CONFIG, ...config },
  });
}

function makeBox(id: string, text: string): CanvasElement {
  return makeElement(id, {
    type: 'SHAPE',
    shapeType: 'rect',
    x: 20,
    y: 80,
    width: 240,
    height: 90,
    fill: '#e2e8f0',
    stroke: '#94a3b8',
    strokeWidth: 1,
    borderStyle: 'solid',
    cornerRadius: 12,
    text,
    label: text,
  });
}

function makeCta(
  id: string,
  text: string,
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return makeElement(id, {
    type: 'BUTTON',
    x: 20,
    y: 190,
    width: 180,
    height: 48,
    fill: '#2563eb',
    stroke: '#1d4ed8',
    strokeWidth: 1,
    borderStyle: 'solid',
    cornerRadius: 24,
    text,
    label: text,
    color: '#ffffff',
    href: 'https://example.com',
    ...overrides,
  });
}

function makeAssetImage(id: string, assetId: string): CanvasElement {
  return makeElement(id, {
    type: 'IMAGE',
    x: 20,
    y: 300,
    width: 120,
    height: 80,
    text: '',
    label: 'Logo',
    alt: 'Logo aziendale',
    src: `blob:http://localhost/${assetId}`,
    imageSrc: `blob:http://localhost/${assetId}`,
    assetId,
  });
}

interface MockCanvasContext {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  scale: () => number;
  beginPath: () => number;
  moveTo: () => number;
  lineTo: () => number;
  quadraticCurveTo: () => number;
  closePath: () => number;
  fill: () => number;
  stroke: () => number;
  setLineDash: () => number;
  save: () => number;
  restore: () => number;
  clip: () => number;
  clearRect: () => number;
  rect: () => number;
  fillRect: () => number;
  fillText: () => number;
  measureText: (text: string) => { width: number };
}

function installCanvasMock(): void {
  let counter = 0;
  const context: MockCanvasContext = {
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
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => context as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => {
    counter += 1;
    return `data:image/png;base64,${Buffer.from(`img-${counter}`).toString(
      'base64',
    )}`;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

function splitEml(eml: string): { headers: string[]; body: string } {
  const separator = '\r\n\r\n';
  const separatorIndex = eml.indexOf(separator);
  expect(separatorIndex).toBeGreaterThan(-1);
  return {
    headers: eml.slice(0, separatorIndex).split('\r\n'),
    body: eml.slice(separatorIndex + separator.length),
  };
}

interface ParsedEmlPart {
  headers: string[];
  body: string;
}

function parseMultipartEml(eml: string): {
  headers: string[];
  parts: ParsedEmlPart[];
} {
  const { headers, body } = splitEml(eml);
  const contentType = headers.find(header =>
    header.startsWith('Content-Type: multipart/related'),
  );
  expect(contentType).toBeDefined();
  const boundary = /boundary="([^"]+)"/.exec(contentType ?? '')?.[1] ?? '';
  expect(boundary.length).toBeGreaterThan(0);
  expect(eml).toContain(`--${boundary}--`);
  const segments = body.split(`--${boundary}`);
  const parts = segments.slice(1, -1).map(segment => {
    const content = segment.startsWith('\r\n') ? segment.slice(2) : segment;
    const separatorIndex = content.indexOf('\r\n\r\n');
    expect(separatorIndex).toBeGreaterThan(-1);
    return {
      headers: content.slice(0, separatorIndex).split('\r\n'),
      body: content.slice(separatorIndex + 4).replace(/\r\n$/, ''),
    };
  });
  return { headers, parts };
}

function decodePartBody(part: ParsedEmlPart): string {
  return Buffer.from(part.body.split('\r\n').join(''), 'base64').toString(
    'utf8',
  );
}

function getPackFile(pack: ExportPack, kind: ExportPackFileKind) {
  const file = pack.files.find(entry => entry.kind === kind);
  if (!file) {
    throw new Error(`File pacchetto mancante: ${kind}`);
  }
  return file;
}

/* ------------------------------------------------------------------ */
/* compileMultilingualExport                                          */
/* ------------------------------------------------------------------ */

describe('mergeCompiledLanguageHtml — merge HTML robusto', () => {
  it('preserva testa/meta e body con attributi (maiuscole, > tra apici) senza perdere contenuto', () => {
    const merged = mergeCompiledLanguageHtml([
      {
        language: 'it',
        html:
          '<!DOCTYPE HTML><html lang="it"><head><meta charset="utf-8"><title>IT</title></head>' +
          '<BODY class="mail" data-x="1>0" bgcolor="#ffffff"><p>Italia</p></BODY></html>',
      },
      {
        language: 'en',
        html:
          '<!DOCTYPE html><html><head><title>EN</title></head>' +
          '<body style="margin:0"><p>English</p></body></html>',
      },
    ]);

    expect(merged.warnings).toEqual([]);
    expect(merged.includedLanguages).toEqual(['it', 'en']);
    expect(merged.html).toContain('<!DOCTYPE HTML>');
    expect(merged.html).toContain('<meta charset="utf-8">');
    expect(merged.html).toContain('<title>IT</title>');
    expect(merged.html).toContain(
      '<BODY class="mail" data-x="1>0" bgcolor="#ffffff">',
    );
    expect(merged.html.match(/<body\b/gi)).toHaveLength(1);
    expect(merged.html.match(/<\/body>/gi)).toHaveLength(1);
    expect(merged.html).toContain('Italia');
    expect(merged.html).toContain('English');
    expect(merged.html).toContain('<a name="lang-it" id="lang-it"');
    expect(merged.html).toContain('<a name="lang-en" id="lang-en"');
  });

  it('pagina senza body valido produce warning e non perde le altre sezioni', () => {
    const merged = mergeCompiledLanguageHtml([
      {
        language: 'it',
        html: '<html><head><title>Rotta</title></head><div>Contenuto perso</div></html>',
      },
      {
        language: 'en',
        html: '<html><head><title>OK</title></head><body><p>Valid</p></body></html>',
      },
    ]);

    expect(merged.includedLanguages).toEqual(['en']);
    expect(merged.html).toContain('Valid');
    expect(merged.html).not.toContain('Contenuto perso');
    expect(merged.warnings).toContain(
      'Lingua it: HTML compilato senza <body> valido, la sezione non è inclusa nell’export.',
    );
    expect(merged.html.match(/<body\b/gi)).toHaveLength(1);
  });

  it('senza alcuna pagina con body valido restituisce html vuoto e warning', () => {
    const merged = mergeCompiledLanguageHtml([
      { language: 'it', html: '<html><head></head></html>' },
    ]);
    expect(merged.html).toBe('');
    expect(merged.includedLanguages).toEqual([]);
    expect(merged.warnings).toHaveLength(1);
  });
});

describe('compileMultilingualExport', () => {
  it('combina le pagine in ordine con ancore lang-* non vuote e un solo html/body', () => {
    const result = compileMultilingualExport([
      {
        language: 'it',
        elements: [makeElement('it-text', { text: 'Buongiorno Italia' })],
        page: PAGE,
      },
      {
        language: 'zh',
        elements: [makeElement('zh-text', { text: 'Ciao Cina' })],
        page: PAGE,
      },
    ]);

    expect(result.pages).toHaveLength(2);
    expect(result.html.match(/<html\b/gi)).toHaveLength(1);
    expect(result.html.match(/<\/html>/gi)).toHaveLength(1);
    expect(result.html.match(/<body\b/gi)).toHaveLength(1);
    expect(result.html.match(/<\/body>/gi)).toHaveLength(1);

    const itAnchor = result.html.indexOf('<a name="lang-it" id="lang-it"');
    const zhAnchor = result.html.indexOf('<a name="lang-zh" id="lang-zh"');
    expect(itAnchor).toBeGreaterThan(-1);
    expect(zhAnchor).toBeGreaterThan(itAnchor);
    expect(result.html.indexOf('Buongiorno Italia')).toBeGreaterThan(itAnchor);
    expect(result.html.indexOf('Ciao Cina')).toBeGreaterThan(zhAnchor);
    expect(result.html).not.toContain('name=""');
    expect(result.html).not.toContain('id=""');
  });

  it('pagine mancanti o senza HTML non fanno crashare e usano la prima pagina valida per la testa', () => {
    const emptyResult = compileMultilingualExport([]);
    expect(emptyResult.html).toBe('');
    expect(emptyResult.pages).toEqual([]);

    const cyclic: CanvasElement[] = [
      makeElement('c1', { type: 'CONTAINER', parentId: 'c2' }),
      makeElement('c2', { type: 'CONTAINER', parentId: 'c1' }),
    ];
    const pages: LanguagePageEntry[] = [
      { language: 'it', elements: cyclic, page: PAGE },
      {
        language: 'en',
        elements: [makeElement('en-text', { text: 'Valid English' })],
        page: PAGE,
      },
    ];
    const result = compileMultilingualExport(pages);
    expect(result.html).toContain('<!DOCTYPE html>');
    expect(result.html).toContain('<a name="lang-en" id="lang-en"');
    expect(result.html).not.toContain('name="lang-it"');
    expect(result.html).toContain('Valid English');
    expect(result.html.match(/<html\b/gi)).toHaveLength(1);
    expect(result.warnings.some(w => w.includes('it'))).toBe(true);
    expect(result.partial).toBe(true);
    expect(result.includedLanguages).toEqual(['en']);
  });

  it('incorpora le immagini assetId e i box PNG in tutte le pagine', () => {
    installCanvasMock();
    const assetPng = 'data:image/png;base64,iVBORw0KGgo=';
    const result = compileMultilingualExport(
      [
        {
          language: 'it',
          elements: [
            makeLanguageBar('bar-it', { languages: ['it', 'zh'] }),
            makeAssetImage('img-it', 'asset-logo'),
            makeBox('box-it', 'Box Italia'),
            makeElement('txt-it', { text: 'Buongiorno', y: 420 }),
          ],
          page: PAGE,
        },
        {
          language: 'zh',
          elements: [
            makeLanguageBar('bar-zh', {
              languages: ['it', 'zh'],
              activeLanguage: 'zh',
            }),
            makeAssetImage('img-zh', 'asset-logo'),
            makeBox('box-zh', 'Box Cina'),
            makeElement('txt-zh', { text: 'Ciao', y: 420 }),
          ],
          page: PAGE,
        },
      ],
      { images: { 'asset-logo': assetPng } },
    );

    expect(result.partial).toBe(false);
    expect(result.includedLanguages).toEqual(['it', 'zh']);
    expect(result.html).toContain(`src="${assetPng}"`);
    expect(result.html).toContain('data:image/png;base64,');
    expect(result.html).not.toContain('blob:');
    expect(result.html).not.toContain('lookout-pack-embed-');

    const pack = buildExportPack({
      elements: [],
      page: PAGE,
      html: result.html,
      warnings: result.warnings,
      generatedAt: GENERATED_AT,
    });
    expect(pack.attachedImageCount).toBeGreaterThanOrEqual(3);
    const parsed = parseMultipartEml(pack.eml);
    const decodedHtml = decodePartBody(parsed.parts[0]!);
    expect(decodedHtml).not.toContain('data:image');
    expect(decodedHtml).not.toContain('blob:');
    expect(decodedHtml).toContain('cid:');
  });

  it('allinea barre con config diverse alle sezioni compilate senza link o ancore orfani', () => {
    const result = compileMultilingualExport([
      {
        language: 'it',
        elements: [
          makeLanguageBar('bar-it', {
            languages: ['it', 'zh'],
            activeLanguage: 'it',
          }),
          makeElement('it-text', { text: 'Italia' }),
        ],
        page: PAGE,
      },
      {
        language: 'zh',
        elements: [
          makeLanguageBar('bar-zh', {
            languages: ['zh'],
            activeLanguage: 'zh',
          }),
          makeElement('zh-text', { text: 'Cina' }),
        ],
        page: PAGE,
      },
    ]);

    const hrefTargets = new Set(
      (result.html.match(/href="#lang-[a-z]+"/g) ?? []).map(href =>
        href.slice('href="#'.length, -1),
      ),
    );
    const anchors = new Set(
      (result.html.match(/name="lang-[a-z]+"/g) ?? []).map(anchor =>
        anchor.slice('name="'.length, -1),
      ),
    );
    expect(anchors).toEqual(new Set(['lang-it', 'lang-zh']));
    expect(hrefTargets).toEqual(anchors);
    expect(result.html.match(/href="#lang-it"/g)?.length).toBe(2);
    expect(result.html.match(/href="#lang-zh"/g)?.length).toBe(2);
  });

  it('genera warning espliciti e partial per lingue mancanti o vuote', () => {
    const result = compileMultilingualExport(
      [
        {
          language: 'it',
          elements: [makeElement('it-text', { text: 'Italia' })],
          page: PAGE,
        },
        {
          language: 'en',
          elements: [],
          page: PAGE,
        },
      ],
      { missingLanguages: ['zh'] },
    );

    expect(result.partial).toBe(true);
    expect(result.includedLanguages).toEqual(['it']);
    expect(result.warnings).toContain(
      'Lingua zh: pagina mancante, la sezione non è inclusa nell’export.',
    );
    expect(result.warnings).toContain(
      'Lingua en: pagina vuota, la sezione non è inclusa nell’export.',
    );
    expect(result.html).not.toContain('name="lang-zh"');
    expect(result.html).not.toContain('name="lang-en"');
  });
});

/* ------------------------------------------------------------------ */
/* buildExportPack + EML                                              */
/* ------------------------------------------------------------------ */

describe('export multilingua + buildExportPack', () => {
  it('EML multipart/related con CID per tutte le immagini tab/box/CTA e link interni #lang-*', () => {
    installCanvasMock();
    const itElements = [
      makeLanguageBar('bar-it', { activeLanguage: 'it' }),
      makeBox('box-it', 'Box Italia'),
      makeCta('cta-it', 'Vai'),
      makeElement('txt-it', { text: 'Buongiorno Italia', y: 260 }),
    ];
    const zhElements = [
      makeLanguageBar('bar-zh', { activeLanguage: 'zh' }),
      makeBox('box-zh', 'Box Cina'),
      makeCta('cta-zh', 'Vai ZH'),
      makeElement('txt-zh', { text: 'Ciao Cina', y: 260 }),
    ];
    const combined = compileMultilingualExport([
      { language: 'it', elements: itElements, page: PAGE },
      { language: 'zh', elements: zhElements, page: PAGE },
    ]);

    expect(combined.html).toContain('data:image/png;base64,');
    expect(combined.html).toContain('href="#lang-it"');
    expect(combined.html).toContain('href="#lang-zh"');

    const pack = buildExportPack({
      elements: itElements,
      page: PAGE,
      html: combined.html,
      projectName: 'Campagna multilingua',
      generatedAt: GENERATED_AT,
    });

    // HTML del pacchetto = HTML combinato (nessuna ricompilazione a pagina singola).
    const htmlFile = getPackFile(pack, 'html');
    expect(htmlFile.name).toBe(EXPORT_PACK_HTML_FILENAME);
    expect(htmlFile.content).toBe(combined.html);
    expect(htmlFile.content).toContain('name="lang-it"');
    expect(htmlFile.content).toContain('name="lang-zh"');
    expect(htmlFile.content).toContain('data:image/png;base64,');

    // EML multipart/related con parti inline e CID referenziati.
    const emlFile = getPackFile(pack, 'eml');
    expect(emlFile.name).toBe(EXPORT_PACK_EML_FILENAME);
    const attachedImageCount = pack.attachedImageCount ?? 0;
    expect(attachedImageCount).toBeGreaterThanOrEqual(5);
    const parsed = parseMultipartEml(pack.eml);
    expect(parsed.parts.length).toBe(attachedImageCount + 1);
    const htmlPart = parsed.parts[0]!;
    const decodedHtml = decodePartBody(htmlPart);
    expect(decodedHtml).toContain('Buongiorno Italia');
    expect(decodedHtml).toContain('Ciao Cina');
    expect(decodedHtml).toContain('href="#lang-it"');
    expect(decodedHtml).toContain('href="#lang-zh"');
    expect(decodedHtml).toContain('name="lang-it"');
    expect(decodedHtml).toContain('name="lang-zh"');
    expect(decodedHtml).not.toMatch(/data:image\//i);

    const cids = parsed.parts.slice(1).map(part => {
      const cidHeader = part.headers.find(header =>
        header.startsWith('Content-ID: <'),
      );
      expect(cidHeader).toBeDefined();
      return cidHeader!.slice('Content-ID: <'.length, -1);
    });
    expect(cids.length).toBeGreaterThanOrEqual(5);
    for (const cid of cids) {
      expect(decodedHtml).toContain(`cid:${cid}`);
    }

    // README aggiornato con i conteggi.
    const readmeFile = getPackFile(pack, 'readme');
    expect(readmeFile.name).toBe(EXPORT_PACK_README_FILENAME);
    expect(readmeFile.content).toContain(
      `Immagini incluse nel file .eml come allegati inline: ${attachedImageCount}.`,
    );
  });

  it('senza barra della lingua il pack resta a pagina singola come prima', () => {
    const elements = [makeElement('txt', { text: 'Solo italiano' })];
    const pack = buildExportPack({
      elements,
      page: PAGE,
      generatedAt: GENERATED_AT,
    });
    expect(pack.html).not.toContain('name="lang-');
    expect(pack.html).not.toContain('id="lang-');
    expect(pack.html).toContain('Solo italiano');
    expect(pack.html.match(/<html\b/gi)).toHaveLength(1);
    expect(pack.attachedImageCount).toBe(0);
    expect(pack.eml).not.toContain('multipart/related');
  });
});

/* ------------------------------------------------------------------ */
/* ExportPanel: pagine visibili e pack                                */
/* ------------------------------------------------------------------ */

function readBlobAsText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

function flush(ms = 25): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

describe('ExportPanel — export multilingua e pack', () => {
  it('combina solo le lingue visibili ed esporta pack html/eml/readme dal combinato', async () => {
    installCanvasMock();
    const store = useProjectStore;
    store.getState().setProject({ elements: [], page: PAGE });
    const itElements = [
      makeLanguageBar('bar-it', { languages: ['it', 'zh'] }),
      makeBox('box-it', 'Box Italia'),
      makeCta('cta-it', 'Vai'),
      makeElement('txt-it', { text: 'Buongiorno Italia', y: 260 }),
    ];
    const zhElements = [
      makeLanguageBar('bar-zh', {
        languages: ['it', 'zh'],
        activeLanguage: 'zh',
      }),
      makeBox('box-zh', 'Box Cina'),
      makeCta('cta-zh', 'Vai ZH'),
      makeElement('txt-zh', { text: 'Ciao Cina', y: 260 }),
    ];
    const enElements = [
      makeElement('txt-en', { text: 'English nascosto', y: 260 }),
    ];
    store.setState({
      elements: itElements,
      page: PAGE,
      activeLanguage: 'it',
      languagePages: {
        zh: { elements: zhElements, page: PAGE },
        en: { elements: enElements, page: PAGE },
      },
    });

    const blobs: Blob[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(
      (objectUrl: Blob | MediaSource) => {
        if (objectUrl instanceof Blob) {
          blobs.push(objectUrl);
        }
        return `blob:mock-${blobs.length}`;
      },
    );
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {
      // no-op nei test
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      // no-op nei test
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = ReactDOM.createRoot(container);
    try {
      act(() => {
        root.render(React.createElement(ExportPanel, { exportSignal: 0 }));
      });
      act(() => {
        root.render(React.createElement(ExportPanel, { exportSignal: 1 }));
      });
      await act(async () => {
        await flush(100);
      });

      expect(container.textContent).toContain('Anteprima HTML');
      const iframe = document.querySelector('iframe');
      expect(iframe).not.toBeNull();
      const previewHtml = iframe!.getAttribute('srcdoc') ?? '';
      expect(previewHtml).toContain('name="lang-it"');
      expect(previewHtml).toContain('name="lang-zh"');
      expect(previewHtml).toContain('Ciao Cina');
      expect(previewHtml).not.toContain('name="lang-en"');
      expect(previewHtml).not.toContain('English nascosto');

      const labels = [
        'Scarica HTML con immagini incluse',
        'Scarica email in formato .eml',
        'Scarica istruzioni (README.txt)',
      ];
      for (const label of labels) {
        const button = document.querySelector<HTMLButtonElement>(
          `button[aria-label="${label}"]`,
        );
        expect(button, label).not.toBeNull();
        await act(async () => {
          button!.click();
          await flush(40);
        });
      }

      expect(blobs).toHaveLength(3);
      const [htmlBlob, emlBlob, readmeBlob] = blobs;
      const htmlContent = await readBlobAsText(htmlBlob!);
      const emlContent = await readBlobAsText(emlBlob!);
      const readmeContent = await readBlobAsText(readmeBlob!);

      expect(htmlContent).toContain('name="lang-it"');
      expect(htmlContent).toContain('name="lang-zh"');
      expect(htmlContent).toContain('Ciao Cina');
      expect(htmlContent).not.toContain('English nascosto');
      expect(htmlContent).not.toContain('name="lang-en"');

      expect(emlContent).toContain('Content-Type: multipart/related');
      const parsedEml = parseMultipartEml(emlContent);
      const decodedHtml = decodePartBody(parsedEml.parts[0]!);
      expect(decodedHtml).toContain('name="lang-it"');
      expect(decodedHtml).toContain('name="lang-zh"');
      expect(decodedHtml).not.toContain('English nascosto');
      expect(decodedHtml).not.toMatch(/data:image\//i);

      const attachedCount = parsedEml.parts.length - 1;
      expect(attachedCount).toBeGreaterThan(0);
      expect(readmeContent).toContain(
        `Immagini incluse nel file .eml come allegati inline: ${attachedCount}.`,
      );
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });

  function installDownloadMocks(): Blob[] {
    const blobs: Blob[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(
      (objectUrl: Blob | MediaSource) => {
        if (objectUrl instanceof Blob) {
          blobs.push(objectUrl);
        }
        return `blob:mock-${blobs.length}`;
      },
    );
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {
      // no-op nei test
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      // no-op nei test
    });
    return blobs;
  }

  async function renderExportToDocument(
    container: HTMLElement,
  ): Promise<ReactDOM.Root> {
    const root = ReactDOM.createRoot(container);
    act(() => {
      root.render(React.createElement(ExportPanel, { exportSignal: 0 }));
    });
    act(() => {
      root.render(React.createElement(ExportPanel, { exportSignal: 1 }));
    });
    await act(async () => {
      await flush(150);
    });
    return root;
  }

  it('incorpora asset assetId e box PNG anche in una pagina lingua non attiva', async () => {
    installCanvasMock();
    const pngBytes = new Uint8Array(Buffer.from('iVBORw0KGgo=', 'base64'));
    const assetBlob = new Blob([pngBytes], { type: 'image/png' });
    const expectedAssetUri = `data:image/png;base64,${Buffer.from(
      pngBytes,
    ).toString('base64')}`;
    const fakeAssetsRepo = {
      listAssets: () => [
        {
          id: 'asset-logo',
          type: 'image',
          name: 'logo.png',
          hash: 'hash-logo',
          blob: assetBlob,
        },
      ],
      getAssetBytesById: (ids: Iterable<string>) => {
        const sizes: Record<string, number> = {};
        for (const id of ids) {
          if (id === 'asset-logo') {
            sizes[id] = assetBlob.size;
          }
        }
        return sizes;
      },
    };
    vi.spyOn(ProjectRepository.prototype, 'getAssetsRepo').mockResolvedValue(
      fakeAssetsRepo as unknown as Awaited<
        ReturnType<ProjectRepository['getAssetsRepo']>
      >,
    );

    const store = useProjectStore;
    store.getState().setProject({ elements: [], page: PAGE });
    const itElements = [
      makeLanguageBar('bar-it', { languages: ['it', 'zh'] }),
      makeBox('box-it', 'Box Italia'),
      makeElement('txt-it', { text: 'Buongiorno Italia', y: 260 }),
    ];
    const zhElements = [
      makeLanguageBar('bar-zh', {
        languages: ['it', 'zh'],
        activeLanguage: 'zh',
      }),
      makeAssetImage('img-zh', 'asset-logo'),
      makeBox('box-zh', 'Box Cina'),
      makeElement('txt-zh', { text: 'Ciao Cina', y: 420 }),
    ];
    store.setState({
      elements: itElements,
      page: PAGE,
      activeLanguage: 'it',
      languagePages: { zh: { elements: zhElements, page: PAGE } },
    });
    const blobs = installDownloadMocks();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = await renderExportToDocument(container);
    try {
      expect(container.textContent).toContain('Anteprima HTML');
      const iframe = document.querySelector('iframe');
      expect(iframe).not.toBeNull();
      const previewHtml = iframe!.getAttribute('srcdoc') ?? '';
      expect(previewHtml).toContain(expectedAssetUri);
      expect(previewHtml).toContain('data:image/png;base64,');
      expect(previewHtml).not.toContain('blob:');
      expect(previewHtml).not.toContain('lookout-pack-embed-');

      const emlButton = document.querySelector<HTMLButtonElement>(
        'button[aria-label="Scarica email in formato .eml"]',
      );
      expect(emlButton).not.toBeNull();
      await act(async () => {
        emlButton!.click();
        await flush(60);
      });
      expect(blobs).toHaveLength(1);
      const emlContent = await readBlobAsText(blobs[0]!);
      const parsed = parseMultipartEml(emlContent);
      const decodedHtml = decodePartBody(parsed.parts[0]!);
      expect(decodedHtml).toContain('Ciao Cina');
      expect(decodedHtml).toContain('cid:');
      expect(decodedHtml).not.toContain('data:image');
      expect(decodedHtml).not.toContain('blob:');
      const assetPart = parsed.parts
        .slice(1)
        .find(part =>
          Buffer.from(part.body.split('\r\n').join(''), 'base64').equals(
            Buffer.from(pngBytes),
          ),
        );
      expect(assetPart).toBeDefined();
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });

  it('blocca l’export se una pagina lingua non attiva ha un errore preflight', async () => {
    installCanvasMock();
    const store = useProjectStore;
    store.getState().setProject({ elements: [], page: PAGE });
    const itElements = [
      makeLanguageBar('bar-it', { languages: ['it', 'zh'] }),
      makeElement('txt-it', { text: 'Buongiorno Italia', y: 260 }),
    ];
    const zhElements = [
      makeLanguageBar('bar-zh', {
        languages: ['it', 'zh'],
        activeLanguage: 'zh',
      }),
      makeCta('cta-zh', 'Vai ZH', { href: '' }),
      makeElement('txt-zh', { text: 'Ciao Cina', y: 260 }),
    ];
    store.setState({
      elements: itElements,
      page: PAGE,
      activeLanguage: 'it',
      languagePages: { zh: { elements: zhElements, page: PAGE } },
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = await renderExportToDocument(container);
    try {
      expect(container.textContent).toContain(
        'Un pulsante non porta da nessuna parte.',
      );
      const htmlPackButton = document.querySelector<HTMLButtonElement>(
        'button[aria-label="Scarica HTML con immagini incluse"]',
      );
      expect(htmlPackButton).not.toBeNull();
      expect(htmlPackButton!.disabled).toBe(true);
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });

  it('genera warning esplicito per lingua mancante, non SAFE e propagato al pack', async () => {
    installCanvasMock();
    const store = useProjectStore;
    store.getState().setProject({ elements: [], page: PAGE });
    const itElements = [
      makeLanguageBar('bar-it', { languages: ['it', 'zh'] }),
      makeElement('txt-it', { text: 'Buongiorno Italia', y: 260 }),
    ];
    store.setState({
      elements: itElements,
      page: PAGE,
      activeLanguage: 'it',
      languagePages: {},
    });
    const blobs = installDownloadMocks();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = await renderExportToDocument(container);
    try {
      const iframe = document.querySelector('iframe');
      expect(iframe).not.toBeNull();
      const previewHtml = iframe!.getAttribute('srcdoc') ?? '';
      expect(previewHtml).toContain('name="lang-it"');
      expect(previewHtml).not.toContain('name="lang-zh"');
      expect(container.textContent).not.toContain(
        'Nessun problema rilevato: output compatibile con Outlook.',
      );

      const readmeButton = document.querySelector<HTMLButtonElement>(
        'button[aria-label="Scarica istruzioni (README.txt)"]',
      );
      expect(readmeButton).not.toBeNull();
      await act(async () => {
        readmeButton!.click();
        await flush(60);
      });
      expect(blobs).toHaveLength(1);
      const readmeContent = await readBlobAsText(blobs[0]!);
      expect(readmeContent).toContain(
        'Lingua zh: pagina mancante, la sezione non è inclusa nell’export.',
      );
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });

  it('consente l’export con pagina attiva vuota ma un’altra lingua compilabile', async () => {
    installCanvasMock();
    const store = useProjectStore;
    store.getState().setProject({ elements: [], page: PAGE });
    const zhElements = [
      makeLanguageBar('bar-zh', {
        languages: ['it', 'zh'],
        activeLanguage: 'zh',
      }),
      makeElement('txt-zh', { text: 'Ciao Cina', y: 260 }),
    ];
    store.setState({
      elements: [],
      page: PAGE,
      activeLanguage: 'it',
      languagePages: { zh: { elements: zhElements, page: PAGE } },
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = await renderExportToDocument(container);
    try {
      expect(container.textContent).toContain('Anteprima HTML');
      expect(container.textContent).not.toContain(
        'Nessuna pagina lingua compilabile',
      );
      const iframe = document.querySelector('iframe');
      expect(iframe).not.toBeNull();
      const previewHtml = iframe!.getAttribute('srcdoc') ?? '';
      expect(previewHtml).toContain('Ciao Cina');
      expect(previewHtml).toContain('name="lang-zh"');
      expect(previewHtml).not.toContain('name="lang-it"');
      expect(previewHtml).not.toContain('href="#lang-it"');
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });
});
