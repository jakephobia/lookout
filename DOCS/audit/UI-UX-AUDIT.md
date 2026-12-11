# LOOKOUT — Audit UI/UX completo

- Data: 2026-12-04
- Scope: app web LOOKOUT, `app/src`
- Viewport verificati: **1440×900** e **1024×768**
- Browser: Chromium headless via Playwright MCP (la canvas Konva è un `<canvas>`: valutata con screenshot reali, non con lo snapshot DOM)
- Design di riferimento: `DOCS/design-system.md`, `DOCS/design-tokens.css`, `DOCS/brief-operativo.md`, `DOCS/flussi-utente.md`
- Vincolo rispettato: nessuna modifica a codice, dipendenze o configurazioni di LOOKOUT. Sono stati creati solo artefatti di audit in `DOCS/audit/`.
- Report Unslop generato: `DOCS/audit/UNSLOP-REPORT.md`

---

## 1. Riepilogo esecutivo

**Esito: NON RILASCIABILE.** La base visiva è coerente e alcuni stati sono ben curati, ma tre problemi impediscono un uso professionale e affidabile del prodotto:

1. **Il pannello Proprietà è tagliato a 1440×900 e completamente fuori schermo a 1024×768**, senza una scrollbar orizzontale visibile. Il focus da tastiera “aggiusta” il problema spostando l’intera UI di 119 px (1440) o 583 px (1024), nascondendo toolbox e parte del canvas.
2. **Non esiste persistenza/salvataggio**: aggiungendo un elemento e ricaricando la pagina, l’elemento sparisce e tornano i due elementi demo. `localStorage` e `sessionStorage` restano vuoti.
3. **L’editor e l’anteprima Outlook non sono WYSIWYG sul testo**: un testo lungo viene tagliato nel canvas ma straborda nell’HTML esportato; il validator non segnala il problema e lo stato `PARTIAL` può dare falsa sicurezza.

### Conteggio finding

| Severità | Numero |
|---|---:|
| Blocker | **3** |
| Alto | **12** |
| Medio | **20** |
| Basso | **10** |
| **Totale** | **45** |

### Cosa funziona già bene

- Palette, token colore e spaziatura di base sono coerenti; il canvas bianco con ombra è chiaro e riconoscibile.
- Il focus visibile esiste davvero su tutti i controlli DOM (outline blu `#2563EB`), contrariamente a quanto riportato staticamente da Unslop.
- Etichette accessibili presenti su tutti i 15 button e sui 12 input misurati; l’immagine logo ha `alt`.
- Lock/visibility, undo/redo, duplicate, delete, drag&drop dalla toolbox e resize funzionano; gli stati “stale” dell’export sono un buon inizio.
- Il badge SAFE/PARTIAL/UNSAFE usa icona + testo (non solo colore); l’anteprima Outlook è in iframe sandboxed.
- Il pannello Livelli usa `aria-pressed` sul controllo di selezione; i campi delle proprietà vengono disabilitati quando l’elemento è bloccato.
- La console non mostra errori applicativi: solo `favicon.ico` 404.

---

## 2. Metodo e limiti

- Sono stati eseguiti screenshot **prima/dopo** gli stati rilevanti, salvati in `DOCS/audit/screenshots/` (39 file).
- Sono state eseguite interazioni reali: click, drag, marquee, resize, cambio tab, lock, visibilità, riordino, duplicazione, undo/redo, export, focus da tastiera, hover.
- Misure raccolte via DOM/JS: posizioni, dimensioni, contrasti WCAG, tab order, scroll width/height, classi e stili calcolati.
- La canvas Konva non espone i propri elementi nel DOM: per guide, maniglie, sovrapposizioni e allineamenti sono state usate evidenze visive e misure pixel.
- Unslop è un audit statico: non vede CSS globale applicato via classi, non renderizza la pagina e non attraversa la canvas. I suoi finding di interazione sono stati **verificati manualmente** e in parte smentiti (focus ring presente). Il dettaglio è nella sezione 6.
- Alcuni stati (errore export, UNSAFE, loading reale) non sono raggiungibili con un trigger naturale in questa build; sono indicati come “non osservati” dove pertinente.
- Il dev server è stato usato già attivo su `http://127.0.0.1:5173`. Per rendere disponibile Chromium al Playwright MCP è stato creato un junction locale nel profilo utente, fuori dal progetto; nessuna configurazione dell’app è stata toccata.

---

## 3. Layout e responsive: misure chiave

### 3.1 1440×900 — stato iniziale

- `main`: client width **1432 px**, scroll width **1598 px** → **166 px di overflow orizzontale**.
- `overflow: hidden` sul `main`: l’overflow non produce scrollbar; il contenuto viene tagliato.
- Toolbox: **280 px**.
- Canvas: **600×900 px**.
- Layers: larghezza **variabile in base al contenuto**. Con lista vuota **112 px**; con due elementi **278 px**; con un nome lungo **289 px**.
- Proprietà: **320 px**, posizione `x=1254`, bordo destro `1574 px` → **134 px tagliati** oltre il viewport.
- Risultato: a 1440 i tab **Effetti** e **Avanzate** non sono cliccabili con il mouse; i campi sono visibili solo per la loro metà sinistra.
- Caso limite rivelatore: **con la lista livelli vuota il pannello Proprietà è interamente visibile** (Layers 112 px). **Appena si aggiunge un elemento, Layers si allarga e il pannello Proprietà viene spinto fuori**. La proprietà “il pannello funziona solo quando non c’è nulla da modificare” è letteralmente vera.

Screenshot: `01-main-1440x900.png`, `13-empty-project.png`, `14-first-element-props-clipped.png`.

### 3.2 1024×768 — stato iniziale

- Layers: `x=952`, `right=1231` → già **207 px tagliati**; Proprietà `x=1255`, `right=1575` → **interamente fuori schermo**.
- Il canvas 600 px è visibile, ma i pannelli di modifica no.
- Non c’è scrollbar orizzontale. L’unico modo per raggiungere i campi è il focus da tastiera, che sposta `main.scrollLeft` a **583 px**: toolbox a `x=-559`, canvas a `x=-255…345`, proprietà visibile.
- Screenshot: `02-main-1024x768.png`, `37-focus-props-1024.png`.

