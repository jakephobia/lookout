import { Project, AssetRef } from './types';
import { openDatabase, type Database } from './db';
import { localStorageFallback } from './localStorageFallback';
import { lockManager } from './lock';
import { AssetRepository } from './assetRepository';
import { tryMigrateProjectRecord } from './migrations';

const INDEXEDDB_AVAILABLE = typeof indexedDB !== 'undefined';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function isProjectData(value: unknown): boolean {
  if (!isRecord(value) || !Array.isArray(value.elements)) {
    return false;
  }
  if (!Array.isArray(value.assets) || !Array.isArray(value.presets)) {
    return false;
  }
  if (!isRecord(value.page)) {
    return false;
  }
  const { page } = value;
  return (
    typeof page.width === 'number' &&
    Number.isFinite(page.width) &&
    typeof page.height === 'number' &&
    Number.isFinite(page.height)
  );
}

export function isProject(value: unknown): value is Project {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.version === 'number' &&
    Number.isFinite(value.version) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isProjectData(value.data)
  );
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
      this.lastSavedAtByProject.set(project.id, Date.now());
      this.lastJsonByProject.set(project.id, JSON.stringify(project));
    } finally {
      lockManager.release(project.id);
    }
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
