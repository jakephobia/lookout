# REFACTOR MASTER — LOOKOUT

> Documento unico di orchestrazione per il refactoring dell'editor LOOKOUT.
> Riscritto il 2026-12-14 con roadmap di implementazione a 10 step pensata per massimizzare la parallelizzazione agentica. Sostituisce `DOCS/REFACTOR-MASTER.md` (rimosso) e, per la parte editor UI, `DOCS/PIANO-RIFATTURA-UI.md` (resta come storico).
> Stato esecuzione: **Step 1–10 completati** (`0edf3dd`, `c9dee31`, `8469116`, `26a5f9d`, `11c9bb8`, `cdd9d30`, fix/dedupe/refinement `73b87fe`; Fase 1 pushata in `80c7910`). QA finale: **52 file / 628 test verdi**, build e gate tutti verdi. Fix post-verifica Step 9, deduplica UI (sez. 16), uniformità grafica (sez. 17) e resize libero per elemento (sez. 18) completati. Push finale su `origin/master`; prossimi: 5 prove export/Outlook (sez. 19).

---

## 0. Scheda rapida

| Voce | Valore |
|---|---|
| Repo | `C:\Users\jacopo.didonato\OneDrive - Università degli Studi di Milano\DESKTOP\LOOKOUT` |
| App | `app/` — React 18 + TypeScript strict + Vite + Zustand + react-konva |
| Branch | `master` (tracking `origin/master`) |
| Remote | `https://github.com/jakephobia/lookout.git` |
| Dev server | **http://localhost:5187** (5173 occupata da altra app) |
| Baseline | 34 file di test, **370 test verdi**; dopo Step 1: 38 file / 433 test; dopo Step 8: 52 file / 617 test; **QA finale chiusura: 52 file / 628 test verdi**; typecheck/lint/build/gate CI OK |
| Node/npm | Ambiente locale attuale: Node v22.23.5 / npm 10.9.4 (baseline originale: v26.12.1 / 11.20.0) |
| Debito noto | `app/package-lock.json` disallineato: **risolto** nel commit `57d4df8` |
| Fasi | Fase 1 = 9 richieste + 6 aggiunte seconda tornata (W1–W6, W20); Fase 2 = 15 proposte accettate (W7–W19) |
| Roadmap | **10 step completati**; fix post-Step 9, deduplica, uniformità e resize libero inclusi; in avvio le 5 prove export/Outlook (sez. 19) |
| Orchestrazione | Agenti sugli **stessi modelli del CTO** (scelti in CTO, nessun override Muse); revisione e gate all'orchestratore |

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

**Seconda tornata (richieste utente 2026-12-14, D16–D21):**
10. Nessuna mini barra strumenti sopra il menu sinistro (dietrofront): il puntatore è sempre in modalità selezione; gli elementi si inseriscono solo cliccando l'elemento nel pannello strumenti e i controlli dell'elemento stanno nel pannello Proprietà che si apre cliccando sull'elemento.
11. Etichette leggibili: via le etichette tecniche da codice (`font-weight`, `text-align`, ecc.); dove servono diventano parole normali (es. `text-align` → "Allineamento testo"), dove sono superflue o duplicate si tolgono.
12. Zoom (`+`/`-` in basso a destra): deve scalare insieme contenuto e canvas/pagina; niente contenuto tagliato a destra dopo lo zoom.
13. Altezza pagina regolabile in fondo: maniglia/pallino per allungare o accorciare la pagina; non si può accorciare sopra l'ultimo pixel dell'elemento più in basso (si riduce solo lo spazio vuoto); si può allungare se serve più spazio.
14. "Anteprima", "Esporta HTML" e "Impostazioni pagina" spostati a destra nell'header, allineati tra loro.
15. La X di chiusura del pannello laterale sta sul pannello stesso, non nell'header in alto a destra.
16. Griglia anche con righe orizzontali e snapping verticale, con passo intero a 20 px per la massima compatibilità Outlook.
17. Interfaccia solo in tema chiaro: nessuna dark mode (D23).
18. Pannello laterale sinistro più leggibile: etichette rail più piccole, padding interno, scrollbar senza sovrapposizioni, drawer più largo per i controlli dei livelli (D24).

**Fase 2:** le 15 proposte accettate (Sezione 12), da eseguire dopo la chiusura della fase 1.

---

## 2. Decisioni chiuse (fase 1)

| # | Tema | Decisione |
|---|---|---|
| D1 | Anteprima | Apre `ExportPreviewModal` esistente, qualità visiva migliorata |
| D2 | Tool | Ibrido: click = elemento standard; drag = elemento dimensionato dal rettangolo — **superata da D16** |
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
| D16 | Mini barra strumenti | **Rimossa**: nessuna barra strumenti sopra il menu sinistro; il puntatore è sempre in modalità selezione; inserimento elementi solo cliccando l'elemento nel pannello strumenti (Toolbox); controlli dell'elemento solo nel pannello Proprietà. Supera D2 e la parte toolbar di D3 |
| D17 | Etichette | Mai nomi tecnici di proprietà CSS visibili: etichette in italiano semplice (es. `text-align` → "Allineamento testo", `font-weight` → "Grassetto", `border-style` → "Stile bordo", `opacity` → "Opacità", `fill` → "Riempimento", `stroke` → "Contorno"); rimuovere etichette superflue o duplicate |
| D18 | Zoom | Lo zoom scala insieme contenuto e pagina/canvas: la pagina si allarga/restringe con lo zoom, nessun taglio a destra |
| D19 | Altezza pagina | Maniglia/pallino in fondo alla pagina per allungare/accorciare: clamp inferiore all'ultimo pixel dell'elemento più in basso (si riduce solo lo spazio vuoto), allungamento libero entro un massimo ragionevole |
| D20 | Azioni header | "Anteprima", "Esporta HTML" e "Impostazioni pagina" allineati a destra nell'header |
| D21 | Chiusura pannello | La X di chiusura del pannello laterale è sul pannello stesso, non nell'header in alto a destra |
| D22 | Griglia orizzontale | Griglia anche con righe orizzontali, snap verticale dei bordi superiore/inferiore, passo fisso intero di 20 px (niente subpixel) per compatibilità e resa stabile Outlook; guida orizzontale solo durante il drag agganciato |
| D23 | Tema UI | **Solo tema chiaro** nell'interfaccia: nessuna dark mode, nessun toggle tema; editor e pannelli chiari, foglio bianco. Sostituisce "chrome scuro" di W9/PR-05 |
| D24 | Pannello laterale sinistro | Etichette del rail più piccole (Strumenti, Nascondi proprietà e livelli, Asset); padding interno del pannello/drawer così i box non toccano i lati e la scrollbar non si sovrappone alle tab ("Avanzate"); larghezza maggiore del pannello/drawer così i controlli della riga livello (frecce, lucchetto, visibilità, elimina) restano dentro il box |
| D25 | Test minimali | Durante gli step: solo test necessari e mirati all'area toccata (o typecheck se il cambio è solo tipi/stile). Suite completa SOLO a fine fase (Step 8). Vietato lanciare suite complete a ogni step/commit |

---

## 3. Stato di partenza (baseline verificata il 2026-12-14)

- `npm ci` fallisce sul repo: lockfile disallineato → risolto localmente con `npm install` (`app/package-lock.json` +192 righe, da committare) → **già committato** in `57d4df8`.
- Test: 34 file, 370 test verdi; typecheck pulito; lint 0 warning; build OK.
- Bundle: `main.js` 614 kB raw / 181 kB gzip (warning Vite >500 kB), entro il budget size-check (0,18 MB gzip su 5 MB).
- `npm audit --omit=dev`: 0 vulnerabilità. 14 moderate solo in devDependencies.
- Nota CRLF: su Windows i test riscrivono gli snapshot con LF; se `git status` mostra solo snap modificati senza diff di contenuto, ripristinare con `git checkout -- app/src/__tests__/__snapshots__`.
- `.kilo/` e `.kilocode/` sono tracciati; `.husky/` ignorato.

**Stato dopo Step 1 (commit `0edf3dd`):**
- Completati W2 (Toolbox collassabile), W3 (ColorPicker), W5 (griglia 12 colonne + snapping), W6 (anteprima/export + messaggi semplici).
- Suite: 38 file, **433 test verdi**; typecheck, lint, build, tokens:check, policy-check, guard, size:check e audit:prod verdi.
- Nuovi file: `components/ColorPicker.tsx`, `utils/color.ts`, `styles/color-picker.css`, `utils/snapping.ts` + test `color`, `ColorPicker`, `snapping`, `export-friendly-errors`.
- `scripts/guard-untouchable.mjs` aggiornato: il compiler resta intoccabile tranne le tre eccezioni esplicitamente assegnate dal piano (`safeOutlookValidator.ts` per W6, `htmlBuilder.ts` per W14, `cssRules.ts` per W16).
- `view.snapEnabled` sostituisce il vecchio `snap`; `safeOutlook` è `true` anche nello stato iniziale.
- Nota: il pre-commit hook esegue Prettier + ESLint + guard + policy + suite completa (`npm run test`), quindi un commit può durare 2–3 minuti.

**Stato Step 2 (completato — commit `c9dee31`):**
- W1 (Shell/Topbar): inspector destro rimosso, azioni Anteprima/Impostazioni/Esporta a destra (D20), X sul pannello laterale (D21), **mini barra strumenti eliminata** (D16, dietrofront utente); controlli element solo nel pannello Proprietà.
- W4 (Proprietà/PageSettings): etichette in italiano semplice senza nomi tecnici né duplicati (D17).
- W20: zoom che scala canvas/pagina senza clipping (D18), maniglia altezza pagina con clamp sull'ultimo elemento e tastiera (D19), griglia con righe orizzontali a 20 px e snap Y (D22).
- Gate eseguiti: typecheck, lint, 40 file / **491 test**, build, tokens, policy, guard, size, audit: tutti verdi. Diff revisionato e committato.
- Step 3 completato: review finale e **push Fase 1** su `origin/master` (`80c7910`).

**Stato Step 4 (completato — commit `8469116`):**
- W7: mini design system (`components/ui/` + `styles/ui.css`), icone SVG 20×20 a tratto, migrazione controlli in Topbar/Toolbox/LayersPanel/PropertiesPanel/PageSettingsPanel/ExportPanel/ExportPreviewModal/ZoomGridPill, zero emoji-icona nei file W7.
- W11: Onboarding 3 step non bloccante, checklist per progetto in localStorage (`storage/onboardingState.ts`), nessuna modifica allo schema progetti.
- W16: stack font D14 completi in `compiler/cssRules.ts` (Helvetica, Courier New, Segoe UI aggiunti; Trebuchet MS resta `'Trebuchet MS', Tahoma, sans-serif`), test aggiornati.
- Gate: typecheck, lint, 42 file / **514 test**, build, tokens, policy, guard, size, audit verdi; committato.
- Step 5 avviato con W9, W8, W10, W13, W17 e W21 (6 agenti paralleli).

**Stato Step 5 (completato — commit `26a5f9d`):**
- W9 bis: Topbar a gruppi File/Modifica/Vista/Esporta, azioni principali a destra (D20), **solo tema chiaro** (D23, nessuna dark mode), X drawer con IconButton, PropertiesPanel montato anche su selezione multipla (integrazione format painter).
- W10: format painter `copyStyle`/`pasteStyle` con undo singolo, pulsanti in Proprietà.
- W8: livelli con drag&drop + tastiera, ricerca, anteprima, "Elimina livello" con undo e blocco su lock/figli.
- W13: export pack (HTML self-contained, `.eml`, README) senza ZIP.
- W17: categoria Blocchi Outlook-safe (Intestazione, Apertura, Due colonne, Piè di pagina) table-based, validazione SAFE.
- W21: emoji-icona rimosse dai componenti residui.
- D24: rail 10px, drawer 360px, scrollbar con gutter, controlli livello dentro il box.
- Controlli D25: typecheck, lint, tokens, policy verdi; test mirati dei workstream verdi; committato.
- Step 6 avviato: W12 + W14 in parallelo.

**Stato Step 6 (completato — commit `11c9bb8`):**
- W12: indicatore "Salvato alle HH:MM" in Topbar, ultime 10 versioni per progetto in IndexedDB (schema v3, store `projectVersions`, fallback localStorage), ripristino con conferma e salvataggio dello stato corrente prima del ripristino, pulizia automatica, migrazione v2→v3 transazionale testata senza perdita dati.
- W14: pre-flight (`utils/preflight.ts`) su alt mancanti, link vuoti/#, contrasto, immagini pesanti, dimensione HTML; blocco solo con safeOutlook + errori; "Vai al problema"; fallback colore su gradiente; opzione "Forza tema chiaro nell'email" default ON con meta color-scheme, classe `lk-force-light`, fallback `[data-ogsc]`/Gmail; matrice client in `DOCS/preflight-guardrail.md`.
- Controlli D25: typecheck, lint, tokens, policy verdi; test mirati storage/versioni/preflight/export/page-settings/state-contract/App-shell verdi; golden export aggiornati intenzionalmente. Committato.
- Pausa utente prima dello Step 7 (W15 + W18 + W19).
- Step 7 avviato: W15 + W18 + W19 in parallelo.

**Stato Step 7 (completato — commit `cdd9d30`):**
- W15: modal "Apri progetto" (ricerca, tag, duplica, rinomina, elimina con conferma, import/download), niente dropdown progetto in header, migrazione tag sicura e senza perdita dati.
- W18: simulazione "Outlook Desktop" approssimata con disclaimer, avvisi coerenti col validator, fallback immagini, export reale invariato.
- W19: budget Gmail (~102 KB) con contatore HTML/immagini, suggerimenti, solo avvisi non bloccanti, peso asset da `blob.size`.
- Controlli D25: typecheck, lint, tokens, policy verdi; test mirati verdi; committato.

**Stato Step 8 (QA Fase 2 — completato):**
- Suite completa unica: **52 file, 617 test verdi**; build OK; tokens, policy, guard, size, audit prod OK; nessun fix richiesto.
- Step 9 avviato: verifica visiva/Playwright su :5187 (checklist Sezione 11) in parallelo allo Step 10 (changelog).
- Step 10: voce 2026-12-14 aggiunta in `CHANGELOG.md` (contenuto Fase 1 + Fase 2, nulla di esistente rimosso).

**Esito Step 9 (verifica Playwright) e fix:**
- PASS: tema chiaro unico, topbar gruppi/azioni a destra, modal Apri progetto, nessuna mini barra, toolbox, etichette D17, maniglia altezza pagina, griglia verticale+orizzontale 20px, anteprima Outlook simulata, livelli (ricerca/elimina), format painter, onboarding, versioni esistenti. Zero errori console su 1280 e 1024.
- Difetti trovati: (1) Salva nuovo progetto no-op con toast ingannevole; (2) layout 1024 con overlap topbar e drawer che copre la pagina; (3) Budget Gmail assente nel modal anteprima; (4) nomi livelli troncati a 3 caratteri; (5) zoom ≥140% che taglia la pagina a destra; minori: striscia vuota Toolbox nel drawer, Esc topbar che chiude anche il drawer.
- Fix in corso con 3 agenti paralleli: A shell/salvataggio/1024/zoom/drawer/Esc (App, Topbar, main.css, store); B budget Gmail nel modal (ExportPanel/ExportPreviewModal); C righe livelli leggibili (LayersPanel).

---

## 4. Contratti congelati

Gli agenti che lavorano in parallelo non inventano API: queste sono vincolanti.

```ts
// app/src/components/ColorPicker.tsx  [creato nello Step 1]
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
// [D16] Deprecato: la toolbar non crea più elementi con drag; inserimento solo dal pannello strumenti.
// W1 rimuove il codice di disegno non più usato e non deve dipendere da questo payload.
```

```ts
// app/src/utils/snapping.ts  [creato nello Step 1]
export const OUTLOOK_COLUMNS = 12;
export function getColumnWidth(pageWidth: number): number;
export function getColumnLines(pageWidth: number): number[];
export function snapElementX(input: {
  x: number; width: number; pageWidth: number; threshold?: number;
}): { x: number; guideX: number | null; snapped: boolean };
// Regole: snap bordo sinistro/destro al confine colonna; niente snap verticale qui;
// clamp [0, pageWidth - width]; threshold default 6 px.

// W20 / D22 — righe orizzontali Outlook-safe (passo intero 20 px, niente subpixel)
export const OUTLOOK_ROW_STEP = 20;
export function getRowLines(pageHeight: number): number[];
export function snapElementY(input: {
  y: number; height: number; pageHeight: number; threshold?: number;
}): { y: number; guideY: number | null; snapped: boolean };
// Regole: snap bordo superiore/inferiore alla riga più vicina; clamp
// [0, pageHeight - height]; threshold default 6 px; output interi.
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
- Test congelati: non modificarli senza l'ok dell'orchestratore.

**Regole di scrittura del codice (TypeScript/React)**
- Nomi espressivi e ricercabili; niente `data`, `info`, `temp`.
- Funzioni piccole, una responsabilità, early return invece di `if` annidati.
- `===` sempre; `??` invece di `||` per i valori di default (non sovrascrivere `0`, `false`, `""`).
- Niente mutazione diretta dello stato: React/Zustand aggiornano con copie immutabili (anche annidate, non copia superficiale).
- Niente `index` dell'array come `key` nelle liste React; usare un id stabile.
- Hook: dipendenze complete nell'array di dipendenze (evitare stale closure).
- `JSON.parse` e input esterni dentro `try-catch`; niente `catch` vuoti; niente `Error` di sistema catturati senza log.
- Niente `!` non-null assertion senza controllo; nessun `@ts-ignore`/`@ts-nocheck` non motivato.
- Cleanup di listener, timer e observer negli `useEffect`.
- Validazione anche nella logica, non solo nella UI; niente `eval`.
- Nessun segreto/credenziale nel codice client.
- Per denaro/precisioni: niente confronto esatto tra float.

**Lavori a rischio**
- Rischiosi per LOOKOUT: storage e migrazioni (`storage/projectRepository.ts`, `storage/migrations.ts`, `storage/types.ts`), persistenza e versioni (W12, W15), export email e compiler (`compiler/*`, golden), safeOutlook/preflight (W6, W14), contratti congelati (snapshot Zustand, golden roundtrip).
- Protocollo: test di accettazione (rosso) prima del codice; prova di non-perdita dati (migrazione andata/ritorno) dove si tocca lo storage; gate doppio (suite completa 2 volte + review esterna); si chiude solo con prove verdi, conteggi coerenti e via d'uscita documentata.

**Ownership**
- Toccare SOLO i file elencati nella card del workstream.
- Un file ha un solo proprietario per onda/step. Se serve un file non elencato: fermarsi e segnalare, non modificarlo.
- I file condivisi tra step (matrice in Sezione 6.3) non si toccano mai fuori dal proprio step.

**Verifica minima prima del report (D25)**
- `rtk npx tsc --noEmit` nella app.
- Test solo se necessari e mirati al comportamento toccato: `rtk npx vitest run <file stretto...>` (non l'intera cartella di test).
- Per cambi solo di stile/CSS/layout o etichette senza logica: typecheck (+ eventuale test mirato solo se il comportamento è verificabile a costo basso); niente suite.
- Non lanciare MAI la suite completa: la esegue QA solo a fine fase (Step 8).

**Formato del report di ritorno**
1. File toccati (elenco).
2. Comportamento implementato (2–5 righe).
3. Test/comandi eseguiti ed esito.
4. Problemi aperti o deviazioni dall'accettazione.
5. Eventuali test aggiornati e perché.

---

## 6. Roadmap di implementazione a 10 step (massima parallelizzazione)

**Principi**
- Fase 1 = Step 1–3. Fase 2 = Step 4–10. La pausa richiesta dall'utente cade a fine Fase 1 (dopo Step 3).
- Ogni step raggruppa tutti i workstream che non condividono file; un file ha un solo proprietario nello step.
- Il collo di bottiglia è la catena di ownership di `App.tsx` (`W1 → W11 → W9 → W12 → W15`): tutti gli altri workstream vengono mandati in parallelo attorno a questa catena.
- Picco di parallelismo: **6 agenti nello Step 5**. Step 1 (4), Step 2 (2), Step 4 (2), Step 6 (2), Step 7 (3).
- Ogni step si chiude con: verifica mirata degli agenti → gate dell'orchestratore (Sezione 9) → review sul diff → commit atomico → aggiornamento registro. Push a fine Fase 1 (Step 3) e a fine Fase 2 (Step 8), come da D15.

### 6.1 Tabella dei 10 step

| Step | Fase | Agenti in parallelo | Dipendenze | Vincoli di file nello step | Uscita / commit |
|---|---|---|---|---|---|
| **1** | Fase 1 | **W3** ColorPicker · **W2** Toolbox · **W5** Griglia · **W6** Export/Preview (4) | Nessuna | File disgiunti | **FATTO** — gate verdi, 433 test, commit `0edf3dd` |
| **2** | Fase 1 | **W1** Shell/Topbar senza mini barra (revisione D16–D21) · **W4** Proprietà/PageSettings (revisione D17) · **W20** Zoom + altezza pagina + righe orizzontali (3) | Step 1 (file `ColorPicker.tsx` presente) | W1: App/Topbar/useElementDrag/main.css (topbar/drawer); W4: Properties/PageSettings; W20: CanvasStage/CanvasLayer/ElementRenderer/snapping/main.css (canvas/pagina); nessun overlap | gate → commit `feat(ui): shell senza mini barra, etichette semplici, zoom scalato, altezza pagina e griglia orizzontale` |
| **3** | Fase 1 QA | Orchestratore (revisione deepseek-flash) + fix mirati con agente | Step 1–2 | Tutti i test/snapshot | **FATTO** — gate verdi, review diff, **push `master`** (`80c7910`); Fase 1 chiusa |
| **4** | Fase 2 | **W7** Icone + design system · **W11** Onboarding + checklist · **W16** Font fallback (anticipato, 3) | Step 3 | W7: componenti/DS/`ui.css`; W11: `App.tsx` + `Onboarding.tsx` + storage checklist; W16: `compiler/cssRules.ts` + golden; nessun overlap | **FATTO** — gate verdi (42 file, 514 test), commit `8469116` |
| **5** | Fase 2 | **W9** Topbar/tema chiaro · **W8** Livelli · **W10** Format painter · **W13** Export pack · **W17** Blocchi Outlook-safe · **W21** Pulizia emoji-icona · **D24** pannello laterale (7) | Step 4 (W7, W11, W16) | File disgiunti; W9 unico proprietario di `App.tsx`/`Topbar`/`main.css`/`design-tokens.css`; W17 crea test nuovi, non tocca i golden W16; W21 solo componenti residui | **FATTO** — controlli minimi verdi, commit `26a5f9d` |
| **6** | Fase 2 | **W12** Autosave/versioni · **W14** Pre-flight/guardrail (2) | Step 5 (W9, W13) e Step 4 (W7, W11) | W12: storage/`App.tsx`/`Topbar`; W14: export/`preflight`/`htmlBuilder`/`PageSettingsPanel`; disgiunti | **FATTO** — controlli D25 verdi, commit `11c9bb8` |
| **7** | Fase 2 | **W15** Gestione progetti · **W18** Simulatore Outlook · **W19** Budget Gmail (3) | Step 6 (W12, W14) | W15: storage/`App.tsx`; W18: `ExportPreviewModal`; W19: `preflight`/`ExportPanel`/asset; W19 non tocca `storage/types.ts` (peso da `blob.size`) | **FATTO** — controlli D25 verdi, commit `cdd9d30` |
| **8** | Fase 2 QA | Orchestratore + fix mirati con agenti | Step 4–7 | Tutti i test/snapshot | **FATTO** — 52 file / 617 test, build e gate verdi, zero fix; push dopo Step 9 |
| **9** | Verifica finale | Team UI/QA (Playwright/visual su :5187) + orchestratore | Step 8 | Solo lettura/test; fix minimi solo se documentati | **FATTO** — verifica + fix A/B/C + deduplica + uniformità + resize libero (commit `73b87fe`) |
| **10** | Rilascio | Orchestratore (+ `changelog-generator`) | Step 9 | Solo docs/changelog/registro | **FATTO** — changelog 2026-12-14, registro aggiornato, push finale su `origin/master` |

### 6.2 Perché questa sequenza

- **Step 1 → Step 2:** W1 e W4 importano `ColorPicker` (contratto congelato) ma il file deve esistere per compilare; W2, W3, W5, W6 non si sovrapponevano a nessun altro file. W1 e W4 sono disgiunti tra loro. W20 (zoom + altezza pagina + righe orizzontali con snap) tocca canvas/snapping/main.css (sezioni canvas) e non condivide file con W1/W4: può girare in parallelo alla revisione di W1/W4.
- **Step 3:** chiusura Fase 1 prima di toccare i componenti condivisi in Fase 2. La QA la tiene l'orchestratore.
- **Step 4:** W7 tocca molti componenti (Topbar, Toolbox, LayersPanel, PropertiesPanel, PageSettingsPanel, ExportPanel, ExportPreviewModal, ZoomGridPill), quindi non deve avere concorrenti su quei file. W11 non condivide alcun file con W7 (lavora su `App.tsx`, nuovo `Onboarding.tsx` e storage checklist) e può partire in parallelo: riduce la catena `App.tsx` di uno step.
- **Step 4/5 overlap (massima velocità):** W16 è indipendente da W7 e parte insieme a W7/W11 nello Step 4. Appena W7 è pronto partono W8/W10/W13/W17; W9 attende W11 (file `App.tsx`). In pratica lo Step 5 si sovrappone in parte allo Step 4.
- **Step 5:** tutti i workstream che dipendono da W7 e che non condividono file tra loro, in parallelo (fino a 5 agenti).
- **Step 6:** W12 e W14 chiudono due catene diverse: W12 dipende da W9/W11 su `App.tsx`/storage; W14 dipende da W13 sugli export. File disgiunti.
- **Step 7:** W15 (dopo W12 su storage/`App.tsx`), W18 e W19 (entrambi dopo W14 su `ExportPreviewModal`/`ExportPanel`/`preflight`) sono su file disgiunti.
- **Step 8–10:** QA, verifica finale e rilascio sono seriali per definizione e chiudono la roadmap.

### 6.3 Matrice dei file contesi (serializzati)

| File | Ordine dei proprietari (step) |
|---|---|
| `app/src/App.tsx` | W1 (2) → W11 (4) → W9 (5) → W12 (6) → W15 (7) |
| `app/src/components/Topbar.tsx` | W1 (2) → W9 (5) → W12 (6) |
| `app/src/main.css` | W1 (2, sezioni topbar/drawer/close per D20–D21) → W20 (2, sezioni canvas/pagina per D18–D19) → W9 (5, esclusivo in fase 2) |
| `app/src/styles/design-tokens.css` | W9 (esclusivo in fase 2, step 5) |
| `app/src/components/ExportPreviewModal.tsx` | W6 (1) → W13 (5) → W14 (6) → W18 (7) |
| `app/src/components/ExportPanel.tsx` | W6 (1) → W13 (5) → W14 (6) → W19 (7) |
| `app/src/store/useProjectStore.ts` | W5 (1) → W20 (2) → W10 (5) |
| `app/src/store/types.ts` | W5 (1) → W20 (2) |
| `app/src/canvas/CanvasStage.tsx` | W20 (2) |
| `app/src/canvas/CanvasLayer.tsx`, `ElementRenderer.tsx` | W5 (1) → W20 (2) |
| `app/src/storage/projectRepository.ts`, `migrations.ts`, `types.ts` | W11 (4) → W12 (6) → W15 (7) |
| `app/src/storage/assetRepository.ts` | W19 (7) — non tocca `storage/types.ts` |
| `app/src/compiler/cssRules.ts` | W16 (5) |
| `app/src/compiler/htmlBuilder.ts` | W14 (6) |
| `app/src/compiler/safeOutlookValidator.ts` | W6 (1, solo messaggi/helper; nessuna modifica delle regole) |
| Golden compiler (`compiler-golden.test.ts`, `roundtrip.golden.test.ts`, `elementCss.test.ts`) | W16 (5) — W17 crea solo test nuovi, non tocca i golden |
| `app/src/components/Toolbox.tsx` | W2 (1) → W7 (4) → W17 (5) |
| `app/src/layers/LayersPanel.tsx` | W7 (4) → W8 (5) |
| `ColorPicker.tsx`, `AssetUploader.tsx`, `AssetDrawer.tsx`, `Dialog.tsx`, `HelpPopover.tsx`, `InspectorSection.tsx` | W21 (5, pulizia emoji-icona) |
| `app/src/components/PropertiesPanel.tsx` | W4 (2, revisione D17) → W7 (4) → W10 (5) |
| `app/src/utils/snapping.ts` | W5 (1) → W20 (2, righe orizzontali) |
| `app/src/components/PageSettingsPanel.tsx` | W4 (2, revisione D17) → W7 (4) → W14 (6) |
| `app/src/components/ZoomGridPill.tsx` | W5 (1) → W20 (2) → W7 (4) |
| `app/src/hooks/useElementDrag.ts` | W1 (2) |

Regola: se due workstream dello stesso step dovessero toccare lo stesso file, lo step è sbagliato e va spezzato o il workstream va spostato allo step successivo.

### 6.4 Orchestrazione agenti

- Ogni workstream viene delegato con un agente dedicato che eredita lo **stesso modello scelto nel CTO** (nessun override esterno); gli agenti dello stesso step partono in parallelo su file disgiunti.
- **Revisione e gate** restano all'orchestratore: ispezione del diff, verifica dei contratti congelati, esecuzione dei gate della Sezione 9 e decisione sul commit.
- Se un gate fallisce: fix minimo nel workstream colpevole; dal terzo tentativo di fix entra un agente di debug (protocollo Stop rule, Sezione 10).
- La pausa richiesta dall'utente a fine Fase 1 (dopo Step 3, con push) sospende la roadmap prima dello Step 4.

---

## 7. Fase 1 — card dei workstream

### W1 — Shell e toolbar `[Step 2 — in revisione per D16–D21]`

**Obiettivo:** layout senza inspector destro, toolbar orizzontale sopra il pannello sinistro, anteprima funzionante, safeOutlook sui nuovi progetti, etichette leggibili, azioni header a destra, X sul pannello laterale.

**File:** `App.tsx`, `Topbar.tsx`, `ContextualToolbar.tsx` (eliminabile), `hooks/useElementDrag.ts`, `main.css` (solo sezioni topbar/drawer/close per D20–D21), test `App-shell`, `App`, `app-bootstrap`. La mini barra `LeftToolbar` e `styles/left-toolbar.css` sono **eliminate** (D16).

**Requisiti:**
- Rimuovere `<aside className="lookout-inspector">`; canvas più largo.
- Colonna sinistra: toolbar in cima, poi rail + drawer. Drawer iniziale desktop `'pages'`.
- **D16 — Nessuna mini barra strumenti:** elimina `LeftToolbar` e il relativo CSS. Il puntatore è sempre in modalità selezione (default implicito, anche dopo un inserimento). Niente creazione di elementi con click/drag da barra: gli elementi si inseriscono esclusivamente cliccando l'elemento nel pannello strumenti (Toolbox). I controlli dell'elemento (colore, dimensione testo, allineamento, opacità) restano solo nel pannello Proprietà che si apre cliccando sull'elemento. Rimuovere il codice di disegno/DRAW_TYPE non più usato.
- **D20 — Azioni header a destra:** "Anteprima", "Esporta HTML" e "Impostazioni pagina" allineati a destra nell'header. Via badge Outlook e prop `preview`; "Anteprima" → `onPreview` che fa `saveProject()` + `setExportSignal(+1)`.
- **D21 — Chiusura pannello:** la X di chiusura del pannello laterale sta sul pannello stesso (intestazione del pannello/rail), non nell'header in alto a destra; l'header non mostra X di chiusura del pannello.
- Rail invariato: testid `shell-toggle-toolbox`, `shell-toggle-pages`, `shell-toggle-assets`.
- Modalità stretta (<1024 px): toolbar sopra il viewport canvas, drawer in overlay.
- `safeOutlook: true` nei 3 oggetti PageSettings creati in `App`.
- `role="toolbar"`, `aria-label="Strumenti di editing"`, label/title su ogni pulsante. Solo token.

**Accettazione:** typecheck; test shell verdi; nessun pannello destro; **nessuna mini barra strumenti**; elementi inseribili solo dal pannello strumenti; controlli element solo nel pannello Proprietà; Anteprima/Esporta HTML/Impostazioni pagina a destra; X sul pannello; anteprima incrementa il segnale export.

### W2 — Toolbox collassabile `[Step 1 — FATTO]`

**File:** `Toolbox.tsx`, test `toolbox`, `toolbox-a11y`.

**Requisiti:** header categoria come `<button aria-expanded>`; tutte chiuse di default; contenuto non montato se chiuso; chevron `aria-hidden`; drag&drop, click, tastiera e upload immagine invariati a categoria aperta.

**Accettazione:** test aggiornati (apertura prima dell'interazione; nuovo test "chiuse di default" e toggle).

### W3 — ColorPicker `[Step 1 — FATTO]`

**File:** nuovi `ColorPicker.tsx`, `utils/color.ts`, `styles/color-picker.css`, nuovo test colore.

**Requisiti:**
- Trigger swatch + hex (`compact`: solo swatch/chevron); popover con chiusura Esc/click esterno; `role="dialog"`.
- Spettro canvas saturazione/valore + slider hue + input HEX (`#rgb`/`#rrggbb`, normalizza; invalido non emette). Niente alpha.
- "Da immagine": immagini asset (repository) e immagini del documento; preview su canvas, click campiona pixel (flatten su bianco).
- "Nel documento": palette deduplicata da `fill`, `stroke`, `color`, sfondo pagina; click emette.
- Contagocce nativo se `window.EyeDropper` disponibile.
- Guardie per jsdom senza canvas 2D: nessun crash, funzioni pure testabili.

**Accettazione:** test utility colore + smoke component; policy/tokens verdi.

### W4 — Proprietà e impostazioni pagina `[Step 2 — in revisione per D17]`

**File:** `PropertiesPanel.tsx`, `PageSettingsPanel.tsx`, test `page-settings`.

**Requisiti:**
- I controlli dell'elemento selezionato vivono **solo qui** (D16): nessuna mini barra esterna.
- `fill`/`stroke`/`color` e sfondo pagina → `ColorPicker`.
- `fontFamily` select D14; `fontWeight` select 400/600/700; `textAlign` segmenti left/center/right/justify; `borderStyle` select; `opacity` slider 0–1 con percentuale.
- **D17 — Etichette leggibili:** nessuna etichetta tecnica da codice (`font-weight`, `text-align`, `border-style`, `opacity`, `fill`, `stroke`, `background-color`, `font-family`, `font-size`); usarne di normali in italiano (es. "Grassetto"/"Spessore", "Allineamento testo", "Stile bordo", "Opacità", "Riempimento", "Contorno", "Sfondo", "Tipo di carattere", "Dimensione testo").
- Rimuovere etichette superflue o ripetute (es. titolo sezione + label che dicono la stessa cosa); mantenere solo quelle necessarie alla comprensione.
- Restano testuali `text`, `href`, `src`, `alt`. Numerici restano `NumericInput` con unità.
- `mappingByTab`, testid e sezione Outlook invariati.

**Accettazione:** typecheck; test page-settings + numeric-input + InspectorSection verdi; audit visivo delle etichette senza nomi tecnici né duplicati.

### W5 — Griglia e snapping `[Step 1 — FATTO]`

**File:** `store/types.ts`, `store/useProjectStore.ts`, `canvas/CanvasLayer.tsx`, `canvas/ElementRenderer.tsx`, `ZoomGridPill.tsx`, nuovo `utils/snapping.ts`, nuovo test snapping; aggiornare `state-contract` (+snapshot) e `app-project-cycle` solo se serve.

**Requisiti:**
- `view.snapEnabled` default true + `toggleSnap`; reset true in `setProject`/`loadProject`; `safeOutlook` default true nello stato iniziale.
- 12 colonne proporzionali alla larghezza pagina; snap live durante il drag; guide verticali solo durante il drag (`listening=false`).
- Pillola ridisegnata compatta: icone SVG, token, `aria-pressed` su griglia e "Aggancia", percentuale tabular-nums.

**Accettazione:** test snapping, canvas, canvas-geometry, state-contract verdi; snapshot aggiornati con `-u` solo per i cambi attesi.

### W6 — Anteprima ed export `[Step 1 — FATTO]`

**File:** `ExportPreviewModal.tsx`, `ExportPanel.tsx`, `compiler/safeOutlookValidator.ts` (solo messaggi), test export/post-build.

**Requisiti:**
- Miglioramento visivo modal: sfondo neutro, foglio centrato, ombra, scroll interno, toggle Desktop 600 / Mobile 375, chrome editor assente, immagini caricate, header/footer sticky.
- Con `safeOutlook` attivo ed errori bloccanti: azioni export disabilitate + callout con frasi italiane semplici; helper esportata `getFriendlyIssue(issue)` con test.
- Nessun cambio al contratto di compilazione o ai file generati.

**Accettazione:** test export verdi; helper testato; typecheck.

### W20 — Zoom scalato, altezza pagina e griglia orizzontale `[Step 2]`

**Obiettivo:** lo zoom scala insieme contenuto e pagina/canvas senza tagli; l'altezza della pagina si regola dalla maniglia in fondo rispettando gli elementi presenti; la griglia ha anche righe orizzontali con snap.

**File:** `store/types.ts`, `store/useProjectStore.ts`, `canvas/CanvasStage.tsx`, `canvas/CanvasLayer.tsx`, `canvas/ElementRenderer.tsx`, `components/ZoomGridPill.tsx`, `utils/snapping.ts`, `main.css` (solo regole di layout canvas/pagina), test `canvas`, `canvas-geometry`, `snapping`, `state-contract` (+snapshot solo se il contratto cambia), nuovi test per zoom/pagina/griglia.

**Requisiti:**
- **D18 — Zoom che scala la pagina:** i controlli `+`/`-` (e scorciatoie esistenti) scalano insieme contenuto e canvas/pagina: la pagina (base 600 px) si allarga/restringe proporzionalmente allo zoom del contenuto. Nessun clipping a destra, nessun elemento tagliato dopo lo zoom; il foglio resta centrato e scrollabile correttamente nell'area di lavoro. La geometria di snapping/griglia resta coerente alla scala.
- **D19 — Maniglia altezza pagina:** pallino/maniglia in fondo alla pagina, trascinabile su e giù per allungare o accorciare la pagina.
  - Allungamento: libero fino a un massimo ragionevole (es. 5000 px; riusare costanti esistenti se presenti).
  - Riduzione: vietata oltre l'ultimo pixel dell'elemento più in basso (bounding box più basso tra gli elementi non nascosti, incluse eventuali ombre/bordi se già considerati); si può accorciare solo lo spazio vuoto. Se il trascinamento va oltre il limite, la maniglia si ferma al confine consentito (clamp visivo e nel valore salvato).
  - Altezza minima di pagina (es. 200 px); il valore è arrotondato a interi px.
  - Accessibilità: maniglia focusabile, `role="separator"`, `aria-orientation="horizontal"`, `aria-valuenow`/`aria-valuemin`/`aria-valuemax`, `aria-label="Altezza pagina"`; frecce su/giù da tastiera; stato hover/focus/drag visibile con token; niente emoji.
- Persistenza dell'altezza nella PageSettings del progetto, coerenza con undo/redo (azione store), roundtrip/load e export invariati salvo la dimensione pagina già prevista.
- **D22 — Righe orizzontali con snap:** griglia anche orizzontale con passo fisso **intero di 20 px** (`OUTLOOK_ROW_STEP = 20`, linee a 0, 20, 40, … fino a pageHeight). `getRowLines(pageHeight)` e `snapElementY({ y, height, pageHeight, threshold? })` con snap del bordo superiore/inferiore alla riga più vicina entro 6 px, clamp `[0, pageHeight - height]`, output interi. Snap X e Y live e indipendenti durante il drag; guida orizzontale solo durante il drag agganciato; righe visibili col toggle griglia; una sola Line per orientamento (niente nodi per riga) per prestazioni e resa stabile nei client email (niente subpixel).
- Solo token CSS; nessun colore hardcoded.

**Accettazione:** test zoom (pagina e contenuto scalano insieme, nessun taglio a destra); test altezza (clamp inferiore sull'ultimo elemento, allungamento, tastiera, persistenza/undo); test righe orizzontali (linee a 20 px, snap superiore/inferiore, soglia, clamp, drag Y, guide); `canvas`, `canvas-geometry`, `snapping`, `state-contract` verdi; snapshot aggiornati solo per cambi attesi.

---

## 8. Fase 2 — card dei workstream

Prerequisito comune: fase 1 committata (dopo Step 3). Valgono le regole della Sezione 5.

### W7 — Icone SVG + mini design system (PR-01, PR-02) `[Step 4 — FATTO]`

**File:** nuovi `components/ui/` (`Icon`, `Button`, `IconButton`, `Input`, `Select`, `SegmentedControl`, `Slider`, `Swatch`), nuovo `styles/ui.css`; migrazione controlli in Topbar, Toolbox, LayersPanel, PropertiesPanel, PageSettingsPanel, ExportPanel, ExportPreviewModal, ZoomGridPill (la LeftToolbar non esiste più, D16).

**Requisiti:** set icone 20×20 a tratto, zero emoji-icona; controlli unici con token; nessun cambio di logica; a11y invariata; audit trasversale D17 su tutti i componenti migrati per rimuovere etichette tecniche/duplicate residue e usare italiano semplice.

**Accettazione:** nessuna emoji-icona residua; typecheck/lint/test verdi.

### W8 — Livelli avanzati (PR-03) `[Step 5]`

**File:** `layers/LayersPanel.tsx`, test livelli.

**Requisiti:** drag&drop riordino via `reorderElements`; ricerca; miniatura/colore; **pulsante "Elimina livello"** con `aria-label`, disabilitato se lock o con figli; undo esistente; **D24** riga livello senza overflow orizzontale: tutti i controlli (frecce, lucchetto, visibilità, elimina) dentro il box del drawer largo, con spaziature coerenti su 1280 e 1024 px.

**Accettazione:** elimina con undo; riordino accessibile anche da tastiera; test aggiornati.

### W9 — Topbar a gruppi + tema chiaro (PR-05) `[Step 5]`

**File:** `Topbar.tsx`, `App.tsx`, `main.css`, `design-tokens.css`, test shell.

**Requisiti:** gruppi File/Modifica/Vista/Esporta con overflow; visibili Nuovo/Salva/Anteprima/Esporta; **D20** "Anteprima", "Esporta HTML" e "Impostazioni pagina" restano allineati a destra nell'header (i gruppi a sinistra, le azioni principali a destra); **D17** etichette in italiano semplice anche nei menu/tooltip; **D23 solo tema chiaro**: interfaccia light, nessuna dark mode né toggle tema, foglio bianco; nuovi token dedicati coerenti col tema chiaro; **D24 pannello laterale**: etichette rail più piccole (Strumenti, Nascondi proprietà e livelli, Asset), padding interno di drawer e lista livelli (box non a filo dei lati, scrollbar che non copre "Avanzate"), drawer più largo (~340–360px) così i controlli della riga livello restano dentro il box; verifica a 1280 e 1024 px.

**Accettazione:** usabile a 1280×720 e 1024 px; tokens-check verde; test aggiornati.

### W10 — Format painter (PR-09) `[Step 5]`

**File:** `store/useProjectStore.ts` (nuova azione stile), `PropertiesPanel.tsx` (pulsanti copia/incolla stile; la LeftToolbar non esiste più, D16), test.

**Requisiti:** copia/incolla stile limitato a tipografia, colori, bordi; esclusi posizione/dimensioni; undo singolo per incollata; pulsanti con stato, collocati nel pannello Proprietà.

**Accettazione:** applica a più elementi; test store e toolbar.

### W11 — Onboarding e checklist (PR-10) `[Step 4 — FATTO]`

**File:** nuovo `Onboarding.tsx`, `storage/*` per stato checklist, `App.tsx`, test.

**Requisiti:** 3 step (larghezza, palette, primo blocco), skip, checklist persistita per progetto, non bloccante.

**Accettazione:** mostra al primo avvio; stato salvato; skip non blocca.

### W12 — Autosave visibile e versioni (PR-11) `[Step 6]`

**File:** `storage/projectRepository.ts`, `storage/migrations.ts`, `App.tsx`, `Topbar.tsx`, test storage.

**Requisiti:** "Salvato alle HH:MM"; ultime 10 versioni per progetto in IndexedDB; ripristino con conferma; pulizia automatica; migrazione dati esistenti.

**Accettazione:** versioni max 10; ripristino sicuro; test storage verdi.

### W13 — Export pack (PR-12) `[Step 5]`

**File:** `ExportPanel.tsx`, `ExportPreviewModal.tsx`, nuovo `utils/exportPack.ts`, test.

**Requisiti:** HTML self-contained (immagini base64) + `.eml` di test + `README.txt`; nessuna dipendenza nuova; ZIP solo con approvazione esplicita.

**Accettazione:** file apribili; immagini incluse; export esistente invariato.

### W14 — Pre-flight e guardrail (PR-13, PR-19) `[Step 6]`

**File:** nuovo `utils/preflight.ts`, `ExportPanel.tsx`, `ExportPreviewModal.tsx`, `compiler/htmlBuilder.ts` (solo meta color-scheme), `PageSettingsPanel.tsx`, test.

**Requisiti:**
- Controlli: alt mancanti, link vuoti/#, contrasto, immagini pesanti, dimensione HTML; lista "vai al problema".
- Blocco solo con `safeOutlook` attivo ed errori; avvisi informativi altrimenti.
- Guardrail immagini: alt obbligatorio, `bgcolor` fallback.
- Opzione **"Forza tema chiaro nell'email (best effort)"** default ON: meta `color-scheme: light only`, colori espliciti, fallback `[data-ogsc]`/Gmail.
- Nota UI: Outlook desktop di solito rispetta i colori espliciti; Gmail/Apple possono invertire. Matrice client nel doc.

**Accettazione:** helper preflight testati; condizione di blocco corretta; matrice documentata.

### W15 — Gestione progetti (PR-14) `[Step 7]`

**File:** `ProjectBar.tsx` (o sostituzione), nuovo `ProjectManagerModal.tsx`, `storage/types.ts` (tag), `storage/migrations.ts`, `projectRepository.ts`, `App.tsx`, test.

**Requisiti:** rimosso il `<select>` dalla topbar; pulsante **"Apri progetto"** che apre modal con ricerca, tag, duplica, rinomina, elimina, import, download; Nuovo/Salva restano in topbar.

**Accettazione:** nessun dropdown progetto in header; ricerca/tag funzionanti; migrazione con tag vuoti.

### W16 — Font fallback (PR-16) `[Step 4 — FATTO, anticipato]`

**File:** `compiler/cssRules.ts`, `utils/elementCss.ts` (se necessario), golden test.

**Requisiti:** stack safe per ogni font D14; golden aggiornati intenzionalmente con diff rivisto.

**Accettazione:** export con stack completi; golden verdi.

### W17 — Blocchi Outlook-safe (PR-17) `[Step 5]`

**File:** `presets/presets.ts`, `store/elementFactory.ts`, `Toolbox.tsx`, compiler test.

**Requisiti:** categoria "Blocchi" (header, hero, 2 colonne, footer) come elementi modificabili, pattern table-based; inserimento solo cliccando l'elemento nel pannello strumenti (D16); export valido.

**Accettazione:** inserimento da toolbox; validator SAFE o PARTIAL motivato; test.

### W18 — Simulatore Outlook (PR-18) `[Step 7]`

**File:** `ExportPreviewModal.tsx`, nuovo `utils/outlookSimulator.ts`, test.

**Requisiti:** scheda "Outlook Desktop" approssimata (no border-radius/flex/grid, fallback immagini), avvisi "effetto non supportato"; dichiarata come simulazione.

**Accettazione:** toggle funzionante; export reale invariato; avvisi coerenti col validator.

### W19 — Budget Gmail (PR-20) `[Step 7]`

**File:** `utils/preflight.ts` (estensione), `ExportPanel.tsx`, `AssetDrawer.tsx`/`assetRepository.ts` (peso), test.

**Requisiti:** contatore HTML/immagini con soglia ~102 KB e suggerimenti; solo avvisi.

**Accettazione:** warning su progetto pesante; nessun blocco; test soglie.

### W21 — Pulizia emoji-icona residue (supporto a W7) `[Step 5]`

**File:** `ColorPicker.tsx`, `AssetUploader.tsx`, `AssetDrawer.tsx`, `Dialog.tsx`, `HelpPopover.tsx`, `InspectorSection.tsx` e test diretti collegati.

**Requisiti:** sostituire ogni emoji/simbolo-icona con `Icon`/`IconButton` del design system (o SVG inline 20×20 a tratto coerente), mantenendo aria-label, title, testid e comportamento; nessun cambio di logica; etichette D17.

**Accettazione:** zero emoji-icona nei file indicati; test dei componenti verdi; typecheck/lint verdi.

---

## 9. Gate di qualità

Da eseguire in `app/`:

| Gate | Comando | Atteso |
|---|---|---|
| Typecheck | `rtk npm run typecheck` | 0 errori |
| Lint | `rtk npm run lint` | 0 warning |
| Unit | `rtk npm test` | tutti verdi (433 dopo Step 1 + nuovi) |
| Build | `rtk npm run build:dist` | OK |
| Token | `rtk npm run tokens:check` | OK |
| Policy | `rtk npm run policy-check` | OK |
| Guard | `rtk npm run guard` | OK |
| Size | `rtk npm run size:check` | OK |
| Audit prod | `rtk npm run audit:prod` | 0 high/critical |
| E2E (opzionale) | `rtk npm run test:e2e` | smoke/visual su Windows |

Test nuovi minimi:
- `utils/color.test.ts`: normalizzazione HEX, HEX↔RGB, HSV↔RGB, input invalido. `[fatto]`
- `ColorPicker.test.tsx`: apertura, onChange, palette documento, no crash jsdom. `[fatto]`
- `snapping.test.ts`: colonne verticali, linee, snap sinistra/destra, soglia, clamp. `[fatto]`; righe orizzontali a 20 px, snap superiore/inferiore, soglia, clamp Y (Step 2, D22).
- `export-friendly-errors.test.ts`: mapping messaggi + blocco. `[fatto]`
- `zoom-page.test.ts` (Step 2, W20): zoom scala pagina e contenuto insieme, nessun clipping a destra, coerenza griglia/snapping alla scala.
- `page-height.test.ts` (Step 2, W20): maniglia, clamp inferiore all'ultimo elemento più in basso, allungamento, minimo, tastiera, persistenza/undo.
- Griglia orizzontale (Step 2, D22): righe a 20 px visibili col toggle, guida orizzontale durante il drag agganciato, nessun nodo per riga.
- `preflight.test.ts` (fase 2): regole e soglie.
- Aggiornamenti: `toolbox*`, `App*`, `page-settings`, `state-contract`, `app-project-cycle`, `canvas*`, golden compiler (fase 2).
- Audit etichette (Step 2, D17): nessun nome tecnico CSS visibile nei pannelli/controlli; nessuna etichetta duplicata.

### Regole dei gate

- Gate verde = analisi statica pulita + suite completa verde + formattatore del progetto (prettier).
- Una review per blocco, sul diff (`git diff`), non sui file interi; checklist: contratto, scope, test congelati, regressioni, niente debito silenzioso.
- Lint severo con poche eccezioni, ognuna documentata (motivo + violazioni evitate); zero soppressioni inline senza motivo.
- Guardie architetturali come test (tetti di righe, struttura cartelle, pattern vietati, dipendenze minime).
- Test pragmatici: accettazione prima del codice su comportamento nuovo o rischioso; test-after ammesso per refactor, copy, config e modifiche triviali. Un difetto = un test di regressione.
- Flake = fermare la linea: un test instabile si corregge (orologio fisso, seed, isolamento), non si rilancia sperando né si disattiva.
- Da review a guardia: alla seconda volta che la stessa osservazione compare, si trasforma in guardia automatica (test/lint/script) e si registra tra le guardie del progetto.
- Foto/snapshot: update 1 volta, verifica 1 volta; nel diff devono cambiare solo le foto previste.
- Performance: misura, non indovinare. Soglie come guardie catastrofiche (~1,5–2× sul caso peggiore osservato), esecuzione da sola, mai in parallelo o dentro la suite. Soglia superata = il blocco non si chiude: si profila e si propone il fix. Mai alzare la soglia. Soglie e documento si aggiornano nello stesso commit.
- Output compatto con log su file: i run lunghi (suite completa, performance, foto, e2e) scrivono il log completo in un file e mostrano solo i fallimenti; i log non si incollano nei report.

### Manutenzione della suite di test

- Profilo dei tempi una volta per repo: si misura la durata di ogni file; i 5 più lenti si ottimizzano per primi (setup condiviso, dataset più piccoli, meno attese fisse). Le asserzioni non si toccano.
- File di test più piccoli: il runner parallelizza fra file e serializza dentro; un file lento si spezza in più file con gli stessi test.
- Mappa diff→test: script che traduce il diff nelle aree di test da eseguire (test mirato chirurgico); senza mappa diretta: area più vicina + guardie.
- Il profilo si registra (file più lenti + data ultima misura); si rifà quando la suite cresce molto e a ogni release major.

---

## 10. Protocollo QA e integrazione

1. Fine step/onda: l'orchestratore esegue i controlli minimi (D25: typecheck + test mirati solo se necessari; build/tokens/policy solo se toccati). La suite completa (Sezione 9) si esegue solo a fine fase (Step 8/QA finale).
2. Fallimenti: prima il fix minimo nel workstream colpevole; poi, se ambiguo, agente `debugger`/`team-qa`.
3. Snapshot: rigenerare solo quelli attesi (`npx vitest run <test> -u`) e rivedere il diff.
4. CRLF: se compaiono modifiche solo di fine riga, `git checkout -- app/src/__tests__/__snapshots__`.
5. Gate verde → commit atomico dello step/onda con messaggio convenzionale.
6. Push solo a fine fase (Step 3 e Step 8) o a fine step concordata, mai da dentro un workstream.

**Budget dei comandi (onda normale) — aggiornato D25**
- Test mirati: SOLO quelli necessari all'area toccata, una passata; evitare di rilanciare test non collegati al diff.
- Suite completa + analisi: **0 durante gli step**; 1 (+1 solo se serve un fix al gate, massimo 2) solo a fine fase (Step 8/QA finale), output compatto e log su file.
- Performance: 0; 1, da sola, solo se l'onda tocca le prestazioni.
- Foto/snapshot: 0; 1 update + 1 verifica solo se l'aspetto cambia.
- Prove manuali/device: 0; per ondata/release.
- Review: 1, sul diff, dentro il gate.

**Stop rule**
- Massimo 2 tentativi di fix in totale nella sessione; dal terzo entra il debugger (causa radice, fix minimo, test di regressione).
- Dopo ogni fix: mirati → suite una volta → si chiude.
- Vietato: saltare i test (`skip`), disattivarli, alzare soglie, modificarli per farli passare senza l'ok dell'orchestratore.
- Fast-path non-codice: un blocco che tocca solo documenti/commenti/testi non compilati non esegue analisi né suite; si chiude quando i documenti sono a posto e nessun file di codice è cambiato. Il gate si riapre appena entra codice.

Commit previsti:
- `chore(deps): allinea package-lock` `[già fatto: 57d4df8]`
- Step 1 `[fatto]`: `feat(ui): color picker, toolbox collassabile, griglia 12 colonne e anteprima export` (`0edf3dd`)
- Step 2: `feat(ui): shell con toolbar orizzontale e proprietà grafiche`
- Step 4: `feat(ui): design system interno e onboarding con checklist`
- Step 5: `feat(ui): chrome scuro, livelli avanzati, format painter, export pack, font fallback e blocchi Outlook`
- Step 6: `feat: versioni progetto, pre-flight e guardrail export`
- Step 7: `feat: gestione progetti, simulatore Outlook e budget Gmail`
- Step 8: commit di fix/regressioni solo se necessari.
- Step 10: `docs: changelog e chiusura refactoring`

---

## 11. Checklist manuali

### Regole UI/UX trasversali (tutte le ondate)

- Il colore non è l'unico segnale di uno stato: aggiungere sempre icona/etichetta/testo (accessibilità daltonismo).
- Non riutilizzare la stessa tinta per due concetti diversi in moduli diversi (collisione di significato).
- Le animazioni rispettano "ridotto movimento" (`prefers-reduced-motion`); nessuna informazione veicolata solo dal movimento.
- Icone della stessa famiglia e spessore; niente emoji-icona.
- Numeri variabili (contatori, percentuale zoom) con larghezza fissa (`font-variant-numeric: tabular-nums`).
- Spazio/larghezza riservati per testi variabili, così il layout non salta.
- Ogni token definito deve avere un consumatore; niente ombre/elevazioni duplicate a mano.
- Controlli sempre a tema (niente default del browser fuori paletto).
- Controlli globali (preferenze vista) sincronizzati tramite lo store centrale, non a mano.
- Hook di test/diagnostica dietro flag di debug, mai attivi in produzione.
- Snapshot/foto: aggiornare solo per cambi d'aspetto previsti, mai "perché tanto il test falliva".

### Etichette (D17) — glossario rapido

| Etichetta tecnica (vietata) | Etichetta utente (consigliata) |
|---|---|
| `font-family` | Tipo di carattere |
| `font-size` | Dimensione testo |
| `font-weight` | Grassetto / Spessore |
| `text-align` | Allineamento testo |
| `border-style` | Stile bordo |
| `opacity` | Opacità |
| `fill` | Riempimento |
| `stroke` | Contorno |
| `color` | Colore testo |
| `background-color` | Sfondo pagina |
| `letter-spacing` | Spaziatura lettere |

Regola: se un'etichetta ripete il titolo della sezione o è ovvia dal controllo, toglierla; se serve, usare una frase normale in italiano.

### Fase 1

- [ ] Toolbox: tutte chiuse; apertura/chiusura; drag di una card.
- [ ] Nessuna mini barra strumenti sopra il menu sinistro; inserimento elementi solo cliccando l'elemento nel pannello strumenti; controlli dell'elemento nel pannello Proprietà cliccando l'elemento.
- [ ] Griglia: colonne verticali E righe orizzontali (passo 20 px); snap in entrambe le direzioni, guide durante il drag, nessun taglio con lo zoom.
- [ ] Color picker contestuale, slider opacità, allineamento e dimensione testo funzionanti; tutto disabilitato con elemento bloccato.
- [ ] Etichette: nessun nome tecnico (`font-weight`, `text-align`, `border-style`, `opacity`, `fill`, `stroke`, `background-color`); testi in italiano semplice; niente etichette duplicate/superflue.
- [ ] Zoom `+`/`-`: pagina e contenuto scalano insieme; nessun contenuto tagliato a destra; griglia/snapping coerenti alla scala.
- [ ] Maniglia/pallino in fondo alla pagina: allunga liberamente; accorcia solo fino all'ultimo pixel dell'elemento più in basso; utilizzabile da tastiera.
- [ ] "Anteprima", "Esporta HTML" e "Impostazioni pagina" allineati a destra nell'header.
- [ ] X di chiusura del pannello laterale sul pannello stesso, non nell'header in alto a destra.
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
- [ ] Pannello laterale (D24): etichette rail più piccole, padding interno, scrollbar senza coprire "Avanzate", controlli riga livello tutti dentro il box, drawer più largo; verifica 1280 e 1024 px.
- [ ] Topbar a gruppi e interfaccia solo tema chiaro (nessuna dark mode); layout a 1024 px.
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
| PR-05 | Topbar a gruppi + tema chiaro (no dark mode) | W9 |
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
| Conflitti di file tra agenti | Media | Step + matrice Sezione 6.3 |
| Snapshot/CI rossi per default cambiati | Alta | Aggiornamento mirato in W5, review QA |
| Hex nei CSS (policy-check) | Media | Colori solo inline/TSX come dati; chrome a token |
| jsdom senza canvas 2D | Alta | Guardie `getContext` null + test puri |
| Layout stretto rotto dalla toolbar | Media | Toolbar overlay sopra canvas <1024 px |
| Drag toolbar impreciso con pan/zoom | Media | Coordinate via `CanvasDropContext` + test |
| Export bloccato troppo aggressivo | Media | Blocco solo con `safeOutlook` ed errori |
| W7 tocca molti componenti | Media | W7 da solo sui suoi file, prima delle altre; in parallelo solo con W11 che non condivide file |
| Versioni progetto: crescita storage | Bassa | Max 10 + pulizia |
| Export pack senza ZIP lib | Bassa | HTML self-contained + .eml + README |
| Dark mode non forzabile ovunque | Media | Best effort + matrice client |
| Golden export cambiano per font stack | Media | Diff rivisto e aggiornamento intenzionale |
| Perdita dati su storage/migrazioni (W12, W15) | Bassa | Protocollo lavori a rischio (Sez. 5): test prima, prova non-perdita, gate doppio |
| Test instabile (flake) | Media | Fermare la linea, correggere il determinismo, mai disattivare (Sez. 9) |
| Soglie performance alzate per far passare | Bassa | Mai alzare la soglia; profilo e fix (Sez. 9) |
| Review superficiale su file interi | Media | Review sul diff con checklist (Sez. 9) |
| Clipping allo zoom / altezza pagina che taglia elementi | Media | Test zoom-page e page-height; clamp sull'ultimo elemento; verifica manuale Sezione 11 |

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
| 2026-12-14 | Integrate regole da DEBUG_CHECKLIST.md e BEST_PRACTICES.md (punti 2, 3, 4, 5, 7): scrittura codice, lavori a rischio, gate, suite test, UI/UX |
| 2026-12-14 | Step 1 completato (W2, W3, W5, W6): 433 test verdi, gate verdi, commit `0edf3dd`; guard aggiornato con eccezioni compiler (W6/W14/W16) |
| 2026-12-14 | Roadmap riorganizzata in 10 step paralleli; matrice file contesi aggiornata (W11 in catena `App.tsx`) |
| 2026-12-14 | Seconda tornata richieste utente integrate (D16–D21, W20): toolbar solo Seleziona, etichette semplici, zoom scalato con pagina, maniglia altezza pagina, azioni header a destra, X sul pannello; Step 2 ampliato a W1+W4+W20 |
| 2026-12-14 | Step 2: W1 e W4 implementati dagli agenti (non committati) e da riallineare a D16–D21; W20 da avviare |
| 2026-12-14 | Dietrofront mini barra: rimossa del tutto (D16 aggiornata); controlli solo nel pannello Proprietà. Aggiunta griglia orizzontale a 20 px con snap Y (D22, W20) |
| 2026-12-14 | Step 2 completato (W1, W4, W20): commit `c9dee31`; gate verdi (40 file, 491 test, build, tokens, policy, guard, size, audit). Prossimo Step 3: QA Fase 1 + push |
| 2026-12-14 | Step 3 completato: Fase 1 pushata su `origin/master` (`80c7910`). Step 4 avviato con W7+W11+W16 in parallelo (W16 anticipato per overlap) |
| 2026-12-14 | Step 4 completato (W7, W11, W16): commit `8469116`, 42 file / 514 test, gate verdi. Step 5 avviato con W9, W8, W10, W13, W17, W21 (6 agenti paralleli) |
| 2026-12-14 | Correzione utente D23: interfaccia SOLO tema chiaro, nessuna dark mode; W9 "chrome scuro" sostituito da "tema chiaro" (nessun toggle tema) |
| 2026-12-14 | Aggiunta D24: rifinitura pannello laterale sinistro (etichette rail più piccole, padding interno, scrollbar senza sovrapposizioni, drawer più largo per i controlli livello) |
| 2026-12-14 | Aggiunta D25: riduzione test — solo test mirati/necessari durante gli step; suite completa solo a fine fase (Step 8) |
| 2026-12-14 | Step 5 completato (W9 bis, W8, W10, W13, W17, W21, D24): commit `26a5f9d`; controlli D25 verdi. Step 6 avviato (W12 + W14 in parallelo) |
| 2026-12-14 | Step 6 completato (W12, W14): commit `11c9bb8`; controlli D25 verdi. Pausa utente prima dello Step 7 |
| 2026-12-14 | Step 7 avviato: W15 (gestione progetti), W18 (simulatore Outlook), W19 (budget Gmail) in parallelo |
| 2026-12-14 | Step 7 completato (W15, W18, W19): commit `cdd9d30`; controlli D25 verdi |
| 2026-12-14 | Step 8 QA Fase 2: 52 file / 617 test verdi, build/tokens/policy/guard/size/audit OK; Step 10 changelog 2026-12-14 aggiunto; Step 9 verifica visiva avviata |
| 2026-12-14 | Step 9 verifica Playwright: trovati 5 difetti (salva nuovo no-op, layout 1024, budget Gmail nel modal, nomi livelli, zoom ≥140%); fixati con 3 agenti e verificati |
| 2026-12-14 | Deduplica UI (sez. 16): header senza menu, solo icone + Gestisci progetti/Nuovo/Salva + Impostazioni mail/Anteprima ed esporta; versioni e gestione progetto nel modal; etichette chiare export; rimossi duplicati in Proprietà; elimina livello uniforme; flusso unico immagine via Asset; etichette griglia chiarite; ProjectBar rimosso |
| 2026-12-14 | Uniformità grafica (sez. 17): token controllo xs/sm/md e misure allineate (topbar 28px, pannelli 32px, livelli 26px, footer 32px, checkbox 16px, dialog 32px) |
| 2026-12-14 | Resize libero per elemento (sez. 18): checkbox "Blocca proporzioni" default ON, keepRatio Konva coerente, persistenza/undo |
| 2026-12-14 | QA finale chiusura: typecheck/lint/lint puliti, 52 file / 628 test verdi, build/tokens/policy/guard/size/audit OK; commit `73b87fe`; push completo su `origin/master` |
| — | Esecuzione fase 1 (in corso: Step 2–3 da eseguire) |
| — | Esecuzione fase 2 (da avviare: Step 4–10) |
| — | Pausa utente a fine Fase 1 (dopo Step 3) |

---

## 16. Deduplica UI (decisioni utente 2026-12-14, post Step 9)

**Header/Topbar**
- Rimuovere i menu File, Modifica, Vista, Esporta dall'header.
- Restano a sinistra: icone (annulla/ripeti ecc.), pulsanti Apri progetto, Nuovo, Salva.
- A destra: Impostazioni mail e un unico pulsante "Anteprima ed esporta".
- Le azioni di gestione progetto (versioni, importa, scarica, rinomina, elimina) vivono nel modal "Apri progetto" / "Gestisci progetti"; il titolo progetto in header non è più un input inerte.
- Griglia e Aggancia restano nella pillola zoom (+ scorciatoia G); zoom +/- nella pillola con piccola icona per tornare al 100%.

**Altre decisioni**
- B1: due download HTML rinominati in modo inequivocabile ("HTML senza immagini" / "HTML con immagini incluse").
- B2: upload immagine unico tramite libreria Asset (le card Media del Toolbox aprono lo stesso flusso e usano assetId).
- B3: "Elimina livello" e tasto Canc hanno lo stesso comportamento (deleteElement: contenitore eliminato, figli sganciati; disabled solo se bloccato).
- B4: onboarding invariato.
- B5: pillola zoom + icona reset 100%; niente comando zoom nel menu Vista (rimosso con i menu).
- C: altezza pagina resta sia come maniglia sia come campo numerico; etichette griglia chiarite ("Mostra/nascondi griglia" vs "Dimensione griglia"); rimossa la toolbar duplicata/morta di ExportPanel.
- A1–A3, A5–A8: risolti dalla rimozione dei menu e dalla concentrazione nel modal progetti.
- A9: CTA duplicata in EmptyStateInspector allineata/rimossa (resta il pulsante header Impostazioni mail).
- A10: rimosse da Proprietà le checkbox Visibile/Bloccato (si gestiscono dai Livelli).
- A11: rimosso da Proprietà il campo numerico Livello (ordine solo dai Livelli).
- D etichette: "Apri progetto" header → "Gestisci progetti" (nel modal "Apri selezionato"); redo → "Ripeti"; rimossa scorciatoia P non usata (view.preview senza effetto); "Salva tag"/"Salva HTML" espliciti; Help "Duplica elemento"; "Carica immagine" unificato.

---

## 17. Uniformità grafica trasversale (richiesta utente 2026-12-14)

Obiettivo: nessuna eccezione visiva non motivata tra controlli dello stesso tipo/contesto. Regole:
- Stessa altezza per i controlli nella stessa barra/riga: bottoni e IconButton topbar tutti alla stessa altezza; campi Input/Select/NumericInput dei pannelli alla stessa altezza; controlli riga Livelli tutti 28px o 26px coerenti.
- Bottoni primari/secondari/ghost: stessi padding, radius, font-size/weight, gap icona-testo; icone otticamente centrate e stessa dimensione.
- Input/Select/Slider/checkbox: bordo, radius, altezza e focus ring coerenti tra Proprietà, Impostazioni pagina, Export, Modali.
- Token condivisi per le altezze di controllo (es. `--control-height-sm/md`) in design-tokens.css, usati da ui.css/main.css; nessun valore magico sparso se esiste il token.
- Spaziature coerenti con i token `--space-*`; niente box a filo dei bordi, niente doppi bordi, niente controlli che escono dal contenitore.
- Header/footer di pannelli e modal con padding coerenti; etichette con stessa gerarchia tipografica.
- Numeri variabili con `tabular-nums`; tutti i controlli solo tema chiaro (D23).
- Verifica con Playwright: misurare le altezze computed dei gruppi di controlli (topbar, drawer Proprietà, righe Livelli, footer modal export) e correggere le differenze; screenshot a 1280×720 e 1024×768.

---

## 18. Resize libero per singolo elemento (richiesta utente 2026-12-14)

- Aggiungere un'opzione per elemento **"Blocca proporzioni"** (default attivo per compatibilità, disattivabile) nelle impostazioni dell'elemento (pannello Proprietà, scheda Layout), con checkbox/switch accessibile e aggiornamento via store (undo incluso).
- Con opzione attiva: il resize da angoli mantiene le proporzioni (comportamento attuale).
- Con opzione disattivata: si può modificare solo larghezza o solo altezza (anche da angoli e maniglie laterali) senza vincolo di proporzioni; i campi Larghezza/Altezza restano indipendenti.
- Persistenza nel modello elemento (`lockAspectRatio`/`preserveAspectRatio` opzionale, default true per elementi esistenti), nessuna migrazione distruttiva; escluso dal format painter (non è stile tipografico/colore/bordo).
- Il Transformer Konva usa `keepRatio` coerente con l'elemento selezionato (selezione singola usa il flag; selezione multipla: vincolo attivo solo se tutte le selezionate lo hanno attivo, altrimenti libero).
- Test minimi: typecheck + test mirato su store/transformer se necessario; verifica Playwright: con lock attivo angolo mantiene ratio; con lock disattivo si cambia solo larghezza o solo altezza.

---

## 19. Piano prove export / Outlook Desktop / destinatario (2026-12-14)

Dopo il push completo della Fase 2, generare 5 email di test self-contained (HTML + `.eml`) in `DOCS/outlook-tests/` con istruzioni e checklist screenshot. L'utente le apre in Outlook desktop, le invia a un destinatario e restituisce gli screenshot da Outlook desktop/destinatario.

| Test | Nome | Copertura |
|---|---|---|
| 1 | Tipografia e allineamento | Tutti i 9 font D14, dimensioni, pesi 400/600/700, allineamento sinistra/centro/destra/giustificato, colori testo, interlinea e spaziatura lettere; verifica fallback font |
| 2 | Colori, bordi e forme | Sfondo pagina colorato, sfondo elemento, bordi (stili/spessori), angoli arrotondati (attesi squadrati in Outlook), opacità; forme rettangolo/quadrato/cerchio/ellisse/linea/triangolo/stelline/frecce/chevron/badge, pulsanti colorati, separatore |
| 3 | Immagini e link | Immagini incorporate base64 (PNG/JPG, GIF/SVG se supportati), alt e fallback, link su testo e su pulsante cliccabili dal destinatario, immagini con dimensioni/ombre/angoli (semplificati da Outlook) |
| 4 | Blocchi Outlook-safe e layout | Blocchi Intestazione, Apertura (hero), Due colonne, Piè di pagina; contenitore annidato con figli; spaziature e larghezze table-based; verifica impilamento/colonne |
| 5 | Email completa realistica | Progetto ampio (es. 700/800 px), tema chiaro forzato nell'email (`color-scheme`, fallback Outlook/Gmail), combinazione di header/hero/testi/immagine/button/link/divider/due colonne/footer, contenuto lungo e budget Gmail; verifica ricezione, inoltro/risposta e resa finale |
| 6 | Immagine con testo sovrapposto | Immagine banner con sopra titolo, sottotitolo, paragrafo e pulsante sovrapposti sul canvas (stessa area dell'immagine) + testo di controllo sotto. Outlook non supporta overlay assoluti: il test documenta cosa succede davvero (atteso avviso `OVERLAP_NOT_SUPPORTED`, testo che finisce sotto/sopra l'immagine, ordine di lettura, leggibilità) e serve a decidere se introdurre un fallback (es. immagine piatta o VML background) |
| 7 | Immagini in box e con bordo | Un'immagine dentro un box/contenitore con bordi e sfondo (con testo figlio) e due immagini con bordo (solido spesso e tratteggiato), per verificare il rendering di immagini dentro tabelle annidate e immagini con bordo in Outlook/New Outlook |

Per ogni test l'utente fornirà screenshot da Outlook Desktop (visualizzazione email aperta, eventuale modalità lettura) e dal client del destinatario. Le differenze attese vanno annotate (es. border-radius non supportato, immagini esterne bloccate, font fallback) e confrontate con le regole del validator/preflight e la matrice `DOCS/preflight-guardrail.md`.

**Stato (2026-12-14):** file generati in `DOCS/outlook-tests/` con la pipeline reale dell'app: `01`–`05` in `.html` e `.eml` + `README.md` con istruzioni/checklist; **06 Immagine con testo sovrapposto da aggiungere alla rigenerazione post-fix compiler**. Esiti validazione prima prova: 01 SAFE, 02 PARTIAL (border-radius/opacità), 03 PARTIAL (border-radius/object-fit), 04 SAFE, 05 PARTIAL (border-radius). Prima prova Outlook Desktop eseguita; seconda prova dopo fix layout+forme.

### Esito prima prova Outlook Desktop (2026-12-14)
- Funziona: Test 01 tipografia/allineamenti/pesi; Test 03 immagini, alt fallback e link (confermati funzionanti); struttura blocchi Test 04/05; colori e bordi Test 02.
- Bug compiler trovati:
  1. row-grouping univa divider+testo legale del footer (stessa X, |Δy|<=20) → tabella larga ~1024px, blocchi estesi e colonne schiacciate;
  2. offset X e gap orizzontali/verticali ignorati (colspan su griglia 100px) → forme accostate, pulsanti larghi/sovrapposti, testi compressi;
  3. divider con bordo td + bordo hr → riquadro invece di linea;
  4. stili box duplicati tra td e contenuto interno/VML → doppi contorni;
  5. forme complesse esportate come rettangoli (manca VML).
- Fix 1–4 applicato: rowGrouping con controllo sovrapposizione orizzontale; width/spacer espliciti e gap verticali con righe spaziatrici; divider solo hr; stili box una sola volta; golden/test aggiornati (114 test compiler verdi).
- Fix 5 in corso: fallback VML per forme (rect/oval/line/poligoni/stelle/frecce/chevron/ribbon/badge) + whitelist validator.
- Dopo il fix 5: rigenerare i 5 file in `DOCS/outlook-tests/` e chiedere la seconda prova Outlook Desktop.

### Esito seconda generazione (2026-12-14)
- Fix layout 1–4 + fallback VML forme (5) completati; guard aggiornato per i file compiler coinvolti.
- Rigenerati 6 file `.html/.eml` in `DOCS/outlook-tests/` (aggiunto `06-immagine-testo-sovrapposto`, accorciata riga Times New Roman).
- Status v2: 01 SAFE, 02 PARTIAL (radius/opacità), 03 PARTIAL (radius/object-fit), 04 SAFE, 05 PARTIAL (radius), 06 PARTIAL (radius pulsante + `OVERLAP_NOT_SUPPORTED` atteso).
- QA completa: 52 file / 642 test verdi, build/tokens/policy/guard/size/audit OK; commit e push.
- In attesa seconda prova Outlook Desktop (6 test).

### Esito seconda prova Outlook (6 test, 2026-12-14)
- Test 01 ora pulito (font, allineamenti, Times New Roman su una riga, spaziature verticali ok).
- Test 02: riquadri/bordi/radius/VML ok, divider singola linea ok; forme ancora quadrate su Nuovo Outlook (ignora i commenti condizionali VML: limite noto, fallback HTML rettangolare; il VML serve a Outlook classico).
- Test 03/04/05/05: trovato bug residuo del compiler: tutte le righe erano in un'unica `<table>`, quindi le colonne venivano allineate sulla larghezza massima tra righe diverse (es. banner 520 → immagini/pulsanti spostati a destra). Serve una `<table>` per ogni riga (+ riga spaziatrice). Inoltre titolo header Test 05 va a capo e si sovrappone (width preset 300 troppo stretta → portare a 512).
- Test 06 overlay: in Outlook i testi sovrapposti finiscono sotto l'immagine (ordine verticale); testo bianco su sfondo bianco quasi invisibile → confermata limitazione overlay; valutare fallback solo se richiesto.
- Test 07 aggiunto (immagine dentro box/tabella + immagini con bordo) da generare nella terza rigenerazione.

---

## 20. Fallback Nuovo Outlook: overlay immagine/testo e forme (richiesta utente 2026-12-14)

**Overlay (Test 06)**
- Obiettivo: quando un'immagine ha elementi di testo/pulsante contenuti nella sua area (overlap), esportare un blocco composito invece di impilare il testo sotto l'immagine.
- Implementazione proposta: rilevare i figli sovrapposti all'immagine (stessa origine/container), rimuoverli dalle righe normali e renderizzarli dentro una tabella/cella con:
  - immagine come sfondo: CSS `background-image`/`background-size:cover`/`background-position:center` + `background-color` di fallback per Nuovo Outlook/Chromium/Gmail; per Outlook classico `<v:rect><v:fill type="tile" src="...">` in commento MSO con textbox contenente le righe dei testi (posizioni preservate con spacer);
  - fallback color scelto per contrasto (testo chiaro → fondo scuro, testo scuro → fondo chiaro);
  - testo/pulsanti resi sopra l'immagine con le righe/spacer già usati dal layout.
- Validator/preflight: l'overlap gestito come overlay non deve essere un errore bloccante; aggiornare il messaggio/verifica `OVERLAP_NOT_SUPPORTED` per questo caso.
- Se l'immagine non è caricabile o non è un URL valido, il blocco usa solo il colore di fallback e mantiene i testi leggibili.

**Forme non quadrate su Nuovo Outlook**
- Prova di fallback HTML (non-MSO) per i client che ignorano VML (Nuovo Outlook/Chromium):
  - `circle`, `ellipse`, `seal` → `border-radius:50%`; `badge` → `border-radius:999px`; `line` → linea sottile;
  - `triangle`, `pentagon`, `hexagon`, `octagon`, `star-5/6/8`, frecce, `chevron`, `ribbon`, `streamer`, `tag`, `speech`, `callout-rect`, `balloon` → `clip-path: polygon(...)` con gli stessi vertici delle geometrie VML/editor (bordo tagliato accettato in fallback).
- VML resta per Outlook classico; verificare che `validateHtmlString`/whitelist CSS non segnalino `clip-path` come violazione (o consentirlo nel solo output fallback).
- Obiettivo: una sola prova; se Nuovo Outlook non rende clip-path o peggiora la leggibilità, documentare il limite e tornare al fallback rettangolare.

### Esito fallback e terza generazione (2026-12-14)
- Fix row-table (una `<table class="lk-row-table">` per riga/spacer, nessun whitespace tra tabelle) + preset header title 512: posizioni verificate in Chromium (immagini x=40/x=320, pulsanti x=40/x=320, CTA hero centrata, box Test 05 con gap reale).
- Fallback overlay implementato (`overlayGroups.ts`, `htmlBuilder.ts`, `safeOutlookValidator.ts`): immagine di sfondo CSS + VML `fill`, testi/pulsanti posizionati sopra, fallback color per contrasto, overlap gestito non più segnalato; 13 test nuovi.
- Fallback forme Nuovo Outlook (`shapeVml.ts` + `htmlBuilder.ts`): `border-radius:50%/999px` per cerchio/ellisse/seal/badge, `clip-path:polygon(...)` per poligoni/stelle/frecce/chevron/ribbon/path; VML MSO invariato; verificato in Chromium (triangolo/stella/chevron non rettangolari).
- Rigenerati 7 file `.html/.eml` in `DOCS/outlook-tests/` (nuovo `07-immagini-box-bordo`, README aggiornato). Status v3: 01 SAFE, 02 PARTIAL (radius/opacità), 03 PARTIAL (radius/object-fit), 04 SAFE, 05 PARTIAL (radius), 06 PARTIAL (solo radius; overlay gestito), 07 SAFE.
- In attesa terza prova Outlook Desktop (7 test).

### Esito terza prova Outlook (7 test, 2026-12-14)
- PASS: 01 tipografia/allineamenti; 02 forme ora sagomate su Nuovo Outlook (clip-path/border-radius; bordo tagliato sui poligoni accettabile), riquadri/divider/opacity ok; 03 posizioni immagini/pulsanti corrette, alt fallback ok; 04 blocchi perfetti (hero CTA centrata, due colonne, footer); 05 header su una riga, layout completo corretto; 07 immagini in box/tabella e bordi immagine (solido 4px e tratteggiato 3px) perfetti.
- Test 06 overlay: funziona il blocco composito (immagine di sfondo + testi/pulsanti sopra), ma un pulsante duplicato visibile sopra il blocco per commenti condizionali annidati dentro il commento MSO esterno (il parsing HTML chiude il commento prima). Fix in corso: rendering interno dell'overlay in modalità MSO-only senza commenti condizionali annidati; immagine di test 06 resa senza testo di sfondo per leggibilità; opzionale border-radius immagine nel fallback Nuovo Outlook.

### Esito fix overlay e v4 (2026-12-14)
- Corretto il pulsante duplicato Test 06: contenuto interno overlay in modalità `plainMso` senza commenti condizionali annidati; neutralizzazione `-->`; vmlFallback salta le celle già in v:textbox.
- Fallback Nuovo Outlook: `border-radius` copiato anche sull'`<img>`.
- Rigenerati 7 test v4 (`06` con sfondo scuro senza testo concorrente). Verifica Chromium: 1 solo link visibile, 1 overlay, testi completi; immagine Test 03 con radius 12px.
- QA completa finale verde; commit e push.

### Esito finale prove Outlook (v4, 2026-12-14)
- Test 03 v4: PASS — IMMAGINE 2 con angoli arrotondati su Nuovo Outlook, posizioni/pulsanti corretti, fallback alt ok.
- Test 06 v4: PASS — un solo pulsante "Scopri di più" dentro il blocco overlay, titolo/sottotitolo/paragrafo leggibili sopra lo sfondo scuro, testo di controllo sotto corretto.
- Tutti i 7 test export/Outlook verificati su Nuovo Outlook: 01, 02, 03, 04, 05, 06, 07 PASS (limiti noti documentati: opacità non esportata, bordo tagliato sui poligoni clip-path, VML per Outlook classico).
- Prossimo passo opzionale: invio reale al destinatario per verifica ricezione/client (Gmail/Apple/Outlook mobile) e dark mode.

---

## 21. Fix ricezione Outlook.com / Nuovo Outlook (2026-12-15)

Riscontro reale su email ricevuta (screenshot): Outlook.com/Nuovo Outlook in ricezione sanifica il messaggio:
- rimuove `clip-path` (le forme tornavano quadrati colorati) ma conserva `border-radius`, sfondi e colori;
- rimuove lo sfondo del `<body>` (la mail scura di Jess arrivava bianca, testi chiari illeggibili);
- l'overlay con testi chiari aveva fallbackColor bianco (testo invisibile se l'immagine non carica).

Fix applicato:
- Fallback forme non-MSO senza `clip-path`: `border-radius` per cerchio/ellisse/seal/badge; glifi colorati per star-5/6/8 (`★✶✷`), triangolo (`▲`), pentagono (`⬟`), esagono/ottagono (`⬢`), frecce (`→←↑↓↔`), chevron (`❯`); approssimazioni `border-radius` per ribbon/streamer/tag/speech/callout/balloon. VML invariato per Outlook classico.
- Sfondo pagina applicato anche allo wrapper esterno (`table`/`td`) con `background-color` sanificato, oltre al body.
- fallbackColor overlay: se un testo overlay è chiaro (luminanza >= 0.6) usa `#1e293b`, altrimenti `#ffffff`.
- Da rigenerare i test (02, 06, 08, 09 ecc.) e far verificare la ricezione su outlook.com.

### Esito fix Outlook.com (2026-12-15)
- Fallback forme senza `clip-path`: glifi/border-radius; VML per Outlook classico invariato.
- Sfondo pagina su table/td wrapper + body; overlay fallback scuro per testi chiari.
- Rigenerati `02-colori-bordi-forme`, `08-per-arianna`, `09-per-jess` (nessun clip-path nell'HTML; glifi presenti; overlay Jess bg #1e293b; wrapper bg #070b14).
- QA completa e push; in attesa nuova prova di ricezione su outlook.com.

### Ricezione reale Test unico (2026-12-15) — secondo riscontro
- Conservati: sfondo scuro pagina/wrapper, glifi forme, contenitori/td (box IN BOX, blocchi, immagini con bordo), alt immagine rotta.
- Persi in ricezione/inoltro: sfondi/bordi dei `<div>` delle SHAPE non a glifo (riquadri, cerchio, quadrato, ribbon, ecc. spariti), e i pulsanti `<a>` resi come semplice testo colorato senza box (display:width/line-height/background su `<a>` rimossi o non funzionanti).
- Fix: per le SHAPE box usare una tabella/cella annidata (`<td>` con background/border/border-radius + testo/glifo) invece del `<div>`; cerchio/seal con glifo `●`; per i pulsanti usare tabella/cella annidata con background/border/radius/altezza/larghezza e anchor solo per testo/link (td conserva il box in ricezione); VML classico invariato.

### Esito terzo riscontro ricezione (2026-12-15)
- Fix forme/pulsanti su `<td>` annidate + cerchio/seal glifo `●`; VML classico invariato; esclusione celle `lk-shape-table`/`lk-button-table` da vmlFallback per evitare doppi box.
- Rigenerato solo `10-test-unico` (97,7 KB, 86 elementi): 15 tabelle forma, 4 pulsanti table-based, nessun clip-path, glifo ● cerchio.
- In attesa reinvio di `10-test-unico.eml` a outlook.com per verifica finale ricezione/inoltro.

### Esito verifica multi-client (2026-12-15, Test unico v6)
- **Outlook web (destinatario)**: PASS — sfondo scuro, riquadri con bordi/raggi, forme sagomate (glifi + ellissi/pillole/ribbon arrotondati), pulsanti come box, overlay con fallback scuro, immagini/bordi/alt, blocchi puliti.
- **Nuovo Outlook app Windows (destinatario)** e **mail reinoltrata**: PASS sulle funzioni principali — riquadri, cerchio/glifi, pulsanti come box (overlay arancione, link blu/teal, hero blu), sfondo scuro, immagini/bordi, alt, blocchi e link. Residuo cosmetico: su alcuni client desktop gli angoli arrotondati CSS (ellisse, pillola badge, ribbon/speech/callout/balloon) possono apparire squadrati; su Outlook web sono arrotondati. Limite noto di sanitizzazione, non bloccante.
- **Vecchio Outlook desktop (destinatario)**: PASS su riquadri, glifi, pulsanti box, sfondo, immagini/bordi, blocchi; stessi angoli arrotondati non resi. Le sottili linee chiare attorno ai blocchi sono i bordi 1px dei preset dei blocchi.
- Overlay: se Outlook blocca le immagini remote, l'immagine di sfondo non si vede ma il fallback scuro `#1e293b` mantiene i testi leggibili; con "Scarica immagini" compare il banner.
- Immagine con URL non valido: Outlook app mostra il proprio placeholder + testo alternativo/caption; web/altri mostrano alt. Comportamento atteso.
- Nota: solo `10-test-unico` è stato rigenerato con l'ultima versione (v6); gli altri file 02/08/09 restano alla versione precedente e non vanno più rigenerati salvo richiesta.

---

## 22. Backlog v1+ (da fare più avanti, NON ora)

- **Estensione export progetti → `.lmd` (Lookout Mail Design)**: cambiare l'estensione dei file progetto esportati/importati da `.maildesigner` a `.lmd`; aggiornare export, import, file picker/dialog, test, documentazione e mantenere compatibilità in lettura con i vecchi file `.maildesigner` (o migrazione guidata). Da pianificare dopo il rilascio v1.

### Confronto editor vs EML Outlook (2026-12-15, progetto SLAM)
- Pulsanti ora corretti in EML (box con testo).
- Problema principale: il progetto usa FORME colorate separate come sfondo (card rosa/verde, riquadri azzurri, footer blu navy) con TESTI/BOTTONI fratelli sovrapposti. In editor si vedono sopra; nell'export il compiler le tratta come righe separate → sfondi colorati vuoti e testi spostati/sotto o sovrapposti male (anche footer).
- Fix in corso: generalizzare l'overlay composito da solo-IMAGE a sfondo SHAPE box / CONTAINER vuoto + contenuti TEXT/BUTTON (e altri) contenuti: blocco unico con sfondo esatto (colore/bordo/radius o immagine) e contenuti posizionati sopra con le righe/spacer esistenti; non-MSO td/tabelle, MSO VML+textbox plainMso; validator esclude overlap gestiti.
- Screenshot 121925 ignorato su richiesta utente.

### Esito fix sfondi forma + testi (2026-12-15)
- Overlay composito generalizzato: sfondo IMAGE o SHAPE box/CONTAINER vuoto + contenuti TEXT/BUTTON/SHAPE contenuti; markup non-MSO con cella sfondo `lk-overlay-bg` + righe/spacer; MSO VML rect/roundrect + textbox plainMso; validator esclude overlap gestiti.
- Test mirati 168/168 verdi; golden invariati.


### Fix export testo vs editor (2026-12-15, progetto reale SLAM)
- TEXT: niente bordo/sfondo/radius nell'export (l'editor non li mostra); i thin-box attorno ai testi spariti.
- line-height default 1 come Konva (prima restava normal del browser → testi più alti e sbordanti da card/footer).
- Trim righe vuote iniziali/finali nei testi esportati (dall'editor restavano `\n\n` che gonfiavano i box).
- Golden aggiornati; test mirati 166 verdi; verificato con progetto reale compilato in Chromium.
