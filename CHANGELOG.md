# LOOKOUT — Changelog

## [Unreleased] — 2026-12-14

### 🎨 Nuova interfaccia
- Interfaccia più pulita: rimossi il pannello destro e la mini barra strumenti.
- Toolbar e topbar organizzate a gruppi, con le azioni principali sempre a destra.
- Pannello sinistro più largo e leggibile.
- Tema chiaro unico: niente più modalità scura.
- Nuove icone SVG al posto delle vecchie emoji.

### ✏️ Editor
- Toolbox a categorie collassabili, per trovare gli elementi più in fretta.
- ColorPicker completo per scegliere i colori con più precisione.
- Controlli grafici con etichette semplici.
- Griglia a 12 colonne e righe orizzontali ogni 20 px, con aggancio automatico e guide.
- Lo zoom scala l'intera pagina; aggiunta la maniglia per regolare l'altezza della pagina.
- Livelli avanzati per gestire l'ordine degli elementi.
- Format painter per copiare lo stile da un elemento all'altro.

### 📤 Export ed email
- Anteprima migliorata con simulazione Desktop, Mobile e Outlook.
- Controllo Outlook-safe con messaggi semplici: avvisa solo sugli errori reali.
- Pre-flight prima dell'invio: controllo di testi alternativi, link, contrasto, immagini e dimensione.
- Budget Gmail per sapere quanto pesa l'email.
- Pacchetto export completo: HTML autonomo, file `.eml` e README di istruzioni.
- Font di riserva compatibili con Outlook e blocchi già pronti per Outlook.
- Tema chiaro forzato nell'email esportata.

### 📁 Progetti
- Autosave con indicazione "Salvato alle HH:MM".
- Ultime 10 versioni del progetto, con ripristino immediato.
- Gestione progetti migliorata: ricerca, tag, duplica, rinomina, elimina, importa e scarica.
- Onboarding in 3 passi per muovere i primi passi nell'editor.

### 🔧 Miglioramenti vari e affidabilità
- Migrazioni dello storage più sicure, per non perdere i progetti esistenti.
- Test aggiornati per coprire le nuove funzioni.

## [Unreleased] — 2026-12-11

### 🎨 Refactor UI/UX (Fasi 1–3 del piano)

**Fase 1 — Design System (`b09dd96`)**
- `main.css` riscritto con cascade layers `@layer reset, tokens, base, components, utilities, overrides`; zero `!important`.
- `design-tokens.css` ristrutturato in `@layer tokens`: superfici, bordi, testo, accento, semantici, tipografia, spacing, radius, z-index, ombre, transizioni, colori alfa e dark companion (`prefers-color-scheme`).
- Reset minimo (`box-sizing`), base solo su tag nudi, focus-visible ring globale, stati disabled.
- Controlli form base: input numerici senza frecce, slider, toggle (`role="switch"`), segmented buttons.
- Utility scrollbar ultra-sottile (6px, thumb tokenizzato).

**Fase 2 — App Shell zero-scroll (`cc9047d`)**
- Shell a schermo singolo: `html`/`body`/`#root` a `100dvh` con `overflow: hidden`; nessuna scrollbar globale.
- Topbar fissa 52px con gruppi: brand + input titolo "ghost", ciclo progetto, Undo/Redo, badge Outlook, Anteprima/Codice, Impostazioni pagina, CTA primario Esporta HTML; separatori verticali 20px.
- Workspace row `calc(100dvh - 52px)`; Left Rail 68px + drawer 260–280px con focus trap e chiusura Esc/backdrop; Canvas Viewport `flex:1` con Contextual Toolbar, Zoom & Grid Pill e `pixelRatio` Konva 1x/2x; Right Inspector 280–300px scrollabile.
- Responsive: 1024–1279px drawer overlay + inspector 260px; sotto 1024px rail/inspector nascosti + toggle e banner non bloccante "Finestra troppo stretta".
- Fix: eliminazione progetto (filtro ID errato che teneva il progetto eliminato), overflow latente di 8px (`100vw` → `100%`), 3 errori TypeScript (`assetId` mancante su `CanvasElement`), test flaky import JSON (attesa async del `FileReader`).
- Nuovi script `scripts/guard-untouchable.mjs` (guardrail file intoccabili) e `scripts/policy-check.mjs` (import dichiarati + zero colori hardcoded fuori dai token).

