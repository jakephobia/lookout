# REFACTOR MASTER — LOOKOUT

> Documento unico di orchestrazione per il refactoring dell'editor LOOKOUT.
> Riscritto il 2026-12-14. Sostituisce `DOCS/REFACTOR-MASTER.md` (rimosso) e, per la parte editor UI, `PIANO-RIFATTURA-UI.md` (resta come storico).
> Esecuzione non avviata: nessun file di codice è stato modificato.

---

## 0. Scheda rapida

| Voce | Valore |
|---|---|
| Repo | `C:\Users\jacop\Proton Drive\jacopodidonato\My files\My files\PROGETTI\Vibe Coding\LOOKOUT` |
| App | `app/` — React 18 + TypeScript strict + Vite + Zustand + react-konva |
| Branch | `master` (tracking `origin/master`) |
| Remote | `https://github.com/jakephobia/lookout.git` |
| Dev server | **http://localhost:5187** (5173 occupata da altra app) |
| Baseline | 34 file di test, **370 test verdi**, typecheck/lint/build/gate CI OK |
| Node/npm | v26.12.1 / 11.20.0 |
| Debito noto | `app/package-lock.json` modificato (allineamento lockfile, `npm ci` era rotto) |
| Fasi | Fase 1 = 9 richieste (W1–W6); Fase 2 = 15 proposte accettate (W7–W19) |

---

## 1. Obiettivo

Rendere l'editor più rapido, coerente e adatto a chi non è tecnico, con un output email affidabile su Outlook.

**Fase 1 (richieste utente):**
1. Toolbox con categorie collassate di default, apribili al click.
2. Toolbar Seleziona/Forma/Testo in una barra orizzontale sopra il pannello sinistro, con controlli contestuali.
3. Color picker completo: spettro/HEX, colori da immagini (libreria + documento), colori già usati nel documento.
4. Rimozione del pannello destro duplicato (Proprietà + Livelli restano solo a sinistra).
5. Controlli grafici (colore, font, weight, allineamento, opacità) al posto dei campi testuali.
6. Rimozione della scritta "Outlook" dall'header.
7. "Anteprima" apre davvero il modal anteprima, con qualità migliorata.
8. Safe Outlook attivo di default sui nuovi progetti.
9. Griglia invisibile a 12 colonne Outlook con snapping e guide durante il drag.

**Fase 2:** le 15 proposte accettate (Sezione 12), da eseguire dopo la chiusura della fase 1.

---

## 2. Decisioni chiuse (fase 1)

| # | Tema | Decisione |
|---|---|---|
| D1 | Anteprima | Apre `ExportPreviewModal` esistente, qualità visiva migliorata |
| D2 | Tool | Ibrido: click = elemento standard; drag = elemento dimensionato dal rettangolo |
| D3 | Toolbar | Orizzontale, sopra tutto il pannello sinistro (rail + drawer) |
| D4 | Controlli contestuali | Colore, dimensione font, allineamento, opacità (solo con 1 selezione) |
| D5 | Pannello sinistro | Aperto di default su "Proprietà e livelli" (desktop) |
| D6 | Toolbox | Tutte le categorie chiuse di default |
| D7 | Colore | Nessun alpha, solo HEX/RGB opachi |
| D8 | Colore da immagini | Libreria asset + immagini nel documento |
| D9 | Colore da elementi | Palette colori usati + contagocce nativo se disponibile |
| D10 | Griglia | 12 colonne Outlook (50 px su 600 px, proporzionale) |
| D11 | Snapping | Toggle "Aggancia" nella pillola zoom, default ON; pillola compatta a icone |
| D12 | Safe Outlook default | Solo nuovi progetti; i salvati conservano il valore |
| D13 | Safe Outlook | Blocca l'export sugli errori bloccanti, messaggi in italiano semplice |
| D14 | Font | Arial, Helvetica, Georgia, Verdana, Tahoma, Times New Roman, Trebuchet MS, Courier New, Segoe UI |
| D15 | Consegna | Commit e push su `master` |

