# LOOKOUT — Piano eseguibile di refactoring in 5 step

**Aggiornato:** 4 dicembre 2026  
**Ambito:** `app/` e verifiche/documentazione strettamente necessarie alla chiusura.  
**Fonti:** `DOCS/audit/UI-UX-AUDIT.md` (45 osservazioni), `DOCS/audit/TECH-AUDIT.md` (78), `DOCS/audit/QA-AUDIT.md` (47), `DOCS/acceptance-criteria-v1.md`, `DOCS/architettura-leggera.md`, `DOCS/rischi-assunzioni.md` e codice/configurazione correnti.

> I 170 sono il totale delle osservazioni riportate nei tre audit, non 170 difetti univoci: gli audit possono descrivere lo stesso comportamento con ID diversi. Tracciare ogni ID sorgente, mantenendo distinti duplicati, osservazioni informative e difetti da correggere. Una modifica è chiusa solo con evidenza ripetibile.

## 1. Obiettivo, confini e regole

Portare l'editor da uno stato in-memory con moduli storage isolati a un flusso affidabile di progetto, modifica ed export, poi stabilizzare UI e quality gate. Il piano ha cinque step sequenziali, ciascuno con gate GO/NO-GO; nessun refactor funzionale dello step successivo inizia prima del GO del precedente.

### Incluso

- Contratto `Project`/`CanvasElement`, salvataggio/ripristino, migrazioni e compatibilità dei dati rappresentabili oggi.
- Asset locali end-to-end e relativo ciclo di vita, previa decisione esplicita sul loro formato nell'HTML esportato.
- Correttezza dell'editor: geometria, selezione, nesting, layer, undo/redo, zoom/preview/clipboard secondo finding e criteri V1.
- Fedeltà e sicurezza verificabile dell'export HTML email/Outlook, accessibilità, comportamento responsive.
- Test, CI, misure e tracciabilità dei finding.

### Escluso salvo decisione documentata

- Rebranding, riscrittura dello stack o sostituzione di React-Konva/Zustand; Tailwind/shadcn; refactor architetturali senza finding o prova misurabile.
- Nuove integrazioni server/SMTP/Exchange/account/sync cloud: nel workspace non risultano servizi backend.
- Eliminazione dei campi legacy, cambio formato `.maildesigner`, modifica semantica dell'HTML esportato o persistenza della history senza decision log e fixture.
- Modifica opportunistica di documenti/asset non coinvolti. Questo incarico modifica soltanto questo piano.

### Regole di esecuzione

1. Prima di ogni step registrare `git status --short`, `git diff --stat` e baseline. Il working tree è già sporco e contiene file non tracciati. Non fare reset, checkout, stash, commit o sovrascrittura di modifiche altrui per “pulirlo”. Prima di toccare un file modificato, attribuire e isolare il delta.
2. Ogni modifica deve avere un finding/requisito, un test che fallisce prima e passa dopo, o una motivazione misurabile. Nessun cleanup “già che ci siamo”.
3. Suddividere ogni step in chunk/PR logici piccoli (contratto, implementazione, integrazione, prova); non mescolare schema/storage, comportamento canvas, redesign e CI nello stesso delta.
4. Non parallelizzare modifiche a `App.tsx`, store, `main.css`, `PropertiesPanel.tsx` o compiler. In parallelo solo analisi/test indipendenti su file non sovrapposti.
5. Ogni mismatch o finding non azionabile richiede fonte, evidenza, rischio, scelta e approvazione in `DOCS/REVIEW-LOG.md`; non riclassificare in silenzio.

## 2. Audit del repository e baseline verificata

