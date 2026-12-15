import { describe, expect, it } from 'vitest';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { resolveAssetUrl } from '../compiler/assetResolver';
import { compileExport, mapCompileError } from '../compiler/compileExport';
import {
  getGlobalStatus,
  validateHtmlString,
  validateOutlookCompatibility,
  VALIDATION_CODES,
} from '../compiler/safeOutlookValidator';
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
    safeOutlook: false,
    ...overrides,
  };
}

function makeProject(
  elements: CanvasElement[],
  page: PageSettings = makePage(),
): Project {
  return {
    id: 'project-1',
    name: 'Test sicurezza compiler',
    version: 1,
    data: { elements, page, assets: [], presets: [] },
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
  };
}

function renderProject(project: Project): string {
  const layout = buildLayoutTree(project);
  const emailLayout = buildEmailLayoutTree(layout, project.data.page.width);
  return buildHtml(emailLayout, project.data.page);
}

const scriptUrl = (payload: string): string => `java${'script:'}${payload}`;

describe('SEC-01 — href non validi neutralizzati nel compiler', () => {
  const unsafeHrefs = [
    scriptUrl('alert(1)'),
    scriptUrl('alert(1)').replace('javascript', 'JaVaScRiPt'),
    `java\n${'script:alert(1)'}`,
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
  ];

  it('non emette schemi pericolosi e usa href="#"', () => {
    const buttons = unsafeHrefs.map((href, index) =>
      makeElement({
        id: `btn-${index}`,
        type: 'BUTTON',
        x: 20,
        y: 20 + index * 60,
        width: 200,
        height: 40,
        text: `Bottone ${index}`,
        label: `Bottone ${index}`,
        href,
      }),
    );
    const project = makeProject(buttons);
    const html = renderProject(project);
    const lowerHtml = html.toLowerCase();

    expect(lowerHtml).not.toContain(scriptUrl('').toLowerCase());
    expect(lowerHtml).not.toContain('vbscript:');
    expect(lowerHtml).not.toContain('data:text/html');
    expect(html.match(/<a href="#"/g)).toHaveLength(unsafeHrefs.length);
    // Anche il v:roundrect bulletproof usa href sanitizzato.
    const vmlLinks = html.match(/<v:roundrect\b[^>]*href="[^"]*"/g) ?? [];
    expect(vmlLinks).toHaveLength(unsafeHrefs.length);
    for (const link of vmlLinks) {
      expect(link).toContain('href="#"');
    }
  });

  it('il validator segnala gli href originali come UNSAFE', () => {
    const buttons = unsafeHrefs.map((href, index) =>
      makeElement({
        id: `btn-${index}`,
        type: 'BUTTON',
        x: 20,
        y: 20 + index * 60,
        width: 200,
        height: 40,
        text: `Bottone ${index}`,
        label: `Bottone ${index}`,
        href,
      }),
    );
    const project = makeProject(buttons);
    const issues = validateOutlookCompatibility(project);
    const urlIssues = issues.filter(
      issue => issue.code === VALIDATION_CODES.URL_NOT_ALLOWED,
    );

    expect(urlIssues).toHaveLength(unsafeHrefs.length);
    expect(urlIssues.every(issue => issue.type === 'ERROR')).toBe(true);
    expect(getGlobalStatus(issues)).toBe('UNSAFE');

    // L'HTML sanificato non deve generare un secondo errore URL.
    const htmlIssues = validateHtmlString(renderProject(project));
    expect(
      htmlIssues.filter(
        issue => issue.code === VALIDATION_CODES.URL_NOT_ALLOWED,
      ),
    ).toHaveLength(0);
  });
});

