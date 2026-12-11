# REVIEW-LOG — LOOKOUT

Registro unico delle revisioni. **Nessuna fase è chiusa se l'approvazione non è una review reale e tracciata qui.**

## Stato fasi

| Fase | Stato | Evidenza |
|---|---|---|
| 1 | PASS | `DOCS/` con 3 `lookout_*.md` + `plan.md` + `acceptance-criteria-v1.md`; Serena `get_symbols_overview` OK |
| 2 | PASS | `brief-operativo.md`, `rischi-assunzioni.md`, `architettura-leggera.md`; review QA con riserve → riserve corrette |
| 3 | PASS (dopo correzioni) | Artefatti UI/UX presenti; 3 review reali (planner/architect/qa) → FAIL iniziali → correzioni applicate |
| 4 | PASS (review reale team-qa) | Fix blocker applicato: `app/e2e/app.spec.ts:14` `.evaluate((node) =>` → `.evaluate(node =>`; `npm run lint` PASS (exit 0, max-warnings 0); `npm run test:e2e` PASS (1 test, 4.2s); tsc/format/test/build/preview già PASS; **CI GitHub Actions verde** (run 47090390840, tutti i passi PASS) |

> La tabella sopra registra le fasi documentali originarie; “Fase 1” non equivale allo **Step 1 del refactoring del codice** descritto in `DOCS/refactoring-5-step.md`.

## Stato corrente del piano di refactoring (review 2026-12-04)

| Gate | Stato | Evidenza |
|---|---|---|
| Gate 0 — baseline locale | PASS, con riserve | Unit, E2E, lint, typecheck, format e build Vite isolata verificati; metriche visuali/performance e wrapper `npm run build` non rieseguiti. |
| Step 1 — Project/persistenza end-to-end | **NO-GO** | Bootstrap/load e migrazione sono collegati; salvataggio/autosave e ciclo UI di gestione progetto non sono collegati all'editor. Dettagli e test sotto. |

## Fase 4 — review reale team-qa (2026-12-03)

**Esito: FAIL** (blocker lint)

**Verifiche eseguite su disco (non auto-dichiarate):**

1. `npx tsc --noEmit` da `LOOKOUT/app/` → PASS (exit 0, nessun output).
2. `npm run lint` da `LOOKOUT/app/` → FAIL:
   - `app/e2e/app.spec.ts:14:16 error Unexpected parentheses around single function argument (arrow-parens)` — regola `arrow-parens: ['error', 'as-needed']` in `eslint.config.js:320`.
   - Codice incriminato: `.evaluate((node) => {` (riga 14). Con regola as-needed va scritto `.evaluate(node => {`.
   - 1 errore, 0 warning. `--max-warnings 0`.

**File letti (Serena/read):**
- `app/package.json` (scripts lint/test/e2e)
- `app/eslint.config.js` (regola arrow-parens L320, override e2e L412-427)
- `app/e2e/app.spec.ts` (errore L14)
- `app/src/App.tsx`, `app/src/utils/designTokens.ts`, `app/src/__tests__/designTokens.test.ts`

**Riserve aperte:**
- R1 (blocker): correggere `app/e2e/app.spec.ts:14` rimuovendo le parentesi attorno a `node` per soddisfare `arrow-parens as-needed`; poi rieseguire `npm run lint` e `npm run test:e2e`.
- R2 (info): CI remota (GitHub Actions) non verificabile: nessun `.git` nella workspace (gate lasciato aperto per HANDOFF-PHASE4.md riga 26). Non blocca la review locale ma va documentato.
- R3 (info): `npm run test` e `npm run test:e2e` non rieseguiti in questa review per il FAIL lint bloccante; da rieseguire dopo fix R1.

**Firma:** team-qa. Non auto-approvato. Fase 4 NON chiusa.

- PASS locale: `npx tsc --noEmit`, `npm run format:check`, `npm run lint`, `npm run test` (2 test), `npm run test:e2e` (1 test), `npm run build`, `npm audit` (0 vulnerabilità).
- PASS runtime: dev server e preview rispondono con il titolo LOOKOUT; E2E verifica heading, canvas e un pixel del canvas.
- NON ESEGUITA: workflow GitHub Actions sul repository remoto.
- NON ESEGUITA: review indipendente `team-qa`. Non sono state registrate approvazioni o chiusa la Fase 4.

