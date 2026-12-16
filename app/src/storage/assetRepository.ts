import { v4 as uuidv4 } from 'uuid';
import { hashBlob } from './sha256';
import type { Database } from './db';
import type { Asset, Project } from './types';

const ASSETS_STORE = 'assets';
const PROJECTS_STORE = 'projects';
const MAX_ASSET_BYTES = 20 * 1024 * 1024;
const COMPRESSED_UPDATE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

type AssetType = Asset['type'];

const TYPE_BY_EXTENSION: Record<string, AssetType> = {
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  webp: 'image',
  bmp: 'image',
  gif: 'gif',
  svg: 'svg',
};

const TYPE_BY_MIME: Record<string, AssetType> = {
  'image/png': 'image',
  'image/jpeg': 'image',
  'image/webp': 'image',
  'image/bmp': 'image',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

function validateCompressedUpdateBlob(blob: Blob): void {
  if (!blob || blob.size <= 0) {
    throw new Error('Asset blob must not be empty');
  }
  if (blob.size > MAX_ASSET_BYTES) {
    throw new Error('Asset exceeds the 20 MB size limit');
  }
  const mime = (blob.type ?? '').toLowerCase();
  if (!COMPRESSED_UPDATE_MIMES.has(mime)) {
    throw new Error(`Unsupported compressed asset MIME type: ${blob.type}`);
  }
}

export class AssetRepository {
  private db: Database;

  private memory: Map<string, Asset> = new Map();

  private hashIndex: Map<string, string> = new Map();

  /** Upload identici concorrenti condividono la stessa promise (dedup atomica). */
  private pendingByHash: Map<string, Promise<Asset>> = new Map();

  constructor(db: Database) {
    this.db = db;
  }

  async init(): Promise<void> {
    try {
      const store = this.db.objectStore(ASSETS_STORE);
      const assets: Asset[] = (await store.getAll()) as Asset[];
      for (const asset of assets) {
        this.memory.set(asset.id, asset);
        this.hashIndex.set(asset.hash, asset.id);
      }
    } catch (error) {
      console.warn('AssetRepository init failed: asset cache is empty', error);
    }
  }

  private detectType(filename: string, mimeType: string): AssetType {
    const ext = filename.toLowerCase().split('.').pop() ?? '';
    const byExtension = TYPE_BY_EXTENSION[ext];
    if (byExtension) {
      return byExtension;
    }
    const byMime = TYPE_BY_MIME[mimeType.toLowerCase()];
    if (byMime) {
      return byMime;
    }
    throw new Error(
      `Unsupported asset type: ${filename || mimeType || 'unknown'}`,
    );
  }

  private getByHash(hash: string): Asset | null {
    const id = this.hashIndex.get(hash);
    return id ? (this.memory.get(id) as Asset | null) : null;
  }

  /**
   * Ritorna l'asset esistente se lo stesso hash è già stato caricato.
   * Altrimenti crea un nuovo asset e lo persiste nel DB.
   */
  async upsertAsset(file: File): Promise<Asset> {
    if (file.size > MAX_ASSET_BYTES) {
      throw new Error('Asset exceeds the 20 MB size limit');
    }
    const type = this.detectType(file.name ?? 'unknown', file.type ?? '');
    const hash = await hashBlob(file.slice());
    const existing = this.getByHash(hash);
    if (existing) {
      return existing;
    }
    const inFlight = this.pendingByHash.get(hash);
    if (inFlight) {
      return inFlight;
    }
    const work = this.persistAsset(file, hash, type);
    this.pendingByHash.set(hash, work);
    try {
      return await work;
    } finally {
      this.pendingByHash.delete(hash);
    }
  }

  private async persistAsset(
    file: File,
    hash: string,
    type: AssetType,
  ): Promise<Asset> {
    const asset: Asset = {
      id: uuidv4(),
      type,
      name: file.name ?? 'unknown',
      hash,
      blob: file,
    };
    // Persist first: se il DB fallisce l'errore arriva al chiamante e la
    // cache in memoria non resta divergente dal DB.
    await this.db.objectStore(ASSETS_STORE).put(asset);
    this.memory.set(asset.id, asset);
    this.hashIndex.set(hash, asset.id);
    return asset;
  }

  /**
   * Sostituisce il blob di un asset esistente mantenendo id, nome e tipo.
   * Valida blob non vuoto, MIME del flusso compressione e limite 20 MB;
   * calcola il nuovo hash SHA-256 e rifiuta conflitti con un altro asset
   * (dedup: un hash appartiene a un solo asset id). Persiste il record
   * aggiornato e aggiorna la cache solo dopo il successo del DB.
   * Ritorna null se l'asset non esiste.
   */
  async updateAssetBlob(id: string, blob: Blob): Promise<Asset | null> {
    validateCompressedUpdateBlob(blob);
    const current = this.memory.get(id);
    if (!current) {
      return null;
    }
    const hash = await hashBlob(blob.slice());
    const existingId = this.hashIndex.get(hash);
    if (typeof existingId !== 'undefined' && existingId !== id) {
      throw new Error(
        'An asset with the same compressed content already exists',
      );
    }
    const updated: Asset = {
      ...current,
      hash,
      blob,
    };
    await this.db.objectStore(ASSETS_STORE).put(updated);
    this.memory.set(id, updated);
    if (current.hash !== hash && this.hashIndex.get(current.hash) === id) {
      this.hashIndex.delete(current.hash);
    }
    this.hashIndex.set(hash, id);
    return updated;
  }

  /**
   * Rimuove gli asset non referenziati da nessun progetto conosciuto.
   * Considera anche gli altri progetti per non cancellare asset altrui.
   */
  async cleanupOrphanAssets(project: Project): Promise<void> {
    const referencedIds = this.collectReferencedIds(project);
    const projects = await this.readAllProjects();
    // Se la lettura degli altri progetti fallisce non si può sapere quali
    // asset siano referenziati: cancellare sarebbe una perdita di dati.
    if (projects === null) {
      console.warn('Orphan cleanup skipped: project list unavailable');
      return;
    }
    for (const other of projects) {
      if (other.id === project.id) {
        continue;
      }
      for (const id of this.collectReferencedIds(other)) {
        referencedIds.add(id);
      }
    }

    const assetsToDelete = Array.from(this.memory.values()).filter(
      asset => !referencedIds.has(asset.id),
    );
    for (const asset of assetsToDelete) {
      try {
        await this.db.objectStore(ASSETS_STORE).delete(asset.id);
      } catch (error) {
        console.warn('Failed to delete orphan asset from IndexedDB', error);
        continue;
      }
      this.memory.delete(asset.id);
      if (this.hashIndex.get(asset.hash) === asset.id) {
        this.hashIndex.delete(asset.hash);
      }
    }
  }

  private collectReferencedIds(project: Project): Set<string> {
    const ids = new Set<string>();
    const elements = Array.isArray(project.data?.elements)
      ? project.data.elements
      : [];
    for (const element of elements) {
      if (element.src) {
        ids.add(element.src);
      }
      if (element.imageSrc) {
        ids.add(element.imageSrc);
      }
    }
    const refs = Array.isArray(project.data?.assets) ? project.data.assets : [];
    for (const ref of refs) {
      if (ref?.id) {
        ids.add(ref.id);
      }
    }
    return ids;
  }

  private async readAllProjects(): Promise<Project[] | null> {
    try {
      const rows = await this.db.objectStore(PROJECTS_STORE).getAll();
      return Array.isArray(rows) ? (rows as Project[]) : [];
    } catch (error) {
      console.warn('Failed to read projects for orphan cleanup', error);
      return null;
    }
  }

  /** Restituisce una lista di tutti gli asset memorizzati. */
  listAssets(): Asset[] {
    return Array.from(this.memory.values());
  }

  /**
   * Peso in byte degli asset richiesti, letto da blob.size.
   * Gli asset mancanti o con blob non valido vengono ignorati.
   */
  getAssetBytesById(ids: Iterable<string>): Record<string, number> {
    const sizes: Record<string, number> = {};
    for (const id of ids) {
      const asset = this.memory.get(id);
      const blob: Blob | undefined = asset?.blob;
      const size = blob?.size;
      if (typeof size === 'number' && Number.isFinite(size) && size >= 0) {
        sizes[id] = size;
      }
    }
    return sizes;
  }

  async deleteAsset(id: string): Promise<void> {
    const asset = this.memory.get(id);
    try {
      await this.db.objectStore(ASSETS_STORE).delete(id);
    } catch (error) {
      // Non toccare la cache se il DB non ha confermato la cancellazione.
      console.warn('Failed to delete asset from IndexedDB', error);
      return;
    }
    this.memory.delete(id);
    if (asset && this.hashIndex.get(asset.hash) === id) {
      this.hashIndex.delete(asset.hash);
    }
  }
}
