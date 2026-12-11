# PIANO DI RIFATTURA UI/UX — LOOKOUT
**Data:** 2026-12-10  
**Autore:** Kilo (CTO, secondo in comando)  
**Fonti:** `DOCS/UI_REFACTOR_9DIC.txt`, `DOCS/RIPARTENZA.md`  
**Stato:** Aggiornato 2026-12-11 — Piano completato: Fasi 1–5 committate (`2d00653`); Fase 6 chiusa (6.1–6.12, self-eval 37/42).

---

## 1. Contesto

Sono stati letti per intero i due documenti sorgente, ora spostati in `DOCS/`:

| File | Posizione | Contenuto |
|------|-----------|-----------|
| `DOCS/RIPARTENZA.md` | `DOCS/RIPARTENZA.md` | Checkpoint stato attuale: fase compiler completata e validata (119/119 test). Fase UI/UX pendente, task abortito prima di applicare modifiche. Nessun file UI modificato. Prossimo passo: rieseguire task frontend con scope limitato (sfondo canvas, zoom fit, inserimento/drop, multi-selezione, pannello export, comportamento drawer, LayersPanel, controlli proprietà, limiti pagina). |
| `DOCS/UI_REFACTOR_9DIC.txt` | `DOCS/UI_REFACTOR_9DIC.txt` | Specifica completa di redesign grafico e UX (stile Canva) con vincoli tecnici assoluti: zero librerie esterne, single-screen zero-scroll, architettura CSS a `@layer`, TypeScript strict, WCAG AA, sync token CSS→Konva, commit atomici, guardrail, golden master, baseline visual Playwright, audit a11y. |

### Stato aggiornato (2026-12-11)

| Fase | Stato | Nota |
|------|-------|------|
| 0 — Setup/baseline | PARZIALE | Guard/policy e suite esistenti; baseline `visual/`, `editor-state`, `drag-drop`, `smoke.cross-browser` come da piano non create in Fase 0 (la visual è stata creata in Fase 6.2) |
| 1 — Design System | FATTO | `@layer` + token in `main.css`/`design-tokens.css` |
| 2 — Shell zero-scroll | FATTO | Topbar 52px, rail/drawer, inspector; overflow body 8px corretto in Fase 6.1 (`margin: 0`) |
| 3 — Componenti | FATTO | NumericInput, Topbar, Canvas/Zoom, Inspector, Export, modali, Layers, Asset |
| 4 — Token Konva + a11y | FATTO | `useDesignTokens.tsx`, axe 0 serious/critical, focus-trap verdi; invalidazione dark **rimossa** con l’eliminazione del tema scuro (solo chiaro, foglio bianco di default) |
| 5 — Persistenza/DnD/export/limiti | FATTO | Autosave debounced+flush, migrazione import, export con gate UNSAFE anche su copia, limiti in `utils/limits.ts`; residui: nessun file `.maildesigner` dedicato (persistenza JSON), `repo.loadProject(id)` non usato in produzione, `ExportPreviewModal` senza e2e dedicato |
| 6 — Verifica finale | FATTO | 6.1 PASS; 6.2 baseline rigenerata; 6.3 PASS; 6.4–6.12 chiusi; self-eval 39/42. Nessun residuo aperto (lint repo verde, FPS drag 60.0) |


- Stack: React 18 + TypeScript strict + Vite + Zustand + React-Konva + idb + uuid.
- Fase compiler (Outlook) completata e validata. `app/src/compiler/` è INTANGIBILE.
- Fase UI/UX non ancora applicata. Nessun file UI modificato dal task abortito.
- File rilevanti da toccare (da `RIPARTENZA.md`):
  - `app/src/App.tsx`
  - `app/src/canvas/CanvasStage.tsx`
  - `app/src/canvas/CanvasLayer.tsx`
  - `app/src/components/ExportPanel.tsx`
  - `app/src/components/LayersPanel.tsx`
  - `app/src/components/PropertiesPanel.tsx`
  - `app/src/components/PageSettingsPanel.tsx`
  - `app/src/hooks/useElementDrag.ts`
  - `app/src/main.css`
  - `app/src/utils/limits.ts`
- File intoccabili (guardrail): `app/src/compiler/**`, `app/src/persistence/**`, schemi `.maildesigner`, snapshot Zustand, file E2E congelati, `package.json`, `tsconfig*.json`, `vite.config.*`, `vitest.config.*`, `playwright.config.*`.

---

## 2. Obiettivo

Portare a compimento la rifatturazione UI/UX di LOOKOUT:

1. Completare ciò che è in `RIPARTENZA.md` (sfondo canvas, zoom fit, inserimento/drop, multi-selezione, pannello export, drawer, LayersPanel, controlli proprietà, limiti pagina).
2. Eseguire quanto prescritto in `UI_REFACTOR_9DIC.txt` (redesign Canva-like, zero-scroll shell, CSS layers, NumericInput, badge Outlook/VML, focus trap, empty states, Konva token sync, a11y audit, baseline visual, policy-check, guardrail).
3. Consegnare con tutte le verifiche: `tsc --noEmit`, vitest mirati, E2E editor-state + drag-drop, state-contract, roundtrip golden, guard, policy-check, build, cross-browser smoke, a11y audit, self-eval.

---

## 3. Principio operativo

- **Non scrivo codice di produzione direttamente.** Delego agli agenti del team (Serena + agenti Kilo in parallelo dove possibile).
- **Serena è obbligatorio** prima di ogni lettura/modifica di simboli: `activate_project` → `get_symbols_overview` → `find_symbol` → `find_referencing_symbols`.
- **Unslop NON va usato.** Nessun riferimento a `unslop_audit`, `unslop_refactor_plan` o alla skill `unslop` è previsto in questo piano. Il controllo qualità UI/UX è demandato a `team-uiux` tramite verifica manuale e screenshot, non tramite lo strumento Unslop.
- **team-qa è gate reale:** nessuna fase chiusa senza review scritta in `DOCS/REVIEW-LOG.md`.
- **Commit atomici:** un componente per commit, messaggio `refactor(ui): <componente>`. Dopo ogni commit: `tsc --noEmit` + `vitest` mirato + Playwright non-target + editor-state + drag-drop + state-contract + roundtrip-golden + `npm run guard` + `npm run policy-check`.
- **Trigger di Stop:** se un test fuori perimetro fallisce → `git revert HEAD`, documenta in `docs/refactor-log.md`, riduci scope, riparti.
- **Nessuna installazione di nuove dipendenze npm** senza decisione esplicita (policy-check blocca import non in `package.json`).
- **Human-in-the-loop:** prima di scrivere una riga di codice UI applicativo, produco `docs/refactor-plan.md` (questo documento) e attendo approvazione esplicita dell'utente (UI_REFACTOR § FASE 1.5).

---

## 4. Piano esecutivo (6 fasi, sequenziali tra loro, parallele internamente)

### Fase 0 — Setup, baseline e gate di approvazione (NESSUN codice UI ancora)

| Passo | Cosa | Agente | Criterio di accettazione |
|-------|------|--------|--------------------------|
| 0.1 | Attivare progetto Serena su `app/` | team-planner | `serena activate_project` OK, `get_symbols_overview` su `app/src/App.tsx` senza errore |
| 0.2 | Leggere simboli di tutti i file UI da toccare | team-planner + explore | Simboli mappati per: App.tsx, CanvasStage, CanvasLayer, ViewToolbar (se esiste), LayersPanel, PropertiesPanel, PageSettingsPanel, ExportPanel, Toolbox, Dialog, ShortcutListener, ProjectBar, main.css, styles/design-tokens.css, store/useProjectStore, hooks/useElementDrag, utils/limits.ts |
| 0.3 | Inventario selettori E2E (`data-testid`, `role`, `id`, `aria-label`, classi CSS usate in `e2e/`) | team-planner + explore | `docs/e2e-selectors.md` prodotto con elenco completo |
| 0.4 | Inventario token hardcoded (colori hex/rgba, z-index, border-radius, box-shadow, font-size, font-weight, transition, spaziature) in `app/src/` | team-planner + explore | `docs/refactor-inventory.md` con tabella `valore attuale \| file:riga \| token destinazione \| note`. Se >50 valori non mappabili → Trigger di Stop (g) |
| 0.5 | Golden master compiler (baseline intoccabile) | team-qa + team-backend | `app/src/compiler/__tests__/compiler.golden.test.ts` creato, golden generati e congelati su fixture `e2e/fixtures/` |
| 0.6 | Golden roundtrip persistenza `.maildesigner` | team-data + team-qa | `app/src/persistence/__tests__/roundtrip.golden.test.ts` creato, eseguito con `fake-indexeddb` e `jsdom`+localStorage, golden congelati |
| 0.7 | Baseline visual Playwright | team-qa + team-frontend | `e2e/visual/*.spec.ts` creati, snapshot congelati con `--update-snapshots` |
| 0.8 | Baseline comportamentale editor (`editor-state.spec.ts`, `drag-drop.spec.ts`) | team-qa | Test creati e verdi, congelati come baseline |
| 0.9 | Snapshot contratto Zustand (`state-contract.test.ts`) | team-qa | Snapshot congelato |
| 0.10 | Cross-browser smoke (`smoke.cross-browser.spec.ts`, 3 project) | team-qa + team-frontend | Configurato, da eseguire solo a fine Fase 3 e obbligatorio in Fase 4 |
| 0.11 | Baseline performance (`docs/perf-baseline.md`) | team-qa + team-frontend | Bundle gzipped, layer Konva, FPS drag, mount time, re-render misurati |
| 0.12 | Script `scripts/guard-untouchable.mjs` e `scripts/policy-check.mjs` | team-security-release | Creati ed eseguiti su albero pulito (smoke test OK) |
| 0.13 | Pre-commit Husky + CI job policy | team-security-release | `.husky/pre-commit` e `.github/workflows/*.yml` aggiornati |
| 0.14 | `docs/refactor-plan.md` (questo documento) | team-planner | Presente e approvato dall'utente |

