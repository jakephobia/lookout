# Inventario selettori E2E

**Data:** 2026-12-11 · **Ambito:** `app/e2e/` (8 spec richieste; conteggio da grep/estrazione, non a memoria)

## Metodo

- Ricerca con grep su `app/e2e/` per `getByTestId|data-testid|getByRole|getByLabel|getByText|locator|querySelector|waitForSelector`, poi estrazione scriptata (Python inline via PowerShell) su: chiamate `getByTestId(...)`, stringhe `[data-testid="…"]`, chiamate `getByRole(...)` con parsing a parentesi bilanciate (niente bleed tra chiamate chained), classi estratte dagli argomenti di `locator/frameLocator/querySelector(All)/waitForSelector/$/$$`.
- **Prima occorrenza** = riga più bassa (1-based) per spec e valore. Caso verificato a lettura: `phase2-verify.spec.ts:25` definisce `els = ['html','body','#root','.lookout-shell']`, usato da `querySelector(sel)` a riga 28.
- Fuori perimetro richiesto (non conteggiati): `app/e2e/smoke.cross-browser.spec.ts`, `app/e2e/visual/shell.spec.ts`, fixture e screenshot PNG.

## Riepilogo conteggi

| Spec | Righe | `data-testid` unici | Ruolo+name unici | Classi uniche | Altri CSS (tag/id/attr) | Label/Text unici |
|---|---:|---:|---:|---:|---:|---:|
| `phase2-verify.spec.ts` | 156 | 2 | 1 | 10 | 4 | 0 |
| `phase6.spec.ts` | 163 | 5 | 9 | 1 | 0 | 2 |
| `phase9.spec.ts` | 235 | 5 | 18 | 1 | 1 | 2 |
| `responsive.spec.ts` | 188 | 2 | 11 | 2 | 3 | 0 |
| `outlook-responsive.spec.ts` | 132 | 0 | 0 | 3 | 0 | 0 |
| `app.spec.ts` | 23 | 0 | 1 | 1 | 0 | 0 |
| `modal-focus-trap.spec.ts` | 79 | 2 | 8 | 0 | 0 | 0 |
| `a11y.spec.ts` | 38 | 0 | 0 | 1 | 0 | 0 |
| **Totale per-spec (incidenze)** | **1014** | **16** | **48** | **19** | **8** | **4** |
| **Unione globale (valori distinti)** | — | **8** | **30** | **14** | **7** | **2** |

Occorrenze raw: `getByRole` 69 chiamate (67 righe grep: righe 27 e 33 di `phase9` ne contengono 2); selettori `data-testid` 22 (18 `getByTestId` + 4 `[data-testid="…"]`).

## `phase2-verify.spec.ts`

| Categoria | Selettore | Prima occorrenza |
|---|---|---|
| classe | `.lookout-shell` (in `els`, via `querySelector(sel)`) | `phase2-verify.spec.ts:25` |
| CSS tag/id | `html` | `phase2-verify.spec.ts:25` |
| CSS tag/id | `body` | `phase2-verify.spec.ts:25` |
| CSS tag/id | `#root` | `phase2-verify.spec.ts:25` |
| classe | `.lookout-topbar` | `phase2-verify.spec.ts:58` |
| classe | `.lookout-rail` | `phase2-verify.spec.ts:59` |
| classe | `.lookout-inspector` | `phase2-verify.spec.ts:60` |
| classe | `.lookout-canvas-viewport` | `phase2-verify.spec.ts:61` |
| classe | `.lookout-canvas-stage-wrap` | `phase2-verify.spec.ts:62` |
| classe | `.lookout-workspace` | `phase2-verify.spec.ts:64` |
| classe | `.konvajs-content` (selettore composto `.konvajs-content canvas`) | `phase2-verify.spec.ts:102` |
| ruolo+name | `heading` / `LOOKOUT` | `phase2-verify.spec.ts:105` |
| classe | `.lookout-toggle-bar` | `phase2-verify.spec.ts:124` |
| classe | `.lookout-narrow-banner` | `phase2-verify.spec.ts:125` |
| data-testid | `shell-toggle-toolbox` (`[data-testid="…"]`) | `phase2-verify.spec.ts:149` |
| data-testid | `shell-toggle-pages` (`[data-testid="…"]`) | `phase2-verify.spec.ts:150` |
| CSS tag/id | `header` | `phase2-verify.spec.ts:154` |

