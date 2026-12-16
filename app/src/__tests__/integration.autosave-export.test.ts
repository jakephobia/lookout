/**
 * Integration test: autosave + export pipeline
 *
 * Covers:
 * - autosave triggers: dirty flag + 500-char threshold + 30s due
 * - saveProject / loadProject roundtrip (localStorage fallback)
 * - Full export pipeline: canvas JSON → buildLayoutTree → buildEmailLayoutTree
 *   → buildHtml → applyVmlFallback → HTML with doctype + MSO conditional comments
 * - Export time < 2s on average project
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectRepository } from '../storage/projectRepository';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { applyVmlFallback } from '../compiler/vmlFallback';
import type { CanvasElement, PageSettings } from '../store/types';
import type { Project } from '../storage/types';
import { buildExportPack } from '../utils/exportPack';

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: `el-${Math.random().toString(36).slice(2)}`,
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

function makeProject(
  id = 'project-1',
  elements: CanvasElement[] = [],
): Project {
  const page: PageSettings = {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
  const now = '2026-12-04T00:00:00.000Z';
  return {
    id,
    name: 'Progetto di prova',
    version: 1,
    data: { elements, page, assets: [], presets: [] },
    createdAt: now,
    updatedAt: now,
    dirty: true,
  };
}

// Progetto con 'count' elementi (Text + Shape + Container base).
function makeProjectWithElements(count: number): Project {
  const elements: CanvasElement[] = [];
  for (let i = 0; i < count; i += 1) {
    if (i % 3 === 0) {
      elements.push(
        makeElement({ id: `el-${i}`, type: 'TEXT', x: i * 10, y: i * 10 }),
      );
    } else if (i % 3 === 1) {
      elements.push(
        makeElement({ id: `el-${i}`, type: 'SHAPE', cornerRadius: i * 2 }),
      );
    } else {
      elements.push(makeElement({ id: `el-${i}`, type: 'CONTAINER' }));
    }
  }
  return makeProject(`proj-${count}`, elements) as unknown as Project;
}

describe('autosave behavior (dirty + 500-char threshold + 30s due)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clean project (dirty=false) non salva', async () => {
    const repo = new ProjectRepository();
    const saveSpy = vi.spyOn(repo, 'saveProject');
    const project = makeProject('clean');
    project.dirty = false;
    await repo.autosave(project);
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('primo autosave su progetto dirty salva (lastJson vuoto)', async () => {
    const repo = new ProjectRepository();
    const saveSpy = vi.spyOn(repo, 'saveProject');
    const project = makeProject('first-save');
    await repo.autosave(project);
    expect(saveSpy).toHaveBeenCalledTimes(1);
  });

  it('autosave consecutivo con JSON identico non risparmia', async () => {
    const repo = new ProjectRepository();
    const saveSpy = vi.spyOn(repo, 'saveProject');
    const project = makeProject('no-change');
    await repo.autosave(project);
    await repo.autosave(project);
    expect(saveSpy).toHaveBeenCalledTimes(1);
  });

  it('cambiamento < 500 caratteri entro 30s non salva', async () => {
    const repo = new ProjectRepository();
    const saveSpy = vi.spyOn(repo, 'saveProject');
    const project = makeProject('small-change', [makeElement()]);
    await repo.autosave(project); // primo save → lastJson = json originale

    // piccola modifica: +10 caratteri nel testo
    project.data.elements[0]!.text += ' piccola modifica';
    await repo.autosave(project);
    expect(saveSpy).toHaveBeenCalledTimes(1);
  });

  it('cambiamento >= 500 caratteri salva anche entro 30s', async () => {
    const repo = new ProjectRepository();
    const saveSpy = vi.spyOn(repo, 'saveProject');
    const project = makeProject('big-change', [makeElement()]);
    await repo.autosave(project); // primo save

    // grande modifica: +600 caratteri
    project.data.elements[0]!.text += 'x'.repeat(600);
    await repo.autosave(project);
    expect(saveSpy).toHaveBeenCalledTimes(2);
  });

  it('scadenza 30s salva anche per cambiamenti piccoli', async () => {
    const repo = new ProjectRepository();
    const saveSpy = vi.spyOn(repo, 'saveProject');
    // Mock time prima del primo autosave: lastSavedAt = 1_000_000
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => 1_000_000);
    const project = makeProject('due-30s', [makeElement()]);
    await repo.autosave(project); // primo save → lastSavedAt = 1_000_000

    // piccola modifica, < 30s → non salva
    project.data.elements[0]!.text += 'z'.repeat(10);
    await repo.autosave(project);
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // stessa piccola modifica, ma > 30s (1_031_000) → scadenza → salva
    nowSpy.mockImplementation(() => 1_031_000);
    await repo.autosave(project);
    expect(saveSpy).toHaveBeenCalledTimes(2);

    nowSpy.mockRestore();
  });
});

describe('saveProject / loadProject roundtrip', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('salva e ricarica progetto con elementi, page, assets, presets', async () => {
    const repo = new ProjectRepository();
    const project = makeProject('roundtrip-idb', [
      makeElement({ id: 'el-1', type: 'TEXT', text: 'Ciao' }),
      makeElement({ id: 'el-2', type: 'SHAPE', cornerRadius: 8 }),
      makeElement({ id: 'el-3', type: 'CONTAINER' }),
    ]);

    await repo.saveProject(project);
    const loaded = await repo.loadProject('roundtrip-idb');

    expect(loaded).not.toBeNull();
    expect(loaded!.id).toBe(project.id);
    expect(loaded!.name).toBe(project.name);
    expect(loaded!.version).toBe(2); // migrazione v1→v2
    expect(loaded!.data.elements).toHaveLength(project.data.elements.length);
    // Semantic roundtrip: proprietà chiave preservate, campi nuovi (content, src) mappati
    loaded!.data.elements.forEach((el, i) => {
      const orig = project.data.elements[i]!;
      expect(el.id).toBe(orig.id);
      expect(el.type).toBe(orig.type);
      expect(el.x).toBe(orig.x);
      expect(el.y).toBe(orig.y);
      expect(el.width).toBe(orig.width);
      expect(el.height).toBe(orig.height);
      // content/src derivati da legacy text/imageSrc
      if (orig.type === 'TEXT' || typeof orig.text === 'string') {
        expect(el.content).toBe(orig.text);
        expect(el.text).toBe(orig.text);
      }
      if (typeof orig.imageSrc === 'string') {
        expect(el.src).toBe(orig.imageSrc);
        expect(el.imageSrc).toBe(orig.imageSrc);
      }
    });
    expect(loaded!.data.page).toEqual(project.data.page);
    expect(loaded!.data.assets).toEqual(project.data.assets);
    expect(loaded!.data.presets).toEqual(project.data.presets);
  });

  it('elenco progetti include il progetto salvato', async () => {
    const repo = new ProjectRepository();
    await repo.saveProject(makeProject('proj-list-1'));
    await repo.saveProject(makeProject('proj-list-2'));
    const list = await repo.listProjects();
    expect(list.some(p => p.id === 'proj-list-1')).toBe(true);
    expect(list.some(p => p.id === 'proj-list-2')).toBe(true);
  });
});

describe('Export pipeline completa', () => {
  it('canvas JSON → buildLayoutTree → buildEmailLayoutTree → buildHtml → applyVmlFallback produce HTML valido con doctype e MSO', () => {
    // progetto medio: testo, shape rounded, container con figli
    const project = makeProjectWithElements(20);
    project.data.elements.push(
      makeElement({ id: 'rounded-1', type: 'SHAPE', cornerRadius: 12 }),
    );

    const layout = buildLayoutTree(project);
    expect(layout.length).toBeGreaterThan(0);

    const emailLayout = buildEmailLayoutTree(layout);
    expect(emailLayout.length).toBeGreaterThan(0);

    const html = buildHtml(emailLayout);
    const finalHtml = applyVmlFallback(html);

    // doctype HTML5
    expect(finalHtml).toContain('<!DOCTYPE html>');
    // conditional comment MSO nel head
    expect(finalHtml).toMatch(/<!--\[if mso\]>/);
    // VML roundrect per elemento rounded
    expect(finalHtml).toMatch(/v:roundrect/);
    // struttura table-based
    expect(finalHtml).toContain('<table role="presentation"');
    // escaping HTML entity in testo
    expect(finalHtml).not.toContain('&lt;');
  });

  it('export time < 2s su progetto medio (100 elementi)', () => {
    const project = makeProjectWithElements(100);
    project.data.elements.push(
      makeElement({ id: 'rounded-1', type: 'SHAPE', cornerRadius: 8 }),
    );

    const start = performance.now();
    const layout = buildLayoutTree(project);
    const emailLayout = buildEmailLayoutTree(layout);
    const html = buildHtml(emailLayout);
    applyVmlFallback(html);
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(2000);
  });

  it('pacchetto export: immagine nel progetto → .eml multipart/related con CID', () => {
    const pngBytes = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from('integration', 'utf8'),
    ]);
    const dataUri = `data:image/png;base64,${pngBytes.toString('base64')}`;
    const image = makeElement({
      id: 'image-int',
      type: 'IMAGE',
      width: 120,
      height: 80,
      alt: 'Logo',
      src: dataUri,
      imageSrc: dataUri,
    });
    const project = makeProject('proj-eml-cid', [image]);
    const pack = buildExportPack({
      elements: project.data.elements,
      page: project.data.page,
      generatedAt: '2026-12-16T10:00:00.000Z',
    });

    expect(pack.html).toContain(dataUri);
    expect(pack.attachedImageCount).toBe(1);
    expect(pack.eml).toContain(
      'Content-Type: multipart/related; type="text/html"; boundary="',
    );
    expect(pack.eml).toContain(
      'Content-Type: image/png; name="lookout-image-1.png"',
    );
    expect(pack.eml).toContain('Content-ID: <lookout-image-1@lookout>');
    expect(pack.eml).toContain('Content-Transfer-Encoding: base64');
    expect(pack.eml).not.toContain(dataUri);
  });
});
