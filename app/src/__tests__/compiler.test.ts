import { describe, expect, it } from 'vitest';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { normalizeFontFamily } from '../compiler/cssRules';
import { resolveAssetUrl } from '../compiler/assetResolver';
import { applyVmlFallback } from '../compiler/vmlFallback';
import { buildShapeCssFallback } from '../compiler/shapeVml';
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

  it('conserva lo sfondo pagina sul wrapper esterno per Outlook.com', () => {
    const project = makeProject([makeElement()]);
    const page = { ...project.data.page, backgroundColor: '#0f172a' };
    const html = buildHtml(
      buildEmailLayoutTree(buildLayoutTree(project)),
      page,
    );

    expect(html).toContain(
      '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0f172a;">',
    );
    expect(html).toContain(
      '<td align="center" valign="top" style="background-color:#0f172a;">',
    );
    expect(html).toContain('background:#0f172a;');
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

      const trRegex = /<tr class="lk-row">([\s\S]*?)<\/tr>/g;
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

    it('emette una tabella separata per ogni riga preservando spacer e width', () => {
      const title = makeElement({
        id: 'title',
        x: 40,
        y: 20,
        width: 520,
        height: 40,
        rotation: 0,
        cornerRadius: 0,
        text: 'Titolo',
      });
      const img2 = makeElement({
        id: 'img-2',
        type: 'IMAGE',
        x: 40,
        y: 100,
        width: 240,
        height: 120,
        rotation: 0,
        cornerRadius: 0,
        src: 'https://cdn.example.com/immagine-2.png',
        alt: 'IMMAGINE 2',
      });
      const img3 = makeElement({
        id: 'img-3',
        type: 'IMAGE',
        x: 320,
        y: 100,
        width: 240,
        height: 120,
        rotation: 0,
        cornerRadius: 0,
        src: 'https://cdn.example.com/immagine-3.png',
        alt: 'IMMAGINE 3',
      });
      const buttonLeft = makeElement({
        id: 'btn-left',
        type: 'BUTTON',
        x: 40,
        y: 260,
        width: 260,
        height: 40,
        rotation: 0,
        cornerRadius: 0,
        href: 'https://example.com',
        text: 'Apri example.com',
      });
      const buttonRight = makeElement({
        id: 'btn-right',
        type: 'BUTTON',
        x: 320,
        y: 260,
        width: 240,
        height: 40,
        rotation: 0,
        cornerRadius: 0,
        href: 'mailto:test@example.com',
        text: 'Scrivi una email',
      });

      const html = buildHtml(
        buildEmailLayoutTree(
          buildLayoutTree(
            makeProject([title, img2, img3, buttonLeft, buttonRight]),
          ),
        ),
      );

      // Ogni tabella-riga contiene esattamente una <tr> (riga celle o spacer).
      const rowTables = [
        ...html.matchAll(
          /<table role="presentation"[^>]*class="lk-row-table">([\s\S]*?)<\/table>/g,
        ),
      ];
      expect(rowTables).toHaveLength(6);
      for (const match of rowTables) {
        const inner = match[1] ?? '';
        // Le celle possono contenere tabelle annidate (es. pulsanti): qui
        // conta che ogni tabella-riga abbia una sola riga lk-row/spacer.
        expect(
          (inner.match(/<tr class="(?:lk-row|lk-spacer-row)">/g) ?? []).length,
        ).toBe(1);
        expect(inner).toMatch(/<tr class="(?:lk-row|lk-spacer-row)">/);
      }

      // Le tabelle-riga consecutive non hanno whitespace/newline tra loro.
      expect(html).not.toMatch(/<\/table>\s+<table[^>]*class="lk-row-table"/);

      // Righe con strutture diverse restano tabelle indipendenti: banner/titolo
      // 40+520+40, immagini 40+240+40+240+40, pulsanti 40+260+40+240+40.
      expect(html).toContain('<td class="lk-cell" width="520"');
      expect(html).toContain('<td class="lk-cell" width="240"');
      expect(html).toContain('<td class="lk-cell" width="260"');
      const rowTableTags =
        html.match(/<table[^>]*class="lk-row-table"[^>]*>/g) ?? [];
      expect(rowTableTags.length).toBeGreaterThan(0);
      for (const tag of rowTableTags) {
        expect(tag).toMatch(/width="600"/);
      }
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

    describe('fallback VML forme complesse in Outlook Desktop', () => {
      function makeShape(
        shapeType: string,
        overrides: Partial<CanvasElement> = {},
      ): CanvasElement {
        return makeElement({
          id: `shape-${shapeType}`,
          type: 'SHAPE',
          x: 20,
          y: 20,
          width: 160,
          height: 80,
          text: '',
          rotation: 0,
          fill: '#dbeafe',
          stroke: '#2563eb',
          strokeWidth: 2,
          borderStyle: 'solid',
          cornerRadius: 0,
          shapeType,
          ...overrides,
        });
      }

      function renderShapes(elements: CanvasElement[]): string {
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

      function shapeVmlTag(html: string, tag: string): string {
        return html.match(new RegExp(`<v:${tag}\\b[^>]*>`))?.[0] ?? '';
      }

      it('circle, ellipse e seal usano v:oval e la td resta solo layout', () => {
        for (const shapeType of ['circle', 'ellipse', 'seal']) {
          const html = renderShapes([makeShape(shapeType)]);
          const oval = shapeVmlTag(html, 'oval');
          expect(oval).toContain('style="width:160px;height:80px;"');
          expect(oval).toContain('fillcolor="#dbeafe"');
          expect(oval).toContain('stroked="true"');
          expect(html.match(/<v:oval\b/g) ?? []).toHaveLength(1);
          expect(html).not.toContain('<v:roundrect');

          const td = html.match(/<td class="lk-cell"[^>]*>/)?.[0] ?? '';
          expect(td).toContain('style="width:160px;height:80px"');
          expect(td).not.toMatch(/background|border|radius|color|font/i);
        }
      });

      it('rettangolo e badge usano v:rect/v:roundrect con arcsize corretto', () => {
        const plainRect = renderShapes([makeShape('rect')]);
        expect(shapeVmlTag(plainRect, 'rect')).toContain('fillcolor="#dbeafe"');

        const roundedRect = renderShapes([
          makeShape('rect', { cornerRadius: 16 }),
        ]);
        expect(shapeVmlTag(roundedRect, 'roundrect')).toContain(
          'arcsize="20%"',
        );

        const badge = renderShapes([makeShape('badge')]);
        const roundrect = shapeVmlTag(badge, 'roundrect');
        expect(roundrect).toContain('arcsize="50%"');
        expect(roundrect).toContain('fillcolor="#dbeafe"');
      });

      it('la linea usa v:line orizzontale con strokeWidth', () => {
        const html = renderShapes([
          makeShape('line', {
            width: 160,
            height: 2,
            fill: 'transparent',
            stroke: '#0f172a',
            strokeWidth: 3,
          }),
        ]);
        const line = shapeVmlTag(html, 'line');
        expect(line).toContain('from="0,0"');
        expect(line).toContain('to="160,0"');
        expect(line).toContain('stroked="true"');
        expect(line).toContain('strokecolor="#0f172a"');
        expect(line).toContain('strokeweight="3px"');
      });

      it('i poligoni regolari usano v:shape con vertice in alto', () => {
        const triangle = renderShapes([
          makeShape('triangle', { width: 120, height: 104 }),
        ]);
        const shape = triangle.match(/<v:shape\b[^>]*>/)?.[0] ?? '';
        expect(shape).toContain('coordsize="1000,1000"');
        expect(shape).toContain('path="m500,0l');
        expect(shape).toMatch(/x e"/);

        for (const shapeType of ['pentagon', 'hexagon', 'octagon']) {
          const html = renderShapes([makeShape(shapeType)]);
          const tag = shapeVmlTag(html, 'shape');
          expect(tag).toContain('coordsize="1000,1000"');
          expect(tag).toMatch(/path="m-?\d+,-?\d+l/);
          expect(tag).toMatch(/x e"/);
        }
      });

      it('le stelle replicano innerRadius 0.5 e il numero di punte', () => {
        const html = renderShapes([makeShape('star-5')]);
        const shape = html.match(/<v:shape\b[^>]*>/)?.[0] ?? '';
        const path = shape.match(/path="([^"]*)"/)?.[1] ?? '';
        const coordinates = path.match(/-?\d+,-?\d+/g) ?? [];
        expect(coordinates).toHaveLength(10);
        expect(path.startsWith('m500,0l')).toBe(true);

        const star8 = renderShapes([makeShape('star-8')]);
        const path8 = star8.match(/<v:shape\b[^>]*path="([^"]*)"/)?.[1] ?? '';
        expect(path8.match(/-?\d+,-?\d+/g) ?? []).toHaveLength(16);
      });

      it('le frecce usano v:shape con asta e punta (anche doppia)', () => {
        for (const shapeType of [
          'arrow-right',
          'arrow-left',
          'arrow-up',
          'arrow-down',
        ]) {
          const html = renderShapes([makeShape(shapeType)]);
          const shape = html.match(/<v:shape\b[^>]*>/)?.[0] ?? '';
          const path = shape.match(/path="([^"]*)"/)?.[1] ?? '';
          expect(path.match(/-?\d+,-?\d+/g) ?? []).toHaveLength(7);
          expect(shape).toContain('filled="true"');
        }

        const doubleArrow = renderShapes([makeShape('arrow-double')]);
        const doublePath =
          doubleArrow.match(/<v:shape\b[^>]*path="([^"]*)"/)?.[1] ?? '';
        expect(doublePath.match(/-?\d+,-?\d+/g) ?? []).toHaveLength(10);
      });

      it('ribbon, chevron, streamer, tag e callout usano path poligonali', () => {
        for (const shapeType of [
          'ribbon',
          'chevron',
          'streamer',
          'tag',
          'speech',
          'callout-rect',
          'balloon',
        ]) {
          const html = renderShapes([makeShape(shapeType)]);
          const shape = html.match(/<v:shape\b[^>]*>/)?.[0] ?? '';
          expect(shape).toContain('coordsize="1000,1000"');
          const path = shape.match(/path="([^"]*)"/)?.[1] ?? '';
          expect(path).toMatch(/^m-?\d+,-?\d+l/);
          expect(path).toMatch(/x e$/);
          expect(path).not.toContain('NaN');
        }

        const chevronPath =
          renderShapes([makeShape('chevron')]).match(
            /<v:shape\b[^>]*path="([^"]*)"/,
          )?.[1] ?? '';
        expect(chevronPath.match(/-?\d+,-?\d+/g) ?? []).toHaveLength(4);
      });

      it('mantiene testo, tipografia e allineamento nel v:textbox e nel fallback', () => {
        const html = renderShapes([
          makeShape('circle', {
            text: 'Ciao & <ok>',
            color: '#ffffff',
            fontFamily: 'Arial',
            fontSize: 18,
            textAlign: 'center',
          }),
        ]);
        const vml = html.match(/<v:oval\b[\s\S]*?<\/v:oval>/)?.[0] ?? '';
        expect(vml).toContain('<v:textbox inset="0,0,0,0">');
        expect(vml).toContain('color:#ffffff');
        expect(vml).toContain('font-family:Arial, Helvetica, sans-serif');
        expect(vml).toContain('font-size:18px');
        expect(vml).toContain('text-align:center');
        expect(vml).toContain('Ciao &amp; &lt;ok&gt;');
        expect(html).toContain(
          '<!--[if !mso]><!--><table role="presentation" cellspacing="0" cellpadding="0" border="0" width="160" class="lk-shape-table">',
        );
        expect(html).toContain('background-color:#dbeafe');
        expect(html).toContain('border-radius:50%');
        expect(html).toContain(
          '>Ciao &amp; &lt;ok&gt;</td></tr></table><!--<![endif]-->',
        );
      });

      it('supporta fill trasparente e dashstyle per bordi tratteggiati/puntinati', () => {
        const transparent = renderShapes([
          makeShape('circle', {
            fill: 'transparent',
            stroke: '#2563eb',
          }),
        ]);
        const oval = shapeVmlTag(transparent, 'oval');
        expect(oval).toContain('filled="false"');
        expect(oval).not.toContain('fillcolor');

        const dashed = renderShapes([
          makeShape('rect', { borderStyle: 'dashed' }),
        ]);
        expect(shapeVmlTag(dashed, 'rect')).toContain('dashstyle="dash"');

        const dotted = renderShapes([
          makeShape('rect', { borderStyle: 'dotted' }),
        ]);
        expect(shapeVmlTag(dotted, 'rect')).toContain('dashstyle="dot"');
      });

      it('applyVmlFallback non avvolge una seconda volta la td della forma', () => {
        const html = renderShapes([
          makeShape('circle', { cornerRadius: 20 }),
          makeShape('badge'),
        ]);
        expect(html.match(/<v:oval\b/g) ?? []).toHaveLength(1);
        expect(html.match(/<v:roundrect\b/g) ?? []).toHaveLength(1);
        expect(html).toContain('xmlns:v="urn:schemas-microsoft-com:vml"');
      });

      it('tutti i tipi forma passano validateHtmlString senza violazioni', () => {
        const shapeTypes = [
          'rect',
          'square',
          'circle',
          'ellipse',
          'line',
          'triangle',
          'pentagon',
          'hexagon',
          'octagon',
          'star-5',
          'star-6',
          'star-8',
          'arrow-right',
          'arrow-left',
          'arrow-up',
          'arrow-down',
          'arrow-double',
          'badge',
          'seal',
          'label',
          'spacer',
          'tag',
          'ribbon',
          'chevron',
          'streamer',
          'balloon',
          'speech',
          'callout-rect',
          'tipo-sconosciuto',
        ];
        const html = renderShapes(
          shapeTypes.map(shapeType => makeShape(shapeType)),
        );
        expect(validateHtmlString(html)).toHaveLength(0);
      });

      function shapeFallbackStyle(html: string): string {
        const divMatch = html.match(
          /<!--\[if !mso\]><!--><div style="([^"]*)"/,
        );
        if (divMatch) {
          return divMatch[1] ?? '';
        }
        return (
          html.match(
            /<!--\[if !mso\]><!--><table[^>]*class="lk-shape-table"><tr><td[^>]*style="([^"]*)"/,
          )?.[1] ?? ''
        );
      }

      function shapeMsoComment(html: string): string {
        return (
          html.match(/<!--\[if mso\]>(<v:[\s\S]*?)<!\[endif\]-->/)?.[1] ?? ''
        );
      }

      it('buildShapeCssFallback è puro e non modifica il css di input', () => {
        const css = { 'background-color': '#dbeafe' };
        expect(buildShapeCssFallback('circle', 100, 50, css)).toMatchObject({
          'background-color': 'transparent',
          border: '0',
          color: '#dbeafe',
        });
        expect(buildShapeCssFallback('circle', 100, 50, css, 'Ciao')).toEqual({
          'border-radius': '50%',
        });
        expect(buildShapeCssFallback('ellipse', 100, 50, css)).toEqual({
          'border-radius': '50%',
        });
        const triangle = buildShapeCssFallback('triangle', 100, 100, css);
        expect(triangle).not.toHaveProperty('clip-path');
        expect(triangle['background-color']).toBe('transparent');
        expect(triangle.color).toBe('#dbeafe');
        expect(triangle['font-family']).toContain('Segoe UI Symbol');
        expect(
          buildShapeCssFallback('triangle', 100, 100, {
            'background-color': 'transparent',
            'border-color': '#2563eb',
          }).color,
        ).toBe('#2563eb');
        expect(css).toEqual({ 'background-color': '#dbeafe' });
      });

      it('fallback HTML: circle/seal usano il glifo ● e ellipse/badge la td arrotondata', () => {
        for (const shapeType of ['circle', 'seal']) {
          const html = renderShapes([
            makeShape(shapeType, { cornerRadius: 20 }),
          ]);
          expect(html, shapeType).not.toContain('clip-path');
          // Senza testo il cerchio/sigillo è un glifo colorato, non un div box.
          expect(html, shapeType).not.toContain('lk-shape-table');
          const style = shapeFallbackStyle(html);
          expect(style, shapeType).toContain('color:#dbeafe');
          expect(style, shapeType).toContain('background-color:transparent');
          expect(style, shapeType).not.toContain('border-radius');
          const glyphContent =
            html.match(
              /<!--\[if !mso\]><!--><div style="[^"]*">([^<]*)<\/div><!--<!\[endif\]-->/,
            )?.[1] ?? '';
          expect(glyphContent, shapeType).toBe('\u25cf');
        }

        const ellipseStyle = shapeFallbackStyle(
          renderShapes([makeShape('ellipse', { cornerRadius: 20 })]),
        );
        expect(ellipseStyle).toContain('border-radius:50%');
        expect(ellipseStyle).not.toContain('border-radius:20px');
        expect(ellipseStyle).not.toContain('clip-path');

        const circleTextStyle = shapeFallbackStyle(
          renderShapes([
            makeShape('circle', { cornerRadius: 20, text: 'Ciao' }),
          ]),
        );
        expect(circleTextStyle).toContain('border-radius:50%');
        expect(circleTextStyle).toContain('background-color:#dbeafe');
        expect(circleTextStyle).not.toContain('border-radius:20px');

        const badgeStyle = shapeFallbackStyle(
          renderShapes([makeShape('badge')]),
        );
        expect(badgeStyle).toContain('border-radius:999px');
        expect(badgeStyle).not.toContain('clip-path');
      });

      it('fallback HTML: le forme box usano una td annidata con background/border', () => {
        const boxShapes = [
          'rect',
          'square',
          'label',
          'spacer',
          'badge',
          'ellipse',
          'ribbon',
          'streamer',
          'tag',
          'speech',
          'callout-rect',
          'balloon',
          'line',
          'tipo-sconosciuto',
        ];
        for (const shapeType of boxShapes) {
          const html = renderShapes([makeShape(shapeType)]);
          expect(html, shapeType).toContain('class="lk-shape-table"');
          const style = shapeFallbackStyle(html);
          expect(style, shapeType).toContain('background-color:#dbeafe');
          expect(style, shapeType).toContain('border-color:#2563eb');
          expect(style, shapeType).toContain('border-width:2px');
          expect(style, shapeType).toContain('border-style:solid');
          expect(style, shapeType).toContain('box-sizing:border-box');
          expect(style, shapeType).not.toContain('display:');
          expect(html, shapeType).not.toContain(
            '<!--[if !mso]><!--><div style="',
          );
        }
        const html = renderShapes([
          makeShape('rect', {
            text: 'Box & <ok>',
            color: '#ffffff',
            fontSize: 18,
          }),
          makeShape('circle'),
        ]);
        expect(html).toContain(
          '>Box &amp; &lt;ok&gt;</td></tr></table><!--<![endif]-->',
        );
        expect(html).toContain('border-radius:0px');
        expect(html).toContain('>●</div>');
        expect(html).toContain('color:#dbeafe');
        expect(validateHtmlString(html)).toHaveLength(0);
      });

      it('fallback HTML: poligoni, stelle, frecce e chevron usano glifi senza clip-path', () => {
        const glyphByType: Record<string, string> = {
          triangle: '\u25b2',
          pentagon: '\u2b1f',
          hexagon: '\u2b22',
          octagon: '\u2b22',
          'star-5': '\u2605',
          'star-6': '\u2736',
          'star-8': '\u2737',
          'arrow-right': '\u2192',
          'arrow-left': '\u2190',
          'arrow-up': '\u2191',
          'arrow-down': '\u2193',
          'arrow-double': '\u2194',
          chevron: '\u276f',
        };

        for (const [shapeType, glyph] of Object.entries(glyphByType)) {
          const html = renderShapes([makeShape(shapeType)]);
          expect(html, shapeType).not.toContain('clip-path');
          const style = shapeFallbackStyle(html);
          expect(style, shapeType).toContain('background-color:transparent');
          expect(style, shapeType).toContain('Segoe UI Symbol');
          expect(style, shapeType).toContain('Noto Sans Symbols 2');
          expect(style, shapeType).toContain('text-align:center');
          expect(style, shapeType).toContain('line-height:80px');
          expect(style, shapeType).toContain('height:80px');
          expect(style, shapeType).toContain('color:#dbeafe');
          expect(style, shapeType).toContain('border:0');
          expect(style, shapeType).not.toContain('border-radius');
          const fallbackContent =
            html.match(
              /<!--\[if !mso\]><!--><div style="[^"]*">([^<]*)<\/div><!--<!\[endif\]-->/,
            )?.[1] ?? '';
          expect(fallbackContent, shapeType).toBe(glyph);
        }

        const starStyle = shapeFallbackStyle(
          renderShapes([makeShape('star-5')]),
        );
        expect(starStyle).toContain('font-size:72px');
        expect(starStyle).not.toContain('font-weight:bold');

        const arrowStyle = shapeFallbackStyle(
          renderShapes([makeShape('arrow-right')]),
        );
        expect(arrowStyle).toContain('font-weight:bold');
        expect(arrowStyle).not.toContain('NaN');

        const transparentFill = shapeFallbackStyle(
          renderShapes([
            makeShape('triangle', {
              fill: 'transparent',
              stroke: '#2563eb',
            }),
          ]),
        );
        expect(transparentFill).toContain('color:#2563eb');
      });

      it('fallback HTML: forma a glifo con testo resta testo con box arrotondato', () => {
        const html = renderShapes([makeShape('triangle', { text: 'Ciao' })]);
        const style = shapeFallbackStyle(html);
        expect(html).not.toContain('clip-path');
        expect(html).toContain('class="lk-shape-table"');
        expect(style).toContain('border-radius:50%');
        expect(style).toContain('background-color:#dbeafe');
        expect(html).toContain('>Ciao</td></tr></table><!--<![endif]-->');
        expect(html).not.toContain('\u25b2');
      });

      it('fallback HTML: ribbon e tracciati nominati usano border-radius approssimato', () => {
        const expectedRadius: Record<string, string> = {
          ribbon: 'border-radius:0 0 18px 18px',
          streamer: 'border-radius:0 50% 50% 0',
          tag: 'border-radius:0 12px 12px 0',
          speech: 'border-radius:12px 12px 12px 0',
          'callout-rect': 'border-radius:8px 8px 8px 0',
          balloon: 'border-radius:50% 50% 50% 0',
        };

        for (const [shapeType, declaration] of Object.entries(expectedRadius)) {
          const html = renderShapes([makeShape(shapeType)]);
          expect(html, shapeType).not.toContain('clip-path');
          const style = shapeFallbackStyle(html);
          expect(style, shapeType).toContain(declaration);
          expect(style, shapeType).not.toContain('NaN');
        }
      });

      it('fallback HTML: rect, tipi rettangolari e sconosciuti non hanno clip-path', () => {
        for (const shapeType of [
          'rect',
          'square',
          'label',
          'spacer',
          'image',
          'gif',
          'svg',
          'line',
          'tipo-sconosciuto',
        ]) {
          const html = renderShapes([makeShape(shapeType)]);
          expect(html, shapeType).not.toContain('clip-path');
          const style = shapeFallbackStyle(html);
          expect(style, shapeType).not.toContain('clip-path');
        }

        const roundedStyle = shapeFallbackStyle(
          renderShapes([makeShape('rect', { cornerRadius: 16 })]),
        );
        expect(roundedStyle).toContain('border-radius:16px');
        expect(roundedStyle).not.toContain('clip-path');
      });

      it('fallback HTML: il VML MSO resta invariato e il fallback resta fuori dal commento MSO', () => {
        for (const shapeType of [
          'circle',
          'badge',
          'triangle',
          'star-5',
          'chevron',
        ]) {
          const html = renderShapes([makeShape(shapeType)]);
          const mso = shapeMsoComment(html);
          expect(mso, shapeType).toContain('<v:');
          expect(mso, shapeType).not.toContain('clip-path');
          expect(mso, shapeType).not.toContain('border-radius:50%');
          expect(html, shapeType).not.toContain('clip-path');
          const fallbackIndex = html.indexOf('<!--[if !mso]><!-->');
          expect(fallbackIndex, shapeType).toBeGreaterThan(-1);
        }
      });

      it('i tipi sconosciuti ricadono su un rettangolo VML valido', () => {
        const html = renderShapes([makeShape('tipo-sconosciuto')]);
        expect(shapeVmlTag(html, 'rect')).toContain('fillcolor="#dbeafe"');
        expect(html).not.toContain('<v:shape');
      });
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
      const trRegex = /<tr class="lk-row">([\s\S]*?)<\/tr>/g;
      let match: RegExpExecArray | null = null;
      let sameRow = false;
      while ((match = trRegex.exec(html)) !== null) {
        if (match[1]?.includes('LEFT') && match[1]?.includes('RIGHT')) {
          sameRow = true;
          break;
        }
      }
      expect(sameRow).toBe(true);

      // Larghezze reali con spacer: left 20..170, gap 150, right 320..470,
      // riempimento finale 130; totale 20+150+150+150+130 = 600.
      expect(html).toContain(
        '<td class="lk-cell" width="150" style="width:150px;',
      );
      expect(html).toContain('<td class="lk-spacer" width="20" height="0"');
      expect(html).toContain('<td class="lk-spacer" width="150" height="0"');
      expect(html).toContain('<td class="lk-spacer" width="130" height="0"');
      expect(html).toContain('<tr class="lk-spacer-row"><td height="100"');

      // Nessun display:block sulle celle
      expect(html).not.toMatch(/<td[^>]*display\s*:\s*block/i);
    });

    it('separa divider e testo legale sovrapposti in righe distinte (footer)', () => {
      const container = makeElement({
        id: 'footer',
        type: 'CONTAINER',
        x: 20,
        y: 20,
        width: 560,
        height: 110,
        rotation: 0,
        cornerRadius: 0,
        fill: '#f1f5f9',
        stroke: '#e2e8f0',
        strokeWidth: 1,
        borderStyle: 'solid',
      });
      const divider = makeElement({
        id: 'footer-divider',
        type: 'DIVIDER',
        parentId: 'footer',
        x: 44,
        y: 38,
        width: 512,
        height: 2,
        rotation: 0,
        cornerRadius: 0,
        fill: 'transparent',
        stroke: '#cbd5e1',
        strokeWidth: 1,
        borderStyle: 'solid',
      });
      const legal = makeElement({
        id: 'footer-legal',
        parentId: 'footer',
        x: 44,
        y: 58,
        width: 512,
        height: 20,
        text: 'Tutti i diritti riservati',
        rotation: 0,
        cornerRadius: 0,
      });
      const reason = makeElement({
        id: 'footer-reason',
        parentId: 'footer',
        x: 44,
        y: 86,
        width: 512,
        height: 18,
        text: 'Motivo ricezione',
        rotation: 0,
        cornerRadius: 0,
      });
      const html = buildHtml(
        buildEmailLayoutTree(
          buildLayoutTree(makeProject([container, divider, legal, reason])),
        ),
      );

      // Il footer ha 3 righe distinte: divider e legal NON nello stesso tr.
      const footerRows = [
        ...html.matchAll(/<tr class="lk-row">([\s\S]*?)<\/tr>/g),
      ].map(match => match[1] ?? '');
      const dividerRow = footerRows.find(row => row.includes('<hr'));
      const legalRow = footerRows.find(row =>
        row.includes('Tutti i diritti riservati'),
      );
      const reasonRow = footerRows.find(row =>
        row.includes('Motivo ricezione'),
      );
      expect(dividerRow).toBeDefined();
      expect(legalRow).toBeDefined();
      expect(reasonRow).toBeDefined();
      expect(dividerRow).not.toBe(legalRow);
      expect(legalRow).not.toContain('<hr');

      // Tabelle-riga annidate con width esplicito, celle con width e spacer
      // 24+512+24 (una tabella per riga e per gap verticale).
      expect(html).toMatch(/<table[^>]*width="560"[^>]*class="lk-row-table"/);
      expect(
        html.match(/<table[^>]*width="560"[^>]*class="lk-row-table"/g) ?? [],
      ).toHaveLength(6);
      expect(html).toContain('<td class="lk-spacer" width="24" height="0"');
      expect(html).toContain('<td class="lk-cell" width="512"');

      // Gap verticali: top 18, tra divider/legal 18, tra legal/reason 8.
      expect(html).toContain('<tr class="lk-spacer-row"><td height="18"');
      expect(html).toContain('<tr class="lk-spacer-row"><td height="8"');
      expect(html).toContain(
        '<td class="lk-cell" width="512" style="width:512px;height:2px"><hr style="border:0;border-top:1px solid #cbd5e1;height:0;width:512px;background:transparent;margin:0" /></td>',
      );
    });

    it('per gli SHAPE la td esterna è solo layout: box e testo stanno in VML e nella td annidata fallback', () => {
      const shape = makeElement({
        id: 'shape-1',
        type: 'SHAPE',
        x: 20,
        y: 20,
        width: 240,
        height: 64,
        text: 'Box',
        rotation: 0,
        fill: '#dbeafe',
        stroke: '#2563eb',
        strokeWidth: 3,
        borderStyle: 'solid',
        cornerRadius: 14,
      });
      const html = buildHtml(
        buildEmailLayoutTree(buildLayoutTree(makeProject([shape]))),
      );

      const td = html.match(/<td class="lk-cell"[^>]*>/)?.[0] ?? '';
      expect(td).toContain('width="240"');
      expect(td).toContain('style="width:240px;height:64px"');
      expect(td).not.toMatch(/background|border|radius|color|font/i);

      const vml =
        html.match(
          /<!--\[if mso\]>(<v:roundrect\b[\s\S]*?<\/v:roundrect>)<!\[endif\]-->/,
        )?.[1] ?? '';
      expect(vml).toContain('fillcolor="#dbeafe"');
      expect(vml).toContain('strokecolor="#2563eb"');
      expect(vml).toContain('strokeweight="3px"');
      expect(vml).toContain('arcsize="22%"');
      expect(vml).toContain('Box');

      const fallbackTable =
        html.match(
          /<!--\[if !mso\]><!-->(<table role="presentation"[^>]*class="lk-shape-table">[\s\S]*?<\/table>)<!--<!\[endif\]-->/,
        )?.[1] ?? '';
      expect(fallbackTable).toContain(
        '<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="240" class="lk-shape-table">',
      );
      expect(fallbackTable).toContain(
        '<td width="240" height="64" align="center" valign="middle" style="',
      );
      expect(fallbackTable).toContain('width:240px;height:64px');
      expect(fallbackTable).toContain('background-color:#dbeafe');
      expect(fallbackTable).toContain('border-radius:14px');
      expect(fallbackTable).toContain('border-color:#2563eb');
      expect(fallbackTable).toContain('border-width:3px');
      expect(fallbackTable).toContain('border-style:solid');
      expect(fallbackTable).toContain('box-sizing:border-box');
      expect(fallbackTable).toContain('text-align:center');
      expect(fallbackTable).toContain('vertical-align:middle');
      expect(fallbackTable).toContain('line-height:64px');
      expect(fallbackTable).toContain('color:');
      expect(fallbackTable).toContain('font-family:');
      expect(fallbackTable).toContain('>Box</td></tr></table>');
      expect(fallbackTable).not.toMatch(/display\s*:/i);
      expect(html).not.toMatch(
        /<!--\[if !mso\]><!--><div[^>]*background-color/,
      );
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
      expect(anchor).toContain('width:100%');
      expect(anchor).toContain('text-align:center');
      expect(anchor).toContain('text-decoration:none');
      expect(anchor).toContain('color:#ffffff');
      expect(anchor).toContain('font-family:Arial, Helvetica, sans-serif');
      expect(anchor).toContain('font-size:16px');
      expect(anchor).toContain('font-weight:normal');
      // L'anchor non duplica il box: background/border/radius stanno sulla td.
      expect(anchor).not.toContain('background-color');
      expect(anchor).not.toContain('border');
      expect(anchor).not.toContain('border-radius');

      const buttonTable =
        html.match(
          /<!--\[if !mso\]><!-->(<table role="presentation"[^>]*class="lk-button-table">[\s\S]*?<\/table>)<!--<!\[endif\]-->/,
        )?.[1] ?? '';
      expect(buttonTable).toContain(
        '<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="200" class="lk-button-table">',
      );
      expect(buttonTable).toContain(
        '<td width="200" height="50" align="center" valign="middle" style="',
      );
      expect(buttonTable).toContain('width:200px;height:50px');
      expect(buttonTable).toContain('background-color:#2563eb');
      expect(buttonTable).toContain('border-radius:10px');
      expect(buttonTable).toContain('box-sizing:border-box');
      expect(buttonTable).toContain('text-align:center');
      expect(buttonTable).toContain('vertical-align:middle');
      expect(buttonTable).toContain(
        '<a href="https://example.com/buy" style="display:inline-block;text-decoration:none;color:#ffffff;',
      );
      expect(buttonTable).toContain('>Acquista &amp; paga</a>');
      expect(buttonTable).not.toMatch(/display\s*:\s*block/i);
    });

    it('emette line-height px nel VML/anchor e cella solo layout', () => {
      const html = renderHtml([makeButton()]);

      expect(html.match(/<v:roundrect\b/g) ?? []).toHaveLength(1);

      const roundrect =
        html.match(/<v:roundrect\b[\s\S]*?<\/v:roundrect>/)?.[0] ?? '';
      expect(roundrect).toContain('line-height:50px');
      expect(roundrect).toContain('mso-line-height-rule:exactly');

      const anchor = html.match(/<a\b[^>]*>Acquista<\/a>/)?.[0] ?? '';
      expect(anchor).toContain('line-height:50px');
      expect(anchor).toContain('mso-line-height-rule:exactly');

      // La td del pulsante è solo layout: il contorno/sfondo è nel VML e
      // nella td annidata del fallback non-MSO.
      const buttonTd = html.match(/<td class="lk-cell"[^>]*>/)?.[0] ?? '';
      expect(buttonTd).toContain('width="200"');
      expect(buttonTd).toContain('style="width:200px;height:50px"');
      expect(buttonTd).not.toMatch(
        /background|border|radius|color|font|line-height/i,
      );
      const innerButtonTd =
        html.match(/<td width="200" height="50"[^>]*>/)?.[0] ?? '';
      expect(innerButtonTd).toContain('background-color:#2563eb');
      expect(innerButtonTd).toContain('width:200px;height:50px');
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
      // Le tabelle-riga annidate non portano stili visivi duplicati dal VML.
      for (const tag of html.match(/<table[^>]*class="lk-row-table"[^>]*>/g) ??
        []) {
        expect(tag).not.toMatch(/style="[^"]*(?:background|border)/i);
      }
    });

    it('applica border-radius all’<img> nel fallback HTML non-MSO', () => {
      const html = renderHtml([
        makeElement({
          id: 'img-radius',
          type: 'IMAGE',
          x: 40,
          y: 40,
          width: 240,
          height: 120,
          cornerRadius: 16,
          src: 'https://cdn.example.com/immagine-2.png',
          alt: 'IMMAGINE 2',
        }),
      ]);
      const img = html.match(/<img\b[^>]*alt="IMMAGINE 2"[^>]*>/)?.[0] ?? '';
      expect(img).toContain('border-radius:16px');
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

      // Shell pagina unica; righe (root e container annidato) in tabelle-riga.
      expect(html).toMatch(/<table[^>]*width="600"[^>]*class="lk-container"/);
      expect(html.match(/class="lk-container"/g) ?? []).toHaveLength(1);
      expect(html).toMatch(/<table[^>]*class="lk-row-table"/);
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
      expect(html).toContain('.lk-row-table { width: 100% !important; }');
      expect(html).toContain(
        '.lk-spacer, .lk-spacer-row { display: none !important; }',
      );
      expect(html).toContain(
        '.lk-row > td:not(.lk-spacer), .lk-cell { display: block !important; width: 100% !important; box-sizing: border-box; }',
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
