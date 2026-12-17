import { v4 as uuidv4 } from 'uuid';
import { Project, AssetRef, ProjectData, ProjectVersion } from './types';
import {
  openDatabase,
  PROJECT_VERSIONS_STORE,
  type Database,
  type IDBObjectStoreLike,
} from './db';
import { localStorageFallback } from './localStorageFallback';
import { lockManager } from './lock';
import { AssetRepository } from './assetRepository';
import { tryMigrateProjectRecord } from './migrations';
import {
  MAX_PROJECT_ASSETS,
  MAX_PROJECT_ELEMENTS,
  MAX_PROJECT_ID_LENGTH,
  MAX_PROJECT_LANGUAGE_PAGES,
  MAX_PROJECT_NAME_LENGTH,
  MAX_PROJECT_PAGE_DIMENSION,
  MAX_PROJECT_PRESETS,
  MAX_PROJECT_JSON_LENGTH,
} from './limits';

const INDEXEDDB_AVAILABLE = typeof indexedDB !== 'undefined';
export const MAX_PROJECT_VERSIONS = 10;
const VERSION_STORAGE_PREFIX = 'lookout-versions-v1-';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function isBoundedId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_PROJECT_ID_LENGTH
  );
}

function isElementRecord(value: unknown): boolean {
  return (
    isRecord(value) &&
    isBoundedId(value.id) &&
    typeof value.type === 'string' &&
    value.type.length > 0
  );
}

function isPageDimension(value: unknown): boolean {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= MAX_PROJECT_PAGE_DIMENSION
  );
}

function isPageRecord(value: unknown): boolean {
  return (
    isRecord(value) &&
    isPageDimension(value.width) &&
    isPageDimension(value.height)
  );
}

function isLanguagePageRecord(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.elements) &&
    value.elements.length <= MAX_PROJECT_ELEMENTS &&
    value.elements.every(isElementRecord) &&
    isPageRecord(value.page)
  );
}

function isBoundedElementList(value: unknown): value is unknown[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_PROJECT_ELEMENTS &&
    value.every(isElementRecord)
  );
}

function isBoundedAssetList(value: unknown): value is unknown[] {
  return Array.isArray(value) && value.length <= MAX_PROJECT_ASSETS;
}

function isBoundedPresetList(value: unknown): value is unknown[] {
  return Array.isArray(value) && value.length <= MAX_PROJECT_PRESETS;
}

function hasValidLanguagePages(
  languagePages: unknown,
  activeElementCount: number,
): boolean {
  if (typeof languagePages === 'undefined') {
    return true;
  }
  if (!isRecord(languagePages)) {
    return false;
  }
  const entries = Object.entries(languagePages);
  if (entries.length > MAX_PROJECT_LANGUAGE_PAGES) {
    return false;
  }
  let totalElements = activeElementCount;
  for (const [, languagePage] of entries) {
    if (!isLanguagePageRecord(languagePage)) {
      return false;
    }
    totalElements += (languagePage as { elements: unknown[] }).elements.length;
    if (totalElements > MAX_PROJECT_ELEMENTS) {
      return false;
    }
  }
  return true;
}

function isProjectData(value: unknown): value is ProjectData {
  if (!isRecord(value)) {
    return false;
  }
  if (
    !isBoundedElementList(value.elements) ||
    !isBoundedAssetList(value.assets) ||
    !isBoundedPresetList(value.presets) ||
    !isPageRecord(value.page)
  ) {
    return false;
  }
  return hasValidLanguagePages(value.languagePages, value.elements.length);
}

function hasProjectIdentity(value: Record<string, unknown>): boolean {
  return (
    isBoundedId(value.id) &&
    typeof value.name === 'string' &&
    value.name.length <= MAX_PROJECT_NAME_LENGTH &&
    typeof value.version === 'number' &&
    Number.isFinite(value.version) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  );
}

export function isProject(value: unknown): value is Project {
  return (
    isRecord(value) && hasProjectIdentity(value) && isProjectData(value.data)
  );
}

function sortVersionsNewestFirst(versions: ProjectVersion[]): ProjectVersion[] {
  return [...versions].sort(
    (first, second) =>
      second.createdAt - first.createdAt || second.id.localeCompare(first.id),
  );
}