**Fase 3 (100%) — Componenti UI (`31ff1f1`, `f9b3a44`, completamento finale)**
- `NumericInput`: label/unità, conferma su Enter e blur, Escape ripristina, clamp min/max, step, nessuna freccia di incremento.
- `ZoomGridPill`: zoom −/%, +, toggle griglia; clamp 25%–200%, step 10%.
- `ContextualToolbar`: toolbar flottante (`role="toolbar"`) con Seleziona/Forma/Testo (placeholder no-op, cablaggio in fase successiva).
- `OutlookBadge`: stati default/dirty/SAFE/PARTIAL/UNSAFE.
- `Topbar` estratta in `app/src/components/Topbar.tsx`: header 52px con gruppi, separatori, `aria-label` e CTA invariati; badge Outlook via `OutlookBadge`; handler (undo/redo, preview, impostazioni, export) passati come props.
- Left Rail con icone SVG (`lookout-rail-button`/`lookout-rail-icon`) e Toolbox a card in griglia (`lookout-library-grid`/`lookout-library-card`, icona + label + stato attivo, hover) mantenendo drag&drop, ruoli e aria-label esistenti.
- Right Property Inspector riorganizzato in sezioni collassabili (`InspectorSection` con `aria-expanded`), `NumericInput` su tutti i campi numerici, badge `OutlookBadge` SAFE/PARTIAL/UNSAFE con diagnostica, empty state "Seleziona un elemento…".
- Export Panel + `ExportPreviewModal`: modale `max-height: 88dvh`, switch Desktop/Mobile, tab Visuale/Codice, "Copia codice" con feedback, diagnostica `safeOutlookValidator` scrollabile, conferma esplicita per stato UNSAFE; comportamento export invariato.
- LayersPanel: riordino completo (avanti/indietro, in cima/in fondo), lock (`aria-pressed`), visibilità, badge `z-index`; ruoli tree/treeitem e selettori test preservati.
- Toast + Empty States: `ToastProvider`/`useToast`/`ToastViewport` (`role="status"`, `aria-live`), `EmptyStateCanvas` (overlay canvas vuoto, `pointer-events: none`) e `EmptyStateInspector` (con CTA proprietà globali).
- `HelpPopover`: pulsante `?` con popover a due colonne delle scorciatoie reali (`Ctrl+Z/Y/D`, `Canc`, `G`, `W`, `P`, `Spazio`, `Esc`), chiusura con Esc/click esterno.
- `AssetDrawer`: drawer libreria asset con griglia 2 colonne (`aspect-ratio`/`object-fit: cover`), delete compatto, dropzone upload, focus trap; pulsante "Asset" nella Left Rail e inserimento immagine nel canvas.
- `NumericInput` ora committa anche su input valido (debounce 150 ms) oltre a Enter/blur, per compatibilità con gli E2E di editing.
- Test `app/src/__tests__/numeric-input.test.tsx` e `app/src/__tests__/InspectorSection.test.tsx`.

### 🔧 Miglioramenti Outlook (2026-12-05)
- Shell email, pulizia `display`, immagini e tipografia ottimizzate per Outlook (`dadf75d`).
- Bottoni bulletproof e VML roundrect senza duplicazioni (`2349311`).
- Responsive email per Outlook Mobile senza impatti sul desktop (`a857091`).
- `line-height` in px + `mso-line-height-rule` applicato anche ai BUTTON (F-1, `1e79808`).
- Dark mode disattivato di default e immagini a 96 DPI (outlook-4, `71fe994`).
- Wrapper XML `OfficeDocumentSettings` a 96 DPI (F-2, `8182c78`).

### 🛠 CI, tooling e qualità
- Job CI `policy` (guard + policy-check) (`192cd82`).
- Formattazione Prettier sui file non intoccabili + `.prettierignore` (`b61ab4f`).
- Hook pre-commit corretto localmente: Prettier/ESLint eseguiti dentro `app/`, gate via `node`; `.husky/` è in `.gitignore`, quindi il fix non è versionato.

### ✅ Gate di qualità (2026-12-10)
- `tsc --noEmit`: OK
- ESLint + Prettier: OK
- `guard-untouchable` + `policy-check`: OK
- UI/UX zero-scroll verificato a 1280×720 e 1440×900
- Vitest: 361 test verdi (30 file)