describe('QA-04/SEC-04 — policy immagini coerente', () => {
  function imageElement(overrides: Partial<CanvasElement>): CanvasElement {
    return makeElement({
      id: 'image-1',
      type: 'IMAGE',
      width: 120,
      height: 80,
      alt: 'Immagine',
      ...overrides,
    });
  }

  it('https è esportabile e SAFE', () => {
    const image = imageElement({
      src: 'https://cdn.example.com/a.png',
    });
    const project = makeProject([image]);
    const html = renderProject(project);
    const issues = validateOutlookCompatibility(project);

    expect(html).toContain('src="https://cdn.example.com/a.png"');
    expect(html).toContain('width="120" height="80" border="0"');
    expect(html).toContain('font-family:Arial, Helvetica, sans-serif');
    expect(issues.filter(issue => issue.type === 'ERROR')).toHaveLength(0);
    expect(getGlobalStatus(issues)).toBe('SAFE');
  });

  it('data URI: WARNING, stato PARTIAL, nessun <img>', () => {
    const image = imageElement({
      src: 'data:image/png;base64,iVBORw0KGgo=',
    });
    const project = makeProject([image]);
    const html = renderProject(project);
    const issues = validateOutlookCompatibility(project);

    expect(html).not.toMatch(/<img/);
    expect(html).not.toContain('data:image');
    expect(
      issues.some(
        issue =>
          issue.type === 'WARNING' &&
          issue.code === VALIDATION_CODES.DATA_URI_IMAGE_NOT_EXPORTABLE,
      ),
    ).toBe(true);
    expect(getGlobalStatus(issues)).toBe('PARTIAL');
  });

  it('assetId locale: WARNING con fixHint, stato PARTIAL, nessun <img>', () => {
    const image = imageElement({
      assetId: 'asset-1',
      imageSrc: null,
    });
    const project = makeProject([image]);
    const html = renderProject(project);
    const issues = validateOutlookCompatibility(project);
    const issue = issues.find(
      candidate => candidate.code === VALIDATION_CODES.ASSET_URL_NOT_RESOLVABLE,
    );

    expect(html).not.toMatch(/<img/);
    expect(html).not.toContain('asset:');
    expect(issue?.type).toBe('WARNING');
    expect(issue?.fixHint).toMatch(/https/i);
    expect(getGlobalStatus(issues)).toBe('PARTIAL');
  });

  it('blob:/asset: restano fuori dall’HTML e producono PARTIAL', () => {
    const blobImage = imageElement({
      id: 'blob',
      src: 'blob:http://localhost/abc',
    });
    const assetImage = imageElement({
      id: 'asset',
      src: 'asset://local-image',
    });
    const project = makeProject([blobImage, assetImage]);
    const html = renderProject(project);
    const issues = validateOutlookCompatibility(project);

    expect(html).not.toContain('blob:');
    expect(html).not.toContain('asset:');
    expect(html).not.toMatch(/<img/);
    expect(getGlobalStatus(issues)).toBe('PARTIAL');
  });

  it('http esterno produce WARNING e PARTIAL', () => {
    const image = imageElement({
      src: 'http://cdn.example.com/a.png',
    });
    const project = makeProject([image]);
    const html = renderProject(project);
    const issues = validateOutlookCompatibility(project);

    expect(html).toContain('src="http://cdn.example.com/a.png"');
    expect(
      issues.some(
        issue =>
          issue.type === 'WARNING' &&
          issue.code === VALIDATION_CODES.HTTP_IMAGE_NOT_SECURE,
      ),
    ).toBe(true);
    expect(getGlobalStatus(issues)).toBe('PARTIAL');
  });

  it('relativi e protocol-relative sono coerenti tra resolver e validator', () => {
    expect(resolveAssetUrl('/images/a.png')).toBe('/images/a.png');
    expect(resolveAssetUrl('./images/a.png')).toBe('./images/a.png');
    expect(resolveAssetUrl('../images/a.png')).toBe('../images/a.png');
    expect(resolveAssetUrl('images/a.png')).toBe('images/a.png');
    expect(resolveAssetUrl('//cdn.example.com/a.png')).toBe(
      '//cdn.example.com/a.png',
    );
    expect(resolveAssetUrl(scriptUrl('alert(1)'))).toBeNull();
    expect(resolveAssetUrl('file:///etc/passwd')).toBeNull();

    const image = imageElement({ src: 'images/a.png' });
    const project = makeProject([image]);
    const html = renderProject(project);

    expect(html).toContain('src="images/a.png"');
    expect(getGlobalStatus(validateOutlookCompatibility(project))).toBe('SAFE');
  });

  it('schema immagine pericoloso resta UNSAFE', () => {
    const image = imageElement({ src: scriptUrl('alert(1)') });
    const project = makeProject([image]);
    const html = renderProject(project);
    const issues = validateOutlookCompatibility(project);

    expect(html).not.toMatch(/<img/);
    expect(
      issues.some(issue => issue.code === VALIDATION_CODES.URL_NOT_ALLOWED),
    );
    expect(getGlobalStatus(issues)).toBe('UNSAFE');
  });
});

