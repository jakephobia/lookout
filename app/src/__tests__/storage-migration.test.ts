import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../storage/types';
import {
  migrateProjectRecord,
  tryMigrateProjectRecord,
} from '../storage/migrations';
import { ProjectRepository, isProject } from '../storage/projectRepository';
import { localStorageFallback } from '../storage/localStorageFallback';
import {
  MAX_PROJECT_ELEMENTS,
  MAX_PROJECT_JSON_LENGTH,
} from '../storage/limits';

function makeV2Project(id = 'proj-v2'): Project {
  return {
    id,
    name: 'Progetto v2',
    version: 2,
    data: {
      elements: [
        {
          id: 'el-1',
          type: 'TEXT',
          x: 10,
          y: 20,
          width: 100,
          height: 50,
          rotation: 0,
          zIndex: 0,
          opacity: 1,
          locked: false,
          visible: true,
          scaleX: 1,
          scaleY: 1,
          text: 'Ciao',
          content: 'Ciao',
          fontFamily: 'Arial',
          fontSize: 16,
          color: '#000000',
          textAlign: 'left',
          imageSrc: null,
          src: '',
          cornerRadius: 0,
          label: '',
        },
      ],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: false,
      },
      assets: [],
      presets: [],
    },
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    dirty: false,
  };
}

function makeLegacyV1Record(id = 'proj-legacy') {
  return {
    id,
    name: 'Progetto Legacy',
    version: 1,
    data: {
      elements: [
        {
          id: 'el-legacy',
          type: 'IMAGE',
          x: 5,
          y: 15,
          width: 80,
          height: 60,
          rotation: 0,
          zIndex: 0,
          opacity: 1,
          locked: false,
          visible: true,
          scaleX: 1,
          scaleY: 1,
          text: 'Testo legacy',
          imageSrc: 'asset-legacy.png',
          cornerRadius: 0,
          label: 'Etichetta',
        },
      ],
      page: {
        width: 650,
        height: 800,
        backgroundColor: '#fafafa',
        gridSize: 5,
        safeOutlook: true,
      },
      assets: [],
      presets: [],
    },
    createdAt: '2025-12-01T00:00:00Z',
    updatedAt: '2025-12-02T00:00:00Z',
    dirty: true,
  };
}