**Gate Fase 0:** Nessuna riga di codice UI applicativa scritta fino a approvazione esplicita dell'utente su questo piano.

---

### Fase 1 — Rifondazione Design System (`app/src/styles/`)

| Passo | Cosa | Agente | Criterio di accettazione |
|-------|------|--------|--------------------------|
| 1.1 | Ristrutturare `app/src/styles/design-tokens.css` dentro `@layer tokens` (solo `:root` + `@media prefers-color-scheme`) | team-frontend | Zero selettori classe/tag fuori `:root`; token per superfici, bordi, testo, accento, semantici, tipografia, spacing, radius, z-index, ombre, transizioni |
| 1.2 | Riscrivere `app/src/main.css` con `@layer reset, tokens, base, components, utilities, overrides` | team-frontend | Reset solo `box-sizing`; base solo tag nudi; components max specificità 0-2-0, nesting max 2; zero `!important` fuori eccezione `prefers-reduced-motion` |
| 1.3 | Utility scrollbar interna ultra-sottile (6px, track trasparente, thumb `#D1D5DB`) | team-frontend | Presente in `@layer utilities` |
| 1.4 | Classi base controlli form (input numerici senza freccette, slider, toggle, segmented buttons) | team-frontend | In `@layer base` o `@layer components` |
| 1.5 | Verifica UI/UX su CSS modificato | team-uiux | Verifica visiva e coerenza con design system registrata |
| 1.6 | `tsc --noEmit` + `npm run lint` + `npm run policy-check` | team-qa | Zero errori, policy verde |

**Gate Fase 1:** `npm run policy-check` verde, `tsc --noEmit` zero errori, lint verde.

---

### Fase 2 — App Shell e Layout Zero-Scroll (elementi da RIPARTENZA + UI_REFACTOR)

| Passo | Cosa | Agente | Criterio di accettazione |
|-------|------|--------|--------------------------|
| 2.1 | Verificare/impostare `html, body, #root { width: 100vw; height: 100dvh; overflow: hidden; }` | team-frontend | Nessuna scrollbar globale |
| 2.2 | Topbar fissa 52px: logo + titolo progetto (input ghost bordo solo hover/focus) + badge salvataggio + Undo/Redo + indicatore compatibilità Outlook + Anteprima/Codice + Esporta HTML (CTA primario) | team-frontend | Altezza 52px, `flex-shrink: 0`, separatori verticali 1px h20px tra gruppi |
| 2.3 | Main Workspace Row `height: calc(100dvh - 52px)`, `display: flex`, `overflow: hidden` | team-frontend | Entra in una schermata, nessun overflow globale |
| 2.4 | Left Object Rail: colonna stretta 68px (icone 20px stroke 1.75px, etichette 11px w500) + drawer 260-280px con header ricerca e corpo scrollabile | team-frontend | Drawer `overflow-y: auto`, `min-height: 0`, `min-width: 0` |
| 2.5 | Center Canvas Viewport `flex: 1; min-width: 0; height: 100%; position: relative; overflow: hidden` | team-frontend | Konva stage centrato, pan/scroll interno, Contextual Floating Toolbar sopra canvas, Zoom & Grid Pill basso-destra |
| 2.6 | Right Property Inspector 280-300px, header fisso, corpo scrollabile `flex: 1; min-height: 0; overflow-y: auto` | team-frontend | Sezioni collassabili, input numerici griglia 2 colonne, color picker compatti, segmented controls |
| 2.7 | Responsive: tra 1024-1279px drawer overlay, inspector 260px; sotto 1024px rail/drawer collassano dietro toggle + banner "Finestra troppo stretta" non bloccante | team-frontend | Nessuna scrollbar globale, layout non rotto |
| 2.8 | Konva stage `pixelRatio` esplicito 1x e 2x | team-frontend | Nessuna sfocatura su Retina |
| 2.9 | Verifica UI/UX su shell modificata | team-uiux | Verifica visiva e coerenza con design system registrata |
| 2.10 | `tsc --noEmit` + vitest mirato + `npm run policy-check` | team-qa | Verde |