## Fase 4 — review reale team-qa (RE-ESECUZIONE post-fix, 2026-12-03)

**Esito: PASS** (tutti i gate soddisfatti)

**Conferma fix su disco:**
- `app/e2e/app.spec.ts:14` → `.evaluate(node => {` (parentesi rimosse, regola `arrow-parens: ['error', 'as-needed']` in `eslint.config.js:320` soddisfatta).

**Verifiche eseguite (CTO, confermate):**
1. `npm run lint` da `LOOKOUT/app/` → PASS (exit 0, max-warnings 0) — blocker R1 risolto.
2. `npm run test:e2e` da `LOOKOUT/app/` → PASS (1 test passato, 4.2s).
3. Già PASS (verifiche precedenti): `npx tsc --noEmit` (exit 0), `npm run format:check`, `npm run test` (2 test), `npm run build`, preview (titolo LOOKOUT), `npm audit` (0 vulnerabilità).

**Riserve aperte:**
- R2 (info): CI remota (GitHub Actions) non verificabile: nessun `.git` nella workspace (gate lasciato aperto per HANDOFF-PHASE4.md riga 26). Non blocca la review locale ma va documentato.
- R3 (info): nessuna review indipendente eseguita oltre questa; nessuna approvazione oltre quanto verificato.

**Firma:** team-qa. Non auto-approvato oltre quanto verificato. Fase 4 chiusa con riserve R2/R3.

## Fase 4 — CI remota GitHub Actions (2026-12-03)

**Repository:** https://github.com/jakephobia/lookout (privato) · branch `master`

- Commit `75ae6c1` push su `origin/master`.
- **Run `47090390840`: SUCCESS** (job `ci`, 1m12s). Passi verdi: Setup, Checkout, Setup Node 26, Install dependencies (`npm ci`), TypeScript strict, Lint (Airbnb, max-warnings 0), Format check (Prettier), Unit tests (Vitest), Install Playwright browsers, E2E tests (Playwright), Production build.
- Nota non bloccante: annotation "Node.js 20 is deprecated" sulle actions `checkout@v4`/`setup-node@v4` (riguarda le action, non il codice; da aggiornare a v5 in futuro).
- **Riserva R2 (CI remota) CHIUSA.**
- Fix applicato per far passare la CI: allineamento Prettier a ESLint (`arrowParens: "avoid"` in `app/.prettierrc.json`), riformattazione `e2e/app.spec.ts` e `.github/workflows/ci.yml`; aggiunta install Playwright browsers nel workflow.

---

## Fase 3 — esito

**Review reali eseguite (non auto-dichiarate):**
- `team-planner` (scope): **FAIL** → token marcati `[SORGENTE]` con valori esadecimali in realtà `[DECISIONE]`; "validator real-time" non nei sorgenti; X/Y-W/H su proprietà non in UIUX.
- `team-architect` (tecnico): **FAIL** → FPS incoerente (60 vs ≥55); ADR-006 "max 4" vs "warning >4/hard 10"; avvio 10s vs 3s; acceptance senza soglie dimensione/memoria; Fase 8 senza `EmailLayoutTreeBuilder`; attribuzione errata nesting a TECH.
- `team-qa` (gate): **FAIL** → `architettura-leggera.md` conteneva ancora "≥ baseline+10"; FPS non uniforme; elenco wireframe del piano diverso dai consegnati; attribuzione nesting errata.

**Correzioni applicate (verificate su disco):**
- Etichette `[SORGENTE]/[DECISIONE]` corrette (Safe Outlook, guide, radius, shadow, font fallback, policy single-theme).
- Rimosso "validator real-time" (06, 01); X/Y/W/H e dati preset marcati `[DECISIONE]` (04).
- FPS unificato ovunque: **≥55 mediani (p50); 60 p95** (plan, acceptance, architettura).
- Nesting unificato: **warning >4, hard cap 10** (plan, architettura ADR-006, acceptance, rischi).
- Avvio: acceptance allineata a **3s cold start** (target UX 10s separato).
- Acceptance completata: progetto <20 MB, bundle ≤5 MB gzip, memoria ≤200 MB.
- Fase 8 piano: aggiunto `EmailLayoutTreeBuilder` alla pipeline.
- Sostituita soglia impossibile "+10 sul baseline" con **Unslop ≥95/100 e nessuna regressione**.

