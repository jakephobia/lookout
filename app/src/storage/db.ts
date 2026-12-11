import { openDB } from 'idb';

export const DEFAULT_SCHEMA_VERSION = 2;

export interface IDBObjectStoreLike {
  get(key: string): Promise<unknown>;
  put(value: unknown): Promise<unknown>;
  getAll(): Promise<unknown[]>;
  delete(key: string): Promise<void>;
}

export interface Database {
  objectStore(name: string): IDBObjectStoreLike;
  objectStoreNames: {
    contains(name: string): boolean;
  };
  version: number;
  close(): void;
}

/**
 * Apre il database IndexedDB `lookout-db` alla versione schema
 * `DEFAULT_SCHEMA_VERSION` e garantisce la presenza degli object store.
 */
export async function openDatabase(): Promise<Database> {
  const db = await openDB('lookout-db', DEFAULT_SCHEMA_VERSION, {
    upgrade(database) {
      // Idempotente: copre sia il fresh install sia un upgrade da una
      // versione precedente in cui uno store fosse mancante.
      if (!database.objectStoreNames.contains('projects')) {
        database.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('assets')) {
        database.createObjectStore('assets', { keyPath: 'id' });
      }
    },
    blocked() {
      console.warn('IndexedDB upgrade blocked by another open tab');
    },
    blocking() {
      console.warn('Closing IndexedDB: a newer version is requested');
    },
  });
  return {
    objectStore(name) {
      return {
        get: key => db.get(name, key),
        put: value => db.put(name, value),
        getAll: () => db.getAll(name),
        delete: key => db.delete(name, key),
      };
    },
    objectStoreNames: db.objectStoreNames,
    version: db.version,
    close: () => db.close(),
  };
}
