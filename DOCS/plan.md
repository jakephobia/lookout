# PIANO DI LAVORAZIONE - LOOKOUT V1

10 fasi. Obbligatori in TUTTE le fasi: Serena (simboli/codice), Unslop (qualità UI/UX), team-qa (gate trasversale).
Skill da caricare: `workflows` (feature-implementation, tdd, deployment), `coding-standards`, `security`.

## Obiettivo
Editor visuale Canva-like per email compatibili con Outlook (HTML table-based, inline CSS, nessun CSS Grid/Flexbox). Output: `.maildesigner` (JSON) + export HTML / copia appunti.

## Regole operative airtight (non derogabili)
1. **Prima di ogni modifica al codice**: `serena get_symbols_overview` sul file, poi `serena find_symbol` e `serena find_referencing_symbols` per l'impatto. Nessuna eccezione.
2. **Ogni fase che tocca l'UI**: `unslop_audit` prima, `unslop_refactor_plan` dopo il refactor.
3. **Dopo ogni implementazione**: `team-qa` esegue test e review prima di chiudere la fase. Nessuna fase chiusa senza via libera scritto di `team-qa`.
4. **Nessuna frase vaga**: ogni criterio di accettazione è numerico o binario (passa/non passa). "Migliorato", "adeguato", "principale" sono proibiti.
5. **Nessun test eliminato o indebolito per far passare la build**. Nessun segreto o dato sensibile in test/log.
6. **Ogni bug corretto**: regression test che prima falliva (red) e poi passa (green).
7. **Test stabili**: no flaky test, no dipendenza da rete reale se evitabile.

---

## Tabella fasi

