/**
 * 6.5 — Roundtrip persistenza byte-identical (PIANO-RIFATTURA-UI).
 *
 * Costruisce un Project v2 deterministico (timestamp fissi, 2 elementi,
 * page bianca 600x900), lo salva con ProjectRepository e lo ricarica con
 * loadProject(id). In jsdom IndexedDB non e disponibile: il repository usa
 * il fallback localStorage (stesso pattern di
 * integration.autosave-export.test.ts).
 *
 * Asserzione stretta: JSON.stringify(loaded) === JSON.stringify(project).
 * Se il roundtrip non fosse byte-identical il test deve fallire mostrando
 * il diff esatto: NON indebolire ad asserzione semantica.
 *
 * Nota (evidenza Serena su migrations.ts): un record gia v2 viene
 * restituito cosi com'e da tryMigrateProjectRecord (isV2Project), quindi
 * il roundtrip via JSON.stringify/parse deve conservare ordine delle
 * chiavi e valori.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { ProjectRepository } from '../storage/projectRepository';
import type { Project } from '../storage/types';
import type { CanvasElement, PageSettings } from '../store/types';

const FIXED_NOW = '2026-12-04T00:00:00.000Z';

function makePage(): PageSettings {
  return {
    width: 600,
    height: 900,
    backgroundColor: '#ffffff',
    gridSize: 10,
    safeOutlook: false,
  };
}

function makeElements(): CanvasElement[] {
  return [
    {
      id: 'el-text-1',
      type: 'TEXT',
      x: 20,
      y: 30,
      width: 200,
      height: 40,
      rotation: 0,
      zIndex: 0,
      opacity: 1,
      locked: false,
      visible: true,
      content: 'Ciao golden',
      fontFamily: 'Arial',
      fontSize: 16,
      fontWeight: 'normal',
      color: '#1e293b',
      lineHeight: 1.2,
      letterSpacing: 0,
      textAlign: 'left',
      fill: 'transparent',
      stroke: '#cbd5e1',
      strokeWidth: 0,
      borderStyle: 'none',
      src: '',
      scaleX: 1,
      scaleY: 1,
      text: 'Ciao golden',
      imageSrc: null,
      cornerRadius: 0,
      label: 'Ciao golden',
    },
    {
      id: 'el-shape-1',
      type: 'SHAPE',
      x: 20,
      y: 110,
      width: 160,
      height: 120,
      rotation: 0,
      zIndex: 1,
      opacity: 1,
      locked: false,
      visible: true,
      content: '',
      fontFamily: 'Arial',
      fontSize: 16,
      fontWeight: 'normal',
      color: '#1e293b',
      textAlign: 'left',
      fill: '#ffffff',
      stroke: '#cbd5e1',
      strokeWidth: 1,
      borderStyle: 'solid',
      shapeType: 'rect',
      src: '',
      scaleX: 1,
      scaleY: 1,
      text: '',
      imageSrc: null,
      cornerRadius: 8,
      label: '',
    },
  ];
}

function makeProjectV2(): Project {
  return {
    id: 'golden-roundtrip-project',
    name: 'Golden roundtrip',
    version: 2,
    dirty: false,
    data: {
      elements: makeElements(),
      page: makePage(),
      assets: [],
      presets: [],
    },
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

describe('6.5 roundtrip persistenza byte-identical', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('saveProject -> loadProject e byte-identical per Project v2 deterministico', async () => {
    const repo = new ProjectRepository();
    const project = makeProjectV2();

    await repo.saveProject(project);
    const loaded = await repo.loadProject(project.id);

    expect(loaded).not.toBeNull();
    // Byte-identical: stessa serializzazione, stesso ordine delle chiavi.
    expect(JSON.stringify(loaded)).toBe(JSON.stringify(project));
    expect(JSON.stringify(loaded, null, 2)).toMatchSnapshot();
  });
});