describe('migrations', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('migrateProjectRecord è idempotente su record già v2', () => {
    const v2 = makeV2Project();
    const first = migrateProjectRecord(v2);
    const second = migrateProjectRecord(first);
    expect(first).toBe(v2);
    expect(second).toBe(v2);
  });

  it('migra un record legacy v1 verso v2 preservando id/nome/timestamp', () => {
    const legacy = makeLegacyV1Record();
    const migrated = migrateProjectRecord(legacy);
    expect(migrated).not.toBeNull();
    expect(migrated!.id).toBe('proj-legacy');
    expect(migrated!.name).toBe('Progetto Legacy');
    expect(migrated!.version).toBe(2);
    expect(migrated!.createdAt).toBe('2025-12-01T00:00:00Z');
    expect(migrated!.updatedAt).toBe('2025-12-02T00:00:00Z');
    expect(migrated!.dirty).toBe(true);
  });

  it('migra elementi legacy: text→content, imageSrc→src, mantiene campi legacy', () => {
    const legacy = makeLegacyV1Record();
    const migrated = migrateProjectRecord(legacy)!;
    const el = migrated.data.elements[0]!;
    expect(el.content).toBe('Testo legacy');
    expect(el.text).toBe('Testo legacy');
    expect(el.src).toBe('asset-legacy.png');
    expect(el.imageSrc).toBe('asset-legacy.png');
    expect(el.label).toBe('Etichetta');
    expect(el.scaleX).toBe(1);
    expect(el.scaleY).toBe(1);
  });

  it('migra page settings legacy', () => {
    const legacy = makeLegacyV1Record();
    const migrated = migrateProjectRecord(legacy)!;
    expect(migrated.data.page.width).toBe(650);
    expect(migrated.data.page.height).toBe(800);
    expect(migrated.data.page.gridSize).toBe(5);
    expect(migrated.data.page.safeOutlook).toBe(true);
  });

  it('tryMigrateProjectRecord scarta record non oggetto senza lanciare', () => {
    expect(tryMigrateProjectRecord(null)).toBeNull();
    expect(tryMigrateProjectRecord('stringa')).toBeNull();
    expect(tryMigrateProjectRecord(42)).toBeNull();
  });

  it('migra un record legacy con tag vuoto preservando i dati (andata/ritorno)', () => {
    const legacy = makeLegacyV1Record('proj-tag-legacy-migrato');
    const migrated = migrateProjectRecord(legacy);
    expect(migrated).not.toBeNull();
    expect(migrated!.tag).toBe('');
    expect(migrated!.data.page).toEqual(legacy.data.page);
    expect(migrated!.data.elements).toHaveLength(1);
    expect(migrated!.data.elements[0]!.content).toBe('Testo legacy');
    expect(migrateProjectRecord(migrated)).toBe(migrated);
  });

  it('conserva il tag di un progetto v2 nel salvataggio e ricaricamento', async () => {
    const project: Project = {
      ...makeV2Project('proj-con-tag'),
      tag: 'campagna',
    };
    expect(migrateProjectRecord(project)).toBe(project);

    const repo = new ProjectRepository();
    await repo.saveProject(project);
    const loaded = await repo.loadProject(project.id);
    expect(loaded).not.toBeNull();
    expect(loaded!.tag).toBe('campagna');
    expect(loaded!.data).toEqual(project.data);

    const legacyMigrated = migrateProjectRecord(
      makeLegacyV1Record('proj-legacy-con-tag'),
    )!;
    await repo.saveProject(legacyMigrated);
    const loadedLegacy = await repo.loadProject(legacyMigrated.id);
    expect(loadedLegacy).not.toBeNull();
    expect(loadedLegacy!.tag).toBe('');
    expect(loadedLegacy!.data.elements[0]!.content).toBe('Testo legacy');
  });

  it('legge un progetto v2 esistente senza tag senza perdere dati', async () => {
    const project = makeV2Project('proj-senza-tag');
    localStorageFallback.saveProject(
      project as unknown as { id: string; [key: string]: unknown },
    );
    const repo = new ProjectRepository();
    const loaded = await repo.loadProject(project.id);
    expect(loaded).not.toBeNull();
    expect(loaded!.tag ?? '').toBe('');
    expect(loaded!.name).toBe(project.name);
    expect(loaded!.data).toEqual(project.data);
  });

  it('loadProject migra un record legacy da localStorage fallback', async () => {
    const legacy = makeLegacyV1Record('proj-load-legacy');
    localStorageFallback.saveProject(
      legacy as unknown as { id: string; [key: string]: unknown },
    );
    const repo = new ProjectRepository();
    const loaded = await repo.loadProject('proj-load-legacy');
    expect(loaded).not.toBeNull();
    expect(loaded!.version).toBe(2);
    expect(loaded!.data.elements[0]!.content).toBe('Testo legacy');
  });

  it('listProjects migra record legacy e scarta singolarmente i corrotti', async () => {
    const legacy = makeLegacyV1Record('proj-list-legacy');
    localStorageFallback.saveProject(
      legacy as unknown as { id: string; [key: string]: unknown },
    );
    // Record corrotto: id valido ma data.elements non array
    localStorage.setItem(
      'lookout-projects-v1-proj-corrotto',
      JSON.stringify({
        id: 'proj-corrotto',
        name: 'Corrotto',
        version: 1,
        data: { elements: 'non-array' },
      }),
    );
    const repo = new ProjectRepository();
    const list = await repo.listProjects();
    const ids = list.map(p => p.id);
    expect(ids).toContain('proj-list-legacy');
    expect(ids).not.toContain('proj-corrotto');
  });

  it('listProjects non elimina dal fallback un record JSON corrotto', async () => {
    const key = 'lookout-projects-v1-proj-corrotto-json';
    localStorage.setItem(key, '{corrotto');

    const repo = new ProjectRepository();
    await expect(repo.listProjects()).rejects.toThrow(
      /Nessun progetto recuperabile/,
    );
    expect(localStorage.getItem(key)).toBe('{corrotto');
  });

  it('non avvia il seed se il record fallback ha JSON valido ma schema non valido', async () => {
    const key = 'lookout-projects-v1-proj-schema-corrotto';
    const raw = JSON.stringify({
      id: 'proj-schema-corrotto',
      name: 'Corrotto',
      version: 1,
      data: { elements: 'non-array' },
    });
    localStorage.setItem(key, raw);

    const repo = new ProjectRepository();
    await expect(repo.listProjects()).rejects.toThrow(
      /Nessun progetto recuperabile/,
    );
    expect(localStorage.getItem(key)).toBe(raw);
  });

  it('non degrada un progetto salvato da una versione futura', () => {
    const future = {
      ...makeLegacyV1Record('future'),
      version: 3,
      data: {
        ...makeLegacyV1Record('future').data,
        futureField: 'must remain untouched',
      },
    };
    expect(migrateProjectRecord(future)).toBeNull();
    expect(tryMigrateProjectRecord(future)).toBeNull();
  });

  it('non scarta silenziosamente gli elementi non migrabili', () => {
    const legacy = makeLegacyV1Record('partially-corrupt');
    const partiallyCorrupt = {
      ...legacy,
      data: {
        ...legacy.data,
        elements: [...legacy.data.elements, { invalid: true }],
      },
    };

    expect(migrateProjectRecord(partiallyCorrupt)).toBeNull();
  });

  it('scarta senza crash progetti con elementi oltre il limite', () => {
    const legacy = makeLegacyV1Record('too-many');
    const tooMany = {
      ...legacy,
      data: {
        ...legacy.data,
        elements: Array.from({ length: MAX_PROJECT_ELEMENTS + 1 }, () => ({
          id: 'el',
          type: 'TEXT',
        })),
      },
    };
    expect(tryMigrateProjectRecord(tooMany)).toBeNull();
  });

  it('isProject rifiuta campi malformati o pagine non valide', () => {
    const valid = makeV2Project('valid');
    expect(isProject(valid)).toBe(true);
    expect(
      isProject({
        ...valid,
        data: {
          ...valid.data,
          elements: [{ id: '', type: 'TEXT' }],
        },
      }),
    ).toBe(false);
    expect(
      isProject({
        ...valid,
        data: {
          ...valid.data,
          page: { ...valid.data.page, width: Number.NaN },
        },
      }),
    ).toBe(false);
    const malformedLanguagePages = {
      ...valid,
      data: {
        ...valid.data,
        languagePages: {
          en: { elements: 'non-array', page: valid.data.page },
        },
      },
    };
    expect(isProject(malformedLanguagePages)).toBe(false);
    expect(tryMigrateProjectRecord(malformedLanguagePages)).toBeNull();
  });

  it('record localStorage oltre il limite viene ignorato senza crash', async () => {
    const key = 'lookout-projects-v1-proj-huge';
    localStorage.setItem(
      key,
      `{"id":"proj-huge","pad":"${'x'.repeat(MAX_PROJECT_JSON_LENGTH)}"}`,
    );

    expect(localStorageFallback.loadProject('proj-huge')).toBeNull();
    expect(localStorageFallback.hasUnreadableProjects()).toBe(true);
    const repo = new ProjectRepository();
    await expect(repo.loadProject('proj-huge')).resolves.toBeNull();
    expect(localStorage.getItem(key)?.length).toBeGreaterThan(
      MAX_PROJECT_JSON_LENGTH,
    );
  });

  it('saveProject ritenta su errore transient e riesce al terzo tentativo', async () => {
    const repo = new ProjectRepository();
    const project = makeV2Project('proj-retry');
    let calls = 0;
    const original = (
      repo as unknown as {
        saveProjectNow: (p: Project) => Promise<void>;
      }
    ).saveProjectNow;
    vi.spyOn(
      repo as unknown as { saveProjectNow: (p: Project) => Promise<void> },
      'saveProjectNow',
    ).mockImplementation(() => {
      calls += 1;
      if (calls < 3) {
        throw new Error('transient failure');
      }
      return original.call(repo, project);
    });
    await expect(repo.saveProject(project)).resolves.toBeUndefined();
    expect(calls).toBe(3);
  });

  it('saveProject lancia errore actionable dopo il massimo dei tentativi', async () => {
    const repo = new ProjectRepository();
    const project = makeV2Project('proj-fail');
    vi.spyOn(
      repo as unknown as { saveProjectNow: (p: Project) => Promise<void> },
      'saveProjectNow',
    ).mockRejectedValue(new Error('quota exceeded'));
    await expect(repo.saveProject(project)).rejects.toThrow(
      /Impossibile salvare/,
    );
  });
});