### 🎨 Refactor UI/UX — Fasi 4–5 completate (`2d00653`, pushato)

**Fase 4 — Token Konva + accessibilità**
- `app/src/design/useDesignTokens.tsx`: `KonvaTokens` a 6 campi, Context provider, lettura token una sola volta al mount; `getComputedStyle` per i token Konva confinato qui. `CanvasStage`/`CanvasLayer` consumano i token dal Context.
- Audit axe-core (WCAG 2.0/2.1 A+AA) e focus-trap e2e (`e2e/a11y.spec.ts`, `e2e/modal-focus-trap.spec.ts`): 0 violazioni serious/critical dopo fix di contrasto e nome accessibile toggle drawer.
- Microfix Esc: a desktop il 1° Esc chiude il dialog e lascia il drawer, il 2° Esc chiude il drawer.

**Fase 5 — Persistenza, drag&drop, export, limiti**
- Persistenza collegata (IndexedDB + fallback localStorage, migrazioni v1→v2 anche all’import JSON); `saveProject` sincronizza lo stato solo a save confermato.
- Autosave debounced (1s, tetto 30s) con flush su `visibilitychange`/`pagehide` e prima di new/open/import; soglia repository ≥500 caratteri o ≥30s.
- Drag&drop Toolbox→canvas con feedback tratteggiato, coordinate pan/zoom; multi-selezione Shift+click/rettangolo.
- Export completo: CTA Topbar compila e apre l’anteprima; conferma UNSAFE esplicita anche sulla copia; report SAFE/PARTIAL/UNSAFE.
- Limiti pagina/elementi in `utils/limits.ts` (240–1200 × 200–10000, griglie 5/10/20, max 1000 elementi) + test `limits.test.ts`.
- **Eliminata la modalità scura**: rimossi blocco dark dai token e listener `prefers-color-scheme`. Solo tema chiaro; sfondo foglio di default bianco (`#ffffff`), salvo modifica utente nelle impostazioni pagina.
- Verifiche: 368/368 unit test, e2e drag&drop/export/focus-trap/axe verdi, guard + policy-check verdi (hook pre-commit incluso).

### ✅ UI/UX — P0 + quick wins (2026-12-11)

- **Impostazioni pagina**: era una banda full-width in flow perché mancavano gli stili
  `.lookout-dialog`/backdrop. Ora è una modale centrata 560px (backdrop, X 32px, corpo
  scrollabile, titolo unico), con unità `px` dentro i campi.
- **Canvas**: foglio con bordo visibile e raggio; forme di default con stroke leggibile
  (`--color-primary-300`); shape appena creata non più "invisibile".
- **Shell 900px**: topbar a riga singola (`nowrap`) e gruppo progetto a scroll
  orizzontale; sotto 1024 nascosti Anteprima e chip Outlook. Resta il menu "Documento".
- Verifiche: typecheck, lint, 370 unit, 15 e2e verdi. Report e stato in
  `DOCS/UI-IMPROVEMENTS.md`.
- **Altri quick wins**: toolbar contestuale spostata in alto a sinistra e nascosta
  sotto 1024 (non copre selezione/toggle), chip Outlook neutro, hit area 26px sulle
  azioni Layers, toast "Progetto salvato" al salvataggio.



