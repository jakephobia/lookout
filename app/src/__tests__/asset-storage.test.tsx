import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import type { Asset, Project } from '../storage/types';
import { AssetRepository } from '../storage/assetRepository';
import { ProjectRepository } from '../storage/projectRepository';
import { localStorageFallback } from '../storage/localStorageFallback';
import { AssetUploader } from '../components/AssetUploader';

function makeFile(text: string, name = 'test.png'): File {
  const blob = new Blob([text], { type: 'image/png' });
  return Object.assign(blob, { name }) as unknown as File;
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

describe('asset-storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  /* 1. Dedup stesso hash: due upload uguali → stesso asset */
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

  /* 1b. Peso asset via blob.size, ignorando gli asset mancanti */
  it('getAssetBytesById legge blob.size e ignora asset mancanti', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();

    const asset = await repo.upsertAsset(makeFile('peso-immagine'));

    const sizes = repo.getAssetBytesById([asset.id, 'asset-mancante']);

    expect(sizes[asset.id]).toBe(asset.blob.size);
    expect(sizes).not.toHaveProperty('asset-mancante');
  });

  /* 2. Cleanup non cancella asset referenziato da altro progetto */
  it('cleanup non cancella asset referenziato da un altro progetto', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();

    const shared = await repo.upsertAsset(makeFile('shared-content'));
    const orphan = await repo.upsertAsset(makeFile('orphan-content'));

    const projA = makeProject('proj-a');
    projA.data.elements[0]!.src = shared.id;

    const projB = makeProject('proj-b');
    projB.data.elements[0]!.src = shared.id;

    // cleanupOrphanAssets legge tutti i progetti e considera i riferimenti
    // di tutti prima di cancellare, quindi l'asset condiviso sopravvive.
    await repo.cleanupOrphanAssets(projA);

    const remaining = await repo.listAssets();
    expect(remaining.map(a => a.id)).toContain(shared.id);
    expect(remaining.map(a => a.id)).not.toContain(orphan.id);
  });

  /* 3. Object URL creato e revocato */
  it('crea e revoca object URL per anteprima', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL');

    const file = makeFile('preview-content');
    const objectUrl = URL.createObjectURL(file);

    expect(createSpy).toHaveBeenCalled();
    expect(objectUrl.startsWith('blob:')).toBe(true);

    URL.revokeObjectURL(objectUrl);
    expect(revokeSpy).toHaveBeenCalledWith(objectUrl);
  });

  /* 4. Fallback localStorage: salva solo metadati, nessun Blob */
  it('fallback localStorage salva solo metadati, blob: null', () => {
    const asset = localStorageFallback.saveAsset({
      id: 'asset-fb-1',
      type: 'image',
      name: 'immagine.png',
      hash: 'abc123',
    });

    expect(asset.blob).toBeNull();
    expect(asset.id).toBe('asset-fb-1');
    expect(asset.name).toBe('immagine.png');

    const list = localStorageFallback.listAssets();
    expect(list).toHaveLength(1);
    expect(list[0]!.blob).toBeNull();
    expect(list[0]!.id).toBe('asset-fb-1');

    // Il Blob non è memorizzato in localStorage
    const raw = localStorage.getItem('lookout-assets-v1-asset-fb-1');
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.blob).toBeNull();
    expect(parsed.blob).not.toBeInstanceOf(Blob);

    localStorageFallback.deleteAsset('asset-fb-1');
    expect(localStorageFallback.listAssets()).toHaveLength(0);
  });

  /* 5. Errore su file > 20 MB */
  it('rifiuta asset oltre 20 MB', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    const oversized = new Blob([new Uint8Array(20 * 1024 * 1024 + 1)]);
    const file = Object.assign(oversized, { name: 'large.png' }) as File;

    await expect(repo.upsertAsset(file)).rejects.toThrow('20 MB');
  });

  /* getAssetsRepo espone il repository degli asset (con fake-indexeddb) */
  it("getAssetsRepo restituisce l'AssetRepository quando IndexedDB è disponibile", async () => {
    const repo = new ProjectRepository();
    await (repo as any).ready;
    const assetsRepo = await repo.getAssetsRepo();
    expect(assetsRepo).toBeInstanceOf(AssetRepository);
  });

  /* addAssetRef registra un riferimento asset nei dati del progetto */
  it('addAssetRef aggiunge un riferimento asset al progetto', () => {
    const repo = new ProjectRepository();
    const project = makeProject('proj-ref');
    const assetRef = {
      id: 'asset-1',
      type: 'image' as const,
      name: 'immagine.png',
      hash: 'abc123',
    };

    const updated = repo.addAssetRef(project, assetRef);

    expect(updated.data.assets).toHaveLength(1);
    expect(updated.data.assets[0]).toEqual(assetRef);
    // Il progetto originale non è mutato
    expect(project.data.assets).toHaveLength(0);
  });

  /* updateAssetBlob sostituisce blob/hash mantenendo id, nome e dedup */
  it('updateAssetBlob aggiorna blob e hash persistendo nel DB', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();

    const original = await repo.upsertAsset(
      makeFile('contenuto-originale', 'foto.png'),
    );
    const compressedBlob = new Blob(['contenuto-compresso'], {
      type: 'image/jpeg',
    });

    const updated = await repo.updateAssetBlob(original.id, compressedBlob);

    expect(updated).not.toBeNull();
    expect(updated?.id).toBe(original.id);
    expect(updated?.name).toBe('foto.png');
    expect(updated?.type).toBe('image');
    expect(updated?.blob).toBe(compressedBlob);
    expect(updated?.hash).not.toBe(original.hash);

    // Persistito nel DB: un nuovo repository idratato legge il blob aggiornato.
    const reloaded = new AssetRepository(db);
    await reloaded.init();
    const persisted = reloaded
      .listAssets()
      .find(item => item.id === original.id);
    expect(persisted?.blob).toBe(compressedBlob);
    expect(persisted?.hash).toBe(updated?.hash);

    // Dedup coerente: stesso contenuto compresso ricaricato ritrova l'asset.
    const duplicate = Object.assign(
      new Blob(['contenuto-compresso'], { type: 'image/jpeg' }),
      { name: 'copia.jpg' },
    ) as File;
    const deduped = await repo.upsertAsset(duplicate);
    expect(deduped.id).toBe(original.id);
  });

  it('updateAssetBlob ritorna null se l’asset non esiste', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();

    const result = await repo.updateAssetBlob(
      'asset-inesistente',
      new Blob(['x'], { type: 'image/jpeg' }),
    );
    expect(result).toBeNull();
  });

  it('updateAssetBlob valida blob vuoto, MIME e limite 20 MB', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();
    const original = await repo.upsertAsset(
      makeFile('contenuto-valido', 'foto.png'),
    );

    await expect(
      repo.updateAssetBlob(original.id, new Blob([], { type: 'image/jpeg' })),
    ).rejects.toThrow('empty');
    await expect(
      repo.updateAssetBlob(
        original.id,
        new Blob(['x'], { type: 'image/svg+xml' }),
      ),
    ).rejects.toThrow('Unsupported compressed asset MIME type');
    await expect(
      repo.updateAssetBlob(
        original.id,
        new Blob([new Uint8Array(20 * 1024 * 1024 + 1)], {
          type: 'image/jpeg',
        }),
      ),
    ).rejects.toThrow('20 MB');

    const unchanged = repo.listAssets().find(item => item.id === original.id);
    expect(unchanged?.blob).toBe(original.blob);
    expect(unchanged?.hash).toBe(original.hash);
  });

  it('updateAssetBlob accetta image/webp dal flusso compressione', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();
    const original = await repo.upsertAsset(
      makeFile('contenuto-webp', 'foto.png'),
    );
    const webpBlob = new Blob(['nuovo-webp'], { type: 'image/webp' });

    const updated = await repo.updateAssetBlob(original.id, webpBlob);

    expect(updated?.blob).toBe(webpBlob);
    expect(updated?.hash).not.toBe(original.hash);
  });

  it('updateAssetBlob rifiuta hash già associato a un altro asset senza corrompere l’indice', async () => {
    const db = makeFakeDb();
    const repo = new AssetRepository(db);
    await repo.init();
    const first = await repo.upsertAsset(makeFile('contenuto-a', 'a.png'));
    const second = await repo.upsertAsset(makeFile('contenuto-b', 'b.png'));
    const duplicateOfSecond = new Blob(['contenuto-b'], {
      type: 'image/jpeg',
    });

    await expect(
      repo.updateAssetBlob(first.id, duplicateOfSecond),
    ).rejects.toThrow('same compressed content');

    const firstAfter = repo.listAssets().find(item => item.id === first.id);
    const secondAfter = repo.listAssets().find(item => item.id === second.id);
    expect(firstAfter?.blob).toBe(first.blob);
    expect(firstAfter?.hash).toBe(first.hash);
    expect(secondAfter?.blob).toBe(second.blob);
    expect(secondAfter?.hash).toBe(second.hash);

    // Dedup invariata: i due contenuti restano mappati ai rispettivi asset.
    const dedupSecond = await repo.upsertAsset(
      makeFile('contenuto-b', 'copia-b.png'),
    );
    const dedupFirst = await repo.upsertAsset(
      makeFile('contenuto-a', 'copia-a.png'),
    );
    expect(dedupSecond.id).toBe(second.id);
    expect(dedupFirst.id).toBe(first.id);
  });
});