### 3.3 Altezza della pagina

- Toolbox: **4061 px** di altezza (38 card, 11 categorie, una colonna).
- Altezza documento iniziale: **4247 px** a 1440×900; **4662 px** a 1024×768 con export aperto.
- Il canvas inizia a `y=161.6`; con l’export aperto (479 px) inizia a `y=576`.
- Canvas visibile: **324 px** a 1440×900 con export aperto; **192 px** a 1024×768 con export aperto.
- Aggiungendo “Bottone CTA” (categoria Email, in fondo alla toolbox) la pagina scende a `scrollY=3282`: il canvas e i pannelli sono fuori schermo. L’elemento viene aggiunto, ma non si vede dove.
- Screenshot: `10-added-cta-overlap.png`, `11-added-cta-top-overlap.png`, `23-export-expanded-1024x768.png`, `40-image-placeholder.png`.

**Causa tecnica principale:** il layout non è un’app shell a viewport fisso. `App` usa `minHeight: '100vh'`; `main` cresce con l’altezza della toolbox; la toolbox ha `overflowY: auto` ma nessuna altezza vincolata, quindi non scrolla mai se stessa. I pannelli laterali non hanno larghezze fisse né `min-width: 0`.

---

## 4. Inventario completo dei finding

Legenda severità:
- **Blocker**: impedisce un task core o causa perdita/corruzione di contenuto.
- **Alto**: attrito molto grave, accessibilità o prodotto; workaround scomodo o assente.
- **Medio**: confusione/errore probabile, workaround possibile.
- **Basso**: rifinitura, coerenza, casi limite.

### F-01 · Blocker · Layout responsive / pannello Proprietà
- **Evidenza:** a 1440 il pannello Proprietà va da 1254 a 1574 px (134 px tagliati); a 1024 da 1255 a 1575 px (interamente offscreen). Layers passa da 112 px (vuoto) a 278–289 px (con contenuto). Focus su `fontSize` sposta `main.scrollLeft` a 119 px (1440) e 583.2 px (1024), nascondendo toolbox e parte del canvas. Screenshot `01`, `02`, `14`, `22`, `37`.
- **Impatto:** l’utente non può vedere né usare tutti i controlli di modifica. A 1024 un utente mouse non ha alcun modo di raggiungere le proprietà. Il focus da tastiera “risolve” il clipping spostando l’intera UI, disorientando e perdendo il contesto.
- **Fix minimo:** shell a `100vh`; larghezze fisse per Toolbox/Layers/Properties (non guidate dal contenuto); `min-width: 0` sul centro; overflow interno per ogni pannello; niente `overflow: hidden` che maschera l’overflow; oppure pannelli collassabili/responsive con zoom-to-fit. Verificare a 1440 e 1024.

### F-02 · Blocker · Persistenza / salvataggio / autosave
- **Evidenza:** aggiunto “Titolo” (3 livelli); reload → 2 elementi demo; `localStorage` e `sessionStorage` vuoti. Nessun pulsante Nuovo/Salva/Autosave nell’header. Screenshot `34-duplicate.png` (stato con modifiche) e ricarica manuale ripetuta.
- **Impatto:** qualsiasi refresh, crash o chiusura tab **distrugge il lavoro**. Il prodotto non può essere usato per progettare email reali. Il seed demo ricompare, aumentando la confusione.
- **Fix minimo:** cablare `ProjectRepository`/autosave già presente (IndexedDB + fallback) e mostrare stato “salvato/da salvare”; aggiungere Nuovo progetto e apertura progetto; impedire il reset demo quando esiste un progetto persistito.

### F-03 · Blocker · Fedeltà editor ↔ export del testo
- **Evidenza:** testo lungo a 28 px in un box 220×56: nel canvas viene tagliato dopo due righe (`29-text-long-font28.png`); nell’anteprima Outlook lo stesso testo si estende su ~7 righe oltre il box (`35-export-longtext.png`). L’HTML usa `height:56px` senza auto-height. Il validator mostra solo `BORDER_RADIUS_NOT_SUPPORTED` (`36-export-issues-open.png`), non l’overflow.
- **Impatto:** l’utente vede una cosa nell’editor e ne invia un’altra. Il testo può sovrapporsi agli elementi successivi o uscire dal layout nell’email. Lo stato `PARTIAL` non copre questo rischio. È il fallimento della promessa principale del prodotto.
- **Fix minimo:** auto-height per il testo (misurare il contenuto e aggiornare l’altezza), oppure clipping esplicito e warning bloccante; validare overflow/auto-height nell’export; allineare il rendering canvas e l’HTML; mostrare il problema nel pannello issue con linguaggio utente.

### F-04 · Alto · App shell verticale e toolbox
- **Evidenza:** toolbox 4061 px; documento 4247 px; 38 card in una colonna. Aggiunta CTA → scrollY 3282; canvas fuori schermo. Screenshot `10`, `11`, `40`.
- **Impatto:** il flusso “aggiungi e vedi il risultato” richiede scroll enormi; si perde il contesto; il principio “max 2 click” non è rispettato.
- **Fix minimo:** altezza app fissa `100vh`; toolbox con scroll interno; griglia a 2–3 colonne; ricerca/categorie collassabili; canvas e pannelli sempre visibili.

### F-05 · Alto · Toolbar e azioni globali assenti
- **Evidenza:** header con solo logo; niente Nuovo, Salva, Undo/Redo, Zoom, Grid, Snap, Preview, Asset. Ctrl+N e Ctrl+S non implementati in `ShortcutListener`; P/W/G esistono solo come scorciatoie nascoste. Screenshot `01`, `08`, `09`.
- **Impatto:** le funzioni esistono solo per chi conosce scorciatoie non documentate nell’interfaccia. Utenti PA non tecnici non possono scoprire zoom, undo, salvataggio, anteprima.
- **Fix minimo:** toolbar visibile con gruppi File / Modifica / Vista / Export + tooltip e scorciatoie; menu “?” con elenco shortcut; disabilitare con motivazione quando non applicabili.

