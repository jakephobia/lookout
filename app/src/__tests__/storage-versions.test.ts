import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDB } from 'idb';
import {
  DEFAULT_SCHEMA_VERSION,
  openDatabase,
  type Database,
} from '../storage/db';
import { ProjectRepository } from '../storage/projectRepository';
import type { Project } from '../storage/types';

function makeProject(id = 'proj-versions', text = 'Prima'): Project {
  return {
    id,
    name: 'Progetto versioni',
    version: 2,
    data: {
      elements: [
        {
          id: 'el-1',
          type: 'TEXT',
          x: 10,
          y: 20,
          width: 100,
          height: 40,
          rotation: 0,
          zIndex: 0,
          opacity: 1,
          locked: false,
          visible: true,
          scaleX: 1,
          scaleY: 1,
          text,
          content: text,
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
        safeOutlook: true,
      },
      assets: [],
      presets: [],
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    dirty: false,
  };
}

function withText(base: Project, text: string): Project {
  return {
    ...base,
    data: {
      ...base.data,
      elements: base.data.elements.map(element => ({
        ...element,
        text,
        content: text,
      })),
    },
    updatedAt: new Date().toISOString(),
  };
}

describe('versioni progetto (storage)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('upgrade schema v2 -> v3 aggiunge projectVersions senza perdere i progetti', async () => {
    const dbName = `lookout-upgrade-${crypto.randomUUID()}`;
    const legacyDb = await openDB(dbName, 2, {
      upgrade(database) {
        database.createObjectStore('projects', { keyPath: 'id' });
        database.createObjectStore('assets', { keyPath: 'id' });
      },
    });
    const existing = makeProject('proj-esistente', 'Da preservare');
    await legacyDb.put('projects', existing);
    legacyDb.close();

    const upgraded = await openDatabase(dbName);
    expect(DEFAULT_SCHEMA_VERSION).toBeGreaterThanOrEqual(3);
    expect(upgraded.version).toBe(DEFAULT_SCHEMA_VERSION);
    expect(upgraded.objectStoreNames.contains('projects')).toBe(true);
    expect(upgraded.objectStoreNames.contains('assets')).toBe(true);
    expect(upgraded.objectStoreNames.contains('projectVersions')).toBe(true);

    const preserved = await upgraded
      .objectStore('projects')
      .get('proj-esistente');
    expect(preserved).toEqual(existing);

    const rawIndexedDb = await openDB(dbName, DEFAULT_SCHEMA_VERSION);
    const indexNames =
      rawIndexedDb.transaction('projectVersions').store.indexNames;
    expect(Array.from(indexNames)).toContain('projectId');
    rawIndexedDb.close();
    upgraded.close();
  });

  it('salva uno snapshot a ogni salvataggio e mantiene al massimo 10 versioni', async () => {
    const id = `proj-max-${crypto.randomUUID()}`;
    const repo = new ProjectRepository();
    const base = makeProject(id, 'v1');

    await repo.saveProject(withText(base, 'v1'));
    const firstVersionId = (await repo.listVersions(id))[0]!.id;
    for (let index = 2; index <= 12; index += 1) {
      await repo.saveProject(withText(base, `v${index}`));
    }

    const versions = await repo.listVersions(id);
    expect(versions).toHaveLength(10);
    expect(versions[0]?.project.data.elements[0]?.content).toBe('v12');
    expect(
      versions.some(
        version => version.project.data.elements[0]?.content === 'v1',
      ),
    ).toBe(false);
    expect(
      versions.some(
        version => version.project.data.elements[0]?.content === 'v2',
      ),
    ).toBe(false);
    expect(
      versions.some(
        version => version.project.data.elements[0]?.content === 'v12',
      ),
    ).toBe(true);
    for (let index = 1; index < versions.length; index += 1) {
      expect(versions[index - 1]!.createdAt).toBeGreaterThanOrEqual(
        versions[index]!.createdAt,
      );
    }
    const oldestRemaining = versions[versions.length - 1]!;
    await expect(
      repo.getProjectVersion(oldestRemaining.id),
    ).resolves.not.toBeNull();
    await expect(repo.getProjectVersion(firstVersionId)).resolves.toBeNull();
    repo.close();
  });

  it('non duplica una versione identica e conserva la versione corrente prima del ripristino', async () => {
    const id = `proj-restore-${crypto.randomUUID()}`;
    const repo = new ProjectRepository();
    const stateA = makeProject(id, 'versione A');
    const stateB = withText(stateA, 'versione B');

    await repo.saveProject(stateA);
    await repo.saveProject(stateA);
    expect(await repo.listVersions(id)).toHaveLength(1);

    await repo.saveProject(stateB);
    const versionsBefore = await repo.listVersions(id);
    expect(versionsBefore).toHaveLength(2);
    const versionA = versionsBefore.find(
      version => version.project.data.elements[0]?.content === 'versione A',
    );
    expect(versionA).toBeDefined();

    const restored = await repo.getProjectVersion(versionA!.id);
    expect(restored).not.toBeNull();
    expect(restored!.project.data.elements[0]?.content).toBe('versione A');

    const restoredProject: Project = {
      ...stateB,
      data: restored!.project.data,
      updatedAt: new Date().toISOString(),
    };
    await repo.saveProject(restoredProject);
    const versionsAfter = await repo.listVersions(id);
    expect(
      versionsAfter.some(
        version => version.project.data.elements[0]?.content === 'versione B',
      ),
    ).toBe(true);
    expect(
      versionsAfter.some(
        version => version.project.data.elements[0]?.content === 'versione A',
      ),
    ).toBe(true);
    const loaded = await repo.loadProject(id);
    expect(loaded?.data.elements[0]?.content).toBe('versione A');
    repo.close();
  });

  it('funziona con fallback localStorage se IndexedDB non disponibile', async () => {
    const id = `proj-local-${crypto.randomUUID()}`;
    const repo = new ProjectRepository();
    await repo.listProjects();
    (repo as unknown as { db: Database | null }).db = null;

    const base = makeProject(id, 'locale 1');
    for (let index = 1; index <= 12; index += 1) {
      await repo.saveProject(withText(base, `locale ${index}`));
    }
    const versions = await repo.listVersions(id);
    expect(versions).toHaveLength(10);
    expect(versions[0]?.project.data.elements[0]?.content).toBe('locale 12');

    const loaded = await repo.loadProject(id);
    expect(loaded?.data.elements[0]?.content).toBe('locale 12');
    repo.close();
  });

  it('non fa fallire il salvataggio se lo store versioni IndexedDB va in errore', async () => {
    const id = `proj-error-${crypto.randomUUID()}`;
    const savedProjects = new Map<string, unknown>();
    const failingVersionStore = {
      get: () => Promise.reject(new Error('store versioni non disponibile')),
      put: () => Promise.reject(new Error('store versioni non disponibile')),
      getAll: () => Promise.reject(new Error('store versioni non disponibile')),
      delete: () => Promise.reject(new Error('store versioni non disponibile')),
    };
    const fakeDb = {
      objectStoreNames: {
        contains: (name: string) =>
          name === 'projects' || name === 'projectVersions',
      },
      objectStore: (name: string) => {
        if (name === 'projectVersions') {
          return failingVersionStore;
        }
        return {
          get: (key: string) => Promise.resolve(savedProjects.get(key)),
          put: (value: unknown) => {
            const record = value as { id: string };
            savedProjects.set(record.id, value);
            return Promise.resolve(record.id);
          },
          getAll: () => Promise.resolve(Array.from(savedProjects.values())),
          delete: (key: string) => {
            savedProjects.delete(key);
            return Promise.resolve();
          },
        };
      },
      version: DEFAULT_SCHEMA_VERSION,
      close: vi.fn(),
    } as unknown as Database;

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    const repo = new ProjectRepository();
    await repo.listProjects();
    (repo as unknown as { db: Database | null }).db = fakeDb;

    const project = makeProject(id, 'salvato nonostante errore');
    await expect(repo.saveProject(project)).resolves.toBeUndefined();
    expect(savedProjects.has(id)).toBe(true);

    const versions = await repo.listVersions(id);
    expect(Array.isArray(versions)).toBe(true);
    expect(versions.length).toBeLessThanOrEqual(10);
    expect(versions[0]?.project.data.elements[0]?.content).toBe(
      'salvato nonostante errore',
    );
    const loaded = await repo.loadProject(id);
    expect(loaded?.data.elements[0]?.content).toBe('salvato nonostante errore');
    expect(warnSpy).toHaveBeenCalled();
    repo.close();
  });
});
