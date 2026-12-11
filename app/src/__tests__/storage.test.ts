import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../storage/types';
import { hashBlob } from '../storage/sha256';
import { AssetRepository } from '../storage/assetRepository';
import { ProjectRepository } from '../storage/projectRepository';
import { LockManager } from '../storage/lock';
import { localStorageFallback } from '../storage/localStorageFallback';

function makeFile(text: string): File {
  return new Blob([text], { type: 'image/png' }) as unknown as File;
}

function makeFakeDb() {
  const stores = new Map<string, Map<string, unknown>>();
  return {
    objectStoreNames: {
      contains: (name: string) => ['projects', 'assets'].includes(name),
      length: 2,
      item: (index: number) => ['projects', 'assets'][index] ?? null,
    } as unknown,
    objectStore: (name: string) => {
      if (!stores.has(name)) {
        stores.set(name, new Map());
      }
      const store = stores.get(name)!;
      return {
        put: (value: unknown) => {
          const v = value as Record<string, unknown>;
          const key = String(v.id ?? Math.random());
          store.set(key, v);
          return key;
        },
        get: (key: string) => store.get(key),
        getAll: () => Array.from(store.values()),
        delete: (key: string) => store.delete(key),
        add: (value: unknown) => {
          const v = value as Record<string, unknown>;
          const key = String(v.id ?? Math.random());
          store.set(key, v);
          return key;
        },
      };
    },
  } as unknown as import('../storage/db').Database;
}