### F-06 · Alto · Canvas non accessibile da tastiera
- **Evidenza:** `<canvas>` con `tabIndex=-1`, nessun `role`, nessun `aria-label`, nessun fallback testuale; non è nella lista dei 63 tab stop. Selezione, drag, resize e multi-selezione richiedono il mouse. Screenshot `01`, `27`.
- **Impatto:** un utente tastiera/screen reader non può ispezionare né manipolare il progetto sul canvas; può solo usare la lista Livelli (dopo 40 tab) e i campi numerici (dopo 52), con enormi difficoltà.
- **Fix minimo:** rendere la canvas focusabile con `role="application"` + `aria-label` e istruzioni; supportare frecce per spostare, Shift+frecce per resize, Tab per cambiare elemento, Enter per modificare; in alternativa una vista struttura accessibile che esponga gli elementi e le proprietà.

### F-07 · Alto · Ordine di tabulazione e focus che sposta la UI
- **Evidenza:** 63 stop con un elemento selezionato; 38 card toolbox prima dei pannelli; primo controllo Livelli al 40°, tab Design al 48°, primo input al 52°. Durante il tabbing il documento è sceso a `scrollY=3129` già dopo 36 Tab. Focus su un campo proprietà: `main.scrollLeft` 119 px (1440) / 583.2 px (1024). Screenshot `22`, `37`.
- **Impatto:** navigazione estenuante; la pagina salta verticalmente e orizzontalmente; l’utente perde canvas, toolbox e orientamento. Nessuno skip link.
- **Fix minimo:** skip link a canvas/Livelli/Proprietà; spostare i pannelli nel tab order prima della toolbox o usare roving tabindex; rendere la toolbox una lista comprimibile; eliminare lo scroll orizzontale nascosto con un layout che ci sta.

