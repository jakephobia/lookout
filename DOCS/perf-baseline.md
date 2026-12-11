# Perf baseline — Passo 6.7

Baseline di performance misurata dal vivo il **2026-12-11** (post-refactor).
Serve come riferimento per i confronti futuri. I numeri non misurati sono
marcati come tali: nessun valore è stato inventato o stimato.

- Ambiente: Windows, Node `v22.23.5`, npm `10.9.4`, Vite `8.4.1`
- Codice misurato: working tree al 2026-12-11 su HEAD `2d00653`
  (`refactor(ui): Fase 4-5 token Konva, a11y, persistenza/export e solo chiaro`),
  **con modifiche non committate presenti nel working tree** (es. `ProjectBar.tsx`,
  `main.css`): è una fotografia dello stato di lavoro, non di un commit pulito.
- Nessun codice di produzione è stato modificato per questa baseline.

## Comandi eseguiti

```powershell
# in app/
node scripts/verify-deploy.mjs        # verifica prerequisito di `npm run build` (fallisce, vedi note)
npm run build:dist                    # tsc && vite build -> app/dist/
node -e "...zlib.gzipSync..."         # cross-check gzip su dist/ (vedi tabella)
node perf-mount.tmp.mjs               # temporaneo Playwright, poi rimosso
node perf-preview.tmp.mjs             # temporaneo vite preview su 127.0.0.1:4173, poi rimosso
```

Note sui comandi:

- `npm run build` **non è completabile**: l'ultimo step
  (`node scripts/verify-deploy.mjs`) fallisce con `MODULE_NOT_FOUND` perché
  `app/scripts/verify-deploy.mjs` non esiste (verificato con Serena e con esecuzione
  diretta, exit code 1). I numeri di bundle provengono quindi da
  `npm run build:dist` (`tsc && vite build`), che è il primo step di `build` e
  produce lo stesso output Vite in `app/dist/`. Lo step di copia in root
  (`copy-root-build.mjs`) non è stato eseguito per restare nel perimetro di questo
  passo. **Issue aperta (preesistente): ripristinare `verify-deploy.mjs` o
  correggere lo script `build`.**
- `build:fast` non esiste negli script di `app/package.json`.

## Tabella metriche

| Metrica | Valore | Metodo / fonte |
|---|---|---|
| JS principale raw (`dist/_assets/main.js`) | 613,92 kB (613.923 B) | output Vite |
| JS principale gzip | 180,80 kB | output Vite (plugin) |
| CSS raw (`dist/_assets/main.css`) | 15,82 kB (15.821 B) | output Vite |
| CSS gzip | 3,48 kB | output Vite (plugin) |
| `index.html` raw / gzip | 0,38 kB (386 B) / 0,26 kB | output Vite |
| **Totale JS+CSS raw** | **629,74 kB (629.744 B)** | somma file sopra |
| **Totale JS+CSS gzip** | **184,28 kB** | somma gzip plugin |
| Mount time (mediana 3 run) | **660 ms** | Playwright, vedi sotto |
| Mount run singole | 752 ms · 556 ms · 660 ms | Playwright |
| Layer Konva (`<Layer>`) | **1** | grep Serena su `src/canvas/` |
| FPS in drag/pan | **60.0 fps** | probe rAF, vedi sotto |
| Props `<Stage>` al toggle pannello | dimensionali invariate | analisi codice, vedi sotto |

Dettagli bundle:

- Vite segnala un singolo chunk JS sopra 500 kB dopo minificazione
  (warning `plugin builtin:vite-reporter` nell'output): `main.js` è un unico
  chunk, senza code-splitting vendor attivo in questa build.
- Cross-check gzip con Node `zlib` sui file in `dist/` (il plugin stampa già il
  gzip; il calcolo serve da verifica indipendente):
  `main.js` gzip livello 9 = 178.947 B (default = 179.284 B);
  `main.css` = 3.472 B (default 3.495 B); `index.html` = 262 B.
  I valori zlib differiscono dal gzip del plugin di meno dell'1%: i valori
  ufficiali in tabella sono quelli dell'output Vite.
- Asset non conteggiato nei totali JS+CSS: `dist/lookout_LOGO.png` =
  2.737.935 B, copiato verbatim da `app/public/lookout_LOGO.png` (stessa
  dimensione). È fuori dal bundle JS/CSS ma finisce nel deploy: da tenere
  d'occhio separatamente.

### Mount time

- Target: `http://127.0.0.1:4173/` servito da `vite preview` della build
  appena prodotta (`build:dist`).
- Metodo: script Playwright temporaneo (creato, eseguito, poi **rimosso**):
  per ognuna delle 3 run, nuovo browser context (cache fredda per context),
  `page.goto(url, { waitUntil: 'commit' })`, poi attesa di
  `.lookout-shell` in stato `visible`; tempo misurato da prima di `goto`
  all'elemento visibile. Chromium headless `159.0.8154.6` (bundled Playwright).
- Risultato: run = 752 ms, 556 ms, 660 ms → **mediana 660 ms**.
- Avvertenza onesta: a inizio sessione `127.0.0.1:4173` non era raggiungibile
  (`curl` exit 7, nessun LISTENING) e durante la sessione la porta è risultata
  intermittentemente occupata da altri processi. La serie valida (3 run
  complete) è quella sopra, ottenuta sulla preview avviata da questa build
  e fermata subito dopo la misura.

### Layer Konva / FPS

- Conteggio `<Layer>` (grep Serena, 2026-12-11):
  - `app/src/canvas/CanvasLayer.tsx:451` → **1 `<Layer>`**
  - `app/src/canvas/CanvasStage.tsx` → **0 `<Layer>`**
  - Totale: **1 Layer**, che contiene griglia, elementi visibili e Transformer.
- **FPS durante drag/pan: 60.0 fps** (misura 2026-12-11). Metodo: probe Playwright
  headless chromium su `http://127.0.0.1:4174/`, viewport 1440×900, un elemento
  aggiunto dalla Toolbox, contatore `requestAnimationFrame` in pagina mentre il
  mouse trascina sul canvas per ~150 passi × 8 ms. Risultato: 328 frame in
  5468 ms → **60.0 fps** (cadenza rAF piena, nessun frame droppato evidente).
  Limiti: browser headless, singola esecuzione, drag su canvas non popolato;
  non sostituisce una misura con N elementi su hardware reale.

### Re-render `<Stage>` all'apertura/chiusura pannello (analisi da codice)

Conclusione: **le props dimensionali/di scala di `<Stage>` non cambiano quando
si apre/chiude un pannello (drawer)**. Cambia solo la propagazione del
re-render React, come dettagliato sotto. Costo di redraw effettivo: non
misurato in questa sede.

Evidenze (numeri di riga 1-based):

- Lo stato drawer vive in `app/src/App.tsx:693`
  (`const [drawer, setDrawer] = useState<...>`); `setDrawer(kind)` a
  `App.tsx:704`, `setDrawer(null)` a `App.tsx:710`. Lo stato drawer governa
  solo il rendering del pannello: desktop `App.tsx:857`, overlay stretto
  `App.tsx:941`.
- Il canvas è costruito in `canvasPanel` (`App.tsx:778`) con
  `width={page.width}` (`App.tsx:781`), `height={page.height}` (`App.tsx:782`),
  `zoom={view.zoom}` (`App.tsx:783`): nessun valore deriva da `drawer`.
- `<Stage>` è renderizzato in `app/src/canvas/CanvasStage.tsx:247` con
  `width`/`height` (righe 252–253), `scaleX={zoom}`/`scaleY={zoom}`
  (righe 254–255), `pixelRatio` (riga 256): nessuno dipende dal pannello.
- Sfumatura da segnalare: `CanvasStage` è una funzione componente semplice
  (`CanvasStage.tsx:59`, nessun `memo` nel file), quindi un toggle del drawer
  (re-render di `App`) la ri-renderizza e le passa identità nuove:
  la callback inline `onDrop` (`App.tsx:785`), l'elemento figlio
  `<CanvasLayer />` (`App.tsx:789`) e l'oggetto `style` letterale di `<Stage>`
  (`CanvasStage.tsx:257`). Di conseguenza anche `handleDrop` in `CanvasStage`
  viene ricreato quando cambia l'identità di `onDrop`
  (dipendenze `[onDrop, zoom]`, `CanvasStage.tsx:121`).
  In sintesi: geometria/scala dello Stage invariate (niente resize Konva),
  ma re-render React a valle del toggle sì. Vanno quantificati con una misura
  runtime, qui non eseguita.

## Budget del piano

- Budget piano: **bundle ≤ +15 kB rispetto alla baseline pre-refactor**.
- **Baseline pre-refactor: NON disponibile** (nessuna misura registrata prima
  del refactor in questo repository). Il budget contro il pre-refactor è
  quindi **non verificabile** retroattivamente.
- La baseline è fissata **ora, post-refactor**, con i numeri della tabella
  sopra. Riferimento per i confronti futuri (stesso metodo/comandi):
  - JS+CSS gzip (plugin Vite): **184,28 kB**
  - JS+CSS raw: **629,74 kB**
  - Mount time mediana: **660 ms**
- Regola per il futuro: una build è fuori budget se JS+CSS gzip supera
  184,28 kB + 15 kB = **199,28 kB** (o raw oltre 644,74 kB), salvo diversa
  decisione esplicita registrata qui.

## Cosa NON è stato misurato

- FPS/fluidità con canvas molto popolato (N elementi) e su hardware reale (misura single-run headless = 60.0 fps).
- Core Web Vitals (LCP, CLS, INP), memoria, long task.
- Costo runtime del re-render indotto dal toggle pannello (solo analisi statica).
- Mount su dev server, con throttling di rete/CPU, su dispositivi reali o
  browser diversi da Chromium headless: la misura è su loopback, cache fredda
  per context, macchina di sviluppo.
- Confronto con la baseline pre-refactor (non disponibile, vedi sopra).
- Peso runtime dell'asset PNG da 2,7 MB in `dist/` (registrato, non analizzato).
