import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CanvasElement, PageSettings } from '../store/types';
import {
  EXPORT_PACK_EML_FILENAME,
  EXPORT_PACK_HTML_FILENAME,
  EXPORT_PACK_README_FILENAME,
  MAX_IMAGE_DATA_URI_LENGTH,
  MAX_PREBUILT_HTML_LENGTH,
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
const PNG_SIGNATURE_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function makePngDataUri(label: string): string {
  const payload = Buffer.concat([
    Buffer.from(PNG_SIGNATURE_BYTES),
    Buffer.from(label, 'utf8'),
  ]);
  return `data:image/png;base64,${payload.toString('base64')}`;
}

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
  // Helper: separa header e body al primo CRLF CRLF.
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

interface ParsedEmlPart {
  headers: string[];
  body: string;
}

interface ParsedMultipartEml {
  headers: string[];
  boundary: string;
  parts: ParsedEmlPart[];
}

function parseMultipartEml(eml: string): ParsedMultipartEml {
  const { headers, body } = splitEml(eml);
  const contentType = headers.find(header =>
    header.startsWith('Content-Type: multipart/related'),
  );
  expect(contentType).toBeDefined();
  const boundaryMatch = /boundary="([^"]+)"/.exec(contentType ?? '');
  expect(boundaryMatch).not.toBeNull();
  const boundary = boundaryMatch?.[1] ?? '';
  expect(eml).toContain(`--${boundary}--`);
  const segments = body.split(`--${boundary}`);
  expect(segments[0]).toBe('');
  expect(segments[segments.length - 1]).toBe('--\r\n');
  const parts = segments.slice(1, -1).map(segment => {
    const content = segment.startsWith('\r\n') ? segment.slice(2) : segment;
    const separatorIndex = content.indexOf('\r\n\r\n');
    expect(separatorIndex).toBeGreaterThan(-1);
    return {
      headers: content.slice(0, separatorIndex).split('\r\n'),
      body: content.slice(separatorIndex + 4).replace(/\r\n$/, ''),
    };
  });
  return { headers, boundary, parts };
}

function decodePartBase64(part: ParsedEmlPart): Buffer {
  return Buffer.from(part.body.split('\r\n').join(''), 'base64');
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

function installCanvasPngMock(): void {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    function getContextMock(this: HTMLCanvasElement) {
      return {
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
        fillRect: () => 0,
        fillText: () => 0,
        measureText: (text: string) => ({ width: text.length * 8 }),
      } as unknown as CanvasRenderingContext2D;
    } as unknown as HTMLCanvasElement['getContext'],
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
    function toDataURLMock(this: HTMLCanvasElement) {
      const payload = Buffer.concat([
        Buffer.from(PNG_SIGNATURE_BYTES),
        Buffer.from(`${this.width}x${this.height}`, 'utf8'),
      ]);
      return `data:image/png;base64,${payload.toString('base64')}`;
    },
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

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
    expect(pack.attachedImageCount).toBe(0);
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
    expect(pack.readme).toContain('data URI');
    expect(pack.readme).toContain('allegati inline');
    expect(pack.readme).toContain('Content-ID');
    expect(pack.readme).toContain(
      'Immagini incluse nel file .eml come allegati inline: 0.',
    );
  });

  it('buildReadme include eventuali avvisi', () => {
    const readme = buildReadme({
      projectName: 'Prova',
      generatedAt: GENERATED_AT,
      embeddedImageCount: 2,
      attachedImageCount: 2,
      warnings: ['Immagine “Logo” non inclusa: file locale non trovato.'],
    });
    expect(readme).toContain('Immagini incorporate nel file HTML: 2.');
    expect(readme).toContain(
      'Immagini incluse nel file .eml come allegati inline: 2.',
    );
    expect(readme).toContain('Avvisi durante la creazione del pacchetto:');
    expect(readme).toContain('Immagine “Logo” non inclusa');
  });
});