### F-08 · Alto · Contrasto CTA primaria sotto AA
- **Evidenza:** computed `color: #FFFFFF` su `background: #3B82F6` (accent-500) = **3.68:1**, font 12 px/600. Il design system prescrive `accent-600` (#2563EB) per l’azione primaria, che dà 5.17:1. Screenshot `06`; misura DOM.
- **Impatto:** l’azione principale “Esporta/Riesporta HTML Outlook” non supera WCAG AA per testo normale; utenti ipovedenti possono non leggerla. Inoltre il colore non è quello del design system.
- **Fix minimo:** usare `--color-accent-600` per il bottone primario (e hover `accent-500` come da design system); verificare 4.5:1 dopo il compositing.

### F-09 · Alto · Controlli Proprietà tecnici e insufficienti
- **Evidenza:** campi `text`, `stroke`, `strokeWidth`, `cornerRadius`, `opacity`, `color`, `fontFamily`, `fontSize`, `fontWeight`, `lineHeight`, `letterSpacing`, `width`, `height`, `x`, `y`, `zIndex`; hint CSS `→ border-color` in 10 px. Colore solo hex, nessun color picker; font family testo libero (design system: sole 7 font whitelist); fontWeight testo libero; allineamento testo testo libero; niente bold/italic/underline/strike/uppercase; testo contenuto in un input a riga singola. Screenshot `04`, `05`, `28`, `40`.
- **Impatto:** il target (personale amministrativo non tecnico) deve conoscere CSS, hex, z-index e nomi inglesi camelCase. Rischio di valori invalidi e font non compatibili con Outlook.
- **Fix minimo:** etichette umane in italiano; select per font whitelist/peso/allineamento/border style; color picker con swatch; textarea per contenuti; controlli tipografici espliciti; spostare CSS/z-index in “Avanzate” tecnico o nasconderli.

### F-10 · Alto · Il pannello Export non si chiude e occupa mezzo schermo
- **Evidenza:** dopo l’export la sezione passa a **479 px** (iframe 300 px); canvas `top=576`, visibile **324 px** a 1440 e **192 px** a 1024. Nessun pulsante Chiudi/Collassa; “Riesporta” resta. Screenshot `06`, `23`, `35`, `36`.
- **Impatto:** dopo il primo export l’editing diventa scomodo; a 1024 il canvas è quasi inutilizzabile e i pannelli destri restano fuori schermo. L’anteprima si impone sul lavoro.
- **Fix minimo:** rendere l’anteprima un pannello collassabile o una modal; chiudere con X/Esc; ricordare lo stato; non spostare il canvas.

### F-11 · Alto · Gerarchia Livelli/Container invisibile e figli fuori dal parent
- **Evidenza:** dopo “Promuovi a container”, la lista resta piatta; padre e figlio hanno entrambi `padding-left: 8px`. “Aggiungi container figlio” crea un figlio **200×150** a `(284,204)` dentro un parent **160×160** a `(260,180)`: il figlio supera il parent di 64 px a destra e 14 px in basso. Screenshot `38`, `39`; valori proprietà.
- **Impatto:** non si capisce chi contiene chi, non si può riordinare la gerarchia, e il contenuto può uscire dal container. Il modello container del design system non è usabile.
- **Fix minimo:** tree view indentata nei Livelli con collapse; drag nella gerarchia; clamp del figlio al parent o resize del parent; indicare il livello e il parent nel pannello; rimuovere il padding fisso uguale per tutti.

### F-12 · Alto · Guide di allineamento assenti
- **Evidenza:** durante drag/marquee i pixel viola delle guide sono **0**; il codice renderizza solo griglia, elementi, transformer e rettangolo di selezione; nessuna guida verticale/orizzontale/centro. Snapping solo a griglia 10 px, applicato a fine drag. Screenshot `15`, `16`, `17`, `18`.
- **Impatto:** allineare elementi è un’operazione al buio; il design system richiede guide verticali, orizzontali, centro canvas e centro oggetti. Aumenta errori e tempo.
- **Fix minimo:** calcolare i bounds degli altri elementi durante il drag e disegnare guide con i token `--guide-*`; aggancio con soglia; mostrare le guide anche nel resize.

### F-13 · Alto · Toolbox densa, lunghissima e con icone indistinguibili
- **Evidenza:** 38 card in una colonna da 80 px dentro 280 px: ~200 px di spazio vuoto per riga; altezza 4061 px. Titolo/Sottotitolo/Paragrafo mostrano tutti lo stesso punto “•” (icon map non matcha `TEXT`); Immagine/GIF/SVG condividono la stessa emoji. Nessuna ricerca, nessuna categoria collassabile. Screenshot `01`, `10`, `13`, `40`.
- **Impatto:** trovare un elemento richiede molto scroll; le card non comunicano il tipo; il pannello sembra un elenco infinito. Il target non tecnico non ha un modo rapido di trovare “Bottone CTA” o “Immagine”.
- **Fix minimo:** griglia 2–3 colonne, ricerca, categorie collassabili, icone SVG coerenti e distinte per tipo; mappare correttamente le chiavi degli item testo/media.

### F-14 · Alto · Posizionamento elementi: overlap e fuori canvas
- **Evidenza:** click sulla card aggiunge sempre a `(100,100)`: tre elementi sovrapposti in `12-added-title-overlap.png`. Drag&drop a x=480 con default width 220 → bordo destro 700 > canvas 600: elemento e maniglie tagliati (`33-drag-drop-from-toolbox.png`). Nessun clamp, nessun warning.
- **Impatto:** elementi invisibili l’uno sotto l’altro o tagliati; l’utente non capisce perché “l’elemento non c’è” e l’export può perdere contenuto.
- **Fix minimo:** posizionare al centro visibile con offset progressivo; clamp ai bounds della pagina; mostrare un warning quando il drop esce; anteprima del drop e outline del target.

### F-15 · Alto · Ordine Livelli e riordino invertiti
- **Evidenza:** lista visualizzata dal fondo allo z-index (#1 in alto è il livello più basso). Con TEXT #1 selezionato, “Porta avanti” (↑) ha spostato la riga da #1 a #2, cioè **visivamente verso il basso**, mentre il testo andava sopra la shape. Screenshot `25-layer-reorder-direction.png`.
- **Impatto:** gli utenti applicano il modello standard “sopra = davanti” e ottengono l’opposto; i numeri #1/#2 aumentano la confusione. Riordino errato frequente.
- **Fix minimo:** mostrare la lista dal front al back (top = z-index più alto) oppure invertire frecce/etichette e numerazione; spiegare “Porta avanti/indietro” in modo coerente con l’ordine visivo.

### F-16 · Medio · W e P senza effetto percepibile
- **Evidenza:** `08-wireframe-on.png` e `09-preview-shortcut.png` sono **byte-identical** (63.291 byte); W cambia solo `borderDash` del transformer (e solo se c’è una selezione); P imposta `view.preview` ma nessun componente la consuma. Nessun indicatore di modalità attiva.
- **Impatto:** premere W/P sembra non fare nulla; l’utente non sa se la modalità è attiva. La promessa di “wireframe” e “preview” non è mantenuta.
- **Fix minimo:** implementare i due stati o rimuovere le scorciatoie; mostrare un toggle attivo in toolbar con etichetta; per W semplificare davvero il rendering, per P mostrare l’anteprima editor.

### F-17 · Medio · Multi-selezione: il pannello Proprietà dice “Seleziona un elemento”
- **Evidenza:** marquee seleziona 2 elementi; entrambe le righe Livelli hanno `aria-pressed=true` e la bounding box è visibile; il pannello Proprietà mostra “Seleziona un elemento per modificare le proprietà”. Screenshot `27-multiselect-after.png`.
- **Impatto:** messaggio falso e blocco del bulk editing; l’utente pensa che la selezione sia persa.
- **Fix minimo:** mostrare “2 elementi selezionati” e i campi comuni (x/y, size, allineamento, colore) oppure un’azione bulk; non usare l’empty state quando `selectedIds.length > 1`.

### F-18 · Medio · Tab Proprietà: semantica assente e contenuti incoerenti
- **Evidenza:** 4 `<button>` senza `role="tab"`, `aria-selected`, `tablist` o `tabpanel`; nessuna navigazione con frecce. Il campo `text` compare in **tutti** i tab; “Avanzate” contiene solo `text`; “Effetti” contiene rotation/visible/locked, non effetti; il blocco “CSS inline (anteprima editor)” è sempre visibile. Screenshot `28-properties-avanzate.png`.
- **Impatto:** screen reader non sanno quale tab è attivo; l’IA è confusa; “Avanzate” sembra vuoto; il CSS tecnico occupa spazio utile.
- **Fix minimo:** implementare il pattern ARIA tabs (tablist/tab/tabpanel, aria-selected, aria-controls, frecce); spostare il contenuto in una sezione fissa; dare ad Avanzate opzioni reali; rendere il CSS un `<details>` “Codice” chiuso di default.

### F-19 · Medio · Campi Proprietà nascosti in uno scroll annidato
- **Evidenza:** lista campi con `maxHeight: calc(100vh - 200px)` = 700 px a 900; `textAlign`, `lineHeight`, `letterSpacing` non compaiono nello screenshot del pannello (`05`); la scrollbar interna cade nella parte tagliata del pannello a 1440. Ci sono 3 contesti di scroll: pagina, pannello, lista campi.
- **Impatto:** l’utente non sa che esistono altri campi; non può raggiungerli con il mouse a 1440; lo scroll annidato intrappola la rotella.
- **Fix minimo:** un solo scroll per pannello, altezza coerente; sticky header; rimuovere il maxHeight interno; ordinare i campi per priorità.

### F-20 · Medio · Il lock colora di rosso il controllo di selezione
- **Evidenza:** con un elemento bloccato, il quadrato di selezione (non selezionato) ha `background #DC2626` (rosso errore) e nessun check; con l’elemento selezionato il check è su fondo rosso. Screenshot `24-layer-locked.png`, `32-locked-selected.png`.
- **Impatto:** il controllo sembra un’azione distruttiva/errore e non un lock; l’utente può evitarlo o temere di perdere dati. Il colore `--state-error` è usato per uno stato non errore.
- **Fix minimo:** usare un’icona lock neutra (SVG) e un badge/testo; non cambiare il colore del selettore; il rosso solo per errori reali.

### F-21 · Medio · Selezione layer solo dal checkbox; icone senza tooltip
- **Evidenza:** la riga non è cliccabile: click sul testo non seleziona; solo il checkbox 32×32 ha `onClick`. I button occhio/lock/frecce non hanno tooltip visibile (solo aria-label); le frecce sono simboli ↓↑. Source `LayersPanel.tsx` 134–247.
- **Impatto:** interazione contro l’abitudine (row click); target 32 px e icone ambigue; l’utente deve indovinare.
- **Fix minimo:** click sulla riga seleziona (con stopPropagation sui controlli), hover della riga, tooltip su ogni icona, cursore corretto.

### F-22 · Medio · Nomi Livelli tecnici, troncati o opachi
- **Evidenza:** `#1 TEXT · 'Nuovo testo'`, `#2 SHAPE · shap`, `#3 IMAGE · el-b`; `SHAPE · shap` è l’id troncato, non un nome; i testi lunghi vanno su 4 righe (`29`); nessun rename o miniatura. Screenshot `24`, `29`, `40`.
- **Impatto:** con più shape/image simili è impossibile riconoscerle; la scansione della lista è lenta; i nomi inglesi tecnici non aiutano il target.
- **Fix minimo:** nome umano modificabile (default “Rettangolo 1”, “Immagine 1”), miniatura o icona, ellissi a una riga, tipo localizzato.

### F-23 · Medio · Duplica sovrappone e lascia selezionato l’originale
- **Evidenza:** Ctrl+D su TEXT: 2→3 livelli, copia esattamente sopra l’originale, **#1 originale resta selezionato**, #3 copia non selezionata. Screenshot `34-duplicate.png`.
- **Impatto:** il canvas sembra invariato; l’utente modifica l’originale credendo di modificare la copia. Duplicazioni multiple creano stack invisibili.
- **Fix minimo:** offset di 10–20 px, selezionare la copia, toast “Duplicato”, nome progressivo.

### F-24 · Medio · Resize con valori frazionari e senza unità
- **Evidenza:** dopo resize: `width 324.30022818465756`, `height 82.54914899245824`; nessun arrotondamento/snap, nessuna unità visibile. Screenshot `30`, `31`.
- **Impatto:** numeri illeggibili e layout impreciso; il valore numerico è difficile da correggere; incoerenza con la griglia.
- **Fix minimo:** arrotondare a 1 px (o allo snap attivo), mostrare “px”, impedire valori negativi, step coerente.

### F-25 · Medio · Touch target sotto le soglie del design system
- **Evidenza:** input proprietà **29 px** di altezza (min 32); CTA export **32 px** (azioni primarie 44×44 nel design system); controlli layer 32×32; maniglie transformer **8 px**. Misure DOM/source.
- **Impatto:** difficoltà per utenti con problemi motori, touch e trackpad; maniglie difficili da afferrare.
- **Fix minimo:** input 32+ px, CTA 44 px, controlli layer 36–44 px; maniglie visive 8 px ma hit area 16–24 px.

### F-26 · Medio · Emoji al posto di icone di sistema
- **Evidenza:** 👁️/🙈, 🔓/🔒 come controlli; il colore CSS (`visibleColor`, `lockColor`) non viene applicato alle emoji; resa diversa tra Windows/Android/macOS. Screenshot `24`, `32`.
- **Impatto:** stile incongruente con un editor professionale; contrasto e significato dipendono dal font emoji; cross-platform non coerente.
- **Fix minimo:** SVG inline con `currentColor`; label/tooltip; stati hidden/locked coerenti col design system.

### F-27 · Medio · Empty state e primo avvio senza guida
- **Evidenza:** canvas vuoto senza istruzioni; Layers “Nessun elemento” 11 px in un pannello che si restringe a 112 px; Proprietà “Seleziona un elemento…” generico; Export disabilitato a 70% senza spiegazione; due elementi demo “Nuovo testo”/shape non spiegati. Screenshot `13`.
- **Impatto:** l’utente non sa da dove iniziare né perché l’export è disabilitato. Il pannello Proprietà “funziona” solo in questo stato, ironicamente.
- **Fix minimo:** empty state con CTA “Trascina un elemento o scegli un template”, spiegazione del disabled, rimozione o etichettatura del demo, pannelli a larghezza stabile.

### F-28 · Medio · Elementi Media senza Asset Library/upload
- **Evidenza:** “Immagine” crea un placeholder; le proprietà mostrano `src` (URL vuoto), `alt`, fill/stroke e **anche** fontFamily/fontSize/fontWeight/lineHeight/letterSpacing (irrilevanti). Nessun pulsante upload/asset. Screenshot `40`.
- **Impatto:** non è possibile inserire un’immagine reale con un flusso guidato; l’utente deve conoscere un URL e campi tecnici; campi inutili confondono.
- **Fix minimo:** asset picker/upload, preview, campo alt obbligatorio, filtrare i campi per tipo; integrare la Asset Library prevista.

### F-29 · Medio · Messaggi export tecnici e validator incompleto
- **Evidenza:** “Anteprima Outlook (iframe sandboxed)”; “Issue di validazione” con `[WARNING] BORDER_RADIUS_NOT_SUPPORTED — … VML fallback …`; il badge PARTIAL non segnala l’overflow del testo che si vede nella preview. Screenshot `36`, `35`.
- **Impatto:** l’utente PA non sa cosa sia VML/fallback; il messaggio chiede di “verificare” a chi non ha strumenti. Il badge può rassicurare mentre l’email è visivamente rotta.
- **Fix minimo:** messaggi in italiano semplice (“Gli angoli arrotondati possono non essere supportati in Outlook desktop; usa angoli quadrati oppure verifica il risultato”), con azione consigliata; aggiungere check overflow/auto-height e distinguere errori bloccanti.

### F-30 · Medio · Localizzazione e microcopy incoerenti
- **Evidenza:** misto italiano/inglese: “Business”, “Callout”, `TEXT`/`SHAPE`/`IMAGE`, `text`, `strokeWidth`, “Issue di validazione”, “Spacer”, “Divider”, `src`/`alt`, “iframe sandboxed”, “PARTIAL”; solo “Allineamento testo” è localizzato. Screenshot `05`, `28`, `36`, `40`.
- **Impatto:** il target italiano deve tradurre continuamente termini tecnici; l’interfaccia appare incompleta/non rifinita.
- **Fix minimo:** glossary IT e localizzazione completa; mantenere gli identificatori tecnici solo in “Avanzate”/codice.

### F-31 · Medio · Pagina fissa 600×900 senza impostazioni
- **Evidenza:** `page.width` 600 da token, `height: 900` hardcoded in App; nessuna UI per larghezza 600/650/700/750/800/custom o altezza; elementi possono essere trascinati oltre i bordi e vengono tagliati (F-14). Screenshot `33`.
- **Impatto:** non si adatta il progetto al template email; contenuto oltre 900 px non gestito; le impostazioni pagina previste dal design mancano.
- **Fix minimo:** pannello Impostazioni pagina (larghezza preset, safe area, altezza/auto-grow) e clamping degli elementi.

### F-32 · Medio · Hover/active deboli; gli inline style vincono sui token
- **Evidenza:** hover card toolbox: `background` resta bianco, `filter: brightness(0.96)`; hover occhio layer: background trasparente, solo brightness; i CSS `button:hover { background: var(--state-hover) }` e `:active` sono sovrascritti dagli inline `backgroundColor`/`background:none`. Screenshot `19`, `20` (quasi identici).
- **Impatto:** feedback di hover quasi invisibile; sui controlli icona non si capisce che sono interattivi; stati active incoerenti.
- **Fix minimo:** spostare hover/active su classi o usare variabili con specificità corretta; aggiungere background hover visibile e active senza layout shift.

### F-33 · Medio · Nessun HUD di posizione/dimensioni durante drag e resize
- **Evidenza:** durante drag/resize si vede solo la bounding box/tranformer; x/y/width/height sono nel pannello Proprietà, spesso tagliato; nessun tooltip dimensionale. Screenshot `17`, `30`.
- **Impatto:** posizionamento di precisione impossibile senza guardare un pannello fuori vista; errori di allineamento.
- **Fix minimo:** HUD vicino al puntatore con X/Y e W×H; aggiornamento live; snap feedback.

### F-34 · Medio · Testo non editabile inline e campo contenuto a riga singola
- **Evidenza:** doppio click sul testo non attiva editing; l’unico editing è il campo `text` (input type text) nel pannello; per un paragrafo non c’è textarea. Screenshot `05`, `29`.
- **Impatto:** il flusso naturale “clicca e scrivi” manca; testi multi-riga richiedono un campo scomodo; il target non tecnico può non trovare l’editor.
- **Fix minimo:** doppio click per editing inline (textarea overlay) e textarea nel pannello; Enter/Shift+Enter; commit su blur/Esc.

### F-35 · Medio · Validazione proprietà assente
- **Evidenza:** colore è un input text esadecimale senza swatch/validazione; font family/weight/allineamento sono testo libero; valori come width/height frazionari vengono accettati; nessun messaggio di errore. Screenshot `05`, `28`, `31`.
- **Impatto:** valori invalidi producono rendering imprevisto o testo invisibile; l’utente non sa perché; aumenta il rischio di export non compatibile.
- **Fix minimo:** controlli tipizzati, validazione con messaggi inline, fallback e clamp; font whitelist.

### F-36 · Basso · Feedback export/download poco percepibile
- **Evidenza:** il busy `Compilazione…` è impostato con `setTimeout(0)` e dura di fatto un frame; non c’è toast/confirm dopo il download. Screenshot export.
- **Impatto:** l’utente non sa se il download è partito; con export lenti non c’è progresso reale.
- **Fix minimo:** stato busy persistente fino al termine reale, toast “HTML scaricato/copiato”, disabilitazione coerente.

### F-37 · Basso · Il bordo della riga selezionata causa un salto di 1 px
- **Evidenza:** bordo riga 1 px → 2 px quando selezionata, senza compensazione; screenshot `25`/`28`.
- **Impatto:** micro-jitter durante la selezione; percezione di non finitura.
- **Fix minimo:** bordo trasparente 2 px sempre, colore cambiato; oppure outline.

### F-38 · Basso · Testi 10–11 px e hint CSS poco leggibili
- **Evidenza:** hint `→ border-color` 10 px; label 11 px; tab 11 px; layer 11 px. Screenshot `05`, `28`.
- **Impatto:** affaticamento visivo per il target non giovane/tecnico; informazioni importanti (unità, mapping CSS) sono le più piccole.
- **Fix minimo:** minimo 12 px per hint e label operative; usare 11 px solo per microcopy secondaria; aumentare il contrasto già buono.

### F-39 · Basso · Favicon 404
- **Evidenza:** console: `Failed to load resource: 404 /favicon.ico`. Immagine tab assente.
- **Impatto:** errore in console e branding incompleto.
- **Fix minimo:** aggiungere favicon e `link rel="icon"`.

### F-40 · Basso · Reduced motion applicato solo in parte
- **Evidenza:** con `prefers-reduced-motion: reduce`, le card toolbox e i tab mantengono `transition-duration: 0.12s`; la regola CSS `transition: none` è sovrascritta dalle transition inline.
- **Impatto:** utenti sensibili al movimento vedono comunque transizioni; non è un blocco, ma non rispetta la promessa del design system.
- **Fix minimo:** togliere le transition inline o usare una classe con media query; verificare con emulazione reduce.

### F-41 · Basso · Drop target canvas senza evidenza
- **Evidenza:** `handleDragOver` fa solo `preventDefault` e `dropEffect='copy'`; nessun bordo/overlay/ghost di drop. Screenshot drag `33` (stato dopo).
- **Impatto:** durante il drag non si sa se il canvas accetterà il drop né dove finirà l’elemento; il drop fuori bordo sorprende (F-14).
- **Fix minimo:** outline/overlay del canvas durante il dragover e ghost di anteprima nella posizione calcolata.

### F-42 · Basso · Griglia 10 px molto densa e senza indicatore di stato
- **Evidenza:** con G, griglia tratteggiata ogni 10 px su 600×900, 0.5 opacity; nessun toggle in UI; screenshot `07`.
- **Impatto:** rumore visivo; l’utente non sa quale modalità è attiva se non guarda il canvas.
- **Fix minimo:** griglia adattiva in base allo zoom, densità minore, indicatore in toolbar; opzione snap separata.

### F-43 · Basso · Semantica iframe/live region da rifinire
- **Evidenza:** `<label for="outlook-preview">` su un `<iframe>` (non labelable); `role="status"` annidato dentro un `<button>` per “Copiato”. Screenshot `36`.
- **Impatto:** associazione label/iframe non valida; possibile doppio annuncio o nessun annuncio per lo stato copia.
- **Fix minimo:** usare `<p id>` + `aria-labelledby` o solo `title`; spostare il live region fuori dal button.

### F-44 · Basso · Header senza identità di progetto e stato salvataggio
- **Evidenza:** header con solo logo LOOKOUT; nessun nome progetto, breadcrumb, dirty/saved, versione. Screenshot `01`.
- **Impatto:** in multi-progetto l’utente non sa cosa sta modificando né se è salvato; rafforza il rischio F-02.
- **Fix minimo:** nome progetto editabile, indicatore “Salvato/Modifiche non salvate”, menu progetto.

### F-45 · Basso · Lo stato attivo della card Toolbox resta per sempre
- **Evidenza:** dopo il click, la card resta con bordo/fondo accent anche dopo l’aggiunta; non è una modalità tool (nessun cursore/azione speciale) e non si deseleziona. Screenshot `13`, `14`.
- **Impatto:** sembra che uno strumento sia “armato”; l’utente può credere che il click successivo sul canvas disegni, mentre invece non succede nulla.
- **Fix minimo:** rimuovere l’active dopo l’add, oppure trasformarlo in un vero tool mode con istruzioni/cursore; aggiungere feedback “Aggiunto”.

---

## 5. Accessibilità — checklist

| Area | Esito | Evidenza |
|---|---|---|
| Contrasto testo normale | **FAIL** | CTA primaria 3.68:1; il resto dei testi misurati è ≥8:1. |
| Contrasto non-testo (icone, bordi) | Parziale | Lock/selection rosso e bordi chiari; icone emoji non controllabili via CSS. |
| Focus visibile | **PASS** | Outline blu `2px` (computed 1.6) su export, card toolbox, tab, input; screenshot `22`. |
| Focus non ostruito | **FAIL** | Focus su input a 1024 sposta la UI di 583 px; pannello tagliato a 1440. |
| Ordine di tabulazione | **FAIL** | 63 stop; 38 card prima dei pannelli; canvas assente; nessuno skip link. |
| Tastiera su canvas | **FAIL** | Canvas `tabIndex=-1`, nessun ruolo/nome; nessuna selezione o drag da tastiera. |
| Semantica tab | **FAIL** | 4 button senza `tablist`/`tab`/`aria-selected`/`tabpanel`. |
| Etichette controlli | **PASS (base)** | Tutti i 15 button e 12 input hanno nome accessibile; label umane però tecniche. |
| Semantica canvas | **FAIL** | `<canvas>` senza `aria-label`, `role`, fallback; nessuna descrizione del progetto. |
| Touch target | **FAIL (design system)** | Input 29 px, CTA 32 px, layer 32 px, maniglie 8 px. |
| Reduced motion | **Parziale** | Spinner disattivato, ma transition inline 0.12s restano. |
| Colore non unico veicolo | Parziale | Badge e selezione hanno icona/testo; il lock usa il rosso come unico segnale sul selettore. |
| Live region | Parziale | Status export/lock/container presenti; copia dentro button; nessun annuncio per selezione multipla/tab. |
| Lingua | **PASS** | `<html lang="it">`; copy però mista IT/EN. |

---

## 6. Audit Unslop

Comando: `unslop_unslop_audit` su `app/src` (15 file).

- **Design Craft Score: 86/100 (B)**
- Pillar:
  - Color & Contrast 100/100
  - Typography 100/100
  - Layout 100/100
  - Surface 100/100
  - Copy 100/100
  - **Interaction & Motion 0/100 (53 finding, 14 error / 39 warning)**
  - Theme & Tokens 100/100
- Il piano di refactor è in `DOCS/audit/UNSLOP-REPORT.md`.

### Calibrazione dei finding Unslop

I 53 finding riguardano quasi tutti focus/hover/active/disabled e sono in gran parte **falsi positivi statici**:

- Il focus-visible **esiste** su tutti i controlli: regole globali in `main.css` per `:focus-visible`, `[role=button]`, `button`, `input`. Misurato: `outline: solid 1.6px rgb(37, 99, 235)` su export, card, tab e input.
- Gli stati disabled **esistono** per input e button (`button:disabled`, `.lookout-control:disabled`), e i campi delle proprietà sono `disabled` quando l’elemento è bloccato.
- Il problema reale confermato è **hover/active debole** (F-32): gli inline style `background`/`background: none` battono le regole CSS di hover; resta solo `filter: brightness(0.96)`.
- Unslop non vede layout runtime, canvas, contrasto della CTA, overflow del testo, tab order o reduced motion inline. Questi sono stati trovati con Playwright e misure manuali.
- Il target Tailwind proposto da Unslop **non è applicabile**: il progetto usa CSS custom/inline; non va applicato alla lettera.

Nota: la score 86/100 non riflette il reale stato di rilascio: i problemi blocker non sono visibili a un audit statico di file.

---

## 7. Top 10 per impatto

1. **F-01 — Pannello Proprietà tagliato/offscreen** a 1440 e 1024, con scroll orizzontale nascosto.
2. **F-02 — Nessuna persistenza/salvataggio**: refresh = perdita del lavoro.
3. **F-03 — Testo canvas tagliato vs export straripante**: WYSIWYG e sicurezza Outlook non garantiti.
4. **F-04 — Shell verticale da 4247 px**: la toolbox sposta canvas e pannelli fuori vista.
5. **F-07 — Navigazione tastiera**: 63 stop, 38 card, focus che sposta la UI di 583 px.
6. **F-09 — Proprietà tecniche**: CSS/hex/raw names al posto di controlli comprensibili.
7. **F-05 — Toolbar assente**: nuove azioni, undo/redo, zoom, preview e salvataggio non scopribili.
8. **F-13 — Toolbox 38 card in una colonna e icone indistinguibili**: ricerca lenta, spazio sprecato.
9. **F-10 — Export 479 px senza chiusura**: dopo l’export il canvas si riduce a 324/192 px.
10. **F-11 — Container/layers piatti**: gerarchia invisibile, figlio fuori dal parent.

Menzioni vicine alla top 10: **F-08** contrasto CTA (AA), **F-14** drop fuori canvas, **F-15** riordino livelli invertito.

---

## 8. Priorità di intervento consigliata

### Prima ondata — blocker (prima di qualsiasi demo)
1. F-01 layout shell/responsive.
2. F-02 persistenza e salvataggio.
3. F-03 auto-height/testo e validazione export.

### Seconda ondata — fondamentali
4. F-04 shell verticale/toolbox a griglia.
5. F-05 toolbar + scorciatoie visibili.
6. F-09 proprietà umane (font/colore/select/textarea).
7. F-10 export collassabile.
8. F-07/F-06 accessibilità tastiera e focus.
9. F-08 contrasto CTA.
10. F-11/F-15/F-20/F-21 layers/container.

### Terza ondata — rifinitura
- F-12/F-14/F-16/F-17/F-18/F-19/F-22→F-45.

---

## 9. Indice screenshot

Cartella: `DOCS/audit/screenshots/`

| File | Contenuto |
|---|---|
| `01-main-1440x900.png` | Stato iniziale 1440; Proprietà tagliate, Layers 278. |
| `02-main-1024x768.png` | Stato iniziale 1024; Proprietà fuori schermo, Layers tagliato. |
| `03-selected-text-1440x900.png` | Testo selezionato con transformer. |
| `04-text-selected-full.png` | Proprietà Design con testo selezionato; clipping. |
| `05-properties-panel-text.png` | Pannello Proprietà completo (cattura elemento); campi nascosti sotto fontWeight. |
| `06-export-expanded-1440x900.png` | Export 479 px; canvas a y=576. |
| `07-grid-on.png` | Griglia G attiva, densa. |
| `08-wireframe-on.png` | W con nessuna selezione: nessun effetto visibile. |
| `09-preview-shortcut.png` | P: identico a 08 (byte-identical). |
| `10-added-cta-overlap.png` | Aggiunta CTA da categoria in fondo; scrollY 3282; canvas fuori vista. |
| `11-added-cta-top-overlap.png` | CTA aggiunta; vista dall’alto. |
| `12-added-title-overlap.png` | Elementi sovrapposti a (100,100) e selezione circolare. |
| `13-empty-project.png` | Progetto vuoto; Layers 112; Proprietà visibile; Export disabled. |
| `14-first-element-props-clipped.png` | Primo elemento: Layers 278 e Proprietà spinta fuori. |
| `15-drag-mid-no-guides.png` | Marquee/selezione durante drag; nessuna guida viola. |
| `16-drag-end-no-guides.png` | Dopo il drag; nessuna guida. |
| `17-real-drag-mid.png` | Drag reale; testo spostato; nessuna guida. |
| `18-real-drag-end.png` | Fine drag; nessuna guida. |
| `19-hover-toolbox-card.png` | Hover card: solo brightness, background invariato. |
| `20-hover-layer-eye.png` | Hover occhio layer: nessun background hover. |
| `22-focus-property-input.png` | Focus su fontSize; main scrollLeft 119; toolbox tagliata. |
| `23-export-expanded-1024x768.png` | Export a 1024; canvas visibile 192 px; Layers tagliato. |
| `24-layer-locked.png` | Lock: selettore rosso #DC2626. |
| `25-layer-reorder-direction.png` | “Porta avanti” sposta la riga da #1 a #2. |
| `26-marquee-multiselect.png` | Marquee attivo. |
| `27-multiselect-after.png` | 2 elementi selezionati; Proprietà dice “Seleziona un elemento”. |
| `28-properties-avanzate.png` | Avanzate: solo campo text; CSS inline; tab senza ARIA. |
| `29-text-long-font28.png` | Testo lungo/font 28 tagliato nel canvas; layer su 4 righe. |
| `30-resize-mid.png` | Resize in corso. |
| `31-resize-end.png` | Resize finito; valori frazionari. |
| `32-locked-selected.png` | Lock selezionato; warning giallo; campi disabilitati. |
| `33-drag-drop-from-toolbox.png` | Drop a destra: elemento oltre il canvas. |
| `34-duplicate.png` | Duplicato sovrapposto; originale selezionato. |
| `35-export-longtext.png` | Export: testo lungo straborda nell’anteprima. |
| `36-export-issues-open.png` | Issue tecniche VML aperte; pannello ancora più alto. |
| `37-focus-props-1024.png` | 1024, focus su proprietà: scrollLeft 583; toolbox/canvas fuori. |
| `38-container-promote.png` | Container promosso; Layers piatto. |
| `39-container-child.png` | Figlio container 200×150 dentro parent 160×160; layer piatto. |
| `40-image-placeholder.png` | Immagine: placeholder, src/alt, proprietà testo irrilevanti. |

---

## 10. Limiti e incertezze

- **Canvas DOM:** gli elementi Konva non sono ispezionabili nel DOM; le conclusioni su guide, maniglie e sovrapposizioni derivano da screenshot e misure pixel/codice.
- **Stati non osservati:** errore di export, UNSAFE, loading reale e download completato non sono stati forzati; il codice mostra i rami `role=alert` e status, ma non sono verificati visivamente.
- **Reload durante i test:** il dev server ha ricaricato la pagina in alcuni momenti (HMR/ambiente), resettando lo store. I finding citano solo stati riprodotti o misure coerenti; gli screenshot coinvolti sono indicati.
- **Feature non cablate:** alcune assenze (asset library, salvataggio, preview editor, toolbar, autosave) risultano non collegate alla UI anche nei documenti di progetto; qui sono trattate come gap UX perché l’utente non ha alcun modo di usarle.
- **Unslop:** score 86 e interaction 0 sono statici; i falsi positivi sul focus sono documentati. Non sostituiscono la verifica visiva.
- **Target:** l’audit copre 1440×900 e 1024×768 come richiesto. Larghezze inferiori non sono state testate, ma il comportamento a 1024 indica che senza breakpoint peggiorerebbero.

---

## 11. Conclusione

LOOKOUT ha una base visiva promettente: token coerenti, canvas leggibile, focus visibile, alcuni stati di export/lock ben pensati. Tuttavia **l’esperienza non è ancora utilizzabile in produzione**: il layout non regge i viewport richiesti, il lavoro non viene salvato, e il testo può essere esportato in modo diverso da come appare. I tre blocker vanno risolti prima di qualsiasi demo con utenti; i finding alti determinano la qualità percepita del prodotto.

Il report contiene **tutti i 45 finding** rilevati, incluse le voci minori; non è una selezione dei soli problemi principali. Per ogni voce sono indicati severità, evidenza, impatto e fix minimo.