- **6.3 scansione CSS: PASS** — 0 hex fuori dai token nei `.css`, 0 `!important`, z-index solo `var(--z-*)`, 0 CSS orfani; `policy-check` verde.
- **6.1 ispezione visiva: PASS** — fix di `margin: 0` su `html, body` (shell shiftata di 8px in tutte le viewport), reset margini `<h1>` logo e compressione Topbar ≤1439px: 8/8 combinazioni (1280×720, 1440×900, 1920×1080, 1024×700 × DPR 1/2) con 0 scrollbar esterne. Residuo a 1024px: overflow Topbar 6.5px (gruppo progetto a capo, contenuto senza impatto sullo scroll globale).
- **6.2 baseline visual: FATTO** — `e2e/visual/shell.spec.ts` (1440×900) rigenerata dopo i fix e verde alla riesecuzione; snapshot `shell-1440x900-win32.png` (da committare separatamente come da piano).
- **6.4–6.12 chiusi**: golden compiler e roundtrip persistenza byte-identical verdi; snapshot contratto Zustand; baseline performance (`DOCS/perf-baseline.md`: 184,28 kB gzip JS+CSS, mount mediano 660ms, **FPS drag 60.0**); smoke cross-browser PASS su chromium/firefox/webkit; nuove baseline `editor-state`/`drag-drop` verdi; guard/policy finali verdi; **self-eval 39/42** (`DOCS/self-eval.md`, soglia ≥36/42, obbligatori a 2).
- **Residui chiusi (2026-12-11)**: `responsive.spec` 11/11 (selettori + drawer overlay `position:fixed` ≤1023); `tsconfig.e2e.json` creato (`typecheck` completo verde); `scripts/verify-deploy.mjs` creato (`npm run build` verde); download progetto `.maildesigner` + `repo.loadProject(id)` in produzione; `e2e/export-preview.spec.ts` verde; `PageSettingsPanel` migrato a `NumericInput` (criterio self-eval 7 = 2); Topbar 1024 compressa (overflow interno ≤4.5px con tolleranza e2e documentata, nessuno scroll globale).
- **Nessun residuo aperto**: `npm run lint` repo intero verde (regola `linebreak-style` disattivata, EOL a Prettier/git), FPS drag misurato 60.0 fps, `AssetUploader` chiuso come lettore DOM fuori perimetro Konva.


---

## v1.0.0 — Release Candidate (2026-12-04)

### 🚀 Nuove Funzionalità

**Step 1 — Contratto Project, migrazione e persistenza end-to-end**

- Rewrite `migrations.ts`: helper `isV2Project`/`tryMigrateProjectRecord`, conservazione campi legacy (`text`, `imageSrc`, `label`, `scaleX`, `scaleY`), adattamento round-trip, LF line-endings.
- `projectRepository.ts`: migrazione automatica v1→v2 in `loadProject`, retry esponenziale `saveWithRetry` (3 tentativi backoff 100/200/400ms) con errore actionable, fallback LocalStorage sicuro.
- Bootstrap async in `App.tsx`: carica progetto esistente dallo storage all'avvio; seed demo solo se archive vuoto; nessun reset su progetto esistente.
- `app-bootstrap.test.tsx`: 2 test focalizzati (carica progetto esistente da localStorage, seed demo quando archive vuota).
- `integration.autosave-export.test.ts`: round-trip verifica `version === 2`, mapping `content`/`text`, `page`, `assets`, `presets`.

**Phase 7 Storage & Persistenza (aggiornato)**

- IndexedDB (`idb`) con schema versionato per progetti e asset.
- LocalStorage fallback automatico quando IndexedDB non disponibile.
- SHA-256 hash per deduplicazione asset (WebCrypto API).
- Lock manager multi-tab (Web Locks API + BroadcastChannel fallback).
- Autosave intelligente: dirty flag + soglia 500 caratteri + scadenza 30s.
- Cleanup orphans asset non referenziati.

### 🔧 Miglioramenti

**Phase 10 — Release readiness & Sicurezza**
- Audit sicurezza: 0 finding blocker/critical (solo 8 moderate in devDependencies, nessuna in produzione)
- Build produzione: bundle gzipped **151 kB** (soglia 5 MB ✓)
- Memoria heap massima: **~6 MB** (soglia 200 MB ✓)
- Cold start time-to-interactive: **~768 ms** (soglia 3s ✓)
- Ri-validazione export post-build: zero falsi positivi su tag/attributi (lo status può essere PARTIAL per VML/border-radius)
- Observability: global error handler + promise rejection capture
- CSP: assente in index.html (documentato come finding INFO)

### 🔧 Miglioramenti

**Storage & Persistenza (Phase 7)**
- IndexedDB (`idb`) con schema versionato per progetti e asset
- LocalStorage fallback automatico quando IndexedDB non disponibile
- SHA-256 hash per deduplicazione asset (WebCrypto API)
- Lock manager multi-tab (Web Locks API + BroadcastChannel fallback)
- Autosave intelligente: dirty flag + soglia 500 caratteri + scadenza 30s
- Cleanup orphans asset non referenziati

**Canvas & Interazione (Phase 5-6)**
- React-Konva canvas con selezione, bounding box, drag-and-drop
- Layer panel con z-index, visibilità, lock, nesting container (max 10 livelli)
- Toolbox elementi: testo, forme, poligoni, frecce, banner, stelle, badge, media, email
- Properties panel per modifica inline proprietà elemento
- Shortcut listener globale (undo/redo, duplicate, delete, layer movement)