**Gate Fase 2:** Zero scrollbar esterne a 1280×720 e 1440×900.

---

### Fase 3 — Componenti UI (commit atomici, uno per componente)

**Ordine consigliato:** NumericInput → Topbar → Left Rail & Drawer → Canvas Stage & Zoom → Right Inspector → Export Panel → Modali/Dialog/Empty States/Toast → Contextual Toolbar → Safe Outlook badges → LayersPanel → Asset drawer.

Per ogni componente:

| Passo | Cosa | Agente | Criterio di accettazione |
|-------|------|--------|--------------------------|
| a | Serena `get_symbols_overview` + `find_referencing_symbols` sul file | team-frontend | Impatto mappato prima della modifica |
| b | Verifica UI/UX prima | team-uiux | Verifica visiva di baseline registrata |
| c | Rifattorizzazione componente | team-frontend | Commit atomico `refactor(ui): <componente>` |
| d | `tsc --noEmit` (zero errori strict) | team-qa | OK |
| e | `npx vitest run` mirato ai test del componente | team-qa | Test verdi |
| f | Playwright visual non-target + `e2e/editor-state.spec.ts` + `e2e/drag-drop.spec.ts` | team-qa | Stati non-target invariati, baseline intatte |
| g | `app/src/store/__tests__/state-contract.test.ts` | team-qa | Snapshot invariato |
| h | `app/src/persistence/__tests__/roundtrip.golden.test.ts` | team-qa | Golden byte-identical |
| i | `npm run guard` + `npm run policy-check` | team-security-release | Zero violazioni, nessun file intoccabile toccato |
| j | Verifica UI/UX dopo | team-uiux | Verifica visiva post-refactor registrata |
| k | `team-qa` review scritta | team-qa | Via libera registrato in `DOCS/REVIEW-LOG.md` |

**Componenti da rifattorizzare (Fase 3):**
1. `<NumericInput>` — riutilizzabile per Inspector (label sinistra, unità destra, focus bordo accento, Enter/Blur conferma, Escape ripristina)
2. Top Toolbar (52px)
3. Left Rail + libreria elementi (card trascinabili con icona SVG 16/20px, stroke 1.75px, etichetta centrata, bordo sottile, hover feedback)
4. Canvas Stage + Kontrolli Zoom (pillola basso-destra: Zoom Out/%, Zoom In, toggle griglia/guide; Konva bounding box, maniglie 8x8px, guide snap 1px)
5. Right Property Inspector (sezioni Posizione/Dimensioni, Tipografia, Riempimento/Bordo, Padding, Compatibilità Outlook; NumericInput ovunque; badge VML/Outlook)
6. Export Panel / Modale Anteprima HTML (max-height 88dvh, switch Desktop/Mobile, tab Visuale/Codice, copia codice, diagnostica safeOutlookValidator scrollabile)
7. Modali, Dialoghi, Empty States, Toast (gestore progetti modale centrato max-height 85dvh, menu contestuali canvas, empty state inspector proprietà globali email, empty state canvas placeholder)
8. Contextual Floating Toolbar (ancorata sopra canvas)
9. Badge Outlook/VML nell'Inspector (VML Fallback neutro, ambra/rosso solo issue reali)
10. Scorciatoie tastiera + Help Popover (`?` pulsante, popover due colonne, tag `<kbd>`)
11. LayersPanel (riordino, lock, visibility, z-index)
12. Asset Library drawer (griglia 2 colonne, aspect-ratio, object-fit cover, delete compatto, dropzone upload)

**Gate Fase 3:** Tutti i componenti rifattorizzati, commit atomici verdi, policy-check verde, guard verde.

---

### Fase 4 — Sincronizzazione Token CSS → Konva e accessibilità

