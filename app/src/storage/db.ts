import { openDB } from 'idb';

export const DEFAULT_SCHEMA_VERSION = 3;
export const DEFAULT_DATABASE_NAME = 'lookout-db';
export const PROJECT_VERSIONS_STORE = 'projectVersions';

export interface IDBIndexLike {
  getAll(query?: string): Promise<unknown[]>;
}

export interface IDBObjectStoreLike {
  get(key: string): Promise<unknown>;
  put(value: unknown): Promise<unknown>;
  getAll(): Promise<unknown[]>;
  delete(key: string): Promise<void>;
  index?(name: string): IDBIndexLike;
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
 * Apre il database IndexedDB alla versione schema `DEFAULT_SCHEMA_VERSION`
 * e garantisce la presenza degli object store. L'upgrade è transazionale
 * (gestito da idb) e idempotente: non altera i record esistenti.
 */
export async function openDatabase(
  databaseName: string = DEFAULT_DATABASE_NAME,
): Promise<Database> {
  const db = await openDB(databaseName, DEFAULT_SCHEMA_VERSION, {
    upgrade(database) {
      // Idempotente: copre sia il fresh install sia un upgrade da una
      // versione precedente in cui uno store fosse mancante.
      if (!database.objectStoreNames.contains('projects')) {
        database.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('assets')) {
        database.createObjectStore('assets', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(PROJECT_VERSIONS_STORE)) {
        const versionsStore = database.createObjectStore(
          PROJECT_VERSIONS_STORE,
          { keyPath: 'id' },
        );
        versionsStore.createIndex('projectId', 'projectId', {
          unique: false,
        });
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
        index: indexName => ({
          getAll: query => db.getAllFromIndex(name, indexName, query),
        }),
      };
    },
    objectStoreNames: db.objectStoreNames,
    version: db.version,
    close: () => db.close(),
  };
}