describe('buildTestEml — multipart/related con immagini inline CID', () => {
  it('converte src e CSS url() in cid: e allega due parti immagine', () => {
    const secondPng = makePngDataUri('second');
    const html =
      '<!DOCTYPE html><html><body>' +
      `<img src="${PNG_DATA_URI}" alt="logo">` +
      `<div style="background-image:url('${secondPng}')">Box</div>` +
      '</body></html>';

    const eml = buildTestEml(html, {
      subject: 'Città con immagini',
      generatedAt: GENERATED_AT,
    });
    const { headers } = splitEml(eml);
    expect(headers).toContain('From: LOOKOUT <lookout@example.local>');
    expect(headers).toContain('To: Destinatario <destinatario@example.local>');
    expect(headers).toContain('MIME-Version: 1.0');
    expect(headers).toContain('Date: Mon, 14 Dec 2026 10:45:14 +0000');
    expect(headers).toContain(
      'Subject: =?UTF-8?B?Q2l0dMOgIGNvbiBpbW1hZ2luaQ==?=',
    );
    expect(
      headers.some(header =>
        /^Content-Type: multipart\/related; type="text\/html"; boundary="[^"]+"$/.test(
          header,
        ),
      ),
    ).toBe(true);

    const multipart = parseMultipartEml(eml);
    expect(multipart.boundary).not.toContain('data:image');
    expect(html).not.toContain(multipart.boundary);
    expect(multipart.parts).toHaveLength(3);

    const [htmlPart, firstImage, secondImage] = multipart.parts;
    expect(htmlPart?.headers).toContain(
      'Content-Type: text/html; charset="UTF-8"',
    );
    expect(htmlPart?.headers).toContain('Content-Transfer-Encoding: base64');
    for (const line of htmlPart?.body.split('\r\n') ?? []) {
      expect(line.length).toBeLessThanOrEqual(76);
      expect(line).toMatch(/^[A-Za-z0-9+/=]+$/);
    }
    const decodedHtml = decodePartBase64(htmlPart as ParsedEmlPart).toString(
      'utf8',
    );
    expect(decodedHtml).toContain('src="cid:lookout-image-1@lookout"');
    expect(decodedHtml).toContain("url('cid:lookout-image-2@lookout')");
    expect(decodedHtml).not.toContain('data:image');
    expect(decodedHtml).toBe(
      html
        .split(PNG_DATA_URI)
        .join('cid:lookout-image-1@lookout')
        .split(secondPng)
        .join('cid:lookout-image-2@lookout'),
    );

    expect(firstImage?.headers).toContain(
      'Content-Type: image/png; name="lookout-image-1.png"',
    );
    expect(firstImage?.headers).toContain('Content-Transfer-Encoding: base64');
    expect(firstImage?.headers).toContain(
      'Content-ID: <lookout-image-1@lookout>',
    );
    expect(firstImage?.headers).toContain(
      'Content-Disposition: inline; filename="lookout-image-1.png"',
    );
    expect(firstImage?.headers).toContain(
      'Content-Location: lookout-image-1.png',
    );
    expect(secondImage?.headers).toContain(
      'Content-Type: image/png; name="lookout-image-2.png"',
    );
    expect(secondImage?.headers).toContain(
      'Content-ID: <lookout-image-2@lookout>',
    );
    expect(secondImage?.headers).toContain(
      'Content-Disposition: inline; filename="lookout-image-2.png"',
    );
    expect(secondImage?.headers).toContain(
      'Content-Location: lookout-image-2.png',
    );

    const firstBytes = decodePartBase64(firstImage as ParsedEmlPart);
    const secondBytes = decodePartBase64(secondImage as ParsedEmlPart);
    expect([...firstBytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE_BYTES);
    expect([...secondBytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE_BYTES);
    expect(firstBytes).toEqual(
      Buffer.from(PNG_DATA_URI.split(',')[1] ?? '', 'base64'),
    );
    expect(secondBytes).toEqual(
      Buffer.from(secondPng.split(',')[1] ?? '', 'base64'),
    );
  });

  it('allega una sola parte quando la stessa data URI è ripetuta', () => {
    const html =
      `<img src="${PNG_DATA_URI}">` +
      `<img src="${PNG_DATA_URI}">` +
      `<div style="background-image:url('${PNG_DATA_URI}')"></div>`;
    const eml = buildTestEml(html, { generatedAt: GENERATED_AT });
    const multipart = parseMultipartEml(eml);
    expect(multipart.parts).toHaveLength(2);
    const decodedHtml = decodePartBase64(
      multipart.parts[0] as ParsedEmlPart,
    ).toString('utf8');
    expect(decodedHtml).not.toContain('data:image');
    expect(decodedHtml.split('cid:lookout-image-1@lookout')).toHaveLength(4);
  });

  it('supporta data URI percent-encoded (SVG) e ne decodifica i byte', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"></svg>';
    const svgUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      svg,
    )}`;
    const html = `<img src="${svgUri}" alt="svg">`;
    const eml = buildTestEml(html, { generatedAt: GENERATED_AT });
    const multipart = parseMultipartEml(eml);
    expect(multipart.parts).toHaveLength(2);
    const decodedHtml = decodePartBase64(
      multipart.parts[0] as ParsedEmlPart,
    ).toString('utf8');
    expect(decodedHtml).toBe(
      '<img src="cid:lookout-image-1@lookout" alt="svg">',
    );
    const imagePart = multipart.parts[1] as ParsedEmlPart;
    expect(imagePart.headers).toContain(
      'Content-Type: image/svg+xml; name="lookout-image-1.svg"',
    );
    expect(decodePartBase64(imagePart).toString('utf8')).toBe(svg);
  });

  it('senza immagini resta single-part text/html valido', () => {
    const eml = buildTestEml('<p>Ciao</p>', { generatedAt: GENERATED_AT });
    const { headers, body } = splitEml(eml);
    expect(headers).toContain('Content-Type: text/html; charset="UTF-8"');
    expect(headers).toContain('Content-Transfer-Encoding: base64');
    expect(headers.some(header => header.includes('multipart'))).toBe(false);
    expect(eml).not.toContain('--lookout-boundary');
    expect(decodeBase64Utf8(body.trimEnd().split('\r\n').join(''))).toBe(
      '<p>Ciao</p>',
    );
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
    expect(pack.attachedImageCount).toBe(1);
    expect(pack.warnings).toEqual([]);
    expect(pack.html).toContain(`src="${PNG_DATA_URI}"`);
    expect(pack.html).toContain('alt="Logo aziendale"');
    expect(pack.html).toContain('width="120"');
    expect(pack.html).not.toContain('lookout-pack-embed-');

    const multipart = parseMultipartEml(pack.eml);
    expect(multipart.parts).toHaveLength(2);
    const decodedHtml = decodePartBase64(
      multipart.parts[0] as ParsedEmlPart,
    ).toString('utf8');
    expect(decodedHtml).toBe(
      pack.html.split(PNG_DATA_URI).join('cid:lookout-image-1@lookout'),
    );
    expect(decodedHtml).toContain('cid:lookout-image-1@lookout');
    expect(decodedHtml).not.toContain('data:image');
    const imagePart = multipart.parts[1] as ParsedEmlPart;
    expect(imagePart.headers).toContain(
      'Content-ID: <lookout-image-1@lookout>',
    );
    expect(decodePartBase64(imagePart)).toEqual(
      Buffer.from(PNG_DATA_URI.split(',')[1] ?? '', 'base64'),
    );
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
    expect(pack.attachedImageCount).toBe(1);
    expect(pack.warnings).toEqual([]);
    expect(pack.html).toContain(`src="${PNG_DATA_URI}"`);
    expect(pack.html).not.toContain('blob:');
    expect(pack.eml).toContain('Content-Type: multipart/related');
    expect(pack.eml).not.toContain('blob:');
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

  it('ramo html già compilato: conteggio immagini coerente con EML e warnings propagati', () => {
    const html =
      '<!DOCTYPE html><html><body>' +
      `<img src="${PNG_DATA_URI}" alt="logo" width="10" height="10">` +
      `<img src="${PNG_DATA_URI}" alt="logo 2" width="10" height="10">` +
      '<p>Ciao</p></body></html>';
    const warning =
      'Lingua zh: pagina mancante, la sezione non è inclusa nell’export.';
    const pack = buildExportPack({
      elements: [],
      page: PAGE,
      html,
      warnings: [warning],
      generatedAt: GENERATED_AT,
    });

    expect(pack.embeddedImageCount).toBe(1);
    expect(pack.attachedImageCount).toBe(1);
    expect(pack.warnings).toContain(warning);
    expect(pack.readme).toContain('Immagini incorporate nel file HTML: 1.');
    expect(pack.readme).toContain(
      'Immagini incluse nel file .eml come allegati inline: 1.',
    );
    expect(pack.readme).toContain('Sezioni multilingue: PARZIALE.');
    expect(pack.readme).toContain('pagina mancante');

    const multipart = parseMultipartEml(pack.eml);
    expect(multipart.parts).toHaveLength(2);
    const decodedHtml = decodePartBase64(
      multipart.parts[0] as ParsedEmlPart,
    ).toString('utf8');
    expect(decodedHtml).toContain('cid:lookout-image-1@lookout');
    expect(decodedHtml).not.toContain('data:image');
    expect(multipart.parts[1]?.headers).toContain(
      'Content-ID: <lookout-image-1@lookout>',
    );
  });

  it('CTA PNG generata via canvas finisce nel .eml come parte CID senza data URI', () => {
    installCanvasPngMock();
    const button = makeElement({
      id: 'cta-pack',
      type: 'BUTTON',
      x: 20,
      y: 20,
      width: 200,
      height: 48,
      text: 'Acquista ora',
      content: 'Acquista ora',
      label: 'Acquista ora',
      href: 'https://example.com',
      fill: '#2563eb',
      stroke: '#2563eb',
      strokeWidth: 0,
      borderStyle: 'solid',
      cornerRadius: 12,
      color: '#ffffff',
    });
    const pack = buildExportPack({
      elements: [button],
      page: PAGE,
      generatedAt: GENERATED_AT,
    });

    expect(pack.html).toContain('data:image/png;base64,');
    expect(pack.html).toContain('href="https://example.com"');
    expect(pack.attachedImageCount).toBeGreaterThan(0);

    const multipart = parseMultipartEml(pack.eml);
    expect(multipart.parts.length).toBeGreaterThanOrEqual(2);
    const decodedHtml = decodePartBase64(
      multipart.parts[0] as ParsedEmlPart,
    ).toString('utf8');
    expect(decodedHtml).toContain('cid:');
    expect(decodedHtml).not.toContain('data:image');
    expect(decodedHtml).toContain('href="https://example.com"');
    const imagePart = multipart.parts[1] as ParsedEmlPart;
    expect(imagePart.headers).toContain(
      'Content-Disposition: inline; filename="lookout-image-1.png"',
    );
    const imageBytes = decodePartBase64(imagePart);
    expect([...imageBytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE_BYTES);
  });

  it('ramo html precompilato senza immagini resta single-part invariato', () => {
    const html = '<!DOCTYPE html><html><body><p>Solo testo</p></body></html>';
    const pack = buildExportPack({
      elements: [],
      page: PAGE,
      html,
      generatedAt: GENERATED_AT,
    });

    expect(pack.files.map(file => file.kind)).toEqual([
      'html',
      'eml',
      'readme',
    ]);
    expect(pack.html).toBe(html);
    expect(pack.attachedImageCount).toBe(0);
    expect(pack.eml).not.toContain('multipart/related');
    expect(pack.warnings).toEqual([]);
  });

  it('html precompilato oltre il limite viene ignorato con warning e fallback', () => {
    const hugeHtml = `<html><body>${'x'.repeat(
      MAX_PREBUILT_HTML_LENGTH + 1,
    )}</body></html>`;
    const pack = buildExportPack({
      elements: [makeElement({ text: 'Fallback compilato' })],
      page: PAGE,
      html: hugeHtml,
      generatedAt: GENERATED_AT,
    });

    expect(
      pack.warnings.some(warning =>
        warning.includes('HTML già compilato troppo grande'),
      ),
    ).toBe(true);
    expect(pack.html.length).toBeLessThan(MAX_PREBUILT_HTML_LENGTH);
    expect(pack.html).toContain('Fallback compilato');
    expect(pack.files).toHaveLength(3);
    expect(pack.eml).toContain('Content-Type: text/html');
  });

  it('data URI malformate o troppo grandi non fanno crashare e producono warning', () => {
    const scriptSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>',
    ).toString('base64');
    const malformedHtml =
      '<!DOCTYPE html><html><body>' +
      `<img src="data:image/svg+xml;base64,${scriptSvg}">` +
      '<img src="data:image/png;base64,@@@">' +
      '<img src="https://example.com/a.png">' +
      '</body></html>';
    const malformedPack = buildExportPack({
      elements: [],
      page: PAGE,
      html: malformedHtml,
      generatedAt: GENERATED_AT,
    });
    expect(malformedPack.attachedImageCount).toBe(0);
    expect(
      malformedPack.warnings.some(warning =>
        warning.includes('Immagine incorporata non valida'),
      ),
    ).toBe(true);
    expect(malformedPack.eml).not.toContain('multipart/related');

    const hugeUri = `data:image/png;base64,${'A'.repeat(
      MAX_IMAGE_DATA_URI_LENGTH,
    )}`;
    const oversizedPack = buildExportPack({
      elements: [],
      page: PAGE,
      html: `<html><body><img src="${hugeUri}"></body></html>`,
      generatedAt: GENERATED_AT,
    });
    expect(oversizedPack.attachedImageCount).toBe(0);
    expect(
      oversizedPack.warnings.some(warning =>
        warning.includes('Immagine incorporata troppo grande'),
      ),
    ).toBe(true);
    expect(oversizedPack.files).toHaveLength(3);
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