---

## 3. Stato di partenza (baseline verificata il 2026-12-14)

- `npm ci` fallisce sul repo: lockfile disallineato → risolto localmente con `npm install` (`app/package-lock.json` +192 righe, da committare).
- Test: 34 file, 370 test verdi; typecheck pulito; lint 0 warning; build OK.
- Bundle: `main.js` 614 kB raw / 181 kB gzip (warning Vite >500 kB), entro il budget size-check (0,18 MB gzip su 5 MB).
- `npm audit --omit=dev`: 0 vulnerabilità. 14 moderate solo in devDependencies.
- Nota CRLF: su Windows i test riscrivono gli snapshot con LF; se `git status` mostra solo snap modificati senza diff di contenuto, ripristinare con `git checkout -- app/src/__tests__/__snapshots__`.
- `.kilo/` e `.kilocode/` sono tracciati; `.husky/` ignorato.

---

## 4. Contratti congelati

Gli agenti che lavorano in parallelo non inventano API: queste sono vincolanti.

```ts
// app/src/components/ColorPicker.tsx
export interface ColorPickerProps {
  id?: string;
  label?: string;
  value: string;                    // #rrggbb
  onChange: (hex: string) => void;  // emesso solo per hex valido
  disabled?: boolean;
  compact?: boolean;                // solo swatch + chevron (toolbar)
}
export function ColorPicker(props: ColorPickerProps): JSX.Element;
```

```ts
// app/src/store/types.ts — ViewSettings
snapEnabled: boolean;   // default true
// store
toggleSnap: () => void;
```

```ts
// app/src/hooks/useElementDrag.ts
export const DRAW_TYPE = 'application/lookout-draw-tool';
// payload JSON: { tool: 'shape' | 'text'; startClientX: number; startClientY: number }
```

```ts
// app/src/utils/snapping.ts
export const OUTLOOK_COLUMNS = 12;
export function getColumnWidth(pageWidth: number): number;
export function getColumnLines(pageWidth: number): number[];
export function snapElementX(input: {
  x: number; width: number; pageWidth: number; threshold?: number;
}): { x: number; guideX: number | null; snapped: boolean };
// Regole: snap bordo sinistro/destro al confine colonna; niente snap verticale;
// clamp [0, pageWidth - width]; threshold default 6 px.
```

---

## 5. Regole comuni per gli agenti

Ogni brief di workstream include queste regole; non vanno ripetute diversamente.

**Ambiente**
- Windows, PowerShell. Prefissare i comandi con `rtk` (es. `rtk npm run typecheck`).
- Lavorare in `app/` per i comandi npm; percorsi file relativi alla repo.
- Un solo dev server attivo: porta **5187**. Non avviarne altri.

**Vincoli**
- Nessuna nuova dipendenza, nessuna modifica a `package.json` se non esplicitamente previsto.
- Nessun commit: il commit lo fa l'orchestratore a fine onda.
- Nessun colore hex/rgb/hsl nei file `.css` fuori da `design-tokens.css` (`npm run policy-check`).
- Ogni `var(--token)` deve esistere in `src/styles/design-tokens.css` (`npm run tokens:check`).
- `compiler/` si tocca solo nei punti assegnati, con golden test aggiornati intenzionalmente.
- TypeScript strict; nessun `any` nuovo; niente soppressioni lint non motivate.

**Ownership**
- Toccare SOLO i file elencati nella card del workstream.
- Un file ha un solo proprietario per onda. Se serve un file non elencato: fermarsi e segnalare, non modificarlo.
- I file condivisi tra ondate (matrice in Sezione 6.3) non si toccano mai fuori dalla propria onda.

**Verifica minima prima del report**
- `rtk npx tsc --noEmit` nella app.
- Test mirati del workstream con `rtk npx vitest run <file...>`.
- Non lanciare la suite completa: la esegue QA a fine onda.

**Formato del report di ritorno**
1. File toccati (elenco).
2. Comportamento implementato (2–5 righe).
3. Test/comandi eseguiti ed esito.
4. Problemi aperti o deviazioni dall'accettazione.
5. Eventuali test aggiornati e perché.

---

## 6. Mappa di parallelizzazione

### 6.1 Fase 1 — tre ondate

| Onda | Agenti in parallelo | Dipendenze | File condivisi |
|---|---|---|---|
| **1.1** | W3 ColorPicker · W2 Toolbox · W5 Griglia · W6 Export/Preview | Nessuna | Nessuno |
| **1.2** | W1 Shell/Toolbar · W4 Proprietà/PageSettings | W3 completato (file `ColorPicker.tsx` presente) | Nessuno tra i due |
| **1.3** | QA & integrazione (1 agente) | 1.1 + 1.2 | Tutti i test/snapshot |

Perché questa sequenza: W1 e W4 importano `ColorPicker` (contratto congelato) ma il file deve esistere per compilare; W2, W3, W5, W6 non si sovrappongono a nessun altro file.

### 6.2 Fase 2 — sette ondate

| Onda | Agenti in parallelo | Dipendenze | Nota |
|---|---|---|---|
| **2.1** | W7 Icone + design system | Fase 1 chiusa e committata | Da solo: tocca molti componenti |
| **2.2** | W8 Livelli · W10 Format painter · W11 Onboarding · W16 Font fallback · W17 Blocchi Outlook-safe | W7 | Cinque file-set disgiunti |
| **2.3** | W9 Topbar + chrome scuro | W7 | Unico proprietario `main.css`/`design-tokens.css` |
| **2.4** | W12 Autosave/versioni · W13 Export pack | W9 | `App/Topbar/storage` vs `Export*` |
| **2.5** | W14 Pre-flight/guardrail · W15 Gestione progetti | W12 + W13 | `preflight/export` vs `App/progetti/storage` |
| **2.6** | W18 Simulatore Outlook · W19 Budget Gmail | W14 | `ExportPreviewModal` vs `preflight` |
| **2.7** | QA & integrazione | Tutto 2.x | Gate completi |

### 6.3 Matrice dei file contesi (serializzati)

| File | Ordine dei proprietari |
|---|---|
| `app/src/App.tsx` | W1 → W9 → W12 → W15 |
| `app/src/components/Topbar.tsx` | W1 → W9 → W12 |
| `app/src/styles/main.css`, `design-tokens.css` | W9 (esclusivo in fase 2) |
| `app/src/components/ExportPreviewModal.tsx` | W6 → W13 → W14 → W18 |
| `app/src/components/ExportPanel.tsx` | W6 → W13 → W14 → W19 |
| `app/src/store/useProjectStore.ts` | W5 → W10 |
| `app/src/storage/projectRepository.ts`, `migrations.ts`, `types.ts` | W12 → W15 |
| `app/src/compiler/cssRules.ts` | W16 |
| `app/src/compiler/htmlBuilder.ts` | W14 |
| `app/src/components/Toolbox.tsx` | W2 → W7 → W17 |
| `app/src/components/LeftToolbar.tsx` | W1 → W7 → W10 |
| `app/src/components/LayersPanel.tsx` | W8 (dopo W7) |
| `app/src/components/PropertiesPanel.tsx` | W4 → W7 |
| `app/src/components/PageSettingsPanel.tsx` | W4 → W7 → W14 |
| `app/src/components/ZoomGridPill.tsx` | W5 → W7 |
| `app/src/hooks/useElementDrag.ts` | W1 |

Regola: se due workstream della stessa onda dovessero toccare lo stesso file, l'onda è sbagliata e va spezzata.

---

## 7. Fase 1 — card dei workstream

### W1 — Shell e toolbar

**Obiettivo:** layout senza inspector destro, toolbar orizzontale sopra il pannello sinistro, anteprima funzionante, safeOutlook sui nuovi progetti.

**File:** `App.tsx`, `Topbar.tsx`, `ContextualToolbar.tsx` (eliminabile), nuovi `LeftToolbar.tsx` + `styles/left-toolbar.css`, `hooks/useElementDrag.ts`, test `App-shell`, `App`, `app-bootstrap`.

**Requisiti:**
- Rimuovere `<aside className="lookout-inspector">`; canvas più largo.
- Colonna sinistra: toolbar in cima, poi rail + drawer. Drawer iniziale desktop `'pages'`.
- Toolbar: Seleziona/Forma/Testo; click = inserimento standard al centro; drag = creazione dimensionata tramite `DRAW_TYPE` (min 20 px, soglia click 8 px), coordinate via `CanvasDropContext`.
- Controlli contestuali con 1 elemento selezionato: `ColorPicker` compatto (fill per SHAPE/CONTAINER, color per TEXT/BUTTON), font size numerico, allineamento segmentato, slider opacità; niente controlli con selezione 0/multipla; tutto disabilitato se lock.
- Rail invariato: testid `shell-toggle-toolbox`, `shell-toggle-pages`, `shell-toggle-assets`.
- Modalità stretta (<1024 px): toolbar sopra il viewport canvas, drawer in overlay.
- Topbar: via badge Outlook e prop `preview`; "Anteprima" → `onPreview` che fa `saveProject()` + `setExportSignal(+1)`.
- `safeOutlook: true` nei 3 oggetti PageSettings creati in `App`.
- `role="toolbar"`, `aria-label="Strumenti di editing"`, label/title su ogni pulsante. Solo token.

**Accettazione:** typecheck; test shell verdi; nessun pannello destro; toolbar accessibile; anteprima incrementa il segnale export.

### W2 — Toolbox collassabile

**File:** `Toolbox.tsx`, test `toolbox`, `toolbox-a11y`.

**Requisiti:** header categoria come `<button aria-expanded>`; tutte chiuse di default; contenuto non montato se chiuso; chevron `aria-hidden`; drag&drop, click, tastiera e upload immagine invariati a categoria aperta.

**Accettazione:** test aggiornati (apertura prima dell'interazione; nuovo test "chiuse di default" e toggle).

### W3 — ColorPicker

**File:** nuovi `ColorPicker.tsx`, `utils/color.ts`, `styles/color-picker.css`, nuovo test colore.

**Requisiti:**
- Trigger swatch + hex (`compact`: solo swatch/chevron); popover con chiusura Esc/click esterno; `role="dialog"`.
- Spettro canvas saturazione/valore + slider hue + input HEX (`#rgb`/`#rrggbb`, normalizza; invalido non emette). Niente alpha.
- "Da immagine": immagini asset (repository) e immagini del documento; preview su canvas, click campiona pixel (flatten su bianco).
- "Nel documento": palette deduplicata da `fill`, `stroke`, `color`, sfondo pagina; click emette.
- Contagocce nativo se `window.EyeDropper` disponibile.
- Guardie per jsdom senza canvas 2D: nessun crash, funzioni pure testabili.

**Accettazione:** test utility colore + smoke component; policy/tokens verdi.

### W4 — Proprietà e impostazioni pagina

**File:** `PropertiesPanel.tsx`, `PageSettingsPanel.tsx`, test `page-settings`.

**Requisiti:**
- `fill`/`stroke`/`color` e sfondo pagina → `ColorPicker`.
- `fontFamily` select D14; `fontWeight` select 400/600/700; `textAlign` segmenti left/center/right/justify; `borderStyle` select; `opacity` slider 0–1 con percentuale.
- Restano testuali `text`, `href`, `src`, `alt`. Numerici restano `NumericInput` con unità.
- `mappingByTab`, testid e sezione Outlook invariati.

**Accettazione:** typecheck; test page-settings + numeric-input + InspectorSection verdi.

### W5 — Griglia e snapping

**File:** `store/types.ts`, `store/useProjectStore.ts`, `canvas/CanvasLayer.tsx`, `canvas/ElementRenderer.tsx`, `ZoomGridPill.tsx`, nuovo `utils/snapping.ts`, nuovo test snapping; aggiornare `state-contract` (+snapshot) e `app-project-cycle` solo se serve.

**Requisiti:**
- `view.snapEnabled` default true + `toggleSnap`; reset true in `setProject`/`loadProject`; `safeOutlook` default true nello stato iniziale.
- 12 colonne proporzionali alla larghezza pagina; snap live durante il drag; guide verticali solo durante il drag (`listening=false`).
- Pillola ridisegnata compatta: icone SVG, token, `aria-pressed` su griglia e "Aggancia", percentuale tabular-nums.

**Accettazione:** test snapping, canvas, canvas-geometry, state-contract verdi; snapshot aggiornati con `-u` solo per i cambi attesi.

### W6 — Anteprima ed export

**File:** `ExportPreviewModal.tsx`, `ExportPanel.tsx`, `compiler/safeOutlookValidator.ts` (solo messaggi), test export/post-build.

**Requisiti:**
- Miglioramento visivo modal: sfondo neutro, foglio centrato, ombra, scroll interno, toggle Desktop 600 / Mobile 375, chrome editor assente, immagini caricate, header/footer sticky.
- Con `safeOutlook` attivo ed errori bloccanti: azioni export disabilitate + callout con frasi italiane semplici; helper esportata `getFriendlyIssue(issue)` con test.
- Nessun cambio al contratto di compilazione o ai file generati.

**Accettazione:** test export verdi; helper testato; typecheck.

---

## 8. Fase 2 — card dei workstream

Prerequisito comune: fase 1 committata. Valgono le regole della Sezione 5.

### W7 — Icone SVG + mini design system (PR-01, PR-02)

**File:** nuovi `components/ui/` (`Icon`, `Button`, `IconButton`, `Input`, `Select`, `SegmentedControl`, `Slider`, `Swatch`), nuovo `styles/ui.css`; migrazione controlli in Topbar, LeftToolbar, Toolbox, LayersPanel, PropertiesPanel, PageSettingsPanel, ExportPanel, ExportPreviewModal, ZoomGridPill.

**Requisiti:** set icone 20×20 a tratto, zero emoji-icona; controlli unici con token; nessun cambio di logica; a11y invariata.

**Accettazione:** nessuna emoji-icona residua; typecheck/lint/test verdi.

### W8 — Livelli avanzati (PR-03)

**File:** `LayersPanel.tsx`, test livelli.

**Requisiti:** drag&drop riordino via `reorderElements`; ricerca; miniatura/colore; **pulsante "Elimina livello"** con `aria-label`, disabilitato se lock o con figli; undo esistente.

**Accettazione:** elimina con undo; riordino accessibile anche da tastiera; test aggiornati.

### W9 — Topbar a gruppi + chrome scuro (PR-05)

**File:** `Topbar.tsx`, `App.tsx`, `main.css`, `design-tokens.css`, test shell.

**Requisiti:** gruppi File/Modifica/Vista/Esporta con overflow; visibili Nuovo/Salva/Anteprima/Esporta; chrome scuro editor, foglio bianco; nuovi token dedicati.

**Accettazione:** usabile a 1280×720 e 1024 px; tokens-check verde; test aggiornati.

### W10 — Format painter (PR-09)

**File:** `store/useProjectStore.ts` (nuova azione stile), `LeftToolbar.tsx`, test.

**Requisiti:** copia/incolla stile limitato a tipografia, colori, bordi; esclusi posizione/dimensioni; undo singolo per incollata; pulsanti con stato.

**Accettazione:** applica a più elementi; test store e toolbar.

### W11 — Onboarding e checklist (PR-10)

**File:** nuovo `Onboarding.tsx`, `storage/*` per stato checklist, `App.tsx`, test.

**Requisiti:** 3 step (larghezza, palette, primo blocco), skip, checklist persistita per progetto, non bloccante.

**Accettazione:** mostra al primo avvio; stato salvato; skip non blocca.

### W12 — Autosave visibile e versioni (PR-11)

**File:** `storage/projectRepository.ts`, `storage/migrations.ts`, `App.tsx`, `Topbar.tsx`, test storage.

**Requisiti:** "Salvato alle HH:MM"; ultime 10 versioni per progetto in IndexedDB; ripristino con conferma; pulizia automatica; migrazione dati esistenti.

**Accettazione:** versioni max 10; ripristino sicuro; test storage verdi.

### W13 — Export pack (PR-12)

**File:** `ExportPanel.tsx`, `ExportPreviewModal.tsx`, nuovo `utils/exportPack.ts`, test.

**Requisiti:** HTML self-contained (immagini base64) + `.eml` di test + `README.txt`; nessuna dipendenza nuova; ZIP solo con approvazione esplicita.

**Accettazione:** file apribili; immagini incluse; export esistente invariato.

### W14 — Pre-flight e guardrail (PR-13, PR-19)

**File:** nuovo `utils/preflight.ts`, `ExportPanel.tsx`, `ExportPreviewModal.tsx`, `compiler/htmlBuilder.ts` (solo meta color-scheme), `PageSettingsPanel.tsx`, test.

**Requisiti:**
- Controlli: alt mancanti, link vuoti/#, contrasto, immagini pesanti, dimensione HTML; lista "vai al problema".
- Blocco solo con `safeOutlook` attivo ed errori; avvisi informativi altrimenti.
- Guardrail immagini: alt obbligatorio, `bgcolor` fallback.
- Opzione **"Forza tema chiaro nell'email (best effort)"** default ON: meta `color-scheme: light only`, colori espliciti, fallback `[data-ogsc]`/Gmail.
- Nota UI: Outlook desktop di solito rispetta i colori espliciti; Gmail/Apple possono invertire. Matrice client nel doc.

**Accettazione:** helper preflight testati; condizione di blocco corretta; matrice documentata.

### W15 — Gestione progetti (PR-14)

**File:** `ProjectBar.tsx` (o sostituzione), nuovo `ProjectManagerModal.tsx`, `storage/types.ts` (tag), `storage/migrations.ts`, `projectRepository.ts`, `App.tsx`, test.

**Requisiti:** rimosso il `<select>` dalla topbar; pulsante **"Apri progetto"** che apre modal con ricerca, tag, duplica, rinomina, elimina, import, download; Nuovo/Salva restano in topbar.

**Accettazione:** nessun dropdown progetto in header; ricerca/tag funzionanti; migrazione con tag vuoti.

### W16 — Font fallback (PR-16)

**File:** `compiler/cssRules.ts`, `utils/elementCss.ts` (se necessario), golden test.

**Requisiti:** stack safe per ogni font D14; golden aggiornati intenzionalmente con diff rivisto.

**Accettazione:** export con stack completi; golden verdi.

### W17 — Blocchi Outlook-safe (PR-17)

**File:** `presets/presets.ts`, `store/elementFactory.ts`, `Toolbox.tsx`, compiler test.

**Requisiti:** categoria "Blocchi" (header, hero, 2 colonne, footer) come elementi modificabili, pattern table-based; export valido.

**Accettazione:** inserimento da toolbox; validator SAFE o PARTIAL motivato; test.

### W18 — Simulatore Outlook (PR-18)

**File:** `ExportPreviewModal.tsx`, nuovo `utils/outlookSimulator.ts`, test.

**Requisiti:** scheda "Outlook Desktop" approssimata (no border-radius/flex/grid, fallback immagini), avvisi "effetto non supportato"; dichiarata come simulazione.

**Accettazione:** toggle funzionante; export reale invariato; avvisi coerenti col validator.

### W19 — Budget Gmail (PR-20)

**File:** `utils/preflight.ts` (estensione), `ExportPanel.tsx`, `AssetDrawer.tsx`/`assetRepository.ts` (peso), test.

**Requisiti:** contatore HTML/immagini con soglia ~102 KB e suggerimenti; solo avvisi.

**Accettazione:** warning su progetto pesante; nessun blocco; test soglie.

---

## 9. Gate di qualità

Da eseguire in `app/`:

| Gate | Comando | Atteso |
|---|---|---|
| Typecheck | `rtk npm run typecheck` | 0 errori |
| Lint | `rtk npm run lint` | 0 warning |
| Unit | `rtk npm test` | tutti verdi (370 + nuovi) |
| Build | `rtk npm run build:dist` | OK |
| Token | `rtk npm run tokens:check` | OK |
| Policy | `rtk npm run policy-check` | OK |
| Guard | `rtk npm run guard` | OK |
| Size | `rtk npm run size:check` | OK |
| Audit prod | `rtk npm run audit:prod` | 0 high/critical |
| E2E (opzionale) | `rtk npm run test:e2e` | smoke/visual su Windows |

Test nuovi minimi:
- `utils/color.test.ts`: normalizzazione HEX, HEX↔RGB, HSV↔RGB, input invalido.
- `ColorPicker.test.tsx`: apertura, onChange, palette documento, no crash jsdom.
- `snapping.test.ts`: colonne, linee, snap sinistra/destra, soglia, clamp.
- `export-friendly-errors.test.ts`: mapping messaggi + blocco.
- `preflight.test.ts` (fase 2): regole e soglie.
- Aggiornamenti: `toolbox*`, `App*`, `page-settings`, `state-contract`, `app-project-cycle`, golden compiler (fase 2).

---

## 10. Protocollo QA e integrazione

1. Fine onda: l'orchestratore esegue i gate della Sezione 9.
2. Fallimenti: prima il fix minimo nel workstream colpevole; poi, se ambiguo, agente `debugger`/`team-qa`.
3. Snapshot: rigenerare solo quelli attesi (`npx vitest run <test> -u`) e rivedere il diff.
4. CRLF: se compaiono modifiche solo di fine riga, `git checkout -- app/src/__tests__/__snapshots__`.
5. Gate verde → commit atomico dell'onda con messaggio convenzionale.
6. Push solo a fine fase o a fine onda concordata, mai da dentro un workstream.

Commit previsti:
- `chore(deps): allinea package-lock`
- `feat(ui): rifattorizza shell, toolbox, color picker, proprietà, griglia, anteprima` (fase 1, o suddiviso per W)
- Fase 2: un commit per onda (`feat(ui): ...`, `feat(export): ...`).

---

## 11. Checklist manuali

### Fase 1

- [ ] Toolbox: tutte chiuse; apertura/chiusura; drag di una card.
- [ ] Toolbar: click tool; drag tool con rettangolo; color picker; slider; allineamento.
- [ ] ColorPicker: spettro, HEX, immagine asset, immagine documento, palette, eyedropper.
- [ ] Nessun pannello destro; canvas più largo.
- [ ] Header senza "Outlook"; Anteprima apre il modal migliorato.
- [ ] Safe Outlook: nuovo progetto attivo; progetto salvato conserva il valore; export bloccato con errori.
- [ ] Griglia: guide durante drag; aggancio colonne; toggle "Aggancia".
- [ ] Drawer iniziale Proprietà e livelli; tutto su :5187.

### Fase 2

- [ ] Icone SVG ovunque, zero emoji-icona.
- [ ] Controlli coerenti tra pannelli.
- [ ] Livelli: ricerca, drag&drop, miniatura, elimina con undo.
- [ ] Topbar a gruppi e chrome scuro; layout a 1024 px.
- [ ] Format painter su più elementi.
- [ ] Onboarding al primo avvio + checklist.
- [ ] "Salvato alle HH:MM" + ripristino versione.
- [ ] Export pack (HTML self-contained + .eml + README).
- [ ] Pre-flight con problemi cliccabili; Safe Outlook blocca solo gli errori.
- [ ] "Apri progetto" con ricerca/tag/duplica; nessun dropdown in header.
- [ ] Font stack completi nell'export.
- [ ] Blocchi Outlook-safe inseribili.
- [ ] Simulatore Outlook con avvisi.
- [ ] Forza tema chiaro (best effort) + fallback immagini.
- [ ] Warning budget Gmail.

---

## 12. Proposte accettate

Accettate il 2026-12-14. Scartate: PR-04, PR-06, PR-07, PR-08, PR-15.

| ID | Proposta | Workstream |
|---|---|---|
| PR-01 | Iconografia SVG unificata | W7 |
| PR-02 | Mini design system interno | W7 |
| PR-03 | Livelli: riordino, ricerca, miniature, **elimina** | W8 |
| PR-05 | Topbar a gruppi + chrome scuro | W9 |
| PR-09 | Format painter | W10 |
| PR-10 | Onboarding 3 step + checklist | W11 |
| PR-11 | Autosave visibile + versioni | W12 |
| PR-12 | Export pack | W13 |
| PR-13 | Pre-flight check | W14 |
| PR-14 | Progetti: ricerca, tag, duplica, **via dropdown** | W15 |
| PR-16 | Fallback font automatico | W16 |
| PR-17 | Blocchi Outlook-safe | W17 |
| PR-18 | Simulatore Outlook Desktop | W18 |
| PR-19 | Guardrail dark mode/immagini + **forza tema chiaro** | W14 |
| PR-20 | Budget Gmail clipping | W19 |

---

## 13. Rischi e mitigazioni

| Rischio | Prob. | Mitigazione |
|---|---|---|
| Conflitti di file tra agenti | Media | Ondate + matrice Sezione 6.3 |
| Snapshot/CI rossi per default cambiati | Alta | Aggiornamento mirato in W5, review QA |
| Hex nei CSS (policy-check) | Media | Colori solo inline/TSX come dati; chrome a token |
| jsdom senza canvas 2D | Alta | Guardie `getContext` null + test puri |
| Layout stretto rotto dalla toolbar | Media | Toolbar overlay sopra canvas <1024 px |
| Drag toolbar impreciso con pan/zoom | Media | Coordinate via `CanvasDropContext` + test |
| Export bloccato troppo aggressivo | Media | Blocco solo con `safeOutlook` ed errori |
| W7 tocca molti componenti | Media | W7 da solo, prima delle altre |
| Versioni progetto: crescita storage | Bassa | Max 10 + pulizia |
| Export pack senza ZIP lib | Bassa | HTML self-contained + .eml + README |
| Dark mode non forzabile ovunque | Media | Best effort + matrice client |
| Golden export cambiano per font stack | Media | Diff rivisto e aggiornamento intenzionale |

---

## 14. Fuori scope

- Multi-pagina, temi dark completi, animazioni avanzate.
- Nuove dipendenze UI/icon pack.
- Modifiche al contratto del compilatore oltre W6/W14/W16.
- Ridisegno completo del sistema progetti oltre W15.

---

## 15. Registro

| Data | Evento |
|---|---|
| 2026-12-14 | Baseline verificata (370 test verdi, build OK, gate verdi) |
| 2026-12-14 | 15 decisioni chiuse |
| 2026-12-14 | 15/20 proposte accettate; 5 scartate |
| 2026-12-14 | Master riscritto in root con ondate parallele |
| — | Esecuzione fase 1 (da avviare) |
| — | Esecuzione fase 2 (da avviare) |
