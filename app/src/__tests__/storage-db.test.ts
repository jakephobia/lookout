import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHEMA_VERSION, openDatabase } from '../storage/db';
import { ProjectRepository } from '../storage/projectRepository';

function makeProject(id: string) {
  return {
    id,
    name: 'IndexedDB project',
    version: 2,
    data: {
      elements: [],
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
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeLegacyProject(id: string) {
  return {
    ...makeProject(id),
    version: 1,
    data: {
      ...makeProject(id).data,
      elements: [
        {
          id: 'legacy-text',
          type: 'TEXT',
          text: 'Migrated from IndexedDB',
          x: 0,
          y: 0,
          width: 100,
          height: 30,
        },
      ],
    },
  };
}

describe('openDatabase', () => {
  it('crea gli store projects e assets alla versione schema attesa', async () => {
    const db = await openDatabase();

    expect(db.objectStoreNames.contains('projects')).toBe(true);
    expect(db.objectStoreNames.contains('assets')).toBe(true);
    expect(db.version).toBe(DEFAULT_SCHEMA_VERSION);

    db.close();
  });

  it('ProjectRepository legge un progetto dal vero adapter IndexedDB', async () => {
    const id = `idb-${crypto.randomUUID()}`;
    const db = await openDatabase();
    const project = makeProject(id);
    await db.objectStore('projects').put(project);

    const repo = new ProjectRepository();
    const projects = await repo.listProjects();

    expect(projects.find(item => item.id === id)).toEqual(project);
    repo.close();
    db.close();
  });

  it('migra e persiste i record legacy in IndexedDB', async () => {
    const id = `legacy-idb-${crypto.randomUUID()}`;
    const db = await openDatabase();
    await db.objectStore('projects').put(makeLegacyProject(id));

    const repo = new ProjectRepository();
    const projects = await repo.listProjects();
    const migrated = await repo.loadProject(id);

    expect(projects.find(item => item.id === id)?.version).toBe(2);
    expect(migrated?.data.elements[0]?.content).toBe('Migrated from IndexedDB');
    repo.close();
    db.close();
  });
});
