/**
 * Risolve l'URL visuale di un'immagine salvata come asset locale.
 *
 * I progetti salvano `src` come blob URL temporaneo: dopo un reload quel URL
 * non è più valido. L'asset vero resta in IndexedDB con `assetId`, quindi qui
 * creiamo (e mettiamo in cache) un nuovo object URL dal blob dell'asset.
 */
import { ProjectRepository } from '../storage/projectRepository';

const urlCache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();
const listeners = new Set<() => void>();
let revision = 0;

export function isStaleBlobUrl(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith('blob:');
}

/** Revisione corrente: cambia a ogni reset della cache degli asset. */
export function getAssetImageRevision(): number {
  return revision;
}

/**
 * Sottoscrive i cambi di revisione degli URL asset (es. dopo compressione).
 * Ritorna la funzione di unsubscribe.
 */
export function subscribeAssetImageUpdates(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyAssetImageUpdates(): void {
  revision += 1;
  for (const listener of Array.from(listeners)) {
    try {
      listener();
    } catch {
      // Un listener rotto non deve bloccare gli altri.
    }
  }
}

export function getAssetImageUrl(assetId: string): Promise<string | null> {
  const cached = urlCache.get(assetId);
  if (cached) {
    return Promise.resolve(cached);
  }
  const inFlight = pending.get(assetId);
  if (inFlight) {
    return inFlight;
  }
  const requestRevision = revision;
  const promise = (async (): Promise<string | null> => {
    try {
      const repository = new ProjectRepository();
      const assetsRepo = await repository.getAssetsRepo();
      const asset = assetsRepo?.listAssets().find(item => item.id === assetId);
      if (
        !asset ||
        !asset.blob ||
        typeof URL === 'undefined' ||
        typeof URL.createObjectURL !== 'function'
      ) {
        return null;
      }
      const url = URL.createObjectURL(asset.blob);
      if (requestRevision !== revision) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignora errori di revoca.
        }
        return null;
      }
      urlCache.set(assetId, url);
      return url;
    } catch {
      return null;
    } finally {
      if (requestRevision === revision) {
        pending.delete(assetId);
      }
    }
  })();

  pending.set(assetId, promise);
  return promise;
}

/**
 * Svuota la cache (revocando gli URL oggetto) e notifica gli elementi montati
 * perché ri-risolvano l'immagine dal blob aggiornato.
 */
export function resetAssetImageUrlCache(): void {
  for (const url of urlCache.values()) {
    try {
      if (
        typeof URL !== 'undefined' &&
        typeof URL.revokeObjectURL === 'function'
      ) {
        URL.revokeObjectURL(url);
      }
    } catch {
      // Ignora errori di revoca.
    }
  }
  urlCache.clear();
  pending.clear();
  notifyAssetImageUpdates();
}