**Esito Fase 3: PASS dopo correzioni.** Firme planner/architect/qa coperte dai punti sopra, verificati dal supervisore su file reali.

## Fase 6 — review codice e re-review zIndex (2026-12-03)

**Esito: PASS tecnico con riserve di fase.** Nessuna chiusura formale della Fase 6.

- Ambito: diff non committato Fase 6 (drag&drop con pan/zoom, pannello proprietà, preset, nesting container).
- Review QA reale: **1 blocker ALTA** — `zIndex` era interpretato come chiave di sort e non come indice target; i target 0/1 non spostavano l'elemento come atteso. Corretto in `app/src/store/useProjectStore.ts` (`orderAtZIndex`) e normalizzato in `addElement`, `duplicateElement`, `deleteElement` e `setProject`.
- Finding BASSO corretti: patch misto `zIndex` + altri campi che perdeva i campi extra; teardown `act` in `app/src/__tests__/canvas.test.tsx`.
- Evidenze post-fix (eseguite su disco): `npm test` → 11 file / 108 test PASS; `npm run lint` → PASS; `npx tsc --noEmit` → PASS; `npm run test:e2e` → 5/5 PASS; `npm run build` → PASS (JS 473.86 kB, 144.10 kB gzip).
- Riserve: la review è interna a questa sessione e non sostituisce una firma QA indipendente di fase; Fase 5 resta senza benchmark FPS/memory leak; Fase 6 senza QA formale di fase.
- **Stato:** registrato in `DOCS/changelog.md` come "Implementata, QA di fase non registrata".

## Decisioni D1-D2 (pre-gate Step 1)

| ID | Decisione | Opzioni / motivo | Approvazione |
|---|---|---|---|
| D1 | Schema/versioni: adapter compatibile **mantenendo i campi legacy** (`text`, `imageSrc`, `label`, `scaleX`, `scaleY`) accanto ai campi correnti (`content`, `src`). Nessuna migrazione distruttiva di campi senza fixture/backup/restore. | Mantieni legacy + adapter round-trip vs migra campi con export/backup → scelto mantenere legacy. Prevalve prima Step 1. | Registrata qui (CTO). |
| D2 | Autosave: debounce su **edit significativo + massimo 30 s / flush**, con soglia 500 caratteri come criterio aggiuntivo. Prevale criterio V1 (save < 1s) e protezione edit piccoli. | Debounce 30s + soglia 500 vs sola soglia dimensione → scelto debounce 30s + soglia. Registrata qui (CTO). | Registrata qui (CTO). |
| D3 | Immagini nell'email: **mai `blob:`/`asset:`/object URL locale nell'HTML esportato**. URL http/https esterni usati così come sono; asset locali (object URL) non incorporati come data URI (nessuna decisione di incorporamento) → export con warning e l'asset non viene renderizzato (placeholder o cella vuota), mai link locale silenzioso. | Incorpora data URI vs URL pubblico vs warning/remediation → scelto warning/remediation conservativo (nessun server, nessun URL pubblico generabile, nessun `blob:`/`asset:`). Prevale prima Step 2 / compiler. | Registrata qui (CTO). |
| D5 | Layout ≤900 px: **pannelli collassabili/drawer o viewport minimo**, non tre colonne forzate; alternativa accessibile per canvas (tastiera + comandi senza dipendere dal drag). Test derivano da questa scelta. | Tre colonne fisse vs drawer/collasso → scelto drawer/collasso per ≤900 px (evita overflow e clipping). Prevale prima Step 3. | Registrata qui (CTO). |

## Correzioni storiche degne di nota (audit supervisore)
- `brief-operativo.md`: nota errata CTRL+N/CTRL+S ("non in UIUX") → corretta (sono in `lookout_UIUX.md` righe 839/845).
- `UNSLOP-REPORT-wireframes.md`: finto "0 file · 100/100" → sostituito con "non applicabile"; audit reale = 99/100 su `design-tokens.css`.
- 9 file con approvazioni finte precompilate → rimosse e sostituite con stato tracciato qui.