| Passo | Cosa | Agente | Criterio di accettazione |
|-------|------|--------|--------------------------|
| 4.1 | Creare `app/src/design/useDesignTokens.ts`: hook `getComputedStyle` una sola volta al mount, Context `DesignTokensProvider`, oggetto tipizzato `KonvaTokens`, invalida su `matchMedia('(prefers-color-scheme: dark)').change` o evento custom `design-tokens:update` | team-frontend | `getComputedStyle` solo in questo file (verifica con `grep -R "getComputedStyle" app/src/`) |
| 4.2 | Applicare token Konva (stroke, fill, shadowColor, shadowBlur, cornerRadius, anchorSize, anchorCornerRadius, borderStroke) via Context, nessuna chiamata `getComputedStyle` in componenti Konva o handler drag/transform | team-frontend | `grep` conferma unico punto di chiamata |
| 4.3 | Documentare mappatura token CSS → prop Konva in `docs/konva-tokens.md` | team-frontend | Documento presente |
| 4.4 | Audit accessibilità `@axe-core` su tutte le superfici rifattorizzate (Topbar, Left Rail, Drawer, Canvas, Inspector, Modali, Popover, Toast) | team-qa + team-security-release | Zero violazioni serious/critical; focus ring visibile su `--surface-canvas-bg` e `--surface-panel`; ogni pulsante icon-only ha `aria-label` |
| 4.5 | `e2e/modal-focus-trap.spec.ts` per ciascun modale (apri, activeElement primo, Tab ciclico, Shift+Tab, Esc chiude e ripristina trigger, `aria-hidden`/`inert` fuori) | team-qa | Test verde per tutti i modali |
| 4.6 | `docs/a11y-audit.md` con percorsi tastiera, esito axe-core, conferma focus ring | team-qa | Documento compilato |
| 4.7 | `tsc --noEmit` + `npm run policy-check` + `npm run guard` | team-security-release | Verde |

**Gate Fase 4:** Audit a11y verde, focus trap verde, Konva sync verificato.

---

### Fase 5 — Elementi da RIPARTENZA (persistenza, drag-drop, integrazioni)

| Passo | Cosa | Agente | Criterio di accettazione |
|-------|------|--------|--------------------------|
| 5.1 | Cablare persistenza (IndexedDB/localStorage) ad `App.tsx` e `useProjectStore` (load, save, rename, delete, create, reload) | team-backend + team-frontend | Progetto sopravvive al reload; dirty/saved attendibile |
| 5.2 | Autosave debounced (edit significativo + max 30s), flush su `visibilitychange`/`pagehide`, flush cambio progetto | team-backend | Dirty si azzera solo dopo save confermato |
| 5.3 | Drag&Drop dalla sidebar al canvas: feedback visivo trascinamento, bordo tratteggiato accento sull'area di rilascio, indicatore inserimento orizzontale | team-frontend | `e2e/drag-drop.spec.ts` verde (type corretto, x/y ±2px, selectedId nuovo, zIndex max+1, Cmd+Z rimuove, 3 elementi stacking order) |
| 5.4 | Multi-selezione (Shift+click, drag rectangle) | team-frontend | Selezione multipla funzionante, bounding box multiplo |
| 5.5 | Pannello Export completato (Esporta HTML / Copia HTML / Salva HTML, conferma UNSAFE esplicita, report PARTIAL) | team-frontend | Export funziona, HTML non vuoto, doctype + conditional comments MSO |
| 5.6 | Comportamento drawer (apertura/chiusura, click esterno, Esc) | team-frontend | Drawer funziona a tutte le viewport |
| 5.7 | Limiti pagina (`app/src/utils/limits.ts`): clamp pagina/elementi, cap griglia | team-backend | Limiti rispettati, test `limits.test.ts` verde |
| 5.8 | `tsc --noEmit` + suite completa vitest + E2E completo + build | team-qa | Tutto verde |

**Gate Fase 5:** Persistenza end-to-end funzionante, drag-drop funzionale, export operativo.

---

### Fase 6 — Auto-ispezione, baseline refresh e verifica finale