function toProjectVersion(value: unknown): ProjectVersion | null {
  if (!isRecord(value)) {
    return null;
  }
  const { id, projectId, createdAt, savedAt, project } = value;
  if (
    typeof id !== 'string' ||
    typeof projectId !== 'string' ||
    typeof createdAt !== 'number' ||
    !Number.isFinite(createdAt) ||
    typeof savedAt !== 'string'
  ) {
    return null;
  }
  const migrated = tryMigrateProjectRecord(project);
  if (migrated === null || !isProject(migrated) || migrated.id !== projectId) {
    return null;
  }
  return { id, projectId, createdAt, savedAt, project: migrated };
}

function normalizeVersions(
  rows: unknown[],
  projectIdFilter?: string,
): ProjectVersion[] {
  const versions: ProjectVersion[] = [];
  for (const row of rows) {
    const version = toProjectVersion(row);
    if (
      version &&
      (!projectIdFilter || version.projectId === projectIdFilter)
    ) {
      versions.push(version);
    }
  }
  return sortVersionsNewestFirst(versions);
}

function buildProjectVersion(
  projectId: string,
  snapshot: Project,
  latest: ProjectVersion | undefined,
): ProjectVersion {
  const now = Date.now();
  const createdAt = latest ? Math.max(now, latest.createdAt + 1) : now;
  return {
    id: `ver-${projectId}-${createdAt}-${uuidv4()}`,
    projectId,
    createdAt,
    savedAt: new Date(createdAt).toISOString(),
    project: snapshot,
  };
}

function getLocalStorageSafe(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage;
  } catch {
    return null;
  }
}

function readVersionArray(raw: string | null): ProjectVersion[] {
  if (!raw || raw.length > MAX_PROJECT_JSON_LENGTH) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return normalizeVersions(parsed);
  } catch {
    return [];
  }
}

function readLocalVersionsFromStorage(
  storage: Storage,
  projectId: string,
): ProjectVersion[] {
  return readVersionArray(
    storage.getItem(`${VERSION_STORAGE_PREFIX}${projectId}`),
  )
    .filter(version => version.projectId === projectId)
    .slice(0, MAX_PROJECT_VERSIONS);
}

async function migrateAndPersistProject(
  raw: unknown,
  store: ReturnType<Database['objectStore']>,
): Promise<Project | null> {
  const migrated = tryMigrateProjectRecord(raw);
  if (!migrated || !isProject(migrated)) {
    return null;
  }
  if (raw !== migrated) {
    try {
      await store.put(migrated);
    } catch (error) {
      console.warn('Failed to persist migrated project', error);
    }
  }
  return migrated;
}

function addProject(projectsById: Map<string, Project>, project: Project) {
  const current = projectsById.get(project.id);
  if (
    !current ||
    Date.parse(project.updatedAt) > Date.parse(current.updatedAt)
  ) {
    projectsById.set(project.id, project);
  }
}

function ensureRecoverableProjects(
  projectsById: Map<string, Project>,
  hasUnreadableIdbRecord: boolean,
): void {
  if (
    projectsById.size === 0 &&
    (hasUnreadableIdbRecord || localStorageFallback.hasUnreadableProjects())
  ) {
    throw new Error(
      'Nessun progetto recuperabile: i record originali sono stati preservati',
    );
  }
}

// eslint-disable-next-line @typescript-eslint/no-empty-function
const noop = (): void => {};