describe('Colori Outlook — rgba/hsla approssimati a tinta solida', () => {
  it('converte il colore del testo e segnala RGBA_NOT_SUPPORTED', () => {
    const text = makeElement({
      color: 'rgba(30, 41, 59, 0.5)',
    });
    const project = makeProject([text]);
    const html = renderProject(project);
    const issues = validateOutlookCompatibility(project);

    expect(html).not.toContain('rgba(');
    expect(html).toContain('color:#1e293b');
    expect(
      issues.some(
        issue =>
          issue.type === 'WARNING' &&
          issue.code === VALIDATION_CODES.RGBA_NOT_SUPPORTED,
      ),
    ).toBe(true);
    expect(getGlobalStatus(issues)).toBe('PARTIAL');
  });

  it('converte lo sfondo pagina e segnala RGBA_NOT_SUPPORTED', () => {
    const page = makePage({ backgroundColor: 'rgba(255, 0, 0, 0.5)' });
    const project = makeProject([makeElement()], page);
    const html = renderProject(project);
    const issues = validateOutlookCompatibility(project);

    expect(html).toContain('background:#ff0000');
    expect(html).toContain('style="background-color:#ff0000;"');
    expect(
      issues.some(
        issue =>
          issue.elementId === 'project' &&
          issue.code === VALIDATION_CODES.RGBA_NOT_SUPPORTED,
      ),
    ).toBe(true);
  });

  it('le forme con glifi non emettono clip-path e passano validateHtmlString', () => {
    const shapes = ['triangle', 'star-5', 'arrow-right', 'chevron'].map(
      (shapeType, index) =>
        makeElement({
          id: `shape-${index}`,
          type: 'SHAPE',
          y: 30 + index * 80,
          width: 120,
          height: 60,
          text: '',
          fill: '#dbeafe',
          stroke: '#2563eb',
          strokeWidth: 2,
          borderStyle: 'solid',
          shapeType,
        }),
    );
    const html = renderProject(makeProject(shapes));

    expect(html).not.toContain('clip-path');
    expect(validateHtmlString(html)).toHaveLength(0);
  });

  it('forme box e pulsanti non-MSO usano td annidate e passano validateHtmlString', () => {
    const elements = [
      makeElement({
        id: 'shape-box',
        type: 'SHAPE',
        x: 20,
        y: 20,
        width: 180,
        height: 60,
        text: 'Box',
        fill: '#dbeafe',
        stroke: '#2563eb',
        strokeWidth: 2,
        borderStyle: 'solid',
        cornerRadius: 10,
        shapeType: 'rect',
      }),
      makeElement({
        id: 'shape-circle',
        type: 'SHAPE',
        x: 220,
        y: 20,
        width: 60,
        height: 60,
        text: '',
        fill: '#2563eb',
        stroke: '#2563eb',
        strokeWidth: 1,
        borderStyle: 'solid',
        shapeType: 'circle',
      }),
      makeElement({
        id: 'btn-safe',
        type: 'BUTTON',
        x: 20,
        y: 100,
        width: 200,
        height: 44,
        text: 'CTA',
        label: 'CTA',
        href: 'https://example.com/ok',
        fill: '#2563eb',
        color: '#ffffff',
        borderStyle: 'solid',
        stroke: '#0f172a',
        strokeWidth: 1,
        cornerRadius: 8,
      }),
    ];
    const html = renderProject(makeProject(elements));

    expect(html).toContain('class="lk-shape-table"');
    expect(html).toContain('class="lk-button-table"');
    expect(html).toContain(
      'background-color:#dbeafe;border-color:#2563eb;border-width:2px;border-style:solid;border-radius:10px',
    );
    expect(html).toContain('>Box</td></tr></table><!--<![endif]-->');
    expect(html).toContain('>●</div>');
    expect(html).toContain(
      'background-color:#2563eb;border-color:#0f172a;border-width:1px;border-style:solid;border-radius:8px',
    );
    expect(html).not.toContain('<div style="background-color:#dbeafe');
    expect(validateHtmlString(html)).toHaveLength(0);
  });
});