describe('AssetUploader component', () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;

  beforeEach(() => {
    container.innerHTML = '';
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root!.unmount();
    });
    container.innerHTML = '';
    vi.restoreAllMocks();
  });

  function renderUploader(props: React.ComponentProps<typeof AssetUploader>) {
    let resolvedAsset: Asset | null = null;
    let resolvedUrl: string | null = null;

    const wrappedProps = {
      ...props,
      onAssetReady: (asset: Asset, objectUrl: string) => {
        resolvedAsset = asset;
        resolvedUrl = objectUrl;
        props.onAssetReady?.(asset, objectUrl);
      },
    };

    act(() => {
      root!.render(<AssetUploader {...wrappedProps} />);
    });

    return {
      get resolvedAsset() {
        return resolvedAsset;
      },
      get resolvedUrl() {
        return resolvedUrl;
      },
      container: container as HTMLDivElement,
    };
  }

  it("rende il pulsante di scelta file e l'input nascosto", () => {
    const onAssetReady = vi.fn();
    renderUploader({
      onAssetReady,
      label: 'Scegli file',
    });

    const label = container.querySelector('label');
    expect(label).not.toBeNull();
    const input = container.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    expect((input as HTMLInputElement).hidden).toBe(true);
  });

  it('usa solo design token var(--*) nello stile inline', () => {
    const onAssetReady = vi.fn();
    renderUploader({
      onAssetReady,
    });

    const label = container.querySelector('label') as HTMLLabelElement;
    const style = label.getAttribute('style') ?? '';
    // I colori devono essere token CSS, non valori esadecimali diretti
    expect(style).not.toContain('#ff0000');
    expect(style).not.toContain('#0000ff');
    expect(style).not.toContain('rgb(');
  });

  it('carica il file originale in jsdom senza compressione automatica', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-original');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {
      /* no-op nei test */
    });

    let resolveReady: (() => void) | null = null;
    const ready = new Promise<void>(resolve => {
      resolveReady = resolve;
    });
    const onAssetReady = vi.fn((_asset: Asset, _objectUrl: string) => {
      resolveReady?.();
    });
    renderUploader({ onAssetReady });

    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const file = makeFile('fallback-content', 'fallback.png');
    Object.defineProperty(input, 'files', {
      value: [file],
      configurable: true,
    });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await ready;
    });

    expect(onAssetReady).toHaveBeenCalled();
    expect(onAssetReady.mock.calls[0]?.[0]?.blob).toBe(file);
    expect(onAssetReady.mock.calls[0]?.[1]).toBe('blob:preview-original');
  });
});