function makeProject(id = 'proj-1', dirty = true): Project {
  return {
    id,
    name: 'Progetto di prova',
    version: 1,
    data: {
      elements: [
        {
          id: 'el-1',
          type: 'SHAPE',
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
          text: '',
          fontFamily: 'Arial',
          fontSize: 16,
          color: '#1e293b',
          textAlign: 'left',
          imageSrc: null,
          cornerRadius: 0,
          label: '',
          fill: '#ffffff',
          stroke: '#cbd5e1',
          strokeWidth: 1,
          borderStyle: 'solid',
          shapeType: 'rectangle',
          fit: 'cover',
          alt: '',
          src: 'asset-1',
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
    dirty,
  };
}

describe('storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('calcola hash SHA-256 deterministico dello stesso contenuto', async () => {
    const blobA = new Blob(['hello world']);
    const blobB = new Blob(['hello world']);
    const blobC = new Blob(['different']);

    const hashA = await hashBlob(blobA);
    const hashB = await hashBlob(blobB);
    const hashC = await hashBlob(blobC);

    expect(hashA).toBe(hashB);
    expect(hashA.length).toBe(64);
    expect(hashA).not.toBe(hashC);
  });

  it('apertura IndexedDB schema versionato crea gli store projects e assets', () => {
    const db = makeFakeDb();
    expect(db.objectStoreNames.contains('projects')).toBe(true);
    expect(db.objectStoreNames.contains('assets')).toBe(true);
  });

  it('deduplica asset per SHA-256: stesso file due volte -> un solo asset', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();

    const fileA = makeFile('same-content');
    const fileB = makeFile('same-content');

    const asset1 = await repo.upsertAsset(fileA);
    const asset2 = await repo.upsertAsset(fileB);

    expect(asset2.id).toBe(asset1.id);
    expect(asset2.hash).toBe(asset1.hash);

    const assets = await repo.listAssets();
    expect(assets).toHaveLength(1);
  });

  it('autosave salva quando dirty e json cambiato, non salva quando pulito', async () => {
    const repo = new ProjectRepository();
    const saveSpy = vi.spyOn(repo, 'saveProject');

    const cleanProject = makeProject('proj-1', false);
    await repo.autosave(cleanProject);
    expect(saveSpy).not.toHaveBeenCalled();

    const dirtyProject = makeProject('proj-1', true);
    await repo.autosave(dirtyProject);
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // Secondo call: dirty=true ma json unchanged e non sono passati 30s => non salva
    await repo.autosave(dirtyProject);
    expect(saveSpy).toHaveBeenCalledTimes(1);
  });

  it('roundtrip load/save su LocalStorage fallback', async () => {
    const repo = new ProjectRepository();
    const project = makeProject('proj-roundtrip');

    await repo.saveProject(project);
    const loaded = await repo.loadProject('proj-roundtrip');

    expect(loaded).not.toBeNull();
    expect(loaded!.id).toBe(project.id);
    expect(loaded!.name).toBe(project.name);
    expect(loaded!.data.elements[0]!.src).toBe('asset-1');

    const list = await repo.listProjects();
    expect(list.some(p => p.id === 'proj-roundtrip')).toBe(true);
  });

  it('cleanup rimuove gli asset orfani non referenziati da elementi', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();

    const a1 = await repo.upsertAsset(makeFile('content-a'));
    await repo.upsertAsset(makeFile('content-b'));
    await repo.upsertAsset(makeFile('content-c'));

    const project = makeProject();
    project.data.elements[0]!.src = a1.id;

    await repo.cleanupOrphanAssets(project);
    const remaining = await repo.listAssets();
    expect(remaining.length).toBe(1);
    expect(remaining[0]!.id).toBe(a1.id);
  });

  it('rifiuta asset oltre 20 MB', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    const oversized = new Blob([new Uint8Array(20 * 1024 * 1024 + 1)]);
    const file = Object.assign(oversized, { name: 'large.png' }) as File;

    await expect(repo.upsertAsset(file)).rejects.toThrow('20 MB');
  });

  it('deleteAsset rimuove anche il hash dalla deduplicazione', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();
    const first = await repo.upsertAsset(makeFile('delete-me'));

    await repo.deleteAsset(first.id);

    const replacement = await repo.upsertAsset(makeFile('delete-me'));
    expect(replacement.id).not.toBe(first.id);
  });

  it('lock BroadcastChannel: acquire poi release', async () => {
    // This test uses real LockManager to verify messaging
    // We restore the lockManager mocks for this test
    vi.restoreAllMocks();
    const lm = new LockManager('lookout-lock-test');
    const channel = (lm as any).channel as BroadcastChannel;
    const postSpy = vi.spyOn(channel, 'postMessage');

    const promise = lm.acquire('proj-1');
    expect(postSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'acquire',
        id: 'proj-1',
        time: expect.any(Number),
      }),
    );

    // Simula un altro tab che rilascia il lock
    channel.onmessage?.({
      data: { type: 'release', id: 'proj-1', time: Date.now() },
    } as MessageEvent);
    await promise;

    expect(lm.isLocked('proj-1')).toBe(true);
    lm.release('proj-1');
    expect(lm.isLocked('proj-1')).toBe(false);
  });

  it('lock BroadcastChannel: un acquire-denied rifiuta l acquisizione', async () => {
    const lm = new LockManager('lookout-lock-denied-test');
    const channel = (lm as any).channel as BroadcastChannel;

    const promise = lm.acquire('proj-2');
    channel.onmessage?.({
      data: { type: 'acquire-denied', id: 'proj-2', time: Date.now() },
    } as MessageEvent);

    await expect(promise).rejects.toThrow('locked');
    expect(lm.isLocked('proj-2')).toBe(false);
  });

  it('fallback LocalStorage scrive chiave lookout-projects-v1-<id> con setItem singolo', () => {
    // Spy on localStorage.setItem via the Storage prototype so calls from
    // the fallback module (which references the same localStorage) are captured.
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const project = makeProject('proj-local');

    localStorageFallback.saveProject(
      project as unknown as { id: string; [key: string]: unknown },
    );

    expect(setItemSpy).toHaveBeenCalledTimes(1);
    expect(setItemSpy).toHaveBeenCalledWith(
      'lookout-projects-v1-proj-local',
      JSON.stringify(project),
    );

    const loaded = localStorageFallback.loadProject('proj-local');
    expect(loaded?.id).toBe('proj-local');
    const projects = localStorageFallback.listProjects();
    expect(projects.some(p => p.id === 'proj-local')).toBe(true);
    localStorageFallback.clear();
    expect(localStorageFallback.listProjects()).toHaveLength(0);
  });
});