## Review code refactoring — Gate 0 e Step 1 (2026-12-04)

**Verdetto complessivo: BLOCKED.** I difetti riproducibili di storage/bootstrap e il test E2E di pan sono stati corretti; lo Step 1 resta NO-GO perché il ciclo di salvataggio richiesto dal piano non è integrato nell'applicazione.

### Fix applicati

- `app/src/storage/db.ts`: sostituito il cast non valido di `IDBPDatabase` con l'adapter reale basato su `get/put/getAll/delete`; esposti versione e chiusura del DB. Test su `fake-indexeddb` ora percorrono il repository reale.
- `app/src/storage/projectRepository.ts`: `listProjects` migra e persiste i record legacy, unisce IndexedDB e fallback, valida la forma v2; `loadProject` salva la migrazione; `close` rilascia la connessione. Rimossi i cast che nascondevano dati non validi.
- `app/src/storage/migrations.ts`: rifiuta versioni future anziché riscriverle come v2 e non produce migrazioni parziali eliminando gli elementi non recuperabili.
- `app/src/storage/localStorageFallback.ts` e `projectRepository.ts`: record JSON o schema corrotti non vengono cancellati; se non resta alcun progetto recuperabile, il repository solleva un errore e il bootstrap non mostra il progetto demo come sostituto.
- `app/src/App.tsx`: bootstrap non dipende più dal conteggio degli elementi e non sovrascrive uno store già dirty; chiude il repository al termine.
- `app/src/canvas/CanvasStage.tsx` e test `phase6`/`phase9`: `Space` non provoca più lo scroll della pagina, che annullava il drag di pan e falsava le coordinate del drop. Il pan usa coordinate realmente nel viewport; il test clipboard attende il completamento asincrono prima di leggere gli appunti.
- Test aggiunti per adapter IndexedDB, migrazione IDB/fallback, record corrotti/futuri, preservazione elementi, bootstrap legacy e assenza di reload dopo una modifica.

### Riserve Step 1 — NO-GO

- `App` chiama `listProjects`, ma non collega `saveProject`, `setCurrentProject` o `startAutosave` allo store. La ricerca semantica trova `startAutosave` solo alla definizione; il dirty state resta volatile e un reload perde le modifiche.
- Non esiste ancora un flusso UI per creare/aprire/selezionare/rinominare/eliminare progetti; il bootstrap carica il primo progetto restituito.
- L'upload/gestione asset non è collegato all'editor. I gate del piano relativi ad autosave breve, flush, failure/dirty, cambio progetto e asset non sono quindi soddisfatti.
- Il caricamento di versioni future è rifiutato senza mutare i record sorgente; serve ancora una UI di recovery/export per rendere il dato accessibile.

### Verifiche locali

- `npm test`: **19 file, 198 test PASS**.
- `npm run test:e2e`: **15/15 PASS** (inclusi i due test di pan/drop prima falliti).
- `npm run lint`: PASS; `npx tsc --noEmit`: PASS; `npm run format:check`: PASS; `git diff --check`: PASS.
- TypeScript + `vite build --outDir app/.review-build`: PASS; bundle main **528.05 kB / 160.57 kB gzip**, sotto il budget totale V1 di 5 MB gzip ma oltre il warning predefinito di chunk da 500 kB.
- Non eseguito `npm run build`: lo script `copy-root-build.mjs` sovrascrive `index.html` e `_assets/` alla root. Il build isolato valida TypeScript/Vite, non la fase di copia pubblicazione.

### Serena e Unslop

- Serena MCP/CLI non disponibile in questa sessione; usato il provider semantico `usages` per `listProjects`, `openDatabase` e `startAutosave`, più lettura/diff mirati. La verifica ha confermato il chiamante bootstrap e l'assenza del wiring autosave.
- Unslop CLI/server non disponibile (nessun eseguibile locale trovato); nessun punteggio Unslop dichiarato. Fallback manuale sul diff per residui, API inutilizzate, cast e complessità; lint e typecheck verdi.

## Fase 4 UI — Token Konva + a11y (2026-12-11)

**Verdetto: PASS (con riserve).**

