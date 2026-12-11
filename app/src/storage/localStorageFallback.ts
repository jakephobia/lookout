const PROJECTS_KEY = 'lookout-projects-v1';
const ASSETS_KEY = 'lookout-assets-v1';

interface StoredProject {
  id: string;
  [key: string]: unknown;
}

interface StoredAsset {
  id: string;
  type: string;
  name: string;
  hash: string;
  blob: null;
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage;
  } catch {
    return null;
  }
}

function projectKeys(storage: Storage): string[] {
  const keys: string[] = [];
  const prefix = `${PROJECTS_KEY}-`;
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key && key.startsWith(prefix)) {
      keys.push(key);
    }
  }
  return keys;
}

function parseStoredProject(raw: string | null): StoredProject | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      typeof (parsed as { id?: unknown }).id !== 'string'
    ) {
      return null;
    }
    return parsed as StoredProject;
  } catch {
    return null;
  }
}

export const localStorageFallback = {
  saveProject(project: StoredProject): void {
    const storage = getStorage();
    if (!storage) {
      throw new Error('LocalStorage non disponibile');
    }
    storage.setItem(`${PROJECTS_KEY}-${project.id}`, JSON.stringify(project));
  },

  loadProject(id: string): StoredProject | null {
    const storage = getStorage();
    if (!storage) {
      return null;
    }
    return parseStoredProject(storage.getItem(`${PROJECTS_KEY}-${id}`));
  },

  listProjects(): StoredProject[] {
    const storage = getStorage();
    if (!storage) {
      return [];
    }
    const projects: StoredProject[] = [];
    for (const key of projectKeys(storage)) {
      const parsed = parseStoredProject(storage.getItem(key));
      if (parsed) {
        projects.push(parsed);
      }
    }
    return projects;
  },

  hasUnreadableProjects(): boolean {
    const storage = getStorage();
    if (!storage) {
      return false;
    }
    return projectKeys(storage).some(
      key => parseStoredProject(storage.getItem(key)) === null,
    );
  },

  clear(): void {
    const storage = getStorage();
    if (!storage) {
      return;
    }
    // Raccogli prima le chiavi: rimuovere durante l'iterazione per indice
    // salterebbe gli elementi successivi.
    for (const key of projectKeys(storage)) {
      storage.removeItem(key);
    }
  },

  deleteProject(id: string): void {
    const storage = getStorage();
    if (!storage) {
      return;
    }
    storage.removeItem(`${PROJECTS_KEY}-${id}`);
  },

  isAvailable(): boolean {
    const storage = getStorage();
    if (!storage) {
      return false;
    }
    const probe = `${PROJECTS_KEY}__probe__`;
    try {
      storage.setItem(probe, '1');
      storage.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Salva i metadati di un asset nel fallback localStorage.
   * Il Blob NON viene memorizzato (troppo grande per localStorage).
   * Restituisce l'asset con `blob: null` affinché il chiamante sappia
   * che l'asset non è persistente senza IndexedDB.
   */
  saveAsset(asset: {
    id: string;
    type: string;
    name: string;
    hash: string;
  }): StoredAsset {
    const storage = getStorage();
    if (!storage) {
      throw new Error('LocalStorage non disponibile');
    }
    const stored: StoredAsset = { ...asset, blob: null };
    storage.setItem(`${ASSETS_KEY}-${asset.id}`, JSON.stringify(stored));
    return stored;
  },

  /** Elenca tutti gli asset salvati nel fallback (solo metadati, blob: null). */
  listAssets(): StoredAsset[] {
    const storage = getStorage();
    if (!storage) {
      return [];
    }
    const assets: StoredAsset[] = [];
    const prefix = `${ASSETS_KEY}-`;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key && key.startsWith(prefix)) {
        const raw = storage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (
              parsed &&
              typeof parsed === 'object' &&
              typeof (parsed as { id?: unknown }).id === 'string'
            ) {
              assets.push({ ...parsed, blob: null } as StoredAsset);
            }
          } catch {
            // Ignora record illeggibili
          }
        }
      }
    }
    return assets;
  },

  /** Elimina un asset dal fallback localStorage. */
  deleteAsset(id: string): void {
    const storage = getStorage();
    if (!storage) {
      return;
    }
    storage.removeItem(`${ASSETS_KEY}-${id}`);
  },
};
