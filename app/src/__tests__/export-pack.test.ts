import { describe, expect, it } from 'vitest';
import type { CanvasElement, PageSettings } from '../store/types';
import {
  EXPORT_PACK_EML_FILENAME,
  EXPORT_PACK_HTML_FILENAME,
  EXPORT_PACK_README_FILENAME,
  buildExportPack,
  buildReadme,
  buildTestEml,
  normalizeImageDataUri,
  removeScriptsFromHtml,
  type ExportPack,
  type ExportPackFile,
  type ExportPackFileKind,
} from '../utils/exportPack';

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: true,
};

const GENERATED_AT = '2026-12-14T10:45:14.000Z';
const PNG_DATA_URI = 'data:image/png;base64,iVBORw0KGgo=';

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
    text: 'Ciao LOOKOUT',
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

function makeImageElement(
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return makeElement({
    id: 'image-1',
    type: 'IMAGE',
    width: 120,
    height: 80,
    text: '',
    alt: 'Logo aziendale',
    src: '',
    imageSrc: null,
    ...overrides,
  });
}

function splitEml(eml: string): { headers: string[]; body: string } {
  const separator = '\r\n\r\n';
  const separatorIndex = eml.indexOf(separator);
  expect(separatorIndex).toBeGreaterThan(-1);
  return {
    headers: eml.slice(0, separatorIndex).split('\r\n'),
    body: eml.slice(separatorIndex + separator.length),
  };
}

function decodeBase64Utf8(value: string): string {
  return Buffer.from(value, 'base64').toString('utf8');
}

function getPackFile(
  pack: ExportPack,
  kind: ExportPackFileKind,
): ExportPackFile {
  const file = pack.files.find(entry => entry.kind === kind);
  if (!file) {
    throw new Error(`File pacchetto mancante: ${kind}`);
  }
  return file;
}

