import { describe, expect, it } from 'vitest';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { applyVmlFallback } from '../compiler/vmlFallback';
import {
  validateOutlookCompatibility,
  getGlobalStatus,
  validateHtmlString,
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

function makeProject(elements: CanvasElement[]): Project {
  const page: PageSettings = {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
  return {
    id: 'project-1',
    name: 'Progetto di prova',
    version: 1,
    data: { elements, page, assets: [], presets: [] },
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
    dirty: true,
  };
}

describe('Post-build export HTML validation (Phase 10)', () => {
  it('generates SAFE output for a clean project', () => {
    const element = makeElement();
    const project = makeProject([element]);
    const layout = buildLayoutTree(project);
    const emailLayout = buildEmailLayoutTree(layout);
    const html = applyVmlFallback(buildHtml(emailLayout));

    // 1) Outlook compatibility status must be SAFE
    const issues = validateOutlookCompatibility(project);
    const status = getGlobalStatus(issues);
    expect(status).toBe('SAFE');

    // 2) HTML tag/attribute whitelist check: zero errori (parser corretto:
    //    niente falsi positivi su content="width=device-width, initial-scale=1.0")
    const htmlIssues = validateHtmlString(html);
    expect(htmlIssues.filter(i => i.code === 'TAG_NOT_ALLOWED')).toHaveLength(
      0,
    );
    expect(
      htmlIssues.filter(i => i.code === 'ATTRIBUTE_NOT_ALLOWED'),
    ).toHaveLength(0);
  });

  it('validates VML output (nested tables) without false positives', () => {
    const container = makeElement({
      id: 'container-1',
      type: 'CONTAINER',
      cornerRadius: 12,
      rotation: 0,
    });
    const child = makeElement({
      id: 'child-1',
      parentId: 'container-1',
      text: 'Ciao',
      cornerRadius: 12,
      rotation: 0,
    });
    const project = makeProject([container, child]);
    const html = applyVmlFallback(
      buildHtml(buildEmailLayoutTree(buildLayoutTree(project))),
    );

    expect(html).toContain('v:roundrect');
    const htmlIssues = validateHtmlString(html);
    expect(htmlIssues.filter(i => i.code === 'TAG_NOT_ALLOWED')).toHaveLength(
      0,
    );
    expect(
      htmlIssues.filter(i => i.code === 'ATTRIBUTE_NOT_ALLOWED'),
    ).toHaveLength(0);
  });

  it('detects XSS risk in generated HTML (should be none after escapeHtml)', () => {
    const element = makeElement({ text: '<script>alert(1)</script>' });
    const project = makeProject([element]);
    const layout = buildLayoutTree(project);
    const emailLayout = buildEmailLayoutTree(layout);
    const html = applyVmlFallback(buildHtml(emailLayout));

    // After escapeHtml, no raw <script tag should remain; escaped entity IS present
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;script');
  });

  it('forza il tema chiaro di default con meta, colori e fallback ogsc/Gmail', () => {
    const project = makeProject([makeElement()]);
    const html = applyVmlFallback(
      buildHtml(buildEmailLayoutTree(buildLayoutTree(project))),
    );

    expect(html).toContain('<meta name="color-scheme" content="light only" />');
    expect(html).toContain(
      '<meta name="supported-color-schemes" content="light only" />',
    );
    expect(html).toContain(':root { color-scheme: only light; }');
    expect(html).toContain('class="lk-force-light"');
    expect(html).toContain('[data-ogsc] body.lk-force-light');
    expect(html).toContain('[data-ogsb] body.lk-force-light');
    expect(html).toContain('u + .lk-force-light');
    expect(html).toContain('#MessageViewBody .lk-force-light');
    expect(html).not.toMatch(/prefers-color-scheme\s*:\s*dark/i);

    const htmlIssues = validateHtmlString(html);
    expect(
      htmlIssues.filter(
        issue =>
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('rispetta forceLightTheme:false senza meta color-scheme né fallback tema', () => {
    const project = makeProject([makeElement()]);
    const page = { ...project.data.page, forceLightTheme: false };
    const html = applyVmlFallback(
      buildHtml(buildEmailLayoutTree(buildLayoutTree(project)), page),
    );

    expect(html).not.toContain('name="color-scheme"');
    expect(html).not.toContain('name="supported-color-schemes"');
    expect(html).not.toContain('color-scheme: only light');
    expect(html).not.toContain('lk-force-light');
    expect(html).not.toContain('[data-ogsc]');
  });

  it('aggiunge un colore solido di riserva agli sfondi con gradiente', () => {
    const container = makeElement({
      id: 'container-gradient',
      type: 'CONTAINER',
      width: 300,
      height: 120,
      fill: 'linear-gradient(90deg, #f1f5f9, #e2e8f0)',
      cornerRadius: 12,
    });
    const project = makeProject([container]);
    const html = applyVmlFallback(
      buildHtml(buildEmailLayoutTree(buildLayoutTree(project))),
    );

    expect(html).toContain('background-image:linear-gradient');
    expect(html).toContain('background-color:#f1f5f9');
    expect(
      validateHtmlString(html).filter(
        issue => issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('preserva gli a capo del testo come <br> dopo l’escape HTML', () => {
    const element = makeElement({
      text: 'Riga 1\nRiga <2> & "3"\r\nRiga 4',
    });
    const project = makeProject([element]);
    const html = applyVmlFallback(
      buildHtml(buildEmailLayoutTree(buildLayoutTree(project))),
    );

    expect(html).toContain(
      'Riga 1<br>Riga &lt;2&gt; &amp; &quot;3&quot;<br>Riga 4',
    );
    expect(html).not.toContain('<script');
    expect(
      validateHtmlString(html).filter(
        issue =>
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });

  it('preserva gli a capo in pulsanti e forme con testo', () => {
    const button = makeElement({
      id: 'btn-multiline',
      type: 'BUTTON',
      x: 20,
      y: 30,
      width: 200,
      height: 50,
      text: 'Riga A\nRiga B',
      content: 'Riga A\nRiga B',
      label: 'Riga A\nRiga B',
      href: 'https://example.com',
      zIndex: 1,
    });
    const shape = makeElement({
      id: 'shape-multiline',
      type: 'SHAPE',
      x: 20,
      y: 120,
      width: 200,
      height: 80,
      text: 'Su\nGiù',
      shapeType: 'rect',
      fill: '#dbeafe',
      stroke: '#2563eb',
      strokeWidth: 1,
      borderStyle: 'solid',
      zIndex: 2,
    });
    const project = makeProject([button, shape]);
    const html = applyVmlFallback(
      buildHtml(buildEmailLayoutTree(buildLayoutTree(project))),
    );

    expect(html).toContain('Riga A<br>Riga B');
    expect(html).toContain('Su<br>Giù');
    expect(
      validateHtmlString(html).filter(
        issue =>
          issue.code === 'TAG_NOT_ALLOWED' ||
          issue.code === 'ATTRIBUTE_NOT_ALLOWED',
      ),
    ).toHaveLength(0);
  });
});