Questa sezione prevale su stati più vecchi negli audit. Verifiche ripetute sul workspace presente il 4 dicembre 2026; working tree sporco. La root non ha `package.json`: tutti i comandi npm si eseguono da `app\`.

### Evidenze dal codice/configurazione

- `app/src/App.tsx` inizializza un progetto demo in memoria se lo store è vuoto. `app/src/store/useProjectStore.ts` gestisce elementi e history Zustand; i test `projectStore.test.ts`/`undoRedo.test.ts` coprono il comportamento in memoria (history massima 100 comandi).
- `app/src/storage/README.md` dichiara che l'integrazione con App/store non è cablata. `ProjectRepository`/`AssetRepository` esistono, con IndexedDB `lookout-db`, fallback localStorage, lock e test; la loro presenza non prova che l'app carichi/salvi. Il fallback usa chiavi `lookout-projects-v1-<id>`.
- Il fallback localStorage esistente riguarda i progetti, non gli asset Blob: se IndexedDB non è disponibile, definire e testare un comportamento esplicito per upload/asset; non promettere persistenza asset né duplicare Blob grandi in localStorage.
- `Project` in `app/src/storage/types.ts` è distinto dallo stato in `app/src/store/types.ts`. `CanvasElement` contiene campi correnti (`content`, `src`) e legacy (`text`, `imageSrc`, `label`), trasformazioni e `parentId`: non rimuoverli prima di migrare/testare fixture compatibili.
- Esistono compiler (`app/src/compiler/`), storage/asset e test dedicati; questo non dimostra equivalenza canvas→export né collegamento fra Blob e HTML. I report rilevano perdita di coordinate/forme e `display:block` sulle celle `td`: mantenere test di regressione.
- Esistono nesting e utility in `app/src/utils/elementTree.ts`; i tipi fissano warning a profondità 4 e massimo 10. Verificare riordino, duplicazione, attach/detach e undo, non sostituire la gerarchia.
- `app/e2e/` contiene `app.spec.ts`, `phase6.spec.ts`, `phase9.spec.ts`; il Playwright config avvia Vite su 4173. Uno dev server già attivo su un'altra porta non deve essere considerato parte della verifica: l'E2E va eseguito su porta dedicata e con processo isolato.
- `app/package.json` espone `test`, `test:e2e`, `lint`, `format:check`, `build`. Nessuno script/provider coverage. `format:check` non include questo Markdown.
- `npm run build` esegue `tsc && vite build && node scripts/copy-root-build.mjs`; lo script copia `app/dist/index.html` sulla root `index.html` e sostituisce root `_assets/`. Non eseguirlo su output locali non attribuiti.
- `.github/workflows/ci.yml` esegue install, typecheck, lint, format, unit, Playwright e build su Node 26. E2E e build vanno isolati/ordinati per non dipendere da un dev server preesistente.
- `DOCS/acceptance-criteria-v1.md` stabilisce soglie V1: boot <3 s, save <1 s, export <2 s, 100+ elementi con mediana ≥55 FPS per 30 s, progetto <20 MB, bundle ≤5 MB gzip e heap ≤200 MB. Non specifica macchina/browser: definirli prima delle misure. Il vecchio target “bundle principale <500 kB” non è lo stesso requisito e non vale come gate senza decisione. Logo misurato dall'audit: 2.737.935 byte.

### Baseline eseguita (comandi dalla directory `app\`)

| Comando                | Esito corrente           | Interpretazione                                                                                                                          |
| ---------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`             | PASS, 17 file e 155 test | Baseline unit verificata il 4 dicembre 2026.                                                                                             |
| `npm run lint`         | PASS                     | Nessun warning/error al termine della review.                                                                                            |
| `npx tsc --noEmit`     | PASS                     | Typecheck TypeScript verificato senza diagnostica.                                                                                       |
| `npm run format:check` | PASS                     | Include sorgenti, E2E, config e script; non include questo Markdown.                                                                     |
| `npm run test:e2e`     | PASS, 15 test            | Verificato con Playwright dopo configurazione e arresto dei conflitti locali.                                                            |
| `npm run build`        | PASS                     | Vite + TypeScript completano; lo script copia il build sulla root e deve essere trattato come publish, non come verifica locale isolata. |

**Prima del primo codice:** ripetere/acquisire status e diff, esiti sopra, versioni Node/npm/Playwright/browser, misure layout, screenshot, HTML export fixture e dati storage pre-esistenti. Non “aggiustare” E2E indebolendone le asserzioni.

## 3. Acquisizione dati e protocollo