describe('buildExportPack — pacchetto HTML + EML + README', () => {
  it('produce i tre file separati con nomi, MIME e contenuti attesi', () => {
    const pack = buildExportPack({
      elements: [makeElement()],
      page: PAGE,
      projectName: 'Campagna Natale',
      generatedAt: GENERATED_AT,
    });

    expect(pack.files.map(file => file.kind)).toEqual([
      'html',
      'eml',
      'readme',
    ]);
    expect(pack.files.map(file => file.name)).toEqual([
      EXPORT_PACK_HTML_FILENAME,
      EXPORT_PACK_EML_FILENAME,
      EXPORT_PACK_README_FILENAME,
    ]);
    expect(getPackFile(pack, 'html').mimeType).toBe('text/html;charset=utf-8');
    expect(getPackFile(pack, 'eml').mimeType).toBe('message/rfc822');
    expect(getPackFile(pack, 'readme').mimeType).toBe(
      'text/plain;charset=utf-8',
    );

    expect(pack.html).toContain('<!DOCTYPE html>');
    expect(pack.html).toContain('Ciao LOOKOUT');
    expect(pack.html).toContain('style="');
    expect(pack.html).not.toContain('<script');
    expect(pack.eml).toBe(getPackFile(pack, 'eml').content);
    expect(pack.readme).toBe(getPackFile(pack, 'readme').content);
    expect(pack.warnings).toEqual([]);
  });

  it('genera un .eml con headers validi e body HTML in base64', () => {
    const pack = buildExportPack({
      elements: [makeElement({ text: 'Città è bella' })],
      page: PAGE,
      projectName: 'Campagna Natale',
      generatedAt: GENERATED_AT,
    });
    const { headers, body } = splitEml(pack.eml);

    expect(headers).toContain('From: LOOKOUT <lookout@example.local>');
    expect(headers).toContain('To: Destinatario <destinatario@example.local>');
    expect(headers).toContain('Subject: Email di prova - Campagna Natale');
    expect(headers).toContain('Date: Mon, 14 Dec 2026 10:45:14 +0000');
    expect(headers).toContain('MIME-Version: 1.0');
    expect(headers).toContain('Content-Type: text/html; charset="UTF-8"');
    expect(headers).toContain('Content-Transfer-Encoding: base64');

    const lines = body.trimEnd().split('\r\n');
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(76);
      expect(line).toMatch(/^[A-Za-z0-9+/=]+$/);
    }
    expect(decodeBase64Utf8(lines.join(''))).toBe(pack.html);
    expect(decodeBase64Utf8(lines.join(''))).toContain('Città è bella');
  });

  it('codifica l’oggetto non ASCII come encoded-word RFC 2047', () => {
    const eml = buildTestEml('<p>ok</p>', {
      subject: 'Città è bella',
      generatedAt: GENERATED_AT,
    });
    const { headers } = splitEml(eml);
    const subjectHeader = headers.find(header =>
      header.startsWith('Subject: '),
    );
    expect(subjectHeader).toBeDefined();
    expect(subjectHeader).toMatch(/^Subject: =\?UTF-8\?B\?.+\?=$/);
  });

  it('README contiene istruzioni italiane, nomi file e note Outlook', () => {
    const pack = buildExportPack({
      elements: [makeElement()],
      page: PAGE,
      projectName: 'Campagna Natale',
      generatedAt: GENERATED_AT,
    });

    expect(pack.readme).toContain('LOOKOUT - Pacchetto export');
    expect(pack.readme).toContain('Progetto: Campagna Natale');
    expect(pack.readme).toContain('Generato il: 2026-12-14');
    expect(pack.readme).toContain(EXPORT_PACK_HTML_FILENAME);
    expect(pack.readme).toContain(EXPORT_PACK_EML_FILENAME);
    expect(pack.readme).toContain(EXPORT_PACK_README_FILENAME);
    expect(pack.readme).toContain('Outlook');
    expect(pack.readme).toContain('Come usare i file:');
    expect(pack.readme).toContain('Immagini incorporate nel file HTML: 0.');
  });

  it('buildReadme include eventuali avvisi', () => {
    const readme = buildReadme({
      projectName: 'Prova',
      generatedAt: GENERATED_AT,
      embeddedImageCount: 2,
      warnings: ['Immagine “Logo” non inclusa: file locale non trovato.'],
    });
    expect(readme).toContain('Immagini incorporate nel file HTML: 2.');
    expect(readme).toContain('Avvisi durante la creazione del pacchetto:');
    expect(readme).toContain('Immagine “Logo” non inclusa');
  });
});