## `phase6.spec.ts`

| Categoria | Selettore | Prima occorrenza |
|---|---|---|
| classe | `.konvajs-content` (composto `.konvajs-content canvas`) | `phase6.spec.ts:4` |
| ruolo+name | `tree` / `Livelli` | `phase6.spec.ts:24` |
| ruolo+name | `treeitem` (senza name) | `phase6.spec.ts:25` |
| ruolo+name | `button` / `Aggiungi Cerchio (Forme)` | `phase6.spec.ts:29` |
| data-testid | `canvas-dropzone` | `phase6.spec.ts:30` |
| ruolo+name | `button` / `Layout` | `phase6.spec.ts:74` |
| ruolo+name | `spinbutton` / `x` | `phase6.spec.ts:81` |
| ruolo+name | `spinbutton` / `y` | `phase6.spec.ts:86` |
| label/text | `getByLabel('fill')` | `phase6.spec.ts:101` |
| ruolo+name | `spinbutton` / `width` | `phase6.spec.ts:117` |
| label/text | `getByText(/width:140px/)` | `phase6.spec.ts:124` |
| ruolo+name | `button` / `Aggiungi Container (Struttura)` | `phase6.spec.ts:133` |
| data-testid | `nesting-depth` | `phase6.spec.ts:136` |
| ruolo+name | `button` / `Aggiungi container figlio` | `phase6.spec.ts:137` |
| data-testid | `nesting-depth-warning` | `phase6.spec.ts:148` |
| data-testid | `nesting-status` | `phase6.spec.ts:149` |
| data-testid | `nesting-depth-limit` | `phase6.spec.ts:156` |

## `phase9.spec.ts`

| Categoria | Selettore | Prima occorrenza |
|---|---|---|
| ruolo+name | `heading` / `LOOKOUT` | `phase9.spec.ts:8` |
| classe | `.konvajs-content` (composto `.konvajs-content canvas`) | `phase9.spec.ts:9` |
| ruolo+name | `tree` / `Livelli` | `phase9.spec.ts:27` |
| ruolo+name | `treeitem` (senza name, chained a riga 27) | `phase9.spec.ts:27` |
| ruolo+name | `button` / `Aggiungi Cerchio (Forme)` | `phase9.spec.ts:30` |
| data-testid | `canvas-dropzone` | `phase9.spec.ts:31` |
| ruolo+name | `button` / `Layout` | `phase9.spec.ts:73` |
| ruolo+name | `spinbutton` / `x` | `phase9.spec.ts:79` |
| ruolo+name | `spinbutton` / `y` | `phase9.spec.ts:84` |
| label/text | `getByLabel('fill')` | `phase9.spec.ts:97` |
| ruolo+name | `spinbutton` / `width` | `phase9.spec.ts:122` |
| label/text | `getByText(/width:140px/)` | `phase9.spec.ts:129` |
| ruolo+name | `button` / `Aggiungi Titolo (Testo)` | `phase9.spec.ts:136` |
| ruolo+name | `button` / `Design` | `phase9.spec.ts:137` |
| ruolo+name | `textbox` / `text` | `phase9.spec.ts:138` |
| ruolo+name | `spinbutton` / `fontSize` | `phase9.spec.ts:141` |
| ruolo+name | `button` / `Aggiungi Container (Struttura)` | `phase9.spec.ts:152` |
| data-testid | `nesting-depth` | `phase9.spec.ts:154` |
| ruolo+name | `button` / `Aggiungi container figlio` | `phase9.spec.ts:156` |
| data-testid | `nesting-depth-warning` | `phase9.spec.ts:163` |
| data-testid | `nesting-status` | `phase9.spec.ts:164` |
| data-testid | `nesting-depth-limit` | `phase9.spec.ts:169` |
| ruolo+name | `button` / `Esporta HTML Outlook` | `phase9.spec.ts:181` |
| ruolo+name | `status` / `/PARTIAL/` | `phase9.spec.ts:182` |
| CSS tag/id | `#outlook-preview` | `phase9.spec.ts:184` |
| ruolo+name | `button` / `Copia HTML negli appunti` | `phase9.spec.ts:209` |
| ruolo+name | `button` / `Copiato negli appunti` | `phase9.spec.ts:211` |

## `responsive.spec.ts`

| Categoria | Selettore | Prima occorrenza |
|---|---|---|
| ruolo+name | `heading` / `LOOKOUT` | `responsive.spec.ts:32` |
| classe | `.konvajs-content` (composto `.konvajs-content canvas`) | `responsive.spec.ts:34` |
| CSS tag/id | `header` | `responsive.spec.ts:35` |
| CSS tag/id/attr | `section[aria-label="Pannello Livelli"]` | `responsive.spec.ts:37` |
| CSS tag/id/attr | `aside[aria-label^="Pannello Propriet"]` | `responsive.spec.ts:38` |
| ruolo+name | `button` / `/^Seleziona /` | `responsive.spec.ts:47` |
| ruolo+name | `button` / `Design` | `responsive.spec.ts:51` |
| classe | `.lookout-canvas-wrap` | `responsive.spec.ts:75` |
| ruolo+name | `button` / `Aggiungi Cerchio (Forme)` | `responsive.spec.ts:101` |
| ruolo+name | `tree` / `Livelli` | `responsive.spec.ts:103` |
| data-testid | `shell-toggle-toolbox` (`[data-testid="…"]`) | `responsive.spec.ts:112` |
| ruolo+name | `dialog` / `Pannello Strumenti` | `responsive.spec.ts:117` |
| data-testid | `shell-toggle-pages` (`[data-testid="…"]`) | `responsive.spec.ts:133` |
| ruolo+name | `dialog` / `/Pannello Propriet/` | `responsive.spec.ts:137` |
| ruolo+name | `button` / `Chiudi pannello` | `responsive.spec.ts:147` |
| ruolo+name | `button` / `Impostazioni pagina` | `responsive.spec.ts:157` |
| ruolo+name | `dialog` / `Impostazioni pagina` | `responsive.spec.ts:163` |
| ruolo+name | `treeitem` (senza name) | `responsive.spec.ts:178` |

## `outlook-responsive.spec.ts`

Nessun `data-testid`, nessun `getByRole`: i selettori puntano all'HTML esportato caricato con `page.setContent` (`outlook-responsive.spec.ts:92`).

| Categoria | Selettore | Prima occorrenza |
|---|---|---|
| classe | `.lk-cell` (+ `.filter({ hasText })`) | `outlook-responsive.spec.ts:75` |
| classe | `.lk-container` | `outlook-responsive.spec.ts:95` |
| classe | `.lk-img` | `outlook-responsive.spec.ts:109` |

## `app.spec.ts`

| Categoria | Selettore | Prima occorrenza |
|---|---|---|
| ruolo+name | `heading` / `LOOKOUT` | `app.spec.ts:9` |
| classe | `.konvajs-content` (composto `.konvajs-content canvas`) | `app.spec.ts:10` |

## `modal-focus-trap.spec.ts`

| Categoria | Selettore | Prima occorrenza |
|---|---|---|
| ruolo+name | `button` / `Scorciatoie da tastiera` | `modal-focus-trap.spec.ts:14` |
| ruolo+name | `dialog` / `Scorciatoie da tastiera` | `modal-focus-trap.spec.ts:19` |
| ruolo+name | `button` / `Chiudi scorciatoie` | `modal-focus-trap.spec.ts:24` |
| data-testid | `shell-toggle-assets` | `modal-focus-trap.spec.ts:37` |
| ruolo+name | `dialog` / `Libreria asset` | `modal-focus-trap.spec.ts:40` |
| ruolo+name | `button` / `Chiudi libreria asset` | `modal-focus-trap.spec.ts:43` |
| data-testid | `shell-toggle-toolbox` | `modal-focus-trap.spec.ts:57` |
| ruolo+name | `button` / `Impostazioni pagina` | `modal-focus-trap.spec.ts:60` |
| ruolo+name | `dialog` / `Impostazioni pagina` | `modal-focus-trap.spec.ts:63` |
| ruolo+name | `button` / `Chiudi dialog` | `modal-focus-trap.spec.ts:66` |

## `a11y.spec.ts`

Nessun `data-testid` né `getByRole`: unico selettore CSS, resto è analisi axe sull'intera pagina (`AxeBuilder…analyze()`, `a11y.spec.ts:20-22`).

| Categoria | Selettore | Prima occorrenza |
|---|---|---|
| classe | `.lookout-shell` (`page.waitForSelector`) | `a11y.spec.ts:18` |
