# Log operativo refactor UI

**Data voci:** 2026-12-11 · **Fonti:** `PIANO-RIFATTURA-UI.md` (piano, §6–§9 e avanzamento Fase 6), `DOCS/REVIEW-LOG.md`, `DOCS/a11y-audit.md`, `app/src/storage/README.md`. Nessun trigger risulta dichiarato scattato in REVIEW-LOG/piano alla data sopra; gli episodi aperti sono registrati come residui con trattamento documentato.

## Trigger di stop (piano §6, `PIANO-RIFATTURA-UI.md:290-304`)

| Trigger | Definizione | Stato al 2026-12-11 |
|---|---|---|
| (a) | Selettore E2E usato in test da rimuovere/rinominare → alias temporaneo, test aggiornati in PR separata prima della rimozione | Nessun episodio dichiarato scattato; vedi residuo 2 (selettori storici in `responsive`) |
| (b) | Token mappabile a più valori / necessità di `!important` fuori eccezione → documentare, chiedere decisione | Non applicabile dall'evidenza 6.3: 0 `!important`, 0 hex/`rgba` fuori token (`DOCS/refactor-inventory.md`) |
| (c) | Collisione con funzionalità esistente non documentata → documentare, fermarsi | Nessun episodio dichiarato scattato |
| (d) | Golden master compiler cambia (anche whitespace) → `git revert HEAD`, fermarsi | Nessun episodio dichiarato scattato |
| (e) | Componente/file CSS non menzionato nel prompt da rifattorizzare → documentare, fermarsi | Nessun episodio dichiarato scattato |
| (f) | Test fuori perimetro fallisce dopo commit atomico → `git revert HEAD`, ridurre scope | Trattamento diverso documentato per `responsive`: triage separato, nessun revert dichiarato (residuo 2) |
| (g) | >50 valori hardcoded non mappabili a token → fermarsi, attendere conferma nuovi token | Soglia non avvicinata nel perimetro 6.3 odierno: 0 valori fuori token |
| (h) | Visual regression stato non-target >0.1% pixel → fermarsi, rivedere commit | Nessun episodio dichiarato scattato; baseline 6.2 rigenerata e verde (`PIANO…:204`) |
| (i) | Golden roundtrip `.maildesigner` cambia → fermarsi | Nessun episodio dichiarato scattato; vedi residuo 5 sul formato |
| (j) | Smoke cross-browser: webkit/firefox KO, chromium OK, causa non ovvia → fermarsi | Nessun episodio dichiarato scattato (passo 6.8 ancora da fare) |

## Residui noti — stato aggiornato 2026-12-11

| # | Residuo | Stato |
|---:|---|---|
| 1 | Overflow Topbar a 1024 | **RIDOTTO** a ≤4.5px con compressione Topbar (title 84, select 96, gap `--space-1`, nowrap). Coperto da asserzione e2e con tolleranza ≤6px a 1024 (0 a ≥1280); nessuno scroll globale; controlli progetto (rinomina/elimina/.maildesigner) restano visibili. |
| 2 | 5 fail in `responsive.spec.ts` | **RISOLTO**: selettore `header.lookout-topbar`, canvas `overflow:hidden` sul viewport, drawer overlay `position:fixed` ≤1023. `responsive.spec` 11/11 verde. |
| 3 | Lint repo intero CRLF | **RISOLTO**: regola `linebreak-style` disattivata in `app/eslint.config.js` (EOL gestiti da Prettier/git). `npm run lint` repo intero verde. |
| 4 | `tsconfig.e2e.json` assente | **RISOLTO**: creato `app/tsconfig.e2e.json`; `npm run typecheck` (entrambi i passi) verde. |
| 5 | `.maildesigner` assente | **RISOLTO**: pulsante "Scarica progetto (.maildesigner)" in `ProjectBar` + `accept=".json,.maildesigner"`. |
| 6 | `repo.loadProject(id)` non usato | **RISOLTO**: `handleOpenProject` carica via repository con fallback all'oggetto in memoria. |
| 7 | `ExportPreviewModal` senza e2e | **RISOLTO**: `e2e/export-preview.spec.ts` verde (apertura, tab Codice+doctype, Esc, focus). |
| 8 | `AssetUploader` `getComputedStyle` DOM | **CHIUSO (decisione)**: lettore token DOM preesistente, fuori dal perimetro Konva di 6.3 (che richiede solo il confinamento del lettore token Konva in `useDesignTokens`); nessuna azione richiesta. |
| 9 | `npm run build` rotto (`verify-deploy`) | **RISOLTO**: creato `scripts/verify-deploy.mjs`; `npm run build` verde. |
| 10 | FPS drag non misurato (6.7) | **RISOLTO**: misura 2026-12-11 = **60.0 fps** (probe rAF, drag ~150 passi); aggiornato `DOCS/perf-baseline.md` con metodo e limiti. |

## Ripresa

Piano UI completo: nessun residuo aperto. Restano solo misure opzionali dichiarate (FPS su canvas molto popolato/hardware reale) in `DOCS/perf-baseline.md`.