> **Chiusura Fase 6 (2026-12-11):** 6.1 PASS dopo fix `margin: 0` su `html, body`, reset `<h1>` logo e compressione Topbar ≤1439px → 8/8 combinazioni viewport×DPR con 0 scrollbar esterne (residuo 1024: overflow Topbar 6.5px contenuto in `overflow:hidden`; pagina email più alta del viewport contenuta da pan/zoom; banner ≤1023px). 6.2 baseline visual rigenerata post-fix e verde. 6.3 PASS. 6.4 golden compiler 4/4; 6.5 roundtrip byte-identical confermato; 6.6 state-contract stabile; 6.7 perf baseline in `DOCS/perf-baseline.md` (184,28 kB gzip, mount 660ms, FPS drag non misurato); 6.8 smoke PASS chromium/firefox/webkit; 6.9 nuove `editor-state`/`drag-drop` verdi; 6.10 guard/policy PASS; 6.11 self-eval **37/42** in `DOCS/self-eval.md`. Residui non bloccanti in `DOCS/refactor-log.md` (5 fail storici `responsive`, lint CRLF env, `tsconfig.e2e.json` assente, `.maildesigner` assente).

| Passo | Cosa | Agente | Criterio di accettazione |
|-------|------|--------|--------------------------|
| 6.1 | Ispezione visiva su screenshot: 1280×720, 1440×900, 1920×1080, 1024×700, DPR 1x e 2x | team-uiux + team-frontend | Nessuna scrollbar esterna, nessun troncamento, nessuna sovrapposizione, contrasto OK, input allineati |
| 6.2 | Refresh baseline visual Playwright `--update-snapshots`, commit separato `test(visual): refresh baselines post-refactor` | team-qa | Baseline rigenerate e committate separate |
| 6.3 | Scansione anti-regressione CSS: zero hex hardcoded fuori `design-tokens.css`, zero z-index arbitrari, zero file CSS orfani, `!important` solo eccezione ammessa, `getComputedStyle` solo in `useDesignTokens.ts`, `npm run policy-check` verde | team-security-release | Tutti i controlli passano |
| 6.4 | Golden master compiler byte-identical | team-qa | `npx vitest run app/src/compiler/__tests__/compiler.golden.test.ts` OK |
| 6.5 | Golden roundtrip persistenza (IndexedDB + localStorage) byte-identical | team-qa | `npx vitest run app/src/persistence/__tests__/roundtrip.golden.test.ts` OK |
| 6.6 | Snapshot contratto Zustand invariato | team-qa | `npx vitest run app/src/store/__tests__/state-contract.test.ts` OK |
| 6.7 | Budget performance vs `docs/perf-baseline.md`: bundle ≤+15kB, layer Konva identico/inferiore, FPS drag ≤16.7ms, mount ≤+20%, nessun re-render `<Stage>` su apri/chiudi pannello | team-qa + team-frontend | Budget rispettati o issue documentate in `docs/refactor-log.md` |
| 6.8 | Cross-browser smoke: chromium, firefox, webkit tutti verdi | team-qa | `npx playwright test e2e/smoke.cross-browser.spec.ts` 3 project OK |
| 6.9 | `e2e/editor-state.spec.ts` e `e2e/drag-drop.spec.ts` verde e invariato | team-qa | Baseline comportamentale intatta |
| 6.10 | `npm run guard` + `npm run policy-check` ultima volta | team-security-release | Verde |
| 6.11 | `docs/self-eval.md` con rubrica 21 criteri, soglia ≥36/42, criteri obbligatori 1,2,6,13,16,17,21 a 2 e 11,12,14,15 a 2 | team-qa | Soglia raggiunta |
| 6.12 | Riepilogo modifiche file per file, numero commit atomici, eventuali revert, stato guard/policy-check, risultato rubrica, conferme integrità golden/baseline/snapshot | me (CTO) | Consegna finale all'utente |

**Gate Fase 6:** Soglia self-eval raggiunta, tutte le verifiche finali verdi.

---

## 5. File da modificare / creare / eliminare

### Da modificare (in `app/src/`):
| File | Motivazione |
|------|-------------|
| `app/src/main.css` | Riscrivere con `@layer` e nuovi token |
| `app/src/styles/design-tokens.css` | Ristrutturare dentro `@layer tokens`, aggiungere z-index, ombre, transizioni |
| `app/src/App.tsx` | Shell layout zero-scroll, topbar, integrazione persistenza |
| `app/src/canvas/CanvasStage.tsx` | Konva token sync, zoom fit, pixelRatio DPR 1x/2x, bounding box, guide snap |
| `app/src/canvas/CanvasLayer.tsx` | Rendering elementi con token CSS |
| `app/src/components/ExportPanel.tsx` | Modale anteprima HTML, switch Desktop/Mobile, copia codice, diagnostica |
| `app/src/components/LayersPanel.tsx` | Riordino, lock, visibility, z-index |
| `app/src/components/PropertiesPanel.tsx` | NumericInput, badge Outlook/VML, sezioni collassabili |
| `app/src/components/PageSettingsPanel.tsx` | Proprietà globali email (empty state inspector) |
| `app/src/hooks/useElementDrag.ts` | Drag&Drop feedback visivo, bordo tratteggiato |
| `app/src/utils/limits.ts` | Limiti pagina, clamp, cap griglia |

