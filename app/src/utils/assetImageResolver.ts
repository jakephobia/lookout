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

export function isStaleBlobUrl(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith('blob:');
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
      urlCache.set(assetId, url);
      return url;
    } catch {
      return null;
    } finally {
      pending.delete(assetId);
    }
  })();

  pending.set(assetId, promise);
  return promise;
}

/** Solo per i test: svuota la cache degli URL risolti. */
export function resetAssetImageUrlCache(): void {
  urlCache.clear();
  pending.clear();
}