| # | Fase | Cosa (checklist obbligatoria) | Agente principale | Supporto | Strumenti obbligatori | Criterio di accettazione (numerico/binario) | Dipendenze |
|---|------|------------------------------|-------------------|----------|----------------------|--------------------------------------------|------------|
| 1 | Setup, documenti, Serena | Attivare progetto Serena; creare `DOCS/`; spostare `lookout_master.md`, `lookout_tech.md`, `lookout_uiux.md` in `DOCS/`; creare `DOCS/acceptance-criteria-v1.md` con 8-10 criteri testabili (binari); verificare Serena leggibile. | team-planner | team-architect | Serena `activate_project`; `serena get_symbols_overview` su file test | `DOCS/` contiene i 3 `lookout_*.md` + `plan.md` + `acceptance-criteria-v1.md`; piano presente; `serena get_symbols_overview` su file di test restituisce output senza errore | — |
| 2 | Analisi requisiti e architettura leggera | Estrarre requisiti dai 3 file `lookout_*.md` in `DOCS/`; produrre `DOCS/brief-operativo.md`, `DOCS/architettura-leggera.md` (componenti, confini, flusso dati, stack candidato, vincoli NFR, ipotesi da validare), `DOCS/rischi-assunzioni.md` (≥5 rischi con mitigazione esplicita). | team-planner | team-architect | Serena `find_symbol` sui doc; estrazione concetti | 3 file deliverable presenti; architettura ha componenti, flusso dati, stack, NFR, ipotesi; ≥5 rischi documentati con mitigazione | 1 |
| 3 | Design system e wireframe UI/UX | Definire design token in `DOCS/design-system.md` + `DOCS/design-tokens.css` (colori, tipografia, spacing, radius, ombre); wireframe 6 schermate in `DOCS/wireframes/` (Schermata iniziale, Layout principale con Menu/Toolbar/Canvas, Toolbox, Proprietà, Layers, Safe Outlook); flussi 8 step in `DOCS/flussi-utente.md`; `unslop_extract_dna` da reference visivi; esito formale in `DOCS/REVIEW-LOG.md`. | team-uiux | team-planner, team-architect | Unslop `unslop_audit`/`unslop_refactor_plan` su token CSS (unico artefatto auditabile); Serena su doc | `design-system.md` + `design-tokens.css` + 6 wireframe + 8 flussi presenti; `unslop_audit` su CSS eseguito con score registrato; `team-qa` review PASS registrata in `REVIEW-LOG.md` | 2 |
| 4 | Setup stack tecnologico | Inizializzare Vite + React 18 + TypeScript strict + Zustand + React-Konva; ESLint (airbnb-typescript), Prettier, Vitest, Playwright, Husky pre-commit, GitHub Actions CI; struttura cartelle `src/{components,hooks,store,utils,compiler,types}` da TECH. | team-frontend | typescript-pro | Serena verifica struttura simboli/cartelle; skill `coding-standards` | `tsc --noEmit` clean; `npm run lint` clean; test unitari passano; CI verde; dev server avviato | 3 |
| 5 | Motore canvas e selezione | Canvas React-Konva; drag&drop; zoom/pan; selezione singola e multi (Shift, drag rectangle); bounding box resize/rotate; layers z-index/lock/visibility; undo/redo Command Pattern (100 operazioni); gesture touch/pen; benchmark FPS automatizzato 100 elementi 30s; memory leak detection; test visivi regressione canvas. | team-frontend | — | Serena `find_symbol`/`find_referencing_symbols` prima di ogni modifica | Benchmark ≥55 FPS mediani su 100 elementi per 30s; zero memory leak rilevato; selezione, move, resize, rotazione, undo/redo, gesture funzionanti; test visivi regressione passano | 4 |
| 6 | Libreria elementi, toolbox, proprietà | Toolbox (testo, forme, poligoni, frecce, banner, stelle, business, callout, media, email CTA/divider/spacer); elementi TEXT/IMAGE/SHAPE/BUTTON/DIVIDER/GROUP/CONTAINER; pannello proprietà Design/Layout/Effects/Advanced **mappate 1:1 a inline CSS Outlook-safe**; preset JSON versionato; container annidamento: warning UI oltre **4** livelli, hard cap **10**. | team-frontend | — | Serena tracciare dipendenze componenti | Tutti gli elementi trascinabili e configurabili; proprietà mappate 1:1; preset salvabili/ricaricabili con versione; container con figli; warning UI oltre 4 livelli, blocco oltre 10 | 5 |
| 7 | Asset library e salvataggio progetti | Upload immagini/SVG/GIF; libreria asset locale **deduplicata per hash SHA-256**; persistenza `.maildesigner` JSON su IndexedDB (schema versionato, migrazioni idb) con fallback LocalStorage atomico; lock concorrenza BroadcastChannel; autosave 30s o **dirty flag + soglia 500 caratteri/proprietà modificate**; cleanup asset orfani; apri/salva/salva con nome. | team-data | database-architect | Serena simboli storage | Progetto ricaricabile; migrazione IndexedDB testata; asset upload + deduplicazione; conflitto multi-tab gestito; autosave per soglia definita; file < 20 MB; asset orfani puliti | 4, 6 |
| 8 | Outlook Compiler e Safe Validator | Pipeline testabile in step isolati: Canvas JSON → **LayoutTreeBuilder** → **EmailLayoutTreeBuilder** → **HtmlBuilder** → **VmlFallback** → HTML Outlook Safe; whitelist tag/attributi CSS Outlook (allegato doc); solo Table Layout, Inline CSS, VML per background/bordi arrotondati; niente CSS Grid/Flexbox/Position Fixed; renderer testo/immagine/bottone; **Safe Outlook Validator** output per elemento `{type, code, message, fixHint}` + esito globale SAFE/PARTIAL/UNSAFE; preview editor e **preview simulato via iframe con CSS Outlook-specifico**; export HTML con **doctype HTML5 + conditional comments `<!--[if mso]>`**; copia appunti. | team-backend | team-frontend (UI export/preview) | Serena simboli compiler; Unslop validazione visuale output | Export HTML apribile in Outlook senza rotture; validator report per elemento + esito globale; preview Editor | Outlook confrontabile; conditional comments presenti; whitelist rispettata | 6, 7 |
| 9 | QA, test e review Unslop | Suite obbligatorie: unit (Command Pattern undo/redo, validatore SAFE/PARTIAL/UNSAFE), integration (salvataggio `.maildesigner` + autosave, pipeline export), e2e (flusso 8 step + export→apertura Outlook di test). Test prestazioni con protocollo: ≥55 FPS mediani (target 60 p95) con 100+ elementi su hardware target dichiarato; salvataggio < 1s; export < 2s. **Regression test obbligatorio per ogni bug corretto (prima red, poi green)**. Review codice per logica/sicurezza/performance/manutenibilità; test stabili (no flaky, no rete reale). Unslop `unslop_audit` finale + `unslop_refactor_plan`; Serena verifica fix. | team-qa | tdd-orchestrator, debugger, error-detective, code-reviewer | Unslop audit+refactor plan; Serena verifica fix | 0 blocker/critical aperti; high solo con deroga scritta CTO; suite obbligatorie verdi + copertura minima definita; 0 test flaky; regression test presente per ogni bug; punteggio Unslop finale ≥ 95/100 e ≥ baseline misurato (nessuna regressione); review approvata | 8 |
| 10 | Release, sicurezza, gate finale | Audit sicurezza (skill `security`) con esito per severità; build produzione; soglie gate: bundle ≤ 5 MB gzipped, memoria ≤ 200 MB heap, tempo avvio ≤ 3s cold; **ri-validazione export HTML post-build (deve restare SAFE)**; observability: log errori + metriche base; gate go/no-go con piano di fallback; changelog/release notes. | team-security-release | team-finalize | Serena verifica ultimi simboli critici | Build produzione OK; 0 finding sicurezza blocker/critical; high con mitigazione approvata; soglie dimensione/memoria/tempo rispettate; export post-build SAFE; gate go/no-go esitato; changelog presente | 9 |