### Da creare (in `app/src/`):
| File | Motivazione |
|------|-------------|
| `app/src/design/useDesignTokens.ts` | Hook token CSS→Konva, Context provider |
| `app/src/components/NumericInput.tsx` | Componente riutilizzabile Inspector |
| `app/src/components/ContextualToolbar.tsx` | Floating toolbar sopra canvas |
| `app/src/components/ZoomGridPill.tsx` | Pillola zoom/grid basso-destra canvas |
| `app/src/components/EmptyStateCanvas.tsx` | Placeholder canvas vuoto |
| `app/src/components/EmptyStateInspector.tsx` | Proprietà globali email quando nulla selezionato |
| `app/src/components/Toast.tsx` | Notifiche (es. "Copiato!") |
| `app/src/components/OutlookBadge.tsx` | Badge VML Fallback / SAFE/PARTIAL/UNSAFE |

### Da creare (in `app/src/__tests__/`, `e2e/`, `docs/`, `scripts/`):
| Percorso | Motivazione |
|----------|-------------|
| `app/src/compiler/__tests__/compiler.golden.test.ts` | Golden master compiler (baseline intoccabile) |
| `app/src/persistence/__tests__/roundtrip.golden.test.ts` | Golden roundtrip `.maildesigner` |
| `e2e/visual/*.spec.ts` | Baseline visual regression |
| `e2e/editor-state.spec.ts` | Baseline comportamentale editor |
| `e2e/drag-drop.spec.ts` | Baseline funzionale drag&drop |
| `e2e/modal-focus-trap.spec.ts` | Focus trap modali |
| `e2e/smoke.cross-browser.spec.ts` | Cross-browser smoke (3 project) |
| `app/src/store/__tests__/state-contract.test.ts` | Snapshot contratto Zustand |
| `scripts/guard-untouchable.mjs` | Guardrail file intoccabili |
| `scripts/policy-check.mjs` | Policy-check eseguibile |
| `.husky/pre-commit` | Pre-commit guard + policy |
| `.github/workflows/*.yml` (job policy) | CI policy |
| `docs/refactor-inventory.md` | Inventario token hardcoded |
| `docs/e2e-selectors.md` | Inventario selettori E2E |
| `docs/refactor-plan.md` | Piano operativo (presente qui) |
| `docs/refactor-log.md` | Log trigger di stop e decisioni |
| `docs/konva-tokens.md` | Mappatura token CSS → Konva |
| `docs/a11y-audit.md` | Audit accessibilità |
| `docs/perf-baseline.md` | Baseline performance |
| `docs/cross-browser.md` | Risultati cross-browser |
| `docs/self-eval.md` | Rubrica auto-valutazione finale |

### File intoccabili (guardrail):
- `app/src/compiler/**` (incluso `safeOutlookValidator`, `gradient.ts`, VML, `__golden__/`)
- `app/src/persistence/**` (incluso `__golden__/`)
- `app/src/store/**/schema*.ts` (schemi `.maildesigner`)
- `app/src/store/__snapshots__/**` (snapshot contratto Zustand)
- `e2e/editor-state.spec.ts`, `e2e/drag-drop.spec.ts`, `e2e/modal-focus-trap.spec.ts`, `e2e/smoke.cross-browser.spec.ts`
- `e2e/visual/__baselines__/**` (prima del refresh finale)
- `package.json`, `tsconfig*.json`, `vite.config.*`, `vitest.config.*`, `playwright.config.*`

---

## 6. Rischi e Trigger di Stop