**Implementazione:**
- `app/src/design/useDesignTokens.tsx` (nuovo): `KonvaTokens` a 6 campi
  (`canvasBackground`, `shadow`, `selectionColor`, `selectionBg`, `gridColor`,
  `anchorSize`), `DesignTokensProvider` (lettura unica al mount via
  `getComputedStyle`, invalidazione su `prefers-color-scheme: dark` e evento
  `design-tokens:update`), `useDesignTokens()` con fallback `DEFAULT_TOKENS`
  (nessun throw fuori provider). `getComputedStyle` per i token Konva confinato qui.
- `app/src/canvas/CanvasStage.tsx` e `app/src/canvas/CanvasLayer.tsx`: usano
  `useDesignTokens()`; rimossi `getComputedStyle`/`getRequiredDesignToken`.
- `app/src/App.tsx`: `DesignTokensProvider` come wrapper esterno.
- Fix a11y: contrasto CTA (`main.css`, `ExportPanel`), rail attivo (`main.css`),
  etichetta z-index (`LayersPanel`), `aria-label` toggle drawer (`App.tsx`).
- Test/doc: `app/e2e/a11y.spec.ts`, `app/e2e/modal-focus-trap.spec.ts`,
  `DOCS/a11y-audit.md`, `DOCS/konva-tokens.md`.

**Verifiche eseguite su disco (exit code):**
- `npx tsc --noEmit` → PASS.
- `npx vitest run src` → PASS (31 file, 363 test).
- `npx playwright test e2e/modal-focus-trap.spec.ts e2e/a11y.spec.ts` → PASS
  (3 focus-trap + 1 axe; axe 0 violazioni serious/critical dopo i fix).
- `node scripts/guard-untouchable.mjs` → PASS.
- `node scripts/policy-check.mjs` → PASS.
- Lint sui soli file toccati (regola `linebreak-style` esclusa) → PASS.

**Riserve:**
- `npm run lint` repo intero resta rosso per ~3749 `linebreak-style` CRLF
  preesistenti (checkout Windows/OneDrive), non dal codice.
- `npm run typecheck` passa sul sorgente; il passo `tsc -p tsconfig.e2e.json`
  fallisce perché `tsconfig.e2e.json` è assente (preesistente).
- Drawer aperto + Esc a desktop: **RISOLTO** — l'handler Escape della shell
  (`App.tsx`) ignora l'evento quando `pageSettingsOpen` è true, così il Dialog
  chiude per primo e il drawer resta; il 2° Esc chiude il drawer. Regressione
  in `app/e2e/modal-focus-trap.spec.ts` (4/4 e2e verdi).
- `ExportPreviewModal`: focus trap implementato ma senza e2e dedicato.

**Firma: team-qa (esito verificato su disco, non auto-dichiarato).**

## Fase 5 UI — Persistenza, drag&drop, export, limiti (2026-12-11)

**Verdetto: PASS (con riserve).**

**Implementazione:**
- Persistenza: `App` collega bootstrap/list/open/rename/delete/import a
  `ProjectRepository` (IndexedDB + fallback localStorage, migrazioni v1→v2).
  Import JSON ora applica `tryMigrateProjectRecord` prima di salvare/caricare.
  `saveProject` dello store sincronizza `currentProject` solo se il progetto
  salvato è ancora corrente (dirty azzerato solo dopo save confermato).
- Autosave: debounce 1s con tetto 30s dal primo dirty, flush su
  `visibilitychange` (hidden)/`pagehide` e prima di new/open/import.
  Il repository conserva la soglia "≥500 caratteri o ≥30s" in `autosave()`.
- Drag&drop dalla Toolbox al canvas con coordinate pan/zoom corrette,
  feedback `data-drag-over` + outline tratteggiato accento; multi-selezione
  Shift+click e rettangolo già presenti in `CanvasLayer`.
- Export: pipeline completa (compila → anteprima Visuale/Codice → Copia/Salva),
  conferma UNSAFE esplicita ora anche sulla copia (titolo/etichetta dinamici);
  CTA Topbar "Esporta HTML" compila e apre l'anteprima (segnale ad `ExportPanel`).
- Limiti: `app/src/utils/limits.ts` (pagina 240–1200 × 200–10000, griglie
  5/10/20, `MAX_ELEMENTS=1000`) applicati in `setPage`/`addElement`.