| Quando             | Misura e metodo                                                                                                                                                              | Evidenza/soglia                                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prima              | Root: `git status --short`, `git diff --stat`; da `app\`: i comandi baseline. Playwright: `scrollWidth/clientWidth`, `scrollHeight/clientHeight`; fixture export/storage.    | Log con exit code, versioni, screenshot a 1440×900 e 1024×768, HTML/diagnostica. Valori degli audit sono storici, non baseline corrente.                                            |
| Durante ogni chunk | Test focalizzato che riproduce il problema, poi `git diff --check`, diff dei file e test; seed storage prima della migrazione; confronto HTML DOM/semantico e screenshot UI. | Evidenza per chunk, nessun dato cancellato. Artifact Playwright in `app\test-results\`; evidenze visuali in `DOCS/audit\` (cartella esistente; creare sottocartella solo se serve). |
| Dopo ogni step     | Ripetere i gate pertinenti; registrare esito e residui in `DOCS/REVIEW-LOG.md`.                                                                                              | Nessun nuovo fail su lint/type/unit; E2E/build non verdi finché setup non è riproducibile; target passati o NO-GO.                                                                  |
| Prima del merge    | CI da checkout pulito, migrazioni da fixture precedente, reload/export, misure finali.                                                                                       | Tutti i gate §9; zero blocker/critical aperti; residui con rischio e decisione.                                                                                                     |

Per tempi cold start/save/export: macchina e browser dichiarati, warm-up, almeno 5 run e p50/p95. Canvas: 100 elementi, campionamento FPS per 30 s, almeno 3 run e p50/p95. Documentare metodo heap/gzip. Usare i budget di `DOCS/acceptance-criteria-v1.md`; non inventare valori misurati o hardware. Se il riferimento non è riproducibile, NO-GO.

## 4. I cinque step sequenziali

### Step 1 — Contratto Project, migrazione e persistenza end-to-end

**Obiettivo.** Caricare un progetto all'avvio, creare/aprire/salvare/rinominare/eliminare, rendere dirty/saved attendibile e preservare il lavoro dopo reload. Collegare asset repository senza definire ancora il formato HTML delle immagini.

**Prerequisiti.** Baseline §2 registrata; attribuzione modifiche locali sui file interessati; fixture per tipi storage/store e chiavi localStorage correnti; decisioni D1/D2 approvate.

**Diagnostica.** Verificare bootstrap demo, differenza `Project`/`ProjectState`, ID/versione, DB v2, migrazione IndexedDB, fallback, errori quota/denied, lock, race e lifecycle. Non dedurre integrazione dal README.

**Modifiche consentite — chunk ordinati.**

1. Congelare fixture/schema e adapter versionato store↔`Project`; validazione input/output; errori recuperabili senza mutare fixture.
2. Repository/service load/list/save/delete, migrazioni idempotenti, serializzazione save concorrenti e fallback esplicito; retry e feedback errore.
3. Bootstrap async: caricare progetto selezionato/ultimo; seed demo solo in archivio vuoto o azione “Nuovo”; non sostituire progetto corrotto col demo senza recovery.
4. Autosave debounced dopo edit significativo, flush best effort su `visibilitychange`/`pagehide`, flush esplicito cambio/eliminazione; dirty resta finché save non riesce. Il timer 30 s è limite massimo, non attesa per edit breve.
5. UI funzionale minima del ciclo progetto, file picker/library e Blob storage. Gestire/revocare object URL; conservare URL esterni.

**Vietato.** Rimuovere `text/content`, `imageSrc/src`, `label`, `version`, `dirty` o campi legacy; cambiare DB/key senza migrazione; serializzare Blob in localStorage non versionato; promettere lock multi-tab senza test; aggiungere preset/architetture non richieste.

**Migrazione/compatibilità.** Caricare fixture `Project` v1, `lookout-db` v2 e `lookout-projects-v1-<id>`; preservare ID/nome/timestamp/page, ordine/zIndex, proprietà, `parentId`, asset references e campi legacy. Conversione ripetuta idempotente. Backup/restore prima di migrazione distruttiva; su schema non valido offrire recovery/export, mai cancellare. Non migrare dati assenti dalle fixture.

**Test.** `fake-indexeddb`; round-trip e fallback; boot con archivio pieno/vuoto; schema/quota/denied; autosave modifica <500 caratteri, debounce, flush, failure/dirty, cambio progetto/reload; due tab in conflitto; upload duplicate hash, asset condiviso e cleanup. `npm test`, lint/typecheck/format.

**Rollback.** Revert del singolo adapter mantenendo lettura DB/key precedenti. Migrazione additive/versionata; non cancellare record precedenti fino a reload/recovery provati. Save fallito lascia progetto dirty e record precedente.

**Done/GO.** Ogni fixture save→reload mantiene struttura/proprietà; niente reset demo su progetto esistente; edit breve salvato nel limite definito; errori quota/lock non perdono dati; dedup asset e cleanup sicuri; test storage/store passano, nessun blocker fase aperto. Altrimenti NO-GO.

### Step 2 — Interazioni canvas, nesting, history e fedeltà export

**Obiettivo.** Correggere interazioni e rendere export/preview coerenti col modello, preservando semantica dei progetti e HTML già accettato.

**Prerequisiti.** GO Step 1. Prima del compiler approvare D3/D4: rappresentazione asset nell'email e compatibilità output. Fixture di export in test, non snapshot opachi come unica prova.

**Diagnostica.** Riprodurre: drag/resize cerchi, ellissi, poligoni e stelle (coordinate Konva vs origine top-left); x/y non-zero, array order/zIndex; celle affiancate e `<td>`; testo lungo/overflow; safeOutlook; VML; asset remoto/locale; nesting/clipping. Verificare che zoom, `view.preview`, snap e clipboard siano consumati e visibili, e shortcuts non intercettino input.

**Modifiche consentite — micro-chunk.**

1. Geometria shape e drag/resize: correggere conversioni senza cambiare aspetto iniziale; clamp/snap/guide solo dove richiesto da finding/requisito.
2. Zoom/preview/clipboard e live drag dei figli: collegare stato e controlli; copy/cut/paste con ID nuovi, parent e ordine coerenti.
3. Nesting/layers: attach/detach, riordino, duplicate/delete atomici sul sottoalbero; mantenere warning >4 e cap 10; definire semantica gerarchica di lock/visibility/zIndex.
4. Page settings/safe area e controlli proprietà soltanto per difetti tracciati; unità e validazione coerenti col modello.
5. Compiler: preservare posizioni/affiancamento e proprietà supportate; niente `display:block` sulle celle se rompe layout; diagnosticare overflow e funzionalità degradate; asset via resolver deciso in ADR.

**Vietato.** Cambiare formato export senza fixture/decisione; trattare output generato come prova Outlook; lasciare `blob:`/`asset:` nell'HTML; appiattire/riordinare elementi silenziosamente; aggiornare store e renderer non atomicamente; aumentare cap nesting; indebolire asserzioni esistenti.

**Migrazione/compatibilità.** Progetti Step 1 continuano a renderizzare uguali. Normalizzare in memoria; non riscrivere record al solo load se non necessario. Preservare `parentId`, profondità, coordinate e legacy durante copia/duplica/undo/redo. Testare export modelli legacy e correnti. HTML supportato resta stabile salvo fix espliciti e registrati; confrontare output normalizzato e screenshot.

**Test.** Ogni shape con coordinate non-zero, drag/resize e undo/redo; nesting a 1/4/5/10 e rifiuto 11; parent con più figli per add/move/duplicate/delete/reorder/undo; Ctrl/Cmd+C/X/V e input focus; zoom/preview osservabili; testi lunghi; 2+ celle; immagini locale/remota; VML e `safeOutlookValidator`; HTML semantico; E2E export/copy/download. Test mirati poi suite completa.

**Rollback.** Revert feature/shape/compiler separatamente; preservare API/output. Ogni markup change con fixture prima/dopo. Se una strategia asset non è supportata, mantenere export precedente e mostrare warning, mai link locale silenzioso.

**Done/GO.** Coordinate/proporzioni valide in ogni shape testata; tree operations reversibili senza orfani; warning/cap deterministici; celle affiancate restano affiancate; asset irrisolti segnalati e nessun URL locale nell'HTML; test mirati, unit ed E2E passano.

### Step 3 — Shell UI, responsive e accessibilità

**Obiettivo.** Editor leggibile e operabile ai viewport dichiarati, senza clipping o cambi di comportamento canvas. Canva-like è direzione, non criterio estetico autonomo.

**Prerequisiti.** GO Step 2; pannelli e azioni funzionali già definiti. Prima degli stili approvare D5 per 900×700 (pannello adattivo/drawer, non tre colonne forzate) e tastiera.

**Diagnostica.** Raccogliere misure DOM/screenshot a 1440×900, 1024×768 e 900×700; overflow, pannelli fuori viewport, focus/tab order/contrasto, target, scroll e overlay. Audit precedente misurava 166 px overflow orizzontale a 1440 e Properties fuori viewport a 1024: valori storici, da rilevare di nuovo.

**Modifiche consentite — incrementali.**

1. Shell/viewport/header usando token `DOCS/design-tokens.css`; niente colori/font/spaziature hardcoded.
2. Pannelli sinistro/centro/destri; Layers sopra Properties su desktop; in modalità stretta comprimere/commutare pannelli per ADR; canvas con scroll interno.
3. Toolbar/rail/flyout/barra contestuale/dialog export come integrazione dei comandi esistenti; preservare stato e shortcut.
4. A11y: label/ARIA, focus visibile, ordine tastiera, focus trap/restore dialog, Esc, reduced motion, contrasto; alternativa accessibile per canvas.
5. Test responsive e screenshot prima/dopo, un'area CSS/componente alla volta.

**Vietato.** Cambiare logica store/compiler; cambiare shortcut per estetica; `overflow:hidden` globale per nascondere contenuto; scroll annidati senza affordance; chiudere a11y solo con screenshot; aggiungere framework non approvato.

**Migrazione/compatibilità.** Non cambiare identità/ordine elementi, selezione, drag/drop, focus, export, shortcut o dimensione stage. Testare le azioni, non solo il pixel.

**Test.** Playwright ai tre viewport: `documentElement.scrollWidth <= clientWidth` e `scrollHeight <= clientHeight` quando richiesto; controlli interattivi accessibili; scroll pannelli; Layers sopra Properties desktop; modalità stretta ADR; export dialog X/Esc/overlay/focus restore senza resize pagina. Verificare tastiera e contrasto AA con test e revisione manuale.

**Rollback.** Revert CSS/layout chunk; mantenere shell e azioni precedenti. Se breakpoint taglia contenuto, tornare al pannello drawer/tab, non usare zoom browser come workaround.

**Done/GO.** A 1440×900 e 1024×768 pannelli non tagliati e niente overflow pagina accidentale; a 900×700 modalità ADR usabile; dialog/scroll non alterano pagina; flussi core e test tastiera/a11y passano. Evidenze in `DOCS/audit/`.

### Step 4 — CI riproducibile, build sicura, performance e gates

**Obiettivo.** Prove ripetibili da checkout pulito e misure dei target V1. Ora lint/type/unit/format sono verdi; E2E non avvia per lock Vite; build locale ha effetti sulla root.

**Prerequisiti.** GO Step 3; build staging isolato; baseline tempi/bundle e macchina/browser dichiarati. Non installare pacchetti/provider senza necessità e decisione.

**Diagnostica.** Ispezionare `app/package.json`, `app/playwright.config.ts`, `app/vite.config.ts`, `app/scripts/copy-root-build.mjs`, `.github/workflows/ci.yml`; verificare lock Vite, output, artifact e Node 26. Misurare gzip rispetto al limite V1 ≤5 MB, startup/save/export e canvas 100 elementi per 30 s. Nessun budget <500 kB senza ADR.

**Modifiche consentite — in ordine.**

1. E2E deterministica su build prod servita da `vite preview` su porta fissa/Chromium dichiarato; non passare contro processo estraneo. Registrare trace/screenshot in failure.
2. Build sicura: esplicitare `dist` e copia deploy root; in locale vietare sovrascrittura involontaria di `index.html`/`_assets`; test distinguono artifact generati da sorgenti. Preservare contratto deploy esistente.
3. Riordinare CI: install lockfile, typecheck, lint, format, unit, build, E2E preview e artifact on failure. Build prima degli E2E se verificano produzione.
4. Ottimizzare logo/code splitting solo con misure prima/dopo; preservare base path `./`, URL e asset export.
5. Coverage: `vitest.config.ts` non configura coverage, `package.json` senza script. Misurare moduli critici con strumento disponibile o proporre dipendenza via ADR; non inventare percentuali. Gate minimo: matrice §8 coperta e nessuna regressione dalla baseline. Soglia numerica solo con evidenza/decisione.

**Vietato.** Aggiornamenti dipendenze/Node/CI non motivati; retry che maschera flakiness; soppressione errori; confondere gzip/minified; rimuovere E2E; build root su working tree sporco; strumenti che richiedono servizi esterni non dichiarati.

**Migrazione/compatibilità.** `npm ci`; verificare base path, nomi asset e output deploy dopo modifiche Vite. E2E resetta storage a inizio scenario e include reload esplicito.

**Test.** Checkout CI: script disponibili; E2E su preview senza server 5173; ripetere E2E due run quando utile; build verifica output senza perdita sorgenti; gzip ≤5 MB, startup/save/export, FPS p50 ≥55 per 30 s su 100 elementi, save <1 s, export <2 s, heap ≤200 MB, progetto <20 MB su riferimento dichiarato. Soglia fallita = NO-GO, non warning tacito.

**Rollback.** Revert separato CI/runner/ottimizzazioni e conservare artifact ultimo noto. Se preview rompe URL, ripristinare config e bloccare gate, non usare server esterno.

**Done/GO.** CI pulita green; E2E riproducibile due volte senza server condiviso; build non sovrascrive sorgenti o muta root solo come output deploy verificato; budget V1 misurati/passati o decisione formale prima di release; nessun finding qualità senza evidenza/decisione.

### Step 5 — Audit di chiusura, tracciabilità e go/no-go

**Obiettivo.** Dimostrare chiusura del perimetro e decidere se rilasciare; non è contenitore di lavoro nuovo.

**Prerequisiti.** GO Step 4; CI e artifact accessibili; ledger degli ID dei tre audit confrontato col codice finale.

**Diagnostica.** Rieseguire test/misure e audit sui flussi modificati. Confrontare ID/severità sorgenti, non solo il totale. Informativi/positivi (tra cui TECH F12/G07 e QA L-08 secondo il report) ricevono una verifica, non un fix fittizio.

**Modifiche consentite.** Solo fix associati a finding esistente, con test e ritorno al gate dello step responsabile. Aggiornare `DOCS/REVIEW-LOG.md`, `DOCS/changelog.md`, `DOCS/acceptance-criteria-v1.md` se approvato e pertinente; registrare residui, decisioni e build ID.

**Vietato.** Nuove feature/refactor, chiusure senza prova, “fix” documentale di bug riproducibili, audit dichiarato indipendente senza seconda revisione, cambi di scope in coda.

**Migrazione/compatibilità.** Ripetere upgrade da fixture precedente e reload migrato; archiviare evidenza schema/export. Nessuna pulizia DB/storage durante audit.

**Test.** Sequenza CI e matrice §8; E2E nuovo/migrato, editing/nesting/undo-redo, asset, export/reload; viewport/accessibilità; bundle/performance.

**Rollback.** Nessun revert globale. Se fallisce un gate, tornare allo step pertinente con revert isolato e conservare ultimo artifact approvato; release NO-GO.

**Done/GO.** Ogni ID ha stato (fixato, duplicato con cross-reference, non riprodotto con evidenza, informativo o accettato), step e prova; nessun blocker/critical; residui con rischio/decisione; acceptance V1 passati; approvazione go/no-go registrata.

## 5. Matrice finding → step

Gli ID e le descrizioni sono quelli dei report sorgente. Sovrapposizioni sono verifiche, non seconde implementazioni; la verifica finale non sposta la chiusura.

| Step  | UI/UX                                                                                            | Tecnico                                                     | QA                                                                                       | Requisiti                                 |
| ----- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------- |
| **1** | F-02, F-44 (stato progetto; resa in 3)                                                           | A01–A06, A08–A10; C01–C03, C05–C08; E01–E07                 | BLK-03, CRT-03, H-03, H-06, M-06, M-08, M-09                                             | Progetto/persistenza e asset              |
| **2** | F-03, F-06, F-09, F-11–F-12, F-14–F-19, F-22–F-24, F-28–F-29, F-31, F-33–F-35, F-41–F-43, F-45   | A05, A07; B04–B17; D01–D14, D16; G05–G06                    | CRT-01–02, H-04–H-05, H-09–H-11, M-01–M-04, M-07, M-11, M-14, M-17, M-19, L-07           | Zoom/preview/clipboard, live drag, export |
| **3** | F-01, F-04–F-05, F-07–F-08, F-10, F-13, F-20–F-21, F-25–F-27, F-30, F-32, F-36–F-40, F-44 (resa) | B01–B03; G01–G04, G08                                       | M-10, M-16, L-01, L-06                                                                   | Shell, responsive, accessibilità          |
| **4** | —                                                                                                | C04, D15, F01–F12                                           | BLK-01–02, H-01–H-02, H-07–H-08, H-12–H-13, M-05, M-12–M-13, M-15, M-18, L-02–L-05, L-09 | Bundle e quality gate                     |
| **5** | Verifica finale F-01…F-45                                                                        | Verifica finale A…G; TECH F12/G07 informativi secondo audit | Verifica finale; QA L-08                                                                 | Tutti i criteri e go/no-go                |

**Controllo completezza Step 5:** UI F-01…F-45; TECH A01…A10, B01…B17, C01…C08, D01…D16, E01…E07, F01…F12, G01…G08; QA BLK-01…03, CRT-01…03, H-01…13, M-01…19, L-01…09. Se l'ID non è nel report sorgente o i totali cambiano, correggere la matrice: non forzare la chiusura.

## 6. Inventario dei rischi e mitigazioni

| Rischio/regressione                                                 | Mitigazione e criterio di arresto                                                                                                                        |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Perdita dati in migrazione IndexedDB/localStorage                   | Migrazione additive/idempotente, fixture versionate, backup/restore; abort se record preesistente non è rileggibile.                                     |
| Race/lock/autosave perde modifiche piccole                          | Fake timer, due contesti, edit <500 caratteri; dirty si azzera solo dopo save confermato; NO-GO su perdita.                                              |
| Cleanup asset cancella Blob condiviso o URL scade                   | Conteggio cross-project, cleanup solo dopo enumerazione completa, revoke object URL; test asset condiviso; non cancellare su errore lettura.             |
| Asset locale non supportato dall'HTML email/Outlook                 | ADR D3 prima del compiler; test per client target; validator segnala asset non pubblicabile. Non dichiarare SAFE senza prova.                            |
| Alias divergenti `content/text`, `src/imageSrc`, legacy             | Adapter con round-trip/precedenza esplicita, mantenere campi fino a fixture compatibili; nessuna eliminazione prematura.                                 |
| Drag/resize altera coordinate/scale/rotazione o snap accumula drift | Test per shape, coordinate non-zero, ripetizioni, undo/redo; confronto numerico oltre al rendering.                                                      |
| Nesting crea cicli/orfani o export riordina                         | Validare albero/cicli/profondità; test parent+discendenti per attach/detach/duplicate/delete/reorder/undo/export; cap 10, warning >4 invariati.          |
| Undo/redo non coerente con operazioni composte/save                 | Un comando per azione logica; test 100 e history mista; definire che history è in-memory (D6), non sopravvive reload salvo requisito.                    |
| HTML/Outlook regressivo nonostante unit green                       | Golden HTML semantico, rendering fixture, SAFE/PARTIAL/UNSAFE; celle, VML, shape, testo lungo, asset, nesting. Non asserire supporto client senza prova. |
| UI apparentemente senza overflow ma inaccessibile                   | Misure DOM e test tastiera/focus; revisione a11y manuale; stop se un controllo core è irraggiungibile.                                                   |
| E2E flakey o validata contro server esterno                         | `vite preview` su porta isolata, `strictPort`, storage pulito, browser fissato, artifact su fail; no retry che nasconde difetti.                         |
| Build sovrascrive root `index.html`/`_assets`                       | Preflight git, output isolato o checkout pulito; verifica diff/deploy. Fermarsi su file root locali non attribuiti.                                      |
| Logo/bundle oltre budget; lazy-load rompe base path                 | Misurare gzip e caricamento; logo corrente 2.737.935 byte secondo audit; test URL/base `./`; ottimizzare solo con confronto.                             |
| Scope eccessivo e regressioni non diagnosticabili                   | Chunk/PR piccoli, diff review per area; stop al gate su failure/finding non attribuito; niente big-bang.                                                 |
| Audit obsoleto/duplicato o stima non aggiornata                     | Verificare fonte e stato corrente, cross-reference/data; test odierni prevalgono su esiti storici.                                                       |
| Misure performance non confrontabili                                | Fissare browser/machine/run count, p50/p95; senza riferimento il requisito resta non verificato/NO-GO.                                                   |

## 7. Decision log richiesto prima dei gate

| ID  | Decisione da deliberare                                                                                 | Gate/implicazione                                                                          |
| --- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| D1  | Schema/versioni: adapter compatibile mantenendo legacy o migrazione campi con export/backup.            | Prima Step 1; nessuna migrazione distruttiva senza fixture/restore.                        |
| D2  | Autosave debounced edit significativo + massimo 30 s/flush oppure soglia dimensione esistente da sola.  | Step 1; prevalgono criteri V1 e protezione degli edit piccoli.                             |
| D3  | Immagini nell'email: URL pubblico, incorporamento solo se supportato, o export con warning/remediation. | Prima Step 2; mai `blob:`/`asset:` locale. Verificare Outlook e limiti privacy/dimensione. |
| D4  | Compatibilità HTML: differenze intenzionali e output legacy che devono restare identici.                | Step 2; fixture e impatto su client/template.                                              |
| D5  | Layout ≤900 px e alternativa accessibile per canvas (pannelli collassabili/drawer o viewport minimo).   | Prima Step 3; test derivano dalla scelta.                                                  |
| D6  | History resta in-memory e non persiste (comportamento attuale) o è serializzata.                        | Step 1/2; default conservativo: non serializzare e non azzerare al save.                   |
| D7  | Budget bundle V1 ≤5 MB gzip o budget chunk-specifico inferiore basato su misura.                        | Step 4; non confondere con 500 kB minificati.                                              |
| D8  | Coverage: provider/soglia dopo baseline o test flussi senza percentuale immediata.                      | Step 4; oggi non configurati.                                                              |
| D9  | Build root copy richiesta dal deploy o separazione build/test da pubblicazione.                         | Step 4; verificare consumer prima di rimuovere output.                                     |

Registrare opzioni, motivazione, conseguenze e approvazione nel `DOCS/REVIEW-LOG.md` già esistente; nessun ADR separato senza necessità.

## 8. Matrici file→responsabilità e test→evidenza

### File e responsabilità (percorsi verificati)

| File/percorso                                                                                                                        | Responsabilità                                    | Confine                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | -------------------------------------------------------------- |
| `app/src/App.tsx`, `app/src/index.tsx`                                                                                               | Bootstrap, seed demo, shell                       | Step 1 boot; Step 3 layout. No edit concorrenti.               |
| `app/src/store/types.ts`, `useProjectStore.ts`, `elementFactory.ts`                                                                  | Modello, store, history, factory                  | Step 1 adapter; Step 2 interaction; congelare contratto prima. |
| `app/src/storage/types.ts`, `db.ts`, `projectRepository.ts`, `assetRepository.ts`, `localStorageFallback.ts`, `lock.ts`, `sha256.ts` | Progetti/asset/lock/migrazioni                    | Step 1 con fixture additive.                                   |
| `app/src/canvas/`, `app/src/hooks/useElementDrag.ts`, `app/src/utils/elementTree.ts`                                                 | Render, geometria, drag/drop, albero              | Step 2, test per shape.                                        |
| `app/src/compiler/`, `app/src/utils/elementCss.ts`, `htmlEscape.ts`, `dom.ts`, `app/src/components/ExportPanel.tsx`                  | HTML, validazione, preview/export                 | Step 2 logica; Step 3 UI; Step 4 build/E2E.                    |
| `app/src/layers/LayersPanel.tsx`, `PropertiesPanel.tsx`, `Toolbox.tsx`, `ShortcutListener.tsx`, `app/src/main.css`                   | UI e pannelli                                     | Step 2 solo behavior; Step 3 shell/a11y. Modifiche seriali.    |
| `app/public/lookout_LOGO.png`                                                                                                        | Logo UI e budget asset                            | Step 4 solo se una misura giustifica l'ottimizzazione.         |
| `app/src/__tests__/`                                                                                                                 | Test Vitest storage/store/canvas/nesting/compiler | Aggiungere casi focalizzati vicino agli esistenti; `npm test`. |
| `app/e2e/app.spec.ts`, `phase6.spec.ts`, `phase9.spec.ts`                                                                            | Flussi Playwright                                 | Step 1–3 casi; Step 4 server/artifact.                         |
| `app/package.json`, `playwright.config.ts`, `vite.config.ts`, `app/scripts/copy-root-build.mjs`, `.github/workflows/ci.yml`          | Script, runner, build/deploy, CI                  | Step 4; lockfile solo se dipendenze approvate.                 |
| `DOCS/audit/*.md`, `acceptance-criteria-v1.md`, `REVIEW-LOG.md`, `changelog.md`                                                      | Finding, requisiti, evidenze                      | Step 5; non alterare report fonte per far quadrare il piano.   |

### Test matrix

| Area                                 | Unit/integration                                                                    | E2E/manuale                                 | Evidenza/gate                                                  |
| ------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------- |
| Schema/migrazione/IndexedDB/fallback | `storage.test.ts`, `storage-db.test.ts`, `projectStore.test.ts`, fixture versionate | Nuovo/apri/edit/save/reload/corrotto/quota  | Nessuna perdita; struttura e asset refs preservati             |
| Autosave/multi-tab                   | Fake timer, edit breve, errore, dirty, lock/race                                    | Due tab, reload immediato e cambio progetto | Dirty si pulisce solo dopo save riuscito                       |
| Asset                                | Dedup/hash/size/cleanup multi-project/URL                                           | Upload, riuso, delete, export               | Nessun asset condiviso cancellato; resolver o warning          |
| Canvas/nesting/history               | Shape, x/y non-zero, subtree, limiti 4/10, 100 history                              | Drag/resize/attach/detach/undo/redo         | Round-trip geometria/albero, no orfani, cap rispettato         |
| Export/validator                     | Golden DOM/HTML, escaping, layout, VML, stati                                       | Preview/copy/download/render fixture        | Celle affiancate, URL locali risolti o rifiutati, SAFE provato |
| Shell/a11y                           | ARIA/focus componenti                                                               | Tre viewport, tastiera, dialog, contrasto   | Nessun clipping, scroll corretto, azioni accessibili           |
| Build/CI/performance                 | Typecheck/lint/format/unit/build                                                    | E2E su preview isolata                      | CI checkout pulito, criteri V1 misurati                        |

## 9. Ordine test, diff review e checklist merge

**Ordine per chunk/CI:** (1) `git diff --check` e test focalizzati; (2) `npx tsc --noEmit`, `npm run lint`, `npm run format:check`; (3) `npm test`; (4) `npm run build` in contesto isolato dopo preflight; (5) `npm run test:e2e` contro build preview con storage pulito e trace/screenshot in failure; (6) misure UI/performance e diff export. Non eseguire build/E2E se processi o output non sono attribuiti; rendere prima setup deterministico. CI attuale esegue E2E prima del build: riordinare se usa preview.

**Diff review obbligatoria:** controllare status prima/dopo, `git diff --check`, `git diff --stat` e diff completo; esaminare file untracked (non appaiono in `git diff`). Verificare fixture/export, CSS/screenshot e output root; nessuna modifica inattesa a lockfile, design tokens o test esistenti. Revisione indipendente per migrazioni, history/nesting, compiler/export e gate. Nessun revisore/owner hardcoded.

**Pre-merge**

- [ ] Step precedente GO; finding e decisioni interessate elencati.
- [ ] Migrazione da fixture precedente e rollback verificati.
- [ ] Test mirati, typecheck, lint, format, unit, build ed E2E con esiti registrati.
- [ ] Nessuna sovrascrittura di modifiche preesistenti; output root verificato.
- [ ] Compatibilità CanvasElement/storage/asset/nesting/history/export coperta.

**Post-merge/release**

- [ ] CI pulita green e artifact legati al commit.
- [ ] Persistenza reload, quota/fallback, asset/export e undo/redo verificati con fixture.
- [ ] Soglie V1 e viewport/misure registrati senza stime.
- [ ] Ogni ID audit ha stato/evidenza; residui e accettazioni espliciti.
- [ ] REVIEW-LOG/changelog/acceptance criteria aggiornati solo con fatti verificati.
- [ ] Go/no-go dichiarato; blocker/critical o regressione dati = NO-GO.

## 10. Definition of done complessiva

Completamento solo quando: cinque gate superati in ordine; criteri V1 misurabili passati su riferimento dichiarato; compatibilità progetti/campi legacy, DB/localStorage, asset, nesting, undo/redo ed export provata; CI E2E isolata e build verificata; ogni osservazione audit risolta, cross-referenziata, informativa o accettata esplicitamente; zero blocker/critical aperti; decisione release registrata. Test non eseguito, misura senza riferimento o decisione aperta non conta come PASS.