function wait(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

export class ProjectRepository {
  private db: Database | null = null;

  private assetsRepo: AssetRepository | null = null;

  private lastSavedAtByProject: Map<string, number> = new Map();

  private lastJsonByProject: Map<string, string> = new Map();

  private currentProject: Project | null = null;

  private saveQueues = new Map<string, Promise<void>>();

  private autosaveTimer?: ReturnType<typeof setInterval>;

  private ready: Promise<void>;

  constructor() {
    this.ready = this.initialize();
  }

  private async initialize(): Promise<void> {
    if (INDEXEDDB_AVAILABLE) {
      try {
        this.db = await openDatabase();
        this.assetsRepo = new AssetRepository(this.db);
        await this.assetsRepo.init();
      } catch (e) {
        console.warn('IndexedDB init failed, falling back to localStorage', e);
        this.db = null;
      }
    } else {
      this.db = null;
    }
  }

  /**
   * Carica un progetto dal DB (o LocalStorage fallback).
   * Migra automaticamente i record legacy (v1) verso il formato v2 corrente.
   * Se il record non è recuperabile, scarta singolarmente senza bloccare.
   */
  async loadProject(id: string): Promise<Project | null> {
    await this.ready;
    if (this.db) {
      try {
        const store = this.db.objectStore('projects');
        const raw = await store.get(id);
        if (raw !== null) {
          const migrated = tryMigrateProjectRecord(raw);
          if (migrated !== null && isProject(migrated)) {
            if (raw !== migrated) {
              try {
                await store.put(migrated);
              } catch (error) {
                console.warn('Failed to persist migrated project', error);
              }
            }
            return migrated;
          }
        }
      } catch (error) {
        console.warn('Failed to load project from IndexedDB', error);
      }
    }
    // Fallback anche quando IndexedDB esiste ma il progetto è stato salvato
    // in una sessione in cui non era disponibile.
    const fallback = localStorageFallback.loadProject(id);
    const migrated = tryMigrateProjectRecord(fallback);
    return migrated !== null && isProject(migrated) ? migrated : null;
  }

  /**
   * Salva un progetto nel DB (o LocalStorage fallback).
   * I salvataggi dello stesso progetto sono serializzati: il lock multi-tab
   * non è rientrante e due save sovrapposti non devono scrivere insieme.
   */
  async saveProject(project: Project): Promise<void> {
    const previous = this.saveQueues.get(project.id) ?? Promise.resolve();
    let releaseQueue: () => void = noop;
    const gate = new Promise<void>(resolve => {
      releaseQueue = resolve;
    });
    const queued = previous.catch(noop).then(() => gate);
    this.saveQueues.set(project.id, queued);
    await previous.catch(noop);
    try {
      await this.saveWithRetry(project);
    } finally {
      releaseQueue();
      if (this.saveQueues.get(project.id) === queued) {
        this.saveQueues.delete(project.id);
      }
    }
  }

  /**
   * Salva con retry esponenziale: massimo 3 tentativi con backoff
   * 100/200/400 ms. Se i tentativi si esauriscono, lancia un errore
   * azionabile che conserva il messaggio dell'ultimo fallimento.
   */
  private async saveWithRetry(project: Project): Promise<void> {
    const maxAttempts = 3;
    let lastError: unknown = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await this.saveProjectNow(project);
        return;
      } catch (error) {
        lastError = error;
        if (attempt === maxAttempts) {
          break;
        }
        const delay = attempt === 1 ? 100 : attempt === 2 ? 200 : 400;
        await wait(delay);
      }
    }
    const message =
      lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(`Impossibile salvare il progetto: ${message}`);
  }

  private async saveProjectNow(project: Project): Promise<void> {
    await this.ready;
    await lockManager.acquire(project.id);
    try {
      if (this.db) {
        const store = this.db.objectStore('projects');
        await store.put(project);
      } else {
        localStorageFallback.saveProject(
          project as unknown as { [key: string]: unknown; id: string },
        );
      }
      try {
        await this.recordVersion(project);
      } catch (error) {
        console.warn('Failed to record project version', error);
      }
      this.lastSavedAtByProject.set(project.id, Date.now());
      this.lastJsonByProject.set(project.id, JSON.stringify(project));
    } finally {
      lockManager.release(project.id);
    }
  }

  private async readVersionRowsFromStore(
    store: IDBObjectStoreLike,
    projectId: string,
  ): Promise<unknown[]> {
    if (typeof store.index === 'function') {
      const index = store.index('projectId');
      if (index) {
        return index.getAll(projectId);
      }
    }
    const rows = await store.getAll();
    return rows.filter(row => isRecord(row) && row.projectId === projectId);
  }

  private readLocalVersions(projectId: string): ProjectVersion[] {
    try {
      const storage = getLocalStorageSafe();
      if (!storage) {
        return [];
      }
      return readLocalVersionsFromStorage(storage, projectId);
    } catch (error) {
      console.warn('Failed to read local project versions', error);
      return [];
    }
  }

  private recordVersionLocally(
    projectId: string,
    snapshot: Project,
    dataJson: string,
  ): void {
    try {
      const storage = getLocalStorageSafe();
      if (!storage) {
        return;
      }
      const existing = readLocalVersionsFromStorage(storage, projectId);
      const latest = existing[0];
      if (latest && JSON.stringify(latest.project.data) === dataJson) {
        return;
      }
      const version = buildProjectVersion(projectId, snapshot, latest);
      const nextVersions = sortVersionsNewestFirst([
        version,
        ...existing,
      ]).slice(0, MAX_PROJECT_VERSIONS);
      storage.setItem(
        `${VERSION_STORAGE_PREFIX}${projectId}`,
        JSON.stringify(nextVersions),
      );
    } catch (error) {
      console.warn('Failed to record project version in localStorage', error);
    }
  }

  private async recordVersion(project: Project): Promise<void> {
    const snapshot: Project = { ...project, dirty: false };
    let dataJson = '';
    try {
      dataJson = JSON.stringify(snapshot.data);
    } catch (error) {
      console.warn('Failed to serialize project version', error);
      return;
    }
    const db = this.db;
    if (db && db.objectStoreNames.contains(PROJECT_VERSIONS_STORE)) {
      try {
        const store = db.objectStore(PROJECT_VERSIONS_STORE);
        const rows = await this.readVersionRowsFromStore(store, project.id);
        const existing = normalizeVersions(rows, project.id);
        const latest = existing[0];
        if (latest && JSON.stringify(latest.project.data) === dataJson) {
          return;
        }
        const version = buildProjectVersion(project.id, snapshot, latest);
        await store.put(version);
        const nextVersions = sortVersionsNewestFirst([version, ...existing]);
        const versionsToDelete = nextVersions.slice(MAX_PROJECT_VERSIONS);
        for (const oldVersion of versionsToDelete) {
          try {
            await store.delete(oldVersion.id);
          } catch (error) {
            console.warn('Failed to prune project version', error);
          }
        }
        return;
      } catch (error) {
        console.warn(
          'Failed to record project version in IndexedDB, using fallback',
          error,
        );
      }
    }
    this.recordVersionLocally(project.id, snapshot, dataJson);
  }

  private findLocalVersionById(versionId: string): ProjectVersion | null {
    try {
      const storage = getLocalStorageSafe();
      if (!storage) {
        return null;
      }
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (!key || !key.startsWith(VERSION_STORAGE_PREFIX)) {
          continue;
        }
        const versions = readVersionArray(storage.getItem(key));
        const found = versions.find(version => version.id === versionId);
        if (found) {
          return found;
        }
      }
    } catch (error) {
      console.warn('Failed to search local project versions', error);
    }
    return null;
  }

  private deleteLocalVersions(projectId: string): void {
    try {
      const storage = getLocalStorageSafe();
      if (storage) {
        storage.removeItem(`${VERSION_STORAGE_PREFIX}${projectId}`);
      }
    } catch (error) {
      console.warn('Failed to delete local project versions', error);
    }
  }

  private async deleteVersionsForProject(projectId: string): Promise<void> {
    const db = this.db;
    if (db && db.objectStoreNames.contains(PROJECT_VERSIONS_STORE)) {
      try {
        const store = db.objectStore(PROJECT_VERSIONS_STORE);
        const rows = await this.readVersionRowsFromStore(store, projectId);
        const versions = normalizeVersions(rows, projectId);
        for (const version of versions) {
          try {
            await store.delete(version.id);
          } catch (error) {
            console.warn('Failed to delete project version', error);
          }
        }
      } catch (error) {
        console.warn('Failed to delete project versions from IndexedDB', error);
      }
    }
    this.deleteLocalVersions(projectId);
  }

  /**
   * Elenca le ultime versioni salvate del progetto, dalla più recente.
   * Restituisce al massimo `MAX_PROJECT_VERSIONS` elementi; un errore dello
   * store versioni non blocca il chiamante (fallback localStorage).
   */
  async listVersions(projectId: string): Promise<ProjectVersion[]> {
    await this.ready;
    let indexedDbVersions: ProjectVersion[] = [];
    const db = this.db;
    if (db && db.objectStoreNames.contains(PROJECT_VERSIONS_STORE)) {
      try {
        const store = db.objectStore(PROJECT_VERSIONS_STORE);
        const rows = await this.readVersionRowsFromStore(store, projectId);
        indexedDbVersions = normalizeVersions(rows, projectId);
      } catch (error) {
        console.warn('Failed to list project versions from IndexedDB', error);
      }
    }
    const localVersions = this.readLocalVersions(projectId);
    const mergedById = new Map<string, ProjectVersion>();
    for (const version of [...indexedDbVersions, ...localVersions]) {
      mergedById.set(version.id, version);
    }
    return sortVersionsNewestFirst(Array.from(mergedById.values())).slice(
      0,
      MAX_PROJECT_VERSIONS,
    );
  }

  /** Carica una singola versione per id (IndexedDB o fallback localStorage). */
  async getProjectVersion(versionId: string): Promise<ProjectVersion | null> {
    await this.ready;
    const db = this.db;
    if (db && db.objectStoreNames.contains(PROJECT_VERSIONS_STORE)) {
      try {
        const raw = await db.objectStore(PROJECT_VERSIONS_STORE).get(versionId);
        const version = toProjectVersion(raw);
        if (version) {
          return version;
        }
      } catch (error) {
        console.warn('Failed to load project version from IndexedDB', error);
      }
    }
    return this.findLocalVersionById(versionId);
  }

  /** Elenca tutti i progetti salvati. */
  async listProjects(): Promise<Project[]> {
    await this.ready;
    const projectsById = new Map<string, Project>();
    let hasUnreadableIdbRecord = false;
    let hasUnreadableFallbackRecord = false;

    if (this.db) {
      try {
        const store = this.db.objectStore('projects');
        const rows = await store.getAll();
        if (Array.isArray(rows)) {
          for (const raw of rows) {
            const migrated = await migrateAndPersistProject(raw, store);
            if (migrated) {
              addProject(projectsById, migrated);
            } else {
              hasUnreadableIdbRecord = true;
            }
          }
        }
      } catch (error) {
        hasUnreadableIdbRecord = true;
        console.warn('Failed to list projects from IndexedDB', error);
      }
    }

    for (const raw of localStorageFallback.listProjects()) {
      const migrated = tryMigrateProjectRecord(raw);
      if (migrated && isProject(migrated)) {
        addProject(projectsById, migrated);
      } else {
        hasUnreadableFallbackRecord = true;
      }
    }

    ensureRecoverableProjects(
      projectsById,
      hasUnreadableIdbRecord || hasUnreadableFallbackRecord,
    );

    return Array.from(projectsById.values()).sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    );
  }

  /**
   * Elimina un progetto dal DB (o LocalStorage fallback).
   * Idempotente: se il progetto non esiste, l'operazione ha effetto nullo.
   * Se il progetto eliminato è quello corrente, spetta al chiamante
   * resettare lo store.
   */
  async deleteProject(id: string): Promise<void> {
    await this.ready;
    await lockManager.acquire(id);
    try {
      if (this.db) {
        const store = this.db.objectStore('projects');
        await store.delete(id);
      }
      await this.deleteVersionsForProject(id);
    } finally {
      lockManager.release(id);
    }
    localStorageFallback.deleteProject(id);
  }

  /**
   * Restituisce il repository degli asset (null se IndexedDB non disponibile).
   * Attende l'inizializzazione del DB. Quando null, il chiamante deve usare
   * localStorageFallback per gli asset (metadati solo, nessun Blob).
   */
  async getAssetsRepo(): Promise<AssetRepository | null> {
    await this.ready;
    return this.assetsRepo;
  }

  /**
   * Aggiunge un riferimento asset ai dati del progetto.
   * Il chiamante deve poi salvare il progetto con saveProject.
   */
  addAssetRef(project: Project, assetRef: AssetRef): Project {
    return {
      ...project,
      data: {
        ...project.data,
        assets: [...project.data.assets, assetRef],
      },
    };
  }

  /**
   * Controlla se il progetto è dirty e se la sua serializzazione JSON
   * ha superato la soglia di 500 caratteri o ha proprietà modificato rispetto all'ultimo autosave.
   */
  async autosave(project: Project): Promise<void> {
    if (!project.dirty) {
      return;
    }
    const json = JSON.stringify(project);
    const lastJson = this.lastJsonByProject.get(project.id) ?? '';
    // Nessuna modifica reale: non riscrivere il DB a ogni tick del timer.
    if (json === lastJson) {
      return;
    }
    const lastSavedAt = this.lastSavedAtByProject.get(project.id) ?? 0;
    const changedEnough =
      lastJson === '' || Math.abs(json.length - lastJson.length) >= 500;
    const due = Date.now() - lastSavedAt >= 30_000;
    if (changedEnough || due) {
      await this.saveProject(project);
    }
  }

  /** Imposta il progetto corrente per checkAutosave. */
  setCurrentProject(project: Project | null): void {
    this.currentProject = project;
  }

  /** Avvia un timer di autosave ogni 30 secondi. */
  startAutosave(): void {
    this.stopAutosave();
    this.autosaveTimer = setInterval(() => this.checkAutosave(), 30_000);
  }

  /** Controlla e esegue l'autosave corrente. */
  private async checkAutosave(): Promise<void> {
    if (!this.currentProject) {
      return;
    }
    try {
      await this.autosave(this.currentProject);
    } catch (error) {
      // Un autosave fallito non deve generare un'unhandled rejection.
      console.warn('Autosave failed', error);
    }
  }

  /** Si interrompono i timer e si rilasciano risorse. */
  close(): void {
    this.stopAutosave();
    this.db?.close();
    this.db = null;
  }

  private stopAutosave(): void {
    if (this.autosaveTimer) {
      clearInterval(this.autosaveTimer);
      delete this.autosaveTimer;
    }
  }
}