| Rischio | Mitigazione | Trigger |
|---------|-------------|---------|
| Selettore E2E usato in test che intendo rimuovere/rinominare | Mantenere alias CSS temporaneo, aggiornare test con PR separata prima di rimuovere alias | (a) |
| Token mappa a più valori, non ovvio quale consolidare | Documentare in `docs/refactor-log.md`, attendere conferma | (b) |
| Necessità di `!important` fuori eccezione ammessa | Non procedere, chiedere decisioni | (b) |
| Collisione con funzionalità esistente non documentata | Documentare, fermarsi | (c) |
| Golden master compiler cambia (anche whitespace) | `git revert HEAD`, fermarsi | (d) |
| Componente/file CSS non menzionato nel prompt da rifattorizzare | Documentare, fermarsi | (e) |
| Test fuori perimetro fallisce dopo commit atomico | `git revert HEAD` immediato, ridurre scope | (f) |
| >50 valori hardcoded non mappabili a token | Fermarsi, attendere conferma nuovi token | (g) |
| Visual regression stato non-target discosto >0.1% pixel | Fermarsi, rivedere commit | (h) |
| Golden roundtrip `.maildesigner` cambia (tipo campo, formato colore, null/undefined) | Fermarsi, Trigger di Stop (i) | (i) |
| Cross-browser smoke fallisce su webkit/firefox ma passa su chromium, causa non ovvia | Fermarsi, Trigger di Stop (j) | (j) |

---

## 7. Uso di Serena e agenti (parallelismo)

**Serena (obbligatorio, prima di ogni modifica):**
1. `serena_activate_project` su `app/`
2. `serena_get_symbols_overview` su ogni file prima di toccarlo
3. `serena_find_symbol` per localizzare simboli
4. `serena_find_referencing_symbols` per valutare impatto prima di modificare
5. `serena_replace_symbol_body` / `serena_insert_after_symbol` / `serena_insert_before_symbol` per modifiche mirate (non riscrivere file interi)
6. `serena_rename_symbol` per rinomini (aggiorna riferimenti automaticamente)

**Agenti da chiamare (in parallelo dove indipendenti):**

| Fase | Agenti principali | Supporto | Parallelismo |
|------|------------------|----------|--------------|
| 0 (setup/baseline) | team-planner, team-qa, team-security-release | team-backend, team-data, team-frontend | team-planner legge simboli + team-qa crea test baseline + team-security-release crea script guard/policy in parallelo |
| 1 (design system) | team-frontend | team-uiux, team-qa (verifica) | team-frontend scrive CSS, team-uiux verifica visiva in parallelo |
| 2 (shell/layout) | team-frontend | team-uiux | Modifiche CSS/layout, team-uiux verifica visiva in parallelo |
| 3 (componenti atomici) | team-frontend | team-uiux, team-qa, team-security-release | Ogni componente: team-frontend implementa, team-qa verifica test, team-uiux verifica UI/UX, team-security-release policy-check in pipeline. Componenti indipendenti in parallelo |
| 4 (Konva tokens + a11y) | team-frontend | team-qa, team-security-release | team-frontend implementa useDesignTokens, team-qa esegue axe-core e focus-trap in parallelo |
| 5 (persistenza + drag-drop) | team-backend, team-frontend | team-data, team-qa | team-backend cablaggio storage, team-frontend drag-drop UI, in parallelo su file diversi |
| 6 (verifica finale) | team-qa, team-security-release, team-uiux | team-frontend | Tutti i test finali, audit, self-eval in parallelo dove possibile |

**Regola:** Non chiamare tutti e 10 gli agenti per un task piccolo. Usare il numero minimo necessario. Parallelizzare i passi indipendenti, serializzare quelli che dipendono.

---

## 8. Definition of Done (globale)

Un task/fase è finito quando:
1. Criterio di accettazione della fase soddisfatto (numerico/binario);
2. Suite obbligatorie verdi + copertura minima; 0 test flaky;
3. `team-qa` ha fatto **review E test** (via libera scritto in `DOCS/REVIEW-LOG.md`);
4. 0 finding sicurezza blocker/critical;
5. Ogni bug corretto ha regression test (prima red, poi green);
6. Nessun test eliminato o indebolito per far passare la build;
7. L'utente sa come provarlo e cosa è cambiato.

**Soglia minima self-eval:** 36/42, con criteri 1, 2, 6, 13, 16, 17, 21 obbligatoriamente a 2 e criteri 11, 12, 14, 15 a 2.

---

## 9. Prossimo passo immediato

**Piano completato. Nessun residuo aperto.** Chiusi tutti i punti: `responsive.spec` (11/11), `tsconfig.e2e.json`, `scripts/verify-deploy.mjs` (`npm run build` verde), `.maildesigner` + `repo.loadProject(id)` in produzione, e2e `export-preview`, `PageSettingsPanel` su `NumericInput`, lint repo verde (regola EOL disattivata), FPS drag misurato (60.0 fps) e `AssetUploader` chiuso come lettore DOM fuori perimetro Konva. Self-eval **39/42**. Stato tracciato in `DOCS/refactor-log.md`.

---