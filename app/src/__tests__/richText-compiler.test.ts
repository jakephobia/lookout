import { describe, expect, it } from 'vitest';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { validateHtmlString } from '../compiler/safeOutlookValidator';
import type { CanvasElement, PageSettings } from '../store/types';
import type { Project } from '../storage/types';

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'text-rich',
    type: 'TEXT',
    x: 20,
    y: 30,
    width: 300,
    height: 60,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: 'Ciao mondo',
    content: 'Ciao mondo',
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
    id: 'rich-project',
    name: 'Rich text export',
    version: 1,
    data: { elements, page, assets: [], presets: [] },
    createdAt: now,
    updatedAt: now,
  };
}

function renderHtml(elements: CanvasElement[]): string {
  const project = makeProject(elements);
  return buildHtml(
    buildEmailLayoutTree(buildLayoutTree(project), project.data.page.width),
    project.data.page,
  );
}

describe('richText compiler export', () => {
  it('propaga richText in LayoutNode e genera span inline solo per TEXT', () => {
    const element = makeElement({
      text: 'Ciao mondo\nprova',
      content: 'Ciao mondo\nprova',
      richText: [
        { text: 'Ciao ' },
        { text: 'mondo', bold: true, underline: true },
        {
          text: '\nprova',
          color: '#ff0000',
          fontSize: 18,
          fontFamily: 'Georgia',
        },
      ],
    });
    const layout = buildLayoutTree(makeProject([element]));
    expect(layout[0]?.richText).toEqual(element.richText);

    const html = renderHtml([element]);
    expect(html).toContain(
      'Ciao <span style="font-weight:700;text-decoration:underline">mondo</span>',
    );
    expect(html).toContain(
      '<span style="color:#ff0000;font-size:18px;font-family:Georgia, &#039;Times New Roman&#039;, serif"><br>prova</span>',
    );
    // Whitelist Outlook-safe: nessuna proprietà extra sugli span.
    for (const match of html.matchAll(/<span style="([^"]*)"/g)) {
      const properties = (match[1] ?? '').match(/[a-z-]+(?=\s*:)/gi) ?? [];
      for (const property of properties) {
        expect([
          'font-weight',
          'font-style',
          'text-decoration',
          'color',
          'font-size',
          'font-family',
        ]).toContain(property.toLowerCase());
      }
    }
    const issues = validateHtmlString(html).filter(
      issue =>
        issue.code === 'TAG_NOT_ALLOWED' ||
        issue.code === 'ATTRIBUTE_NOT_ALLOWED' ||
        issue.code === 'CSS_PROPERTY_NOT_ALLOWED',
    );
    expect(issues).toHaveLength(0);
  });

  it('esporta text-align:justify anche con richText', () => {
    const element = makeElement({
      textAlign: 'justify',
      richText: [{ text: 'Ciao ' }, { text: 'mondo', bold: true }],
    });
    const html = renderHtml([element]);
    expect(html).toMatch(/text-align:justify/);
    expect(html).toContain('<span style="font-weight:700">mondo</span>');
  });

  it('senza richText mantiene invariato il markup del testo piatto', () => {
    const html = renderHtml([
      makeElement({ text: 'Ciao <mondo>', content: 'Ciao <mondo>' }),
    ]);
    expect(html).toContain('>Ciao &lt;mondo&gt;</div>');
    expect(html).not.toContain('<span');
  });

  it('ignora richText orfano non allineato al testo canonico', () => {
    const element = makeElement({
      text: 'Testo aggiornato',
      content: 'Testo aggiornato',
      richText: [{ text: 'Vecchio', bold: true }],
    });
    const layout = buildLayoutTree(makeProject([element]));
    expect(layout[0]?.richText).toBeUndefined();
    const html = renderHtml([element]);
    expect(html).toContain('>Testo aggiornato</div>');
    expect(html).not.toContain('<span');
  });

  it('escapa il contenuto dei run e scarta stili non validi', () => {
    const element = makeElement({
      text: '<b>&"ciao"</b>',
      content: '<b>&"ciao"</b>',
      richText: [
        {
          text: '<b>&"ciao"</b>',
          bold: true,
          color: 'red;background:url(x)',
          fontFamily: 'Arial;color:red',
        },
      ],
    });
    const html = renderHtml([element]);
    expect(html).toContain(
      '<span style="font-weight:700">&lt;b&gt;&amp;&quot;ciao&quot;&lt;/b&gt;</span>',
    );
    expect(html).not.toContain('background:url');
    expect(html).not.toContain('<b>&');
  });
});