---

## Definition of Done (globale, airtight)

Un task/fase è finito quando:

1. Criterio di accettazione della fase soddisfatto (numerico/binario, non interpretato);
2. Suite obbligatorie verdi + copertura minima raggiunta; 0 test flaky;
3. `team-qa` ha fatto **review E test** per i flussi critici (non "o");
4. 0 finding di sicurezza blocker/critical; finding high con piano di mitigazione approvato;
5. Ogni bug corretto ha un regression test che falliva e ora passa;
6. Nessun test eliminato o indebolito per far passare la build; nessun segreto/dato sensibile in test/log;
7. L'utente sa come provarlo e cosa è cambiato (changelog/release notes presente).

---

## Verifica per fase (comandi indicativi, non opzionali)

- Fase 1: `serena get_symbols_overview` su file test; `ls DOCS/` conferma i 3 `lookout_*.md` + `plan.md` + `acceptance-criteria-v1.md`
- Fase 2: 3 file markdown presenti in `DOCS/`; lista rischi ≥ 5
- Fase 3: `DOCS/design-system.md` + `DOCS/design-tokens.css` + `DOCS/wireframes/` + `DOCS/flussi-utente.md`; `unslop_audit` su CSS eseguito; `team-qa` review PASS in `REVIEW-LOG.md`
- Fase 4: `npm run build`, `tsc --noEmit`, `npm run lint`, `npm run test`, CI verde
- Fase 5: benchmark script FPS ≥55 su 100 elementi/30s; zero leak; test visivi regressione passano
- Fase 6: mapping proprietà→inline CSS documentato; preset versione; warning annidamento >4
- Fase 7: migrazione IndexedDB testata; deduplicazione SHA-256 attiva; conflitto multi-tab gestito
- Fase 8: export HTML con doctype + conditional comments MSO; validator output per elemento; preview simulato iframe
- Fase 9: suite completa (unit+integration+e2e) verde; audit Unslop finale; assenza flaky; regression test per ogni bug
- Fase 10: build produzione OK; audit sicurezza per severità; soglie bundle/memoria/tempo; ri-validazione export SAFE; go/no-go esitato

---

## Protezioni stupid-ai-proof (divieti espliciti)

- **Proibito**: usare CSS Grid, Flexbox, Position Fixed in output HTML (fase 8).
- **Proibito**: saltare Serena prima di modificare un simbolo (tutte le fasi di codice).
- **Proibito**: chiudere una fase senza via libera scritto di `team-qa` (tutte le fasi).
- **Proibito**: eliminare o indebolire test per far passare la build (fase 9-10).
- **Proibito**: inserire segreti o dati sensibili in test/log (fase 9-10).
- **Proibito**: dichiarare "principali" i test senza elenco obbligatorio (fase 9).
- **Proibito**: usare frasi vaghe ("migliorato", "adeguato", "principale") nei criteri di accettazione (tutte le fasi).

---

## Agenti non applicabili

- `team-mobile`: non usato (target desktop/web, non Android).
- `team-finalize`: ridefinito come gate di release generico, non Play Store specifico.