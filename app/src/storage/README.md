# Storage — Asset Library & Project Saving

Module `app/src/storage/` implements Phase 7 of LOOKOUT Vite+React18+TS strict:

## Files

| File                                                | Purpose                                                                                                                                                                                                                                                                |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`                                          | Interfaces `Project`, `Asset`, `AssetRef`, `Preset`, `ProjectStore`; re-export di `CanvasElement`, `PageSettings`, `ViewSettings`.                                                                                                                                     |
| `db.ts`                                             | `openDatabase()` → adapter `Database` backed by DB `lookout-db` v2 with idempotent idb upgrade.                                                                                                                                                                        |
| `sha256.ts`                                         | `hashBlob(blob)` async WebCrypto SHA-256 (richiede contesto sicuro).                                                                                                                                                                                                   |
| `assetRepository.ts`                                | `upsertAsset(file)`, `cleanupOrphanAssets(project)`, `listAssets()`, `deleteAsset(id)`. Dedup per hash SHA-256.                                                                                                                                                        |
| `projectRepository.ts`                              | `loadProject(id)`, `saveProject(project)`, `listProjects()`, `deleteProject(id)`, `autosave(project)`, `startAutosave()`, `close()`. BroadcastChannel lock (`lookout-lock`).                                                                                           |
| `migrations.ts`                                     | `CURRENT_PROJECT_VERSION = 2`; `migrateProjectRecord(record)` migra i record legacy v1 → v2 (record già v2 invariati, versioni future scartate); `tryMigrateProjectRecord(record)` è il wrapper sicuro che restituisce `null` invece di lanciare su record non valido. |
| `localStorageFallback.ts`                           | Project fallback for unavailable IndexedDB; preserves unreadable keys and exposes them to recovery checks.                                                                                                                                                             |
| `lock.ts`                                           | `LockManager` exclusive lock: Web Locks API in browser, `BroadcastChannel` fallback `"lookout-lock"` con denial.                                                                                                                                                       |
| `src/__tests__/storage.test.ts`                     | Vitest tests: dedup, autosave threshold, load/save roundtrip, orphan cleanup, lock grant/denial, fallback LocalStorage.                                                                                                                                                |
| `src/__tests__/storage-db.test.ts`                  | `fake-indexeddb` tests for schema, repository reads, and legacy migration write-back.                                                                                                                                                                                  |
| `src/__tests__/storage-migration.test.ts`           | Migrazioni v1→v2: `migrateProjectRecord`/`tryMigrateProjectRecord`, record futuri o corrotti scartati, migrazione in `listProjects`/`loadProject` (incluso fallback).                                                                                                  |
| `src/__tests__/integration.autosave-export.test.ts` | Roundtrip `saveProject`/`loadProject(id)`, elenco progetti e integrazione autosave lato repository.                                                                                                                                                                    |
| `src/__tests__/app-project-cycle.test.tsx`          | Ciclo progetti a livello App: bootstrap/list/open/rename/delete/import collegati a repository e store.                                                                                                                                                                 |

## Architecture (3-layer monolith)

```
UI Layer (React Components) ──► Engine (Canvas React-Konva, Selection, Layers)
Engine ──► Store (Zustand, dirty flag)
App bootstrap ──► ProjectRepository (listProjects)
App (open/rename/delete/import) ──► ProjectRepository / Store
Store ── saveProject / autosave ──► Persistence (ProjectRepository)
Persistence ──► Export (Outlook Compiler pipeline)
```

### Contract-first interfaces (DOCS/architettura-leggera.md §9)

```ts
interface Project {
  id: string;
  name: string;
  version: number;
  data: {
    elements: CanvasElement[];
    page: PageSettings;
    assets: Asset[];
    presets: Preset[];
  };
  createdAt: string;
  updatedAt: string;
}

interface Asset {
  id: string;
  type: 'image' | 'svg' | 'gif';
  name: string;
  hash: string;
  blob: Blob;
}
```

### Key points

- **IndexedDB**: primary store `lookout-db` v2 via `idb` ^8.0.4. `upgrade` è idempotente e garantisce gli object store `projects` & `assets`.
- **Deduplicazione SHA-256**: `AssetRepository.upsertAsset(file)` valida estensione/MIME, calcola `hashBlob(file.slice())` e condivide la promise per upload concorrenti identici.
- **Cleanup orfani**: `cleanupOrphanAssets(project)` raccoglie i riferimenti (`elements[].src`, `elements[].imageSrc`, `data.assets`) da **tutti** i progetti prima di cancellare, per non rimuovere asset altrui.
- **Lock concorrenza multi-tab**: `LockManager` usa `navigator.locks` quando disponibile; in fallback negozia su BroadcastChannel `"lookout-lock"` con `acquire-denied` e rifiuto su conflitto/timeout.
- **Autosave**: nel repository salva solo se `project.dirty` è `true` e il JSON è cambiato rispetto all'ultimo salvataggio; la riscrittura avviene quando la variazione è ≥500 caratteri (o al primo salvataggio) **oppure** sono trascorsi ≥30s dall'ultimo salvataggio. Stato per-progetto (`lastJsonByProject`/`lastSavedAtByProject`), nessuna riscrittura se il JSON non è cambiato.
- **Fallback LocalStorage**: i salvataggi usano `localStorage.setItem('lookout-projects-v1-<id>', JSON.stringify(project))` quando IndexedDB non è disponibile; la lista unisce anche progetti fallback precedenti. Record corrotti non vengono cancellati e impediscono il seed demo quando nessun progetto è recuperabile.
- **Integrazione store**: collegata. Lo store (`src/store/useProjectStore.ts`) salva tramite il suo `saveProject` → `projectRepository.saveProject(project)` (con `dirty: false` e `setCurrentProject` sul repository). `App` (`src/App.tsx`) al bootstrap chiama `repo.listProjects()`, apre il progetto scelto con `loadProject(project)` dello store — che accetta l'oggetto `Project`, non un id — più `flushAutosave`/`startAutosave`, rinomina con `repo.saveProject(updated)`, elimina con `repo.deleteProject(id)` e importa da file applicando `tryMigrateProjectRecord(parsed)` prima di `isProject(...)`/`repo.saveProject(project)` (fix Fase 5). Residuo noto: `repo.loadProject(id)` esiste (IndexedDB → fallback, con migrazione e write-back) ed è usato nei test, ma in produzione non viene chiamato; il percorso reale è `repo.listProjects()` + `loadProject(project)` dello store sull'oggetto già in memoria.

## Running

```bash
npm run build   # tsc --noEmit, vite build
npm run lint    # eslint . --report-unused-disable-directives --max-warnings 0
npm test        # vitest run src
```

## Notes

- `fake-indexeddb@6.2.8` usato da `storage-db.test.ts` per testare adapter e repository su IndexedDB reale.
- `npx tsc --noEmit` deve essere pulito prima della fase 8.
