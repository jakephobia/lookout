# QA-AUDIT — LOOKOUT

**Data:** 2026-12-04  
**Target:** `app/` (React 18, TypeScript strict, Vite, Konva 9 / react-konva, Zustand, IndexedDB/localStorage, Vitest, Playwright)  
**Commit HEAD:** `6254d31` (branch `master`)  
**Stato working tree:** sporco — 43 entry in `git status` (23 file modificati + nuovi moduli/test non tracciati). L'audit è quindi eseguito su uno stato non committato.  
**Ambiente:** Windows, Node `v26.12.1`, npm `11.20.0`, Playwright `1.65.2`. Dev server già attivo su `http://127.0.0.1:5173` (PID 14976).  
**Vincoli rispettati:** nessuna modifica a codice, test, dipendenze o configurazioni in `app/`. Non è stato eseguito `npm run build` (lo script copia artefatti nella root); la configurazione e gli output esistenti sono stati ispezionati.

---

## 1. Sintesi esecutiva

**Esito: BLOCK.**

Il progetto ha una base di test unitari ampia (179 test verdi) e il typecheck è pulito, ma **non è rilasciabile**:

1. due gate di qualità della CI sono rossi (lint e Prettier);
2. la persistenza/autosave esiste solo come modulo isolato e **non è cablata nell'app**: un refresh perde il progetto;
3. l'export HTML inserisce `display:block` sui `<td>` e **rompe il layout tabellare** (celle affiancate diventano impilate);
4. il drag/resize di cerchi, ellissi, poligoni e stelle **corrompe le coordinate** (il nodo Konva è centrato, l'elemento è memorizzato con origine top-left);
5. manca l'intero ciclo di vita “nuovo progetto / file `.maildesigner` / import-export progetto”, pur essendo nei criteri di accettazione V1.

### Conteggio finding

| Severità | Numero |
|---|---:|
| Blocker | 3 |
| Critical | 3 |
| High | 13 |
| Medium | 19 |
| Low | 9 |
| **Totale** | **47** |

> Il report contiene **tutti** i finding rilevati, non solo i principali. I finding Medium/Low sono raggruppati per area ma ogni voce è elencata singolarmente.

---

## 2. Risultati esatti dei comandi

| Comando | Exit | Esito |
|---|---:|---|
| `npm run lint` | **1** | 1 errore, 0 warning: `src/compiler/safeOutlookValidator.ts 306:1 error Unused eslint-disable directive (no problems were reported from 'complexity')`. |
| `npm test` | **0** | 17 file di test passati, **179 test passati**, durata 12,84 s. |
| `npx tsc --noEmit` | **0** | Nessun errore TypeScript. |
| `npm run format:check` | **1** | 14 file non formattati (elenco sotto). |
| `npm run test:e2e` | **1** | Il webServer Playwright non parte: Vite 8 rileva un altro dev server dello stesso progetto su 5173 e blocca l'avvio su 4173 (`Found another Vite dev process ... Pass --bypass-lock`). |
| `npm run test:e2e` con server 4173 avviato manualmente con `--bypass-lock` | **0** | **15 test passati**, 15,6 s. |
| `npx playwright test --repeat-each=2` | **0** | **30 test passati, 0 falliti**, 15,5 s. Nessuna flakiness osservata. |
| `npm audit --omit=dev` | **0** | 0 vulnerabilità di produzione. |
| `npm audit` | **1** | 8 vulnerabilità moderate, tutte in devDependencies (`@typescript-eslint/*`, `typescript-eslint`, `eslint-config-airbnb-typescript`, `minimatch`). |
| `npm ls --depth=0` | **0** | Dipendenze installate e coerenti. |
| `npm run build` | — | **Non eseguito** per vincolo esplicito. Ispezionati `dist/`, root `index.html` e `_assets/`. |

### File non formattati (14)

```text
src/__tests__/compiler.test.ts
src/__tests__/projectStore.test.ts
src/__tests__/validation.test.ts
src/canvas/CanvasLayer.tsx
src/canvas/shapeRenderer.tsx
src/compiler/htmlBuilder.ts
src/compiler/layoutTreeBuilder.ts
src/compiler/safeOutlookValidator.ts
src/compiler/vmlFallback.ts
src/components/ExportPanel.tsx
src/components/PropertiesPanel.tsx
src/storage/localStorageFallback.ts
src/store/useProjectStore.ts
src/utils/elementTree.ts
```

### Errore e2e iniziale (testo rilevante)

```text
Error: Process from config.webServer was not able to start. Exit code: 1
[WebServer] Error: Found another Vite dev process for this project at http://localhost:5173/ (PID 14976).
[WebServer] Pass --bypass-lock to bypass this check.
```

### Artefatti e2e

- `test-results/.last-run.json`: `{"status":"passed","failedTests":[]}`.
- Nessuno screenshot o trace disponibile: `playwright.config.ts` non abilita `trace`, `screenshot`, `video` né un reporter con artefatti.
- Lo screenshot del bug di export è stato salvato manualmente in `DOCS/audit/export-layout-bug.png`.

---

## 3. Copertura reale

### 3.1 Flussi critici

| Flusso | Copertura | Evidenza / giudizio |
|---|---|---|
| Boot e render iniziale | **Parziale** | E2E controlla titolo, heading e un singolo pixel bianco. Il pixel bianco passerebbe anche con canvas vuoto. |
| Aggiunta da Toolbox (click/drag) | **Coperta** | E2E `phase6`/`phase9` contano i layer; nessuna verifica di geometria/permalink. |
| Drop con pan | **Coperta** | E2E verifica x=500/y=150 dopo pan. |
| Selezione singola/multipla | **Parziale** | Click singolo usato indirettamente; Shift+click e drag-selection non hanno test e2e. |
| Drag/resize elemento esistente | **Rotta / non coperta** | Solo il drop dalla Toolbox è testato. Il drag/resize di forme centrate è confermato rotto (CRT-01). |
| Undo/redo | **Solo unit** | Store testato in profondità; shortcut manualmente verificati (Ctrl+Z/Ctrl+Y funzionano), nessun e2e. |
| Container annidati | **Coperta** | Unit + e2e su warning >4 e blocco >10. L'e2e non verifica che l'11° elemento non venga aggiunto. |
| Export HTML | **Parziale** | Unit test su stringhe; E2E controlla solo `<html` e badge. Il layout renderizzato è rotto da `display:block` sui `<td>` (CRT-02). |
| Validator Outlook | **Parziale** | Buona unit coverage; mancano casi di layout/visual e alcune proprietà (overlap scalato, CSS su HTML arbitrario). |
| Persistenza/autosave | **Assente nell'app** | Repository testato in isolamento; nessuna integrazione con App/store. Refresh perde il progetto (BLK-03). |
| Asset library | **Assente nell'app** | `AssetRepository` non importato da UI; nessun upload; solo URL manuale nel pannello proprietà. |
| Preset | **Assente nell'app** | `PresetRegistry` testato ma non usato da nessun componente. |
| Preview editor/Outlook | **Parziale/rotta** | L'anteprima iframe compare solo dopo export; lo stato `view.preview` non è consumato da nessun componente. |
| Layer lock/visibility/ordine | **Parziale** | UI presente; nessun e2e. “Primo piano/sfondo” non è esposto (solo su/giù). |
| Download HTML / copia | **Parziale** | Copia testata con permessi; download, fallimento clipboard, stale e UNSAFE non testati. |
| Nuovo progetto / `.maildesigner` | **Assente** | Nessuna UI o serializzazione file; App usa sempre due elementi demo. |

### 3.2 Moduli sorgente e test

| Modulo | Test | Qualità |
|---|---|---|
| `store/useProjectStore.ts` | `projectStore.test.ts`, `undoRedo.test.ts`, `nesting.test.ts` | Buona; molti edge store. |
| `compiler/*` | `compiler.test.ts`, `validation.test.ts`, `post-build-export-validation.test.ts` | Buona sui casi base; layout/VML reali non verificati. |
| `storage/*` | `storage.test.ts`, `storage-db.test.ts` | Parziale; fake DB tautologico, niente IDB repository reale. |
| `presets/presets.ts` | `presets.test.ts` | Buona isolata; nessuna integrazione UI. |
| `utils/elementCss.ts` | `elementCss.test.ts` | Buona copertura del mapping. |
| `canvas/*` | `canvas.test.tsx`, `shapeRenderer.test.tsx` | **Superficiale**: react-konva mockato, nessuna geometria reale. |
| `components/ExportPanel.tsx` | Solo e2e indiretti | Nessun unit test del componente. |
| `components/PropertiesPanel.tsx` | Solo e2e indiretti | Nessun unit test; validazione input non testata. |
| `components/LayersPanel.tsx` | Nessuno | Lock/visibility/reorder UI non testati. |
| `components/ShortcutListener.tsx` | Nessuno | Shortcut non testati. |
| `hooks/useElementDrag.ts` | `useElementDrag.test.ts` | Solo la funzione pura `getCanvasDropPoint`; l'hook non è testato. |
| `utils/elementTree.ts` | Indiretti | Nessun test diretto su cicli/visibilità/discendenti. |
| `utils/dom.ts`, `htmlEscape.ts` | Nessuno | Coperti solo indirettamente. |

---

## 4. Edge case richiesti: stato

| Edge case | Stato | Evidenza |
|---|---|---|
| Dati mancanti / immagine senza `src` | **Gestito, non unit-testato** | In browser: IMAGE senza src → status **UNSAFE**, 4 issue. |
| Storage pieno o negato | **Non gestito in UI / non testato** | `localStorageFallback.saveProject` lancia; `ProjectRepository` propaga; nessun catch/feedback perché non cablato. |
| Import/export invalido | **Parziale** | Preset JSON invalido testato; import progetto assente; HTML validator regex-based. |
| Asset mancanti | **Validator ok, upload assente** | IMAGE senza src → UNSAFE; `AssetRepository` non usato dalla UI. |
| Undo/redo | **Store ok, UI parziale** | Unit test approfonditi; Ctrl+Z/Y manualmente ok; selezione non viene ripristinata dopo undo/redo; nessun e2e. |
| Drag/resize | **Rotto per forme centrate** | CRT-01; rettangolo ok, cerchio/ellisse/poligono/stella no. |
| Autosave | **Non cablato** | Solo test diretti del repository; timer `startAutosave` mai chiamato. |
| Interruzioni | **Parziale** | `pointercancel`/`blur` resettano il pan; nessun salvataggio su `beforeunload`; nessun Error Boundary. |
| Storage corrotto | **Parziale** | `parseStoredProject` scarta JSON invalido; `isProject` valida solo superficialmente. |
| Dipendenze mancanti a runtime | **Non gestito** | `getRequiredDesignToken` lancia in App/CanvasStage/PropertiesPanel; nessun fallback/error boundary. |

---

## 5. Finding

### 5.1 Blocker

#### BLK-01 — Lint rosso: direttiva ESLint inutilizzata
**Evidenza:** `npm run lint` exit 1:  
`src/compiler/safeOutlookValidator.ts 306:1 error Unused eslint-disable directive (no problems were reported from 'complexity')` — 1 error, 0 warning.  
**Impatto:** la CI si ferma al passo “Lint”; qualunque release gate che esegue lint è rosso.  
**Fix:** rimuovere la direttiva `// eslint-disable-next-line complexity` alla riga 306 (o ripristinare una soglia che la renda necessaria); rieseguire lint.

#### BLK-02 — Format check rosso su 14 file
**Evidenza:** `npm run format:check` exit 1; elenco completo in §2.  
**Impatto:** la CI si ferma al passo “Format check”; il branch non può essere verde.  
**Fix:** eseguire `npx prettier --write` sui 14 file (o aggiungere uno script `format`), verificare il diff e committare.

#### BLK-03 — Persistenza e autosave non cablati: refresh = perdita dati
**Evidenza:** `ProjectRepository`, `AssetRepository`, `localStorageFallback` e `startAutosave` sono referenziati solo dai test (grep: nessun import da `App`/store/componenti). `src/storage/README.md` ammette: “Integrazione store: non ancora cablata”.  
Verifica browser sulla dev server 5173: aggiunto un cerchio (3 layer) → refresh → **2 layer** (i due demo); `localStorage` vuoto (`[]`); `indexedDB.databases()` vuoto (`[]`).  
**Impatto:** ogni modifica è volatile; autosave, dirty flag, lock multi-tab e fallback storage sono morti. Viola il criterio di accettazione §6 (“Autosave attivo… progetto ricaricabile”).  
**Fix minimo:** creare un controller di persistenza a livello App: caricare l'ultimo progetto all'avvio, sottoscrivere le modifiche con debounce/soglia, chiamare `saveProject`/`startAutosave`, `markClean` dopo il salvataggio, gestire errori storage. Aggiungere e2e “modifica → reload → progetto presente”.

---

### 5.2 Critical

#### CRT-01 — Drag/resize di cerchi, ellissi, poligoni e stelle corrompe x/y
**Evidenza (browser, dev server 5173):**
- Cerchio aggiunto a `x=100, y=100, width=120, height=120`.
- Drag dal centro di `+40, +30` → pannello Layout mostra **x=200, y=190** (atteso 140, 130).
- Resize dal corner bottom-right di `+40, +40` → **x=180, y=180**, `width=159.67` (atteso 100, 100, 160).
- Rettangolo equivalente: resize → x=100.12, y=100.12, width=199.72, height=149.79 (corretto a meno di float).

**Causa radice:** `shapeRenderer.tsx` posiziona `Circle`, `Ellipse`, `RegularPolygon`, `Star` al centro (`x + width/2`), ma `ElementRenderer` passa `node.x()/node.y()` a `moveElement` e `CanvasLayer.getTransformPatch` salva `node.x()/y()` come `element.x/y` (origine top-left). Per il rettangolo i due sistemi coincidono; per le forme centrate no.  
**Impatto:** ogni drag/resize di queste forme fa saltare l'elemento; la geometria salvata ed esportata è sbagliata.  
**Fix:** normalizzare l'origine (Group a `x,y` con figlio centrato) oppure convertire center↔top-left in `handleDragEnd`/`handleTransformEnd`; aggiungere regression test per circle, ellipse, triangle/pentagon/hexagon/octagon, star-5/6/8.

#### CRT-02 — L'export mette `display:block` sui `<td>` e rompe il layout tabellare
**Evidenza:** `elementToInlineCss` mappa `visible → display:block`; `sanitizeCssForOutlook` consente `display:block`; l'HTML esportato lo applica al `<td>`.  
Test comportamentale su due rettangoli alla stessa Y: con HTML esportato, tutti i `<td>` finiscono a `x=468` e si impilano verticalmente (`y=56, 218, 339`). Rimuovendo **solo** le occorrenze `display:block` dall'HTML in memoria, gli stessi `<td>` tornano affiancati (`y=219`, `x=468` e `x=812`). Screenshot: `DOCS/audit/export-layout-bug.png`.  
**Impatto:** il layout a colonne dell'email collassa in una colonna; il preview iframe mostra il problema; client che rispettano `display` possono rendere l'email in modo errato. Il validator non lo segnala come errore: `display:block` è in whitelist e non è flex/grid.  
**Fix:** non emettere `display` sui `<td>`/tabelle nel compiler (gli elementi nascosti sono già esclusi); lasciare `display` solo su contenuto interno se necessario. Aggiungere un test DOM/visual che verifichi celle affiancate e un controllo validator su `display` applicato a elementi tabellari.

#### CRT-03 — Manca il ciclo di vita progetto (nuovo progetto, `.maildesigner`, import/export)
**Evidenza:** nessun riferimento a `maildesigner`, `type="file"`, `FileReader`, `showOpenFilePicker`, `showSaveFilePicker` nel codice. `App.tsx` crea sempre i due elementi demo `text-1`/`shape-1`; page width letta dal token `--canvas-600`; `safeOutlook` sempre `false`. Le acceptance criteria §2 richiedono nome progetto, larghezza 600–800/custom e toggle Safe Outlook; §6 richiede progetto `.maildesigner` JSON valido e ricaricabile.  
**Impatto:** non si può creare un progetto reale, nominarlo, configurarlo, salvarlo su file, importarlo o esportarlo. La V1 è di fatto una demo in memoria.  
**Fix:** implementare dialog “Nuovo progetto” + serializzazione/validazione `.maildesigner` + import/export file; aggiungere e2e di roundtrip (crea → esporta file → importa → stato identico).

---

### 5.3 High

#### H-01 — `npm run test:e2e` non parte con la dev server attiva
**Evidenza:** errore Vite command lock riportato in §2; Playwright usa `127.0.0.1:4173` come `baseURL` e avvia un secondo dev server, ma Vite 8 blocca il progetto perché 5173 è già attivo.  
**Impatto:** il comando documentato per gli e2e fallisce nell'ambiente di sviluppo descritto; serve un workaround manuale non documentato.  
**Fix:** aggiungere `--bypass-lock` al comando webServer, oppure puntare il baseURL a 5173 e riusare il server esistente; documentare in README/CI.

#### H-02 — Gli e2e girano sul dev server, non sul build di produzione
**Evidenza:** `playwright.config.ts` usa `npm run dev`; la CI esegue `npm run build` **dopo** gli e2e. Non c'è un test su `dist/` o `vite preview`.  
**Impatto:** problemi solo-produzione (base path, asset hashing, minificazione, copy-root) non vengono intercettati; un build rotto si scopre solo alla fine della pipeline.  
**Fix:** eseguire il build prima degli e2e e servirli con `vite preview`/server statico; aggiungere smoke test su `dist/index.html` e sui percorsi asset.

#### H-03 — Asset library e upload immagini assenti; `AssetRepository` è codice morto
**Evidenza:** grep: `AssetRepository`/`upsertAsset`/`cleanupOrphanAssets` solo in `storage/assetRepository.ts` e nei test. Toolbox “Immagine/GIF/SVG” crea `imageSrc:null`; PropertiesPanel offre solo input `src`/`alt` testuali; nessun `<input type="file">`.  
**Impatto:** il flusso Media (acceptance UX step 3) non è utilizzabile; le immagini senza URL sono UNSAFE; deduplicazione SHA-256, cleanup orfani e blob storage non sono mai usati.  
**Fix:** upload da file/drag, `upsertAsset`, object URL, riferimenti asset nel progetto, gestione errori immagine, cleanup; e2e con upload e export.

#### H-04 — Modalità Safe Outlook assente e `safeOutlook` inutilizzato
**Evidenza:** `safeOutlook: false` in App e default store; nessuna action/UI lo legge o lo modifica.  
**Impatto:** il toggle richiesto dall'acceptance §2 non esiste; il campo dati è morto.  
**Fix:** toggle nel nuovo progetto/pannello, persistito, con effetto su export/validator; test.

#### H-05 — Preview mode morta: `P` non produce alcun effetto visivo
**Evidenza:** `view.preview` compare solo in `ShortcutListener` e `useProjectStore`; nessun componente lo legge. Il tasto `P` cambia solo uno stato mai consumato.  
**Impatto:** la modalità Editor/Preview dell'acceptance §9 non esiste; shortcut fuorviante.  
**Fix:** implementare preview editor/outlook e toolbar, oppure rimuovere stato e shortcut; aggiungere e2e.

#### H-06 — Preset: registry e test esistono, ma nessuna UI
**Evidenza:** `PresetRegistry`/`applyPresetToElement` solo in `presets.ts` e test; nessun import nei componenti.  
**Impatto:** acceptance §4 “salvare preset Text/Shape/Button” non soddisfatta; codice testato ma non raggiungibile.  
**Fix:** UI save/apply/import/export preset e persistenza; test di integrazione.

#### H-07 — Nessuna misura o soglia di coverage
**Evidenza:** `vitest.config.ts` senza `coverage`; nessuno script `test:coverage`; `@vitest/coverage-v8` non installato; CI non raccoglie coverage.  
**Impatto:** 179 test danno una falsa sensazione di copertura; il bug CRT-01 è passato senza che nessuna metrica lo segnalasse.  
**Fix:** aggiungere coverage V8/Istanbul, soglie per aree critiche (store/compiler/storage), report in CI.

#### H-08 — Playwright senza trace/screenshot/reporter/retry
**Evidenza:** config minimale (`testDir`, `use.baseURL`, `webServer`). Nessun `trace`, `screenshot`, `video`, `reporter`, `retries`.  
**Impatto:** in caso di fallimento non ci sono artefatti per diagnosticare; il requisito “screenshot/trace se disponibili” non è soddisfatto.  
**Fix:** `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`, HTML reporter, `retries: 1` in CI, output in `test-results/`.

#### H-09 — I test canvas mockano react-konva e non verificano geometria/props
**Evidenza:** `canvas.test.tsx` sostituisce `Stage/Layer/Rect/...` con semplici `<div>`; lo snapshot è composto da `data-testid="konva-..."` vuoti. `shapeRenderer.test.tsx` verifica solo il tipo di nodo e `sides`/`numPoints`.  
**Impatto:** un renderer con coordinate sbagliate, fill sbagliato o eventi mancanti passa i test. CRT-01 ne è la prova.  
**Fix:** testare le funzioni di conversione geometrica, oppure integrazione Konva reale / e2e con assert numerici su x/y/width/height.

#### H-10 — Nessun e2e sulle modifiche post-creazione
**Evidenza:** i 15 e2e coprono aggiunta, drop con pan, proprietà di un cerchio/testo, nesting, export e copia. Non coprono drag/resize di elementi esistenti, undo/redo, delete/duplicate, lock/visibility, riordino layer, multi-selezione.  
**Impatto:** i flussi editor principali possono regredire senza che la suite se ne accorga.  
**Fix:** aggiungere e2e mirati con assert su coordinate e stato, uno per flusso critico.

#### H-11 — Compatibilità Outlook verificata solo con assert su stringhe
**Evidenza:** i test compiler controllano `toContain`, `not.toMatch`, conteggi di `<td>`/`v:roundrect`; l'e2e export controlla solo `srcDoc` contiene `<html`. Non esistono golden fixture, rendering DOM del layout, screenshot o test su client reali.  
**Impatto:** “Outlook-safe” non è dimostrato; il bug `display:block` (CRT-02) passa tutti i test.  
**Fix:** fixture HTML golden per email rappresentative, assert DOM su struttura/geometria, visual regression su iframe, matrice manuale Outlook Desktop/Web/M365.

#### H-12 — Logo con path assoluto incompatibile con `base: './'`
**Evidenza:** `vite.config.ts` usa `base: './'`; `App.tsx` usa `src="/lookout_LOGO.png"`; il bundle compilato contiene ancora `src: "/lookout_LOGO.png"`. Il build root usa asset relativi `./_assets/...`.  
**Impatto:** deploy su sottopath (es. GitHub Pages `/LOOKOUT/`) o apertura di `dist/index.html` via `file://` carica il logo da `/lookout_LOGO.png` → 404. Nessun test lo copre.  
**Fix:** importare il logo come asset o usare `${import.meta.env.BASE_URL}lookout_LOGO.png`; smoke test su build con base non-root.

#### H-13 — Build con effetti fuori da `app/` e senza content hash
**Evidenza:** `npm run build` esegue `scripts/copy-root-build.mjs`, che copia `dist/index.html` nella root del workspace e sostituisce `_assets/` della root. La root `index.html` è **tracciata** da git. Inoltre `entryFileNames`/`chunkFileNames` sono `_assets/[name].js` **senza hash**.  
**Impatto:** il build modifica file fuori da `app/` (rischio overwrite/commit accidentale); le cache client/CDN possono servire `main.js` vecchio dopo un deploy.  
**Fix:** build solo su `dist/`; copia/deploy come step esplicito; usare `[name]-[hash].js`; test che ispeziona l'output del build.

---

### 5.4 Medium

| ID | Finding | Evidenza | Impatto | Fix |
|---|---|---|---|---|
| M-01 | CSS container applicato due volte | Export con container + figlio: 12 occorrenze `background-color`; lo stesso stile (width, background, border, radius) è sul `<td>` esterno e sulla `<table>` annidata | Doppio bordo/background/padding e VML annidato; resa imprevedibile | Applicare lo stile di layout in un solo punto (`td` o `table`); test DOM/visual |
| M-02 | VML gradient supporta solo colori hex | `extractGradientColor` cerca solo `#...`; gradienti `rgb()/hsl()` cadono nei default `#3b82f6/#1e293b` | Export silenziosamente con colori sbagliati | Parsare rgb/hsl o emettere warning esplicito; test gradienti |
| M-03 | Overlap validator ignora lo scale | `validateOutlookCompatibility` usa `width/height` raw e `x/y`; non usa `scaleX/scaleY` | Elementi scalati sovrapposti possono non generare warning | Usare `getScaledSize` e transformed bounds; test |
| M-04 | HTML validator è regex, non parser | `validateHtmlString` non decodifica le entità prima dei controlli; non impone whitelist CSS sull'HTML arbitrario. Es. `style="background:url(&#106;avascript:...)"` non matcha `isUnsafeStyleValue` | Difesa in profondità insufficiente se il validator venisse usato su input esterni | Parser/tokenizer DOM, decode entità, whitelist proprietà; test di evasione |
| M-05 | E2E duplicati, assert deboli, polling mancante | `app.spec` duplica il render di `phase9`; `phase6`/`phase9` duplicano drag/pan/circle/nesting (15 test ≈ 10 scenari). Il primo test verifica solo un pixel bianco; export verifica solo `<html`; “blocked” non verifica che l'elemento non sia stato aggiunto. `phase9` legge i pixel senza `expect.poll` | Falsa copertura, manutenzione doppia, rischio flakiness | Consolidare i file, assert su DOM/geometria/conteggi, `expect.poll` ovunque |
| M-06 | Test storage poco rappresentativi | `storage.test.ts` “apertura IndexedDB schema versionato” usa un fake DB e verifica ciò che il fake contiene (tautologico). Lock testato solo su BroadcastChannel; nessun test Web Locks/timeout. Nessun test quota/denied/corrupt JSON. Timer autosave mai testato | Regressioni di persistenza/lock non intercettate | Usare `fake-indexeddb` per i repository reali, mock `navigator.locks`, fake timers, test errori |
| M-07 | Test “ogni codice ha fixHint” non verifica fixHint | `validation.test.ts` controlla solo che i 17 codici esistano; non itera issue/fixHint. `MISSING_ALT_TEXT` non è in `VALIDATION_CODES` | Copertura dichiarata ma non reale | Tabella codice→messaggio/fixHint attesi; test per ogni issue |
| M-08 | `isProject` valida solo superficialmente | `projectRepository.ts` controlla `id` string, `data.elements` array, `data.page` object; non valida elementi, enum, numeri, parentId | Un progetto corrotto può arrivare al renderer/compilatore e crashare | Schema validation (zod-like) al load; recovery/fallback; test |
| M-09 | Asset type detection si fida dell'estensione | `detectType` usa prima l'estensione, poi il MIME; non controlla magic bytes. Un file `.png` con MIME `text/html` viene accettato | Asset mislabeling; immagini che non caricano senza feedback | Magic/MIME check, whitelist rigorosa, errore UI e alt |
| M-10 | Nessun Error Boundary; token mancante = schermo bianco | Nessun `componentDidCatch`; `App`, `CanvasStage`, `PropertiesPanel` chiamano `getRequiredDesignToken` che lancia | Un token CSS mancante o un errore di render abbatte tutta l'app | ErrorBoundary con fallback, token con fallback, test |
| M-11 | Zoom/snap/wireframe incompleti | `setZoom` mai chiamato; `view.snap` mai impostato; `wireframe` cambia solo il dash del Transformer | Funzionalità dichiarate nell'architettura assenti o solo cosmetiche | Toolbar zoom/wheel, snap UI, wireframe reale; oppure rimuovere lo stato |
| M-12 | Pre-commit non versionato e non attivo | `.gitignore` ignora `.husky/`; `git ls-files .husky` vuoto; `core.hooksPath` non impostato; manca `.husky/_` | Il gate locale non esiste su cloni/CI; nessuna protezione pre-commit | Tracciare `.husky/pre-commit`, eseguire `prepare`, aggiungere typecheck; documentare |
| M-13 | NFR senza test | Nessun test FPS/memoria/axe/visual; l'unico test performance è un wall-clock `< 2s` in Vitest | Acceptance §10 e WCAG non verificati; test performance potenzialmente flaky | Suite Playwright performance/axe/visual con budget e report |
| M-14 | Gap di test UI | Nessun test per download HTML, clipboard failure, export stale, copia UNSAFE, input numerici invalidi/min/max, shortcut/Meta, transform multi-selezione/annidati | Regressioni UI non intercettate | Test componente + e2e mirati |
| M-15 | Logo da 2,7 MB duplicato | `lookout_LOGO.png` = 2.737.935 byte, presente in root, `public/` e `dist/`; caricato nell'header | Cold start/bandwidth; target <3s non verificato | Ottimizzare (SVG/WebP), una sola sorgente, dimensioni responsive |
| M-16 | Nessuna CSP | `index.html` non ha meta/header CSP; changelog lo cita come finding INFO | Difesa in profondità ridotta | CSP compatibile con inline style (hash/unsafe-inline documentato) |
| M-17 | Layer “primo piano/sfondo” non esposti | Store `moveToTop`/`moveToBottom` testati, ma `LayersPanel` chiama solo `moveElementUp/Down` | Acceptance §5 incompleta | Aggiungere bottoni/menu; e2e |
| M-18 | Isolamento test migliorabile | `integration.autosave-export` usa `Math.random()` per gli ID; `defaultPresetRegistry` è singleton e viene ripulito solo in parte | Test potenzialmente order-dependent/non deterministici | ID incrementali deterministici, reset del singleton per test |
| M-19 | `GROUP` senza semantica di gruppo; figli nascosti incoerenti | `GROUP` è solo un rettangolo tratteggiato; i figli si possono aggiungere solo a `CONTAINER`. LayersPanel mostra i figli come “visibili” anche se l'antenato è nascosto | UX ambigua e feature “Gruppo” ingannevole | Implementare gruppi reali o rinominare; mostrare visibilità effettiva; test |

---

### 5.5 Low / Info

| ID | Finding | Evidenza | Impatto | Fix |
|---|---|---|---|---|
| L-01 | `favicon.ico` 404 | Console browser: `Failed to load resource: 404 ... /favicon.ico` | Rumore in console/network; nessun errore funzionale | Aggiungere favicon in `public/` o `<link rel="icon">` |
| L-02 | Suite unit lenta per jsdom | Vitest: 17 ambienti jsdom creati, 89,25 s di environment vs 12,84 s di test | Feedback loop lento | `pool: 'vmThreads'` o `isolate: false` dove sicuro; misurare |
| L-03 | Test ridondanti | `undoRedo.test.ts` duplica i test profondità 100 di `projectStore.test.ts`; e2e duplicati (M-05) | Manutenzione e rumore | Consolidare in un solo file per comportamento |
| L-04 | Config ESLint non è realmente Airbnb | `eslint-config-airbnb-typescript` è dipendenza ma la config non la estende; `*.config.*` è ignorato dal lint; la CI la chiama “Lint (Airbnb)” | Aspettative fuorvianti; config file non lintati | Estendere Airbnb o rinominare il passo; includere i config |
| L-05 | Node non pinnato / CI su versione non LTS | CI usa Node 26; `package.json` non ha `engines` | Riproducibilità e supporto dipendono dall'ambiente | Aggiungere `engines` e `.nvmrc`/`.node-version`; valutare LTS |
| L-06 | A11y minore | LayersPanel ha più bottoni con la stessa `aria-label` (“Nascondi elemento”, “Blocca elemento”); `<label htmlFor="outlook-preview">` punta a un iframe non labelable | Navigazione screen reader ambigua | Etichette con nome elemento; label/aria-labelledby corretti |
| L-07 | Semantica PARTIAL rumorosa | Qualsiasi `border-radius` genera warning anche se il VML fallback è applicato | Status PARTIAL frequente e poco informativo | Distinguere “VML applicato” da “non supportato”; documentare |
| L-08 | Criteri di accettazione non tracciati | `DOCS/acceptance-criteria-v1.md` ha tutte le checkbox non spuntate; non c'è matrice test→criterio | Release readiness non dimostrabile | Spuntare/collegare ogni criterio a test/evidenza |
| L-09 | Hardening CI/deploy assente | Actions su tag (`@v4`), nessun `permissions`, nessuna `concurrency`, nessun workflow di deploy | Supply-chain e rumore CI; deploy non automatizzato | Pin SHA, permissions minime, concurrency; valutare workflow deploy |

---

## 6. Qualità dei test: giudizio dettagliato

### Cosa è fatto bene
- **Store**: `projectStore.test.ts` è il punto forte. Copre undo/redo, coalescing, zIndex, container, lock, visibilità, clamp numerici, selezione, batch update. I test falliscono per motivi mirati.
- **Validator**: buona matrice di codici, status SAFE/PARTIAL/UNSAFE, escaping, URL/CSS injection, cicli, overlap, nesting.
- **Compiler**: buona pipeline di base, escaping, VML annidato, container, hidden elements, page settings.
- **Element CSS**: mapping 1:1 verificato in modo indipendente; test di sanitizzazione e scale.
- **Nesting**: warning >4 e blocco >10 testati a livello store.
- **E2E**: selettori per ruolo/testid stabili; clipboard con permessi; drop con pan verificato numericamente.

### Cosa è superficiale o fragile
- **Canvas**: i mock react-konva rendono i test strutturalmente vuoti. Lo snapshot `<div data-testid="konva-...">` non dimostra nulla su geometria, fill, eventi, transform. È la causa principale per cui CRT-01 non è stato rilevato.
- **App.test**: mocka CanvasStage, CanvasLayer, Toolbox, PropertiesPanel, LayersPanel e ShortcutListener. Verifica solo il seeding e il passaggio dell'elemento selezionato; non è un test di integrazione dell'app.
- **shapeRenderer.test**: verifica la dispatch del tipo di nodo, non la correttezza delle coordinate/dimensioni/colori. Un cerchio centrato male passa.
- **integration.autosave-export**: non è un vero integration test; chiama direttamente `ProjectRepository.autosave` e la pipeline compiler, senza store, timer o UI. Il nome promette più di quanto copra.
- **post-build-export-validation**: non valida l'output del build (`dist/`), ma la pipeline sorgente. Il nome è fuorviante.
- **storage.test**: il test “apertura IndexedDB schema versionato” è tautologico; il fake DB è creato con gli store e poi si verifica che li contenga. Non testa `openDatabase`.
- **Lock test**: usa `(lm as any).channel` e simula messaggi; non testa il percorso Web Locks che è quello primario nei browser moderni.
- **E2E duplicati/asserzioni deboli**: 15 test ma circa 10 scenari; il pixel bianco del primo test non prova il rendering; il blocco nesting non prova l'assenza dell'elemento; l'export non prova la struttura HTML.
- **Nessun fake timer**: l'autosave è testato con `Date.now` mockato, ma il timer `setInterval` e `startAutosave`/`close` non sono testati.
- **Nessun test di import progetto**: non esiste la feature; i preset hanno test su JSON invalido ma nessuna UI.
- **Nessun test di download/clipboard failure/stale/UNSAFE**: l'ExportPanel è testato solo indirettamente per il caso felice.
- **Nessun test di performance reale**: il test `< 2s` è un muro dell'orologio in jsdom; non misura il rendering Outlook né il canvas.

### Test che passano “per caso” o rischiano
- `app.spec.ts` pixel bianco: passerebbe con canvas vuoto.
- `phase9` export `srcdoc` contains `<html`: passerebbe con HTML vuoto/rotto.
- `phase9` pixel senza polling: può leggere prima del redraw; 30 ripetizioni non hanno mostrato flake, ma il rischio resta.
- `phase6`/`phase9` nesting “blocked”: non verificano il conteggio elementi dopo il click bloccato.
- `storage.test` fake DB: verifica il fake, non il codice reale.
- `validation.test` fixHint: il nome del test promette una verifica che non c'è.

---

## 7. CI, build e dipendenze

### CI (`.github/workflows/ci.yml`)
Passi: checkout → Node 26 → `npm ci` → `tsc` → lint → format → unit → install Playwright → e2e → build.

Problemi:
- **Lint e format rossi** (BLK-01/BLK-02): la pipeline non può essere verde.
- **E2E su dev server** e build solo alla fine (H-02).
- **Nessuna coverage** (H-07).
- **Nessun artefatto** in caso di fallimento e2e (H-08).
- **Nessuna matrice** Node/browser; solo Chromium.
- **Nessun deploy**; il build copia nella root (H-13).
- **Hardening**: action su tag, nessun `permissions`, nessuna `concurrency` (L-09).
- **`prepare`/husky**: `npm ci` esegue `prepare` (`cd .. && husky`), ma `.husky/` è ignorato e il pre-commit non è tracciato (M-12).

### Build (ispezione, non eseguito)
- `dist/index.html` (386 byte) usa `./_assets/main.js` e `./_assets/main.css`.
- `dist/_assets/main.js` = 509.650 byte; `main.css` = 5.085 byte.
- Loghi: `public/lookout_LOGO.png`, `dist/lookout_LOGO.png`, root `lookout_LOGO.png` tutti 2.737.935 byte.
- Il bundle contiene `src: "/lookout_LOGO.png"` (H-12).
- `copy-root-build.mjs` copia `dist/index.html` nella root e sostituisce root `_assets/`; la root `index.html` è tracciata (H-13).
- **Nessun content hash** nei nomi `main.js`/`main.css` (H-13).
- `dist/` e root `_assets/` sono ignorati; la root `index.html` no.

### Dipendenze
- Produzione: 0 vulnerabilità (`npm audit --omit=dev`).
- Dev: 8 moderate, tutte toolchain (`@typescript-eslint/*`, `typescript-eslint`, `eslint-config-airbnb-typescript`, `minimatch`); il fix proposto richiede major `typescript-eslint@8.74.0`. Non blocca la produzione, ma va pianificato.
- Versioni installate coerenti con `package.json` (`react@18.3.1`, `konva@9.3.22`, `react-konva@18.2.16`, `vite@8.4.1`, `vitest@5.1.2`, `typescript@5.9.3`).

---

## 8. Rischi residui

1. **Nessuna verifica su Outlook reale**: la compatibilità è dimostrata solo da stringhe e unit test; il layout tabellare è già rotto nel browser preview.
2. **Nessuna verifica performance**: FPS canvas 100+ elementi, memoria, cold start e bundle gzip non sono misurati; il logo da 2,7 MB peggiora il cold start.
3. **Nessuna verifica accessibilità**: niente axe-core, contrasto, focus, screen reader.
4. **Nessuna verifica visual regression**: il bug `display:block` e il doppio CSS container non sarebbero intercettati.
5. **Nessun Error Boundary**: un errore di render o un token mancante può lasciare l'utente con schermo bianco.
6. **Storage non integrato**: anche quando lo sarà, quota/denied/corruzione non sono gestiti end-to-end.
7. **Multi-tab lock**: fallback BroadcastChannel è best-effort; il percorso Web Locks non è testato.
8. **Working tree non committato**: l'audit non è riproducibile da un commit pulito; 43 entry di stato.

---

## 9. Raccomandazione e ordine di intervento

**Raccomandazione: NON rilasciare.** Il progetto ha una buona base di store/compiler/validator, ma i gate sono rossi e i due bug Critical (export layout e geometria forme) colpiscono il valore centrale del prodotto.

### P0 — prima di qualsiasi release
1. Correggere lint e format (BLK-01, BLK-02) e rendere la CI verde.
2. Correggere `display:block` sui `<td>` e aggiungere un test DOM/visual sul layout affiancato (CRT-02).
3. Correggere l'origine delle forme centrate e aggiungere regression test per tutte (CRT-01).
4. Cablare persistenza/autosave/load e aggiungere e2e “modifica → reload” (BLK-03).
5. Ripristinare il ciclo di vita progetto `.maildesigner` o dichiarare esplicitamente fuori scope (CRT-03).

### P1 — qualità e affidabilità
6. E2E su build di produzione + trace/screenshot/reporter (H-01, H-02, H-08).
7. Coverage con soglie e test canvas reali (H-07, H-09, H-10).
8. Asset library/upload, Safe Outlook, preview e preset (H-03, H-04, H-05, H-06).
9. Golden/visual test export e matrice Outlook (H-11).
10. Fix build root/hash/logo base path (H-12, H-13).

### P2 — hardening
11. Test storage errori/quota/corruzione e Web Locks.
12. Error Boundary/fallback token, CSP, a11y, performance.
13. Pulizia test duplicati/superficiali e riduzione rumore.

---

## Appendix A — Come riprodurre

```bash
cd app
npm run lint
npm test
npx tsc --noEmit
npm run format:check
npm run test:e2e          # fallisce con dev server 5173 attivo
# workaround usato per l'audit:
npm run dev -- --host 127.0.0.1 --port 4173 --strictPort --bypass-lock
npm run test:e2e          # 15 passed
npx playwright test --repeat-each=2   # 30 passed
npm audit --omit=dev
npm audit
```

Verifica browser del bug drag/resize (dev server 5173):
1. Aggiungi Cerchio; apri tab Layout; x=100, y=100, width=120, height=120.
2. Trascina il centro di +40/+30 → x=200, y=190 (atteso 140/130).
3. Resize bottom-right di +40/+40 → x=180, y=180 (atteso 100/100).
4. Rettangolo equivalente → coordinate corrette (con piccolo errore float).

Verifica browser export:
1. Aggiungi due rettangoli alla stessa Y (es. x=100 e x=350, y=400).
2. Esporta; apri l'HTML esportato/srcdoc in una pagina.
3. Con `display:block` i `<td>` sono impilati a x=468; rimuovendo `display:block` tornano affiancati.

---

## Appendix B — Evidenze principali

- Lint: 1 errore, file/riga `src/compiler/safeOutlookValidator.ts:306:1`.
- Format: 14 file (elenco §2).
- Unit: 179/179 pass, 17 file, 12,84 s.
- E2E: 15/15 pass con workaround; 30/30 con repeat; 0 flake osservati.
- Reload: 3 layer → 2 layer; `localStorage` vuoto; `IndexedDB.databases()` vuoto.
- Export: con `display:block` celle a x=468 impilate; senza, celle affiancate a x=468/812.
- Logo: 2.737.935 byte; path bundle `/lookout_LOGO.png`; base Vite `./`.
- Build: `dist/_assets/main.js` 509.650 byte, `main.css` 5.085 byte; root index tracciato.
- Audit produzione: 0 vulnerabilità; dev: 8 moderate.

---

*Report generato da QA & Debug Engineer. Nessuna modifica a `app/`.*