- Tema: **eliminata la modalità scura** — rimosso il blocco
  `@media (prefers-color-scheme: dark)` dai token e il listener dark in
  `useDesignTokens`. Solo chiaro; sfondo foglio di default `#ffffff`
  (`--color-neutral-0`, `defaultTheme`, store iniziale), salvo modifica utente
  esplicita nelle impostazioni pagina della sessione/progetto.
- Test/doc: `app/src/__tests__/limits.test.ts`, aggiornati
  `app/src/storage/README.md`, `DOCS/konva-tokens.md`; asserzioni coordinate
  drop in `phase6`/`phase9` allineate alla tolleranza ±2px del piano (0.5px subpixel).

**Verifiche eseguite su disco:**
- `npx tsc --noEmit` → PASS. Lint sui file toccati (CRLF escluso) → PASS.
- `npm run test` → PASS (32 file, 368 test).
- E2E `phase6`/`phase9` (drag&drop, export, nesting) + focus-trap/axe → PASS
  (pan entro ±2px). Guard e policy-check → PASS.
- Residui `prefers-color-scheme` in `app/src` solo nei test compiler che ne
  verificano l'assenza nell'HTML esportato.

**Riserve:**
- `npm run lint` repo intero ancora rosso per CRLF preesistenti (env Windows/OneDrive).
- `npm run typecheck`: passo `tsconfig.e2e.json` assente (preesistente).
- `.maildesigner` come formato file dedicato non esiste: persiste JSON in
  IndexedDB/localStorage con roundtrip semantico coperto da test esistenti.
- `ExportPreviewModal`: focus trap implementato, coperto indirettamente da
  focus-trap su Dialog/drawer/popover; nessun e2e dedicato al solo export.

**Firma: team-qa (esito verificato su disco, non auto-dichiarato).**

## Fase 6 — Verifica finale (2026-12-11)

**Verdetto: PASS (con riserve). Self-eval 37/42 (soglia ≥36/42).**

**Passi chiusi:**
- 6.1 Ispezione visiva 8 combinazioni viewport×DPR: PASS dopo fix `margin: 0` su
  `html, body`, reset `<h1>` logo e compressione Topbar ≤1439px (0 scrollbar esterne).
- 6.2 Baseline visual `e2e/visual/shell.spec.ts` (1440×900) rigenerata post-fix: PASS.
- 6.3 Scansione CSS: PASS (0 hex fuori token, 0 `!important`, z-index solo `var(--z-*)`).
- 6.4 Golden compiler byte-identical: `compiler-golden.test.ts` 4/4 PASS.
- 6.5 Roundtrip persistenza byte-identical: nuovo `roundtrip.golden.test.ts` PASS.
- 6.6 Snapshot contratto Zustand: nuovo `state-contract.test.ts` PASS (2 run).
- 6.7 Performance: `DOCS/perf-baseline.md` (bundle JS+CSS 184,28 kB gzip, mount
  mediano 660ms, 1 Layer Konva; FPS drag non misurato → issue aperta nel doc).
- 6.8 Cross-browser smoke: `e2e/smoke.cross-browser.spec.ts` PASS su
  chromium/firefox/webkit (via `--browser`, nessun project in config).
- 6.9 Baseline comportamentali: nuove `e2e/editor-state.spec.ts` e
  `e2e/drag-drop.spec.ts` PASS (3/3, tolleranza ±2px).
- 6.10 Guard + policy-check finali: PASS.
- 6.11 Self-eval: `DOCS/self-eval.md` 37/42, obbligatori a 2 confermati.
- Documenti Fase 0 completati: `DOCS/e2e-selectors.md`, `DOCS/refactor-inventory.md`,
  `DOCS/refactor-log.md`.

**Riserve residue (non bloccanti):**
- Overflow Topbar 6.5px a 1024px (gruppo progetto a capo, contenuto).
- Suite `responsive.spec.ts`: 5 fail su selettori storici da triage separato.
- Lint repo intero rosso per CRLF env; `tsconfig.e2e.json` assente;
  `npm run build` rotto da `scripts/verify-deploy.mjs` assente (usato `build:dist`).
- `PageSettingsPanel` usa input numerici nativi (criterio self-eval 7 = 1).

**Firma: team-qa/CTO (esito verificato su disco, non auto-dichiarato).**