describe('buildExportPack — immagini incorporate e guardie', () => {
  it('incorpora una data URI già presente nell’elemento', () => {
    const pack = buildExportPack({
      elements: [
        makeImageElement({
          src: PNG_DATA_URI,
          imageSrc: PNG_DATA_URI,
        }),
      ],
      page: PAGE,
      generatedAt: GENERATED_AT,
    });

    expect(pack.embeddedImageCount).toBe(1);
    expect(pack.warnings).toEqual([]);
    expect(pack.html).toContain(`src="${PNG_DATA_URI}"`);
    expect(pack.html).toContain('alt="Logo aziendale"');
    expect(pack.html).toContain('width="120"');
    expect(pack.html).not.toContain('lookout-pack-embed-');
  });

  it('incorpora un asset risolto tramite assetId dalla mappa immagini', () => {
    const pack = buildExportPack({
      elements: [
        makeImageElement({
          assetId: 'asset-1',
          src: 'blob:http://localhost/asset-1',
          imageSrc: 'blob:http://localhost/asset-1',
        }),
      ],
      page: PAGE,
      images: { 'asset-1': PNG_DATA_URI },
      generatedAt: GENERATED_AT,
    });

    expect(pack.embeddedImageCount).toBe(1);
    expect(pack.warnings).toEqual([]);
    expect(pack.html).toContain(`src="${PNG_DATA_URI}"`);
    expect(pack.html).not.toContain('blob:');
  });

  it('salva con guardia un asset non trovato senza crash', () => {
    const pack = buildExportPack({
      elements: [
        makeImageElement({
          assetId: 'asset-missing',
          src: 'blob:http://localhost/missing',
          imageSrc: 'blob:http://localhost/missing',
        }),
      ],
      page: PAGE,
      generatedAt: GENERATED_AT,
    });

    expect(pack.embeddedImageCount).toBe(0);
    expect(pack.warnings).toContain(
      'Immagine “Logo aziendale” non inclusa: file locale non trovato.',
    );
    expect(pack.html).not.toContain('lookout-pack-embed-');
    expect(pack.html).not.toContain('blob:');
    expect(pack.html).not.toContain('<img');
    expect(pack.readme).toContain('file locale non trovato');
  });

  it('salva con guardia un’immagine senza sorgente né asset', () => {
    const pack = buildExportPack({
      elements: [makeImageElement({ id: 'image-empty', alt: '', label: '' })],
      page: PAGE,
      generatedAt: GENERATED_AT,
    });

    expect(pack.embeddedImageCount).toBe(0);
    expect(pack.warnings).toContain(
      'Immagine “image-empty” non inclusa: manca l’immagine.',
    );
  });

  it('lascia esterne le immagini https e non le conta come incorporate', () => {
    const externalUrl = 'https://cdn.example.com/promo.png';
    const pack = buildExportPack({
      elements: [makeImageElement({ src: externalUrl, imageSrc: null })],
      page: PAGE,
      generatedAt: GENERATED_AT,
    });

    expect(pack.embeddedImageCount).toBe(0);
    expect(pack.warnings).toEqual([]);
    expect(pack.html).toContain(`src="${externalUrl}"`);
  });

  it('non incorpora data URI non sicure o SVG con script', () => {
    const svgWithScript = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>',
      'utf8',
    ).toString('base64');
    const unsafeSvg = `data:image/svg+xml;base64,${svgWithScript}`;
    const pack = buildExportPack({
      elements: [
        makeImageElement({
          id: 'image-unsafe',
          alt: 'Grafica',
          src: unsafeSvg,
          imageSrc: null,
        }),
      ],
      page: PAGE,
      generatedAt: GENERATED_AT,
    });

    expect(pack.embeddedImageCount).toBe(0);
    expect(pack.html).not.toContain('data:image/svg+xml');
    expect(pack.warnings).toContain(
      'Immagine “Grafica” non inclusa: formato immagine non supportato.',
    );
  });
});

describe('sicurezza HTML del pacchetto', () => {
  it('non emette tag script nemmeno con testo che contiene script', () => {
    const pack = buildExportPack({
      elements: [makeElement({ text: '<script>alert(1)</script>' })],
      page: PAGE,
      generatedAt: GENERATED_AT,
    });

    expect(pack.html).not.toContain('<script');
    expect(pack.html).toContain('&lt;script');
  });

  it('removeScriptsFromHtml rimuove blocchi e tag script', () => {
    expect(
      removeScriptsFromHtml(
        '<p>ok</p><script>alert(1)</script><SCRIPT src="x.js"></SCRIPT>',
      ),
    ).toBe('<p>ok</p>');
  });

  it('normalizeImageDataUri accetta immagini valide e rifiuta gli altri schemi', () => {
    expect(normalizeImageDataUri(PNG_DATA_URI)).toBe(PNG_DATA_URI);
    expect(
      normalizeImageDataUri(
        `data:image/svg+xml;base64,${Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
        ).toString('base64')}`,
      ),
    ).not.toBeNull();
    expect(
      normalizeImageDataUri('data:text/html;base64,PHNjcmlwdD4='),
    ).toBeNull();
    expect(
      normalizeImageDataUri('data:image/png;base64,AAAA" onerror="x'),
    ).toBeNull();
    expect(normalizeImageDataUri('https://example.com/a.png')).toBeNull();
  });
});