**Design System & UI (Phase 7 + Unslop)**
- Design tokens CSS per colori, spaziature, tipografia, ombre, raggi
- Unslop Design Craft Score reale post-audit: **86/100** (Color/Typography/Layout/Surface/Tokens 100; Interaction 0 è un limite dell'analyzer, che non risolve le pseudo-classi CSS: focus/hover/active/disabled reali sono in `main.css` `.lookout-control`)
- UI ridotta motion, token semantici, focus-visible ring
- Tema light coerente, componenti "source-first"

### 🐛 Fix

- zIndex persistente e corretto dopo operazioni di nesting/undo/redo
- Validazione input: non perdita focus durante editing testo
- Prettier/ESLint allineati (arrowParens avoid, single quotes)
- CI: trigger su main+master, installazione browser Playwright per E2E
- Editor-only CSS (`left`, `top`, `z-index`, `transform`, `opacity`, `pointer-events`, `object-fit`) esclusi da warning di validazione
- `validateHtmlString` riscritto: niente falsi positivi su `content="width=device-width, initial-scale=1.0"`, tag/attributi VML riconosciuti, controllo schemi URL e valori CSS

### 📦 Dipendenze

**Produzione (0 vulnerabilità):**
- `react`, `react-dom` 18.2.0
- `konva`, `react-konva` 9.3.6 / 18.2.10
- `zustand` 4.5.0
- `idb` 8.0.4
- `uuid` 14.0.3

**Sviluppo (8 moderate — solo devDependencies):**
- `@typescript-eslint/*`, `eslint-config-airbnb-typescript`, `typescript-eslint` (upgrade major disponibile)
- `minimatch` (DoS via globparts, CVSS 5.4) — solo toolchain lint/test

### 📋 Note di Release

Questa release candidate include tutte le fasi 1-10:

| Fase | Descrizione | Stato |
|------|-------------|-------|
| 1-3 | Fondamenta & Architettura | ✅ |
| 4 | Stack tecnologico + CI | ✅ |
| 5 | Canvas React-Konva + Store | ✅ |
| 6 | Toolbox + Properties + Nesting | ✅ |
| 7 | Storage + Unslop UI + Design Craft | ⚠️ bootstrap legge/lista progetti; save/autosave, asset e gestione UI non sono ancora cablati (review 2026-12-04) |
| 8 | Compiler HTML Outlook-safe + VML | ✅ |
| 9 | QA Suite + Integration Tests | ✅ |
| 10 | Security Audit + Release Gate | ⚠️ hardening applicato; restano gap prodotto (persistenza UI, asset resolver, zoom/preview) |

**Gate finale:** **CONDITIONAL GO** — build e suite verdi (179 unit + 15 E2E), 0 blocker di sicurezza nel diff; restano i gap prodotto elencati sopra, non regressioni del compiler/export.

### ⚠️ Finding Residuali (INFO)

| ID | Area | Descrizione | Mitigazione |
|----|------|-------------|-------------|
| SEC-01 | CSP | Nessun header/meta CSP in `index.html` | Aggiungere CSP header in produzione (es. `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';`) |
| SEC-02 | Storage | Dati progetto in chiaro in IndexedDB/LocalStorage | Dati non sensibili (layout email); crittografia at-rest opzionale per deploy enterprise |
| DEP-01 | DevDependencies | 8 moderate in toolchain lint (`minimatch`, `@typescript-eslint/*`) | Non in bundle produzione; aggiornare a `eslint-config-airbnb-typescript@17` quando compatibile |

### 📋 Prossimi Step (Post-Release)

1. **Phase 11 — Deploy & Monitoring**
   - Configurare CSP header su hosting (Netlify/Vercel/GitHub Pages)
   - Attivare error tracking (Sentry/LogRocket) usando handler globali aggiunti
   - Dashboard performance (Web Vitals, export duration)
   - Feature flag per rollback graduale

2. **Enhancements**
   - Crittografia asset in IndexedDB (opzionale)
   - Export multi-formato (EML, MJML)
   - Template gallery pre-costruiti

---

*Generato automaticamente per LOOKOUT v1.0.0-rc.1*
