import { describe, expect, it } from 'vitest';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { normalizeFontFamily } from '../compiler/cssRules';
import { resolveAssetUrl } from '../compiler/assetResolver';
import { applyVmlFallback } from '../compiler/vmlFallback';
import {
  getGlobalStatus,
  validateHtmlString,
  validateOutlookCompatibility,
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
    rotation: 15,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: '<Ciao & amici>',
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
    cornerRadius: 8,
    imageSrc: null,
    label: 'Testo',
    ...overrides,
  };
}

function makeProject(elements: CanvasElement[]): Project {
  const page: PageSettings = {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
  const now = '2026-12-04T00:00:00.000Z';
  return {
    id: 'project-1',
    name: 'Test',
    version: 1,
    data: { elements, page, assets: [], presets: [] },
    createdAt: now,
    updatedAt: now,
  };
}

describe('Outlook compiler', () => {
  it('builds escaped table HTML and removes editor-only CSS', () => {
    const element = makeElement();
    const project = makeProject([element]);
    const layout = buildLayoutTree(project);
    const emailLayout = buildEmailLayoutTree(layout);
    const html = applyVmlFallback(buildHtml(emailLayout));

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<table role="presentation"');
    expect(html).toContain('&lt;Ciao &amp; amici&gt;');
    expect(html).not.toMatch(
      /left:|top:|transform:|pointer-events:|object-fit:/,
    );
    expect(html).not.toMatch(/display:(flex|grid)/);
    expect(html).not.toContain('position:absolute');
  });

  it('reports UNSAFE for prohibited HTML tags and flex/grid CSS', () => {
    const element = makeElement({
      id: 'unsafe-1',
      fill: '#ffffff',
      cornerRadius: 0,
      rotation: 0,
    });
    const project = makeProject([element]);
    const issues = validateOutlookCompatibility(project);
    const htmlIssues = validateHtmlString(
      '<div><table><tr><td style="display:grid"><button>CTA</button></td></tr></table></div>',
    );

    expect(htmlIssues.some(issue => issue.code === 'TAG_NOT_ALLOWED')).toBe(
      true,
    );
    // After fix: editor-only CSS (left/top/z-index/transform/opacity/pointer-events)
    // non genera più warning: il progetto con un solo elemento pulito è SAFE.
    expect(getGlobalStatus(issues)).toBe('SAFE');
    expect(getGlobalStatus([...issues, ...htmlIssues])).toBe('UNSAFE');
  });

  it('keeps multiple root elements in one table with side-by-side cells', () => {
    const left = makeElement({ id: 'left', x: 20, y: 100, text: 'LEFT' });
    const right = makeElement({ id: 'right', x: 320, y: 100, text: 'RIGHT' });
    const emailLayout = buildEmailLayoutTree(
      buildLayoutTree(makeProject([left, right])),
    );

    expect(emailLayout).toHaveLength(1);
    expect(emailLayout[0]?.rows[0]?.nodes).toHaveLength(2);
    expect(emailLayout[0]?.rows[0]?.nodes[0]?.node.id).toBe('left');
  });

  it('preserves the CSS of a populated root container', () => {
    const container = makeElement({
      id: 'container-1',
      type: 'CONTAINER',
      fill: '#ff0000',
      cornerRadius: 0,
      borderStyle: 'solid',
    });
    const child = makeElement({
      id: 'child-1',
      parentId: 'container-1',
      text: 'Figlio',
    });
    const html = buildHtml(
      buildEmailLayoutTree(buildLayoutTree(makeProject([container, child]))),
    );

    expect(html).toContain('background-color:#ff0000');
    expect(html).toContain('Figlio');
  });

  it('rejects a project with a parentId cycle instead of exporting empty HTML', () => {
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

    expect(() => buildLayoutTree(makeProject([first, second]))).toThrow(
      /cycle/i,
    );
  });

  it('uses nested container layout in the generated tree', () => {
    const container = makeElement({
      id: 'container-1',
      type: 'CONTAINER',
    });
    const child = makeElement({
      id: 'child-1',
      parentId: container.id,
      y: 50,
    });
    const project = makeProject([container, child]);

    const layout = buildLayoutTree(project);

    expect(layout).toHaveLength(1);
    expect(layout[0]?.children).toHaveLength(1);
    expect(layout[0]?.children[0]?.id).toBe('child-1');
  });

  it('excludes hidden elements and their descendants from the export', () => {
    const container = makeElement({
      id: 'container-1',
      type: 'CONTAINER',
      visible: false,
    });
    const child = makeElement({
      id: 'child-1',
      parentId: 'container-1',
      text: 'Segreto',
    });
    const html = applyVmlFallback(
      buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([container, child]))),
      ),
    );

    expect(html).not.toContain('Segreto');
  });

  it('does not leak the element id for an empty container', () => {
    const container = makeElement({
      id: 'empty-container',
      type: 'CONTAINER',
      text: '',
    });
    const html = applyVmlFallback(
      buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([container]))),
      ),
    );

    expect(html).not.toContain('empty-container');
  });

  it('escapes quotes in style and src values (attribute injection)', () => {
    const text = makeElement({
      color: 'red" onmouseover="alert(1)',
      rotation: 0,
    });
    const image = makeElement({
      id: 'image-1',
      type: 'IMAGE',
      src: 'x" onerror="alert(1)',
      imageSrc: null,
      alt: '',
      rotation: 0,
      cornerRadius: 0,
    });
    const html = applyVmlFallback(
      buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([text, image]))),
      ),
    );

    expect(html).not.toContain('" onmouseover="');
    expect(html).not.toContain('" onerror="');
    expect(html).toContain('&quot;');
  });

  it('applies VML to nested tables without breaking the td structure', () => {
    const container = makeElement({
      id: 'container-1',
      type: 'CONTAINER',
      cornerRadius: 8,
    });
    const child = makeElement({
      id: 'child-1',
      parentId: 'container-1',
      text: 'Ciao',
      cornerRadius: 8,
    });
    const html = applyVmlFallback(
      buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([container, child]))),
      ),
    );

    const openTd = html.match(/<td\b/g)?.length ?? 0;
    const closeTd = html.match(/<\/td>/g)?.length ?? 0;
    expect(openTd).toBe(closeTd);
    expect(html).toContain('v:roundrect');
    expect(html).toContain('<!--[if !mso]><!-->');
    expect(html).toContain('<!--<![endif]-->');
  });

  it('uses imageSrc when src is absent and honors export page settings', () => {
    const image = makeElement({
      id: 'image-1',
      type: 'IMAGE',
      imageSrc: 'asset://image-1',
    });
    const project = makeProject([image]);
    project.data.page.width = 720;
    project.data.page.backgroundColor = '#123456';

    const layout = buildLayoutTree(project);
    expect(layout[0]?.src).toBe('asset://image-1');

    const html = buildHtml(buildEmailLayoutTree(layout), project.data.page);
    expect(html).toContain('width="720"');
    expect(html).toContain('background:#123456');
  });

  describe('resolveAssetUrl (decisione D3)', () => {
    it('restituisce http/https e percorsi relativi così come sono', () => {
      expect(resolveAssetUrl('https://example.com/img.png')).toBe(
        'https://example.com/img.png',
      );
      expect(resolveAssetUrl('http://example.com/img.png')).toBe(
        'http://example.com/img.png',
      );
      expect(resolveAssetUrl('/assets/img.png')).toBe('/assets/img.png');
      expect(resolveAssetUrl('./assets/img.png')).toBe('./assets/img.png');
      expect(resolveAssetUrl('../assets/img.png')).toBe('../assets/img.png');
    });

    it('restituisce null per blob:/asset:/data URI e valori vuoti', () => {
      expect(resolveAssetUrl('blob:http://localhost/abc-123')).toBeNull();
      expect(resolveAssetUrl('asset://local-image')).toBeNull();
      expect(resolveAssetUrl('data:image/png;base64,abc')).toBeNull();
      expect(resolveAssetUrl('')).toBeNull();
    });
  });

  describe('export HTML — sicurezza asset e layout (chunk E)', () => {
    it('non emette display:block sulle celle <td>', () => {
      const text = makeElement({ id: 't1', x: 20, y: 30, text: 'Ciao' });
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([text]))),
      );

      const tdOpenRegex = /<td\b[^>]*>/g;
      let match: RegExpExecArray | null = null;
      while ((match = tdOpenRegex.exec(html)) !== null) {
        expect(match[0]).not.toMatch(/display\s*:\s*block/i);
      }
    });

    it('mantiene celle affiancate nella stessa riga (stessa tr)', () => {
      const left = makeElement({ id: 'left', x: 20, y: 100, text: 'LEFT' });
      const right = makeElement({ id: 'right', x: 320, y: 100, text: 'RIGHT' });
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([left, right]))),
      );

      const trRegex = /<tr>([\s\S]*?)<\/tr>/g;
      let match: RegExpExecArray | null = null;
      let sameRow = false;
      while ((match = trRegex.exec(html)) !== null) {
        if (match[1]?.includes('LEFT') && match[1]?.includes('RIGHT')) {
          sameRow = true;
          break;
        }
      }
      expect(sameRow).toBe(true);
    });

    it("non include blob:/asset: nell'HTML esportato per asset locali", () => {
      const blobImage = makeElement({
        id: 'img-blob',
        type: 'IMAGE',
        src: 'blob:http://localhost/abc-123',
        imageSrc: null,
        rotation: 0,
        cornerRadius: 0,
      });
      const assetImage = makeElement({
        id: 'img-asset',
        type: 'IMAGE',
        src: 'asset://local-image',
        imageSrc: null,
        rotation: 0,
        cornerRadius: 0,
      });
      const html = buildHtml(
        buildEmailLayoutTree(
          buildLayoutTree(makeProject([blobImage, assetImage])),
        ),
      );

      expect(html).not.toContain('blob:');
      expect(html).not.toContain('asset:');
      expect(html).not.toMatch(/<img[^>]*src=/);
    });

    it('conserva URL http/https esterni invariati', () => {
      const image = makeElement({
        id: 'img-remote',
        type: 'IMAGE',
        src: 'https://example.com/image.png',
        imageSrc: null,
        rotation: 0,
        cornerRadius: 0,
      });
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([image]))),
      );

      expect(html).toContain('src="https://example.com/image.png"');
    });

    it('non renderizza immagine senza src e il validator segnala ERRORE', () => {
      const image = makeElement({
        id: 'img-no-src',
        type: 'IMAGE',
        imageSrc: null,
        rotation: 0,
        cornerRadius: 0,
      });
      const project = makeProject([image]);
      const html = buildHtml(buildEmailLayoutTree(buildLayoutTree(project)));

      expect(html).not.toMatch(/<img/);

      const issues = validateOutlookCompatibility(project);
      expect(
        issues.some(
          i => i.type === 'ERROR' && i.code === 'ASSET_URL_NOT_RESOLVABLE',
        ),
      ).toBe(true);
      expect(getGlobalStatus(issues)).toBe('UNSAFE');
    });

    it("include conditional commenti MSO e doctype nell'export", () => {
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([]))),
      );

      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<!--[if mso]>');
      expect(html).toContain('<![endif]-->');
    });

    it('include VML su elementi con border-radius dopo applyVmlFallback', () => {
      const container = makeElement({
        id: 'container-1',
        type: 'CONTAINER',
        cornerRadius: 8,
      });
      const html = applyVmlFallback(
        buildHtml(
          buildEmailLayoutTree(buildLayoutTree(makeProject([container]))),
        ),
      );

      expect(html).toContain('v:roundrect');
      expect(html).toContain('<!--[if !mso]><!-->');
      expect(html).toContain('<!--<![endif]-->');
    });

    it('testo lungo/overflow non rompe la struttura tabellare', () => {
      const longText = 'A'.repeat(1000);
      const text = makeElement({
        id: 't-long',
        text: longText,
        rotation: 0,
        cornerRadius: 0,
      });
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([text]))),
      );

      expect(html).toContain(longText);
      expect((html.match(/<table/g) || []).length).toBe(
        (html.match(/<\/table>/g) || []).length,
      );
      expect((html.match(/<tr/g) || []).length).toBe(
        (html.match(/<\/tr>/g) || []).length,
      );
      expect((html.match(/<td/g) || []).length).toBe(
        (html.match(/<\/td>/g) || []).length,
      );
    });

    it('renderizza container annidati come tabelle annidate', () => {
      const outer = makeElement({
        id: 'outer',
        type: 'CONTAINER',
        rotation: 0,
        cornerRadius: 0,
      });
      const inner = makeElement({
        id: 'inner',
        type: 'CONTAINER',
        parentId: 'outer',
        rotation: 0,
        cornerRadius: 0,
      });
      const child = makeElement({
        id: 'child',
        parentId: 'inner',
        text: 'Nipote',
        rotation: 0,
        cornerRadius: 0,
      });
      const html = buildHtml(
        buildEmailLayoutTree(
          buildLayoutTree(makeProject([outer, inner, child])),
        ),
      );

      expect(html).toContain('Nipote');
      expect((html.match(/<table/g) || []).length).toBeGreaterThanOrEqual(2);
    });

    it('roundtrip: canvas → export preserva posizioni e proprietà supportate', () => {
      const left = makeElement({
        id: 'left',
        x: 20,
        y: 100,
        width: 150,
        height: 80,
        text: 'LEFT',
        zIndex: 0,
        rotation: 0,
        cornerRadius: 0,
      });
      const right = makeElement({
        id: 'right',
        x: 320,
        y: 100,
        width: 150,
        height: 80,
        text: 'RIGHT',
        zIndex: 1,
        rotation: 0,
        cornerRadius: 0,
      });

      const project = makeProject([left, right]);
      const layout = buildLayoutTree(project);
      const emailLayout = buildEmailLayoutTree(layout);
      const html = buildHtml(emailLayout, project.data.page);

      // Albero di layout: due root, stesso y (affiancati)
      expect(layout).toHaveLength(2);
      expect(layout.find(n => n.id === 'left')?.x).toBe(20);
      expect(layout.find(n => n.id === 'left')?.y).toBe(100);
      expect(layout.find(n => n.id === 'right')?.x).toBe(320);
      expect(layout.find(n => n.id === 'right')?.y).toBe(100);

      // Email layout tree: stessa riga per elementi affiancati
      expect(emailLayout).toHaveLength(1);
      expect(emailLayout[0]?.rows[0]?.nodes).toHaveLength(2);
      expect(emailLayout[0]?.rows[0]?.nodes.map(n => n.node.id)).toEqual([
        'left',
        'right',
      ]);

      // HTML: entrambe le celle nella stessa tr
      const trRegex = /<tr>([\s\S]*?)<\/tr>/g;
      let match: RegExpExecArray | null = null;
      let sameRow = false;
      while ((match = trRegex.exec(html)) !== null) {
        if (match[1]?.includes('LEFT') && match[1]?.includes('RIGHT')) {
          sameRow = true;
          break;
        }
      }
      expect(sameRow).toBe(true);

      // Nessun display:block sulle celle
      expect(html).not.toMatch(/<td[^>]*display\s*:\s*block/i);
    });

    it("preserva posizioni x/y e affiancamento nell'albero email (regressione)", () => {
      const a = makeElement({
        id: 'a',
        x: 10,
        y: 50,
        width: 100,
        height: 40,
        text: 'A',
      });
      const b = makeElement({
        id: 'b',
        x: 150,
        y: 50,
        width: 100,
        height: 40,
        text: 'B',
      });
      const c = makeElement({
        id: 'c',
        x: 10,
        y: 120,
        width: 100,
        height: 40,
        text: 'C',
      });

      const layout = buildLayoutTree(makeProject([a, b, c]));
      const emailLayout = buildEmailLayoutTree(layout);

      // Posizioni preservate nei nodi di layout
      expect(layout.find(n => n.id === 'a')?.x).toBe(10);
      expect(layout.find(n => n.id === 'a')?.y).toBe(50);
      expect(layout.find(n => n.id === 'b')?.x).toBe(150);
      expect(layout.find(n => n.id === 'b')?.y).toBe(50);
      expect(layout.find(n => n.id === 'c')?.y).toBe(120);

      // a e b affiancati (stessa y, stessa riga), c su riga diversa
      expect(emailLayout[0]?.rows).toHaveLength(2);
      expect(emailLayout[0]?.rows[0]?.nodes.map(n => n.node.id)).toEqual([
        'a',
        'b',
      ]);
      expect(emailLayout[0]?.rows[1]?.nodes.map(n => n.node.id)).toEqual(['c']);
    });
  });

  describe('export HTML — ottimizzazione Outlook Desktop (chunk 1)', () => {
    it('shell html con lang, namespace VML/Word, meta e text-size-adjust', () => {
      const project = makeProject([]);
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(project), project.data.page.width),
        project.data.page,
      );

      expect(html).toContain(
        '<html lang="it" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">',
      );
      expect(html).toContain(
        '<meta http-equiv="X-UA-Compatible" content="IE=edge" />',
      );
      expect(html).toContain(
        '<meta name="color-scheme" content="light only" />',
      );
      expect(html).toContain(
        '<meta name="supported-color-schemes" content="light only" />',
      );
      expect(html).toContain('-webkit-text-size-adjust:100%');
      expect(html).toContain('-ms-text-size-adjust:100%');
      expect(html).toContain('width:100% !important');
      expect(html).toContain(
        'td { font-family: Arial, Helvetica, sans-serif; }',
      );

      const htmlIssues = validateHtmlString(html);
      expect(
        htmlIssues.filter(issue => issue.code === 'ATTRIBUTE_NOT_ALLOWED'),
      ).toHaveLength(0);
    });

    it('rimuove display da table/td ma lo mantiene sulle immagini', () => {
      const container = makeElement({
        id: 'container-1',
        type: 'CONTAINER',
        rotation: 0,
        cornerRadius: 0,
      });
      const child = makeElement({
        id: 'child-1',
        parentId: 'container-1',
        text: 'Figlio',
        rotation: 0,
        cornerRadius: 0,
      });
      const image = makeElement({
        id: 'image-1',
        type: 'IMAGE',
        src: 'https://cdn.example.com/a.png',
        alt: 'A',
        x: 320,
        rotation: 0,
        cornerRadius: 0,
      });
      const project = makeProject([container, child, image]);
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(project), project.data.page.width),
        project.data.page,
      );

      for (const tag of html.match(/<table\b[^>]*>/g) ?? []) {
        expect(tag).not.toMatch(/display\s*:/i);
      }
      for (const tag of html.match(/<td\b[^>]*>/g) ?? []) {
        expect(tag).not.toMatch(/display\s*:/i);
      }
      expect(html).toMatch(/<img[^>]*style="[^"]*display:block/i);
    });

    it('emette width/height/border numerici sulle immagini', () => {
      const image = makeElement({
        id: 'image-1',
        type: 'IMAGE',
        src: 'https://cdn.example.com/promo.png',
        alt: 'Promo',
        width: 123.6,
        height: 77.4,
        rotation: 0,
        cornerRadius: 0,
      });
      const project = makeProject([image]);
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(project), project.data.page.width),
        project.data.page,
      );

      expect(html).toContain(
        'src="https://cdn.example.com/promo.png" alt="Promo" width="124" height="77" border="0"',
      );
    });

    it('normalizza i font whitelist nello stack completo', () => {
      expect(normalizeFontFamily('Arial')).toBe('Arial, Helvetica, sans-serif');
      expect(normalizeFontFamily('Calibri')).toBe(
        'Calibri, Carlito, sans-serif',
      );
      expect(normalizeFontFamily('Verdana')).toBe(
        'Verdana, Geneva, sans-serif',
      );
      expect(normalizeFontFamily('Tahoma')).toBe('Tahoma, Verdana, sans-serif');
      expect(normalizeFontFamily('Georgia')).toBe(
        "Georgia, 'Times New Roman', serif",
      );
      expect(normalizeFontFamily("'Trebuchet MS'")).toBe(
        "'Trebuchet MS', Tahoma, sans-serif",
      );
      expect(normalizeFontFamily('Times New Roman')).toBe(
        "'Times New Roman', Times, serif",
      );
      expect(normalizeFontFamily('Arial, sans-serif')).toBe(
        'Arial, sans-serif',
      );

      const text = makeElement({ rotation: 0, cornerRadius: 0 });
      const project = makeProject([text]);
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(project), project.data.page.width),
        project.data.page,
      );
      expect(html).toContain('font-family:Arial, Helvetica, sans-serif');
      expect(html).not.toMatch(/font-family:Arial;/);
    });

    it('converte line-height in px con mso-line-height-rule per testo e bottoni', () => {
      const text = makeElement({
        id: 'text-1',
        rotation: 0,
        cornerRadius: 0,
        fontSize: 16,
        lineHeight: 1.5,
      });
      const button = makeElement({
        id: 'button-1',
        type: 'BUTTON',
        x: 260,
        rotation: 0,
        cornerRadius: 0,
        text: 'CTA',
        label: 'CTA',
        href: 'https://example.com',
      });
      const project = makeProject([text, button]);
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(project), project.data.page.width),
        project.data.page,
      );

      expect(html).toContain('line-height:24px');
      expect(html).toContain('mso-line-height-rule:exactly');
    });

    it('converte rgba/hsla in tinta solida e il validator emette WARNING', () => {
      const text = makeElement({
        id: 'text-rgba',
        rotation: 0,
        cornerRadius: 0,
        color: 'rgba(30, 41, 59, 0.5)',
      });
      const project = makeProject([text]);
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(project), project.data.page.width),
        project.data.page,
      );

      expect(html).not.toContain('rgba(');
      expect(html).toContain('color:#1e293b');

      const issues = validateOutlookCompatibility(project);
      expect(
        issues.some(
          issue =>
            issue.code === 'RGBA_NOT_SUPPORTED' && issue.type === 'WARNING',
        ),
      ).toBe(true);
    });
  });

  describe('export HTML — ottimizzazione Outlook Desktop (chunk 2 — bottoni VML)', () => {
    const scriptUrl = (payload: string): string => `java${'script:'}${payload}`;

    function renderHtml(elements: CanvasElement[]): string {
      const project = makeProject(elements);
      return applyVmlFallback(
        buildHtml(
          buildEmailLayoutTree(
            buildLayoutTree(project),
            project.data.page.width,
          ),
          project.data.page,
        ),
      );
    }

    function makeButton(overrides: Partial<CanvasElement> = {}): CanvasElement {
      return makeElement({
        id: 'cta-1',
        type: 'BUTTON',
        x: 20,
        y: 20,
        width: 200,
        height: 50,
        rotation: 0,
        cornerRadius: 10,
        fill: '#2563eb',
        color: '#ffffff',
        textAlign: 'left',
        text: 'Acquista',
        label: 'Acquista',
        href: 'https://example.com/buy',
        ...overrides,
      });
    }

    it('emette il pattern bulletproof MSO e il fallback inline-block', () => {
      const html = renderHtml([
        makeButton({ text: 'Acquista & paga', label: 'Acquista & paga' }),
      ]);

      const roundrect = html.match(/<v:roundrect\b[^>]*>/)?.[0] ?? '';
      expect(roundrect).toContain('href="https://example.com/buy"');
      expect(roundrect).toContain(
        'style="height:50px;v-text-anchor:middle;width:200px"',
      );
      expect(roundrect).toContain('arcsize="20%"');
      expect(roundrect).toContain('stroke="f"');
      expect(roundrect).toContain('fillcolor="#2563eb"');
      expect(html).toContain('<w:anchorlock/>');
      expect(html).toContain(
        '<div style="text-align:center;color:#ffffff;font-family:Arial, Helvetica, sans-serif;font-size:16px;font-weight:normal;line-height:50px;mso-line-height-rule:exactly">Acquista &amp; paga</div>',
      );

      const anchor =
        html.match(/<a\b[^>]*>Acquista &amp; paga<\/a>/)?.[0] ?? '';
      expect(anchor).toContain('href="https://example.com/buy"');
      expect(anchor).toContain('display:inline-block');
      expect(anchor).toContain('line-height:50px');
      expect(anchor).toContain('mso-line-height-rule:exactly');
      expect(anchor).toContain('width:200px');
      expect(anchor).toContain('text-align:center');
      expect(anchor).toContain('text-decoration:none');
      expect(anchor).toContain('background-color:#2563eb');
      expect(anchor).toContain('border-radius:10px');
    });

    it('emette line-height px e mso-line-height-rule nel bottone isolato', () => {
      const html = renderHtml([makeButton()]);

      expect(html.match(/<v:roundrect\b/g) ?? []).toHaveLength(1);

      const roundrect =
        html.match(/<v:roundrect\b[\s\S]*?<\/v:roundrect>/)?.[0] ?? '';
      expect(roundrect).toContain('line-height:50px');
      expect(roundrect).toContain('mso-line-height-rule:exactly');

      const anchor = html.match(/<a\b[^>]*>Acquista<\/a>/)?.[0] ?? '';
      expect(anchor).toContain('line-height:50px');
      expect(anchor).toContain('mso-line-height-rule:exactly');

      // Anche la cella del bottone usa px espliciti: 1.2 * 16px = 19px.
      expect(html).toContain('line-height:19px');
      expect(html).not.toMatch(/line-height:1\.2(?:;|")/);
    });

    it('neutralizza javascript: sia nel VML sia nel fallback', () => {
      const html = renderHtml([makeButton({ href: scriptUrl('alert(1)') })]);

      expect(html.toLowerCase()).not.toContain(scriptUrl('').toLowerCase());
      const roundrect = html.match(/<v:roundrect\b[^>]*>/)?.[0] ?? '';
      expect(roundrect).toContain('href="#"');
      expect(html.match(/<a href="#"/g)).toHaveLength(1);
      expect(
        validateHtmlString(html).filter(
          issue => issue.code === 'URL_NOT_ALLOWED',
        ),
      ).toHaveLength(0);
    });

    it('usa stroke="f" senza bordo e stroke="t" quando il bordo è presente', () => {
      const plain = renderHtml([makeButton()]);
      expect(plain.match(/<v:roundrect\b[^>]*>/)?.[0]).toContain('stroke="f"');

      const bordered = renderHtml([
        makeButton({
          borderStyle: 'solid',
          stroke: '#0f172a',
          strokeWidth: 1,
        }),
      ]);
      const roundrect = bordered.match(/<v:roundrect\b[^>]*>/)?.[0] ?? '';
      expect(roundrect).toContain('stroke="t"');
      expect(roundrect).toContain('strokecolor="#0f172a"');
      expect(roundrect).toContain('strokeweight="1px"');
    });

    it('non avvolge la td del bottone in un secondo roundrect', () => {
      const html = renderHtml([makeButton()]);

      expect(html.match(/<v:roundrect\b/g) ?? []).toHaveLength(1);
      expect(html).toContain('<w:anchorlock/>');
      expect(html).toContain('href="https://example.com/buy"');
    });

    it('emette un solo roundrect per container e nessuna dimensione percentuale', () => {
      const container = makeElement({
        id: 'container-1',
        type: 'CONTAINER',
        width: 300,
        height: 120,
        cornerRadius: 12,
        fill: '#f1f5f9',
        rotation: 0,
      });
      const child = makeElement({
        id: 'child-1',
        parentId: 'container-1',
        width: 200,
        height: 40,
        cornerRadius: 0,
        rotation: 0,
        text: 'Dentro',
      });
      const html = renderHtml([container, child]);

      expect(html.match(/<v:roundrect\b/g) ?? []).toHaveLength(1);
      for (const tag of html.match(/<v:(?:roundrect|rect)\b[^>]*>/g) ?? []) {
        expect(tag).not.toMatch(/(?:width|height)\s*:\s*100%/i);
      }

      // Div del textbox e tabella annidata non duplicano i visual del VML.
      const textboxDiv = html.match(/<div style="([^"]*)"><table/)?.[1] ?? '';
      expect(textboxDiv).not.toBe('');
      expect(textboxDiv).not.toMatch(/background/i);
      expect(textboxDiv).not.toMatch(/border-radius/i);
      const innerTableStyle =
        html.match(/<div style="[^"]*"><table[^>]*style="([^"]*)"/)?.[1] ?? '';
      expect(innerTableStyle).not.toBe('');
      expect(innerTableStyle).not.toMatch(/background/i);
      expect(innerTableStyle).not.toMatch(/border(?:-|:)/i);
    });

    it('salta il VML quando width/height non sono px espliciti', () => {
      const percent = applyVmlFallback(
        '<table><tr><td style="border-radius:8px;width:100%;height:100%">X</td></tr></table>',
      );
      expect(percent).not.toContain('v:roundrect');

      const missing = applyVmlFallback(
        '<table><tr><td style="border-radius:8px">Y</td></tr></table>',
      );
      expect(missing).not.toContain('v:roundrect');
    });
  });

  describe('export HTML — responsive Outlook Mobile (chunk 3)', () => {
    function renderResponsiveHtml(elements: CanvasElement[]): string {
      const project = makeProject(elements);
      return applyVmlFallback(
        buildHtml(
          buildEmailLayoutTree(
            buildLayoutTree(project),
            project.data.page.width,
          ),
          project.data.page,
        ),
      );
    }

    it('aggiunge classi stabili lk-* a container, righe, celle e immagini', () => {
      const container = makeElement({
        id: 'container-1',
        type: 'CONTAINER',
        rotation: 0,
        cornerRadius: 0,
      });
      const child = makeElement({
        id: 'child-1',
        parentId: 'container-1',
        text: 'Dentro',
        rotation: 0,
        cornerRadius: 0,
      });
      const image = makeElement({
        id: 'image-1',
        type: 'IMAGE',
        x: 320,
        src: 'https://cdn.example.com/promo.png',
        alt: 'Promo',
        rotation: 0,
        cornerRadius: 0,
      });
      const html = renderResponsiveHtml([container, child, image]);

      // Container pagina (shell) e container annidato.
      expect(html).toMatch(/<table[^>]*width="600"[^>]*class="lk-container"/);
      expect(html.match(/class="lk-container"/g) ?? []).toHaveLength(2);
      expect(html).toContain('class="lk-row"');
      expect(html).toContain('class="lk-cell"');
      expect(html).toMatch(/<img[^>]*class="lk-img"/);
    });

    it('emette la media query mobile dentro il conditional non-MSO', () => {
      const html = renderResponsiveHtml([]);

      expect(html).toMatch(
        /<!--\[if !mso\]><!-->\s*<style>[\s\S]*?@media only screen and \(max-width: 620px\) \{[\s\S]*?<\/style>\s*<!--<!\[endif\]-->/,
      );
      expect(html).toContain('.lk-container { width: 100% !important; }');
      expect(html).toContain(
        '.lk-row > td, .lk-cell { display: block !important; width: 100% !important; box-sizing: border-box; }',
      );
      expect(html).toContain(
        '.lk-img { width: 100% !important; height: auto !important; }',
      );
    });

    it('non aggiunge display statico a table/td fuori dalla media query', () => {
      const left = makeElement({ id: 'left', x: 20, y: 100, text: 'LEFT' });
      const right = makeElement({ id: 'right', x: 320, y: 100, text: 'RIGHT' });
      const image = makeElement({
        id: 'image-1',
        type: 'IMAGE',
        x: 20,
        y: 220,
        src: 'https://cdn.example.com/a.png',
        alt: 'A',
      });
      const html = renderResponsiveHtml([left, right, image]);

      for (const tag of html.match(/<table\b[^>]*>/g) ?? []) {
        expect(tag).not.toMatch(/display\s*:/i);
      }
      for (const tag of html.match(/<td\b[^>]*>/g) ?? []) {
        expect(tag).not.toMatch(/display\s*:/i);
      }

      // Ogni `display` nei blocchi <style> deve stare nella media query.
      const styleBlocks = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(
        match => match[1] ?? '',
      );
      expect(styleBlocks.length).toBeGreaterThan(0);
      const mediaQuery = /@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/;
      for (const css of styleBlocks) {
        expect(css.replace(mediaQuery, '')).not.toMatch(/\bdisplay\s*:/i);
      }
    });

    it('le classi lk-* passano il validator e non alterano gli attributi immagine', () => {
      const image = makeElement({
        id: 'image-1',
        type: 'IMAGE',
        src: 'https://cdn.example.com/promo.png',
        alt: 'Promo',
        width: 120,
        height: 80,
      });
      const html = renderResponsiveHtml([image]);

      expect(html).toContain(
        'width="120" height="80" border="0" class="lk-img"',
      );
      expect(
        validateHtmlString(html).filter(
          issue => issue.code === 'ATTRIBUTE_NOT_ALLOWED',
        ),
      ).toHaveLength(0);
    });
  });

  describe('export HTML — dark mode off e Office settings (chunk 4)', () => {
    function renderChunk4Html(elements: CanvasElement[] = []): string {
      const project = makeProject(elements);
      return applyVmlFallback(
        buildHtml(
          buildEmailLayoutTree(
            buildLayoutTree(project),
            project.data.page.width,
          ),
          project.data.page,
        ),
      );
    }

    it('dichiara light only nei meta e color-scheme only light nel CSS', () => {
      const html = renderChunk4Html();

      expect(html).toContain(
        '<meta name="color-scheme" content="light only" />',
      );
      expect(html).toContain(
        '<meta name="supported-color-schemes" content="light only" />',
      );
      expect(html.match(/name="color-scheme"/g) ?? []).toHaveLength(1);
      expect(html.match(/name="supported-color-schemes"/g) ?? []).toHaveLength(
        1,
      );
      expect(html).toContain(':root { color-scheme: only light; }');
    });

    it('non emette alcun handler prefers-color-scheme dark', () => {
      const html = renderChunk4Html();

      expect(html).not.toMatch(/prefers-color-scheme\s*:\s*dark/i);
      expect(html).not.toContain('@media (prefers-color-scheme');
    });

    it('imposta OfficeDocumentSettings/PixelsPerInch 96 nel conditional MSO', () => {
      const html = renderChunk4Html();
      const msoBlock =
        html.match(/<!--\[if mso\]>([\s\S]*?)<!\[endif\]-->/)?.[1] ?? '';

      // Snippet canonico Microsoft/Litmus: OfficeDocumentSettings dentro
      // <xml>, altrimenti Outlook Desktop può ignorare i 96 DPI.
      expect(msoBlock).toMatch(
        /<xml>\s*<o:OfficeDocumentSettings>[\s\S]*?<o:AllowPNG\/>[\s\S]*?<o:PixelsPerInch>96<\/o:PixelsPerInch>[\s\S]*?<\/o:OfficeDocumentSettings>\s*<\/xml>/,
      );
      expect(msoBlock).toContain('<o:OfficeDocumentSettings>');
      expect(msoBlock).toContain('<o:AllowPNG/>');
      expect(msoBlock).toContain('<o:PixelsPerInch>96</o:PixelsPerInch>');
      expect(msoBlock).toContain('</o:OfficeDocumentSettings>');

      // <xml> esiste una sola volta e solo dentro il conditional MSO.
      expect(html.match(/<xml>/g) ?? []).toHaveLength(1);
      expect(html.match(/<\/xml>/g) ?? []).toHaveLength(1);
      expect(msoBlock.match(/<xml>/g) ?? []).toHaveLength(1);

      // Fuori dai conditional MSO non restano costrutti Office né <xml>.
      const withoutMso = html.replace(
        /<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g,
        '',
      );
      expect(withoutMso).not.toMatch(
        /o:(?:OfficeDocumentSettings|AllowPNG|PixelsPerInch)/i,
      );
      expect(withoutMso).not.toMatch(/<\/?xml\b/i);
    });

    it('il validator non produce falsi positivi sui conditional MSO', () => {
      const html = renderChunk4Html();
      const issues = validateHtmlString(html);

      expect(
        issues.filter(issue => issue.code === 'TAG_NOT_ALLOWED'),
      ).toHaveLength(0);
      expect(
        issues.filter(issue => issue.code === 'ATTRIBUTE_NOT_ALLOWED'),
      ).toHaveLength(0);
    });

    it('whitelist xml: <xml> passa, i tag sconosciuti restano vietati', () => {
      const msoOnly = validateHtmlString(
        '<html><head><!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]--></head><body></body></html>',
      );
      expect(
        msoOnly.filter(issue => issue.code === 'TAG_NOT_ALLOWED'),
      ).toHaveLength(0);

      const unknown = validateHtmlString(
        '<html><body><xml><unknown/></xml></body></html>',
      );
      expect(unknown.some(issue => issue.code === 'TAG_NOT_ALLOWED')).toBe(
        true,
      );
    });
  });
});