describe('QA-22 — errori di layout mappati in issue', () => {
  it('parentId cycle: report UNSAFE senza crash e senza HTML', () => {
    const first = makeElement({
      id: 'a',
      type: 'CONTAINER',
      parentId: 'b',
    });
    const second = makeElement({
      id: 'b',
      type: 'CONTAINER',
      parentId: 'a',
    });

    const result = compileExport([first, second], makePage());
    const issue = result.issues.find(
      candidate => candidate.code === VALIDATION_CODES.PARENT_CYCLE,
    );

    expect(result.html).toBe('');
    expect(result.status).toBe('UNSAFE');
    expect(issue).toMatchObject({
      elementId: 'project',
      type: 'ERROR',
      code: VALIDATION_CODES.PARENT_CYCLE,
    });
    expect(issue?.message).toMatch(/ciclo/i);
    expect(issue?.fixHint).toBeTruthy();
  });

  it('annidamento oltre il limite: CONTAINER_LIMIT_EXCEEDED visibile', () => {
    const elements: CanvasElement[] = [];
    for (let index = 0; index < 12; index += 1) {
      elements.push(
        makeElement({
          id: `container-${index}`,
          type: 'CONTAINER',
          ...(index === 0 ? {} : { parentId: `container-${index - 1}` }),
          width: 400,
          height: 200,
        }),
      );
    }

    const result = compileExport(elements, makePage());
    const issue = result.issues.find(
      candidate => candidate.code === VALIDATION_CODES.CONTAINER_LIMIT_EXCEEDED,
    );

    expect(result.html).toBe('');
    expect(result.status).toBe('UNSAFE');
    expect(issue?.type).toBe('ERROR');
    expect(issue?.fixHint).toBeTruthy();
  });

  it('mapCompileError traduce gli errori noti del layout', () => {
    expect(
      mapCompileError(new Error('Invalid project: parentId cycle detected'))
        .code,
    ).toBe(VALIDATION_CODES.PARENT_CYCLE);
    expect(
      mapCompileError(
        new Error('Layout nesting exceeds the maximum supported depth'),
      ).code,
    ).toBe(VALIDATION_CODES.CONTAINER_LIMIT_EXCEEDED);
    expect(mapCompileError(new Error('boom')).code).toBe(
      VALIDATION_CODES.COMPILE_FAILED,
    );
  });
});

describe('QA-23 — griglia calcolata sulla larghezza pagina', () => {
  it('page 800 usa 8 colonne anche con contenuti più stretti di 600', () => {
    const left = makeElement({
      id: 'left',
      x: 20,
      y: 40,
      width: 280,
      height: 40,
      text: 'LEFT',
    });
    const right = makeElement({
      id: 'right',
      x: 320,
      y: 40,
      width: 280,
      height: 40,
      text: 'RIGHT',
    });
    const page = makePage({ width: 800 });
    const project = makeProject([left, right], page);
    const layout = buildLayoutTree(project);
    const emailLayout = buildEmailLayoutTree(layout, page.width);

    expect(emailLayout[0]?.columnCount).toBe(8);
    const rowCols =
      emailLayout[0]?.rows[0]?.nodes.reduce(
        (total, node) => total + (node.colspan ?? 1),
        0,
      ) ?? 0;
    expect(rowCols).toBeLessThanOrEqual(8);
    expect(buildHtml(emailLayout, page)).toContain('width="800"');
  });

  it('usa larghezze reali, spacer e clamp alla pagina invece dei colspan', () => {
    const left = makeElement({
      id: 'left',
      x: 20,
      y: 40,
      width: 300,
      height: 40,
      text: 'LEFT',
    });
    const right = makeElement({
      id: 'right',
      x: 320,
      y: 40,
      width: 300,
      height: 40,
      text: 'RIGHT',
    });
    const layout = buildLayoutTree(makeProject([left, right]));
    const page800 = makePage({ width: 800 });
    const page600 = makePage({ width: 600 });

    const onPage800 = buildEmailLayoutTree(layout, 800);
    const onPage600 = buildEmailLayoutTree(layout, 600);

    expect(onPage800[0]?.rows[0]?.nodes.map(node => node.colspan)).toEqual([
      1, 1,
    ]);
    expect(onPage600[0]?.rows[0]?.nodes.map(node => node.colspan)).toEqual([
      1, 1,
    ]);

    const html800 = buildHtml(onPage800, page800);
    expect(html800).toContain('width="800"');
    expect(html800).toContain('<td class="lk-cell" width="300"');
    expect(html800).not.toMatch(/colspan="[2-9]/);

    const html600 = buildHtml(onPage600, page600);
    expect(html600).toContain('width="600"');
    // RIGHT (320..620) viene clampato al bordo pagina: 600 - 320 = 280,
    // sia sulla cella sia sul contenuto interno.
    expect(html600).toContain(
      '<td class="lk-cell" width="280" style="width:280px;height:40px;',
    );
    expect(html600).toContain('<div style="width:280px;height:40px;');
  });
});
