# LOOKOUT — Audit tecnico-funzionale completo

**Data:** 2026-12-04  
**Scope:** `app/` (React 18, TypeScript strict, Vite, Konva/react-konva, Zustand, IndexedDB/localStorage, compiler HTML email, Vitest, Playwright)  
**Tipo:** audit indipendente, solo analisi. Nessuna modifica a codice, dipendenze o configurazioni.  
**Metodo:** lettura del codice e dei file di configurazione, verifica TypeScript/ESLint/Prettier/Vitest/Playwright, ispezione runtime su `http://127.0.0.1:5173`, misurazione degli artefatti esistenti.  
**Vincolo rispettato:** non sono state usate liste di bug note o segnalazioni esterne. I finding derivano dal codice, dalla configurazione e dalle verifiche eseguite.

---

## 1. Sintesi esecutiva

LOOKOUT è oggi un **editor canvas credibile in memoria**, con una pipeline di export HTML tecnicamente funzionante ma non fedele al canvas, e con il **layer di persistenza (progetti/asset/preset) completamente scollegato dall’applicazione**. L’app si avvia sempre con un progetto demo, non permette di creare/aprire/salvare/rinominare progetti e perde tutto al reload.

### Verdetto sintetico

- **Editor in memoria:** buono per selezione, multi-selezione, drag, resize, rotazione, undo/redo, layers, proprietà e nesting di base.
- **Persistenza:** assente nell’app. Il modulo `storage/` esiste ed è testato, ma non è importato da nessun componente o store.
- **Asset:** assente nell’app. Non esiste upload, library o resolver da asset locale a URL/data-URI esportabile.
- **Export:** produce HTML con tabelle e VML, ma **non preserva posizioni libere, forme o fedeltà visiva**; inoltre applica `display:block` alle celle `<td>`, annullando parte della semantica tabellare che dovrebbe proteggere Outlook.
- **Qualità:** TypeScript, unit test e E2E passano; **lint e format check falliscono**, quindi la CI configurata è rossa.
- **UI:** layout desktop non responsivo; a 1440px il pannello Proprietà è già parzialmente tagliato e il main ha `overflow:hidden` senza scroll orizzontale.

### Conteggio finding

| Severità | Numero |
|---|---:|
| Blocker | 3 |
| High | 12 |
| Medium | 42 |
| Low | 19 |
| Info | 2 |
| **Totale** | **78** |

### Blocker architetturali

1. **Persistenza non cablata:** `ProjectRepository`/`AssetRepository` non sono usati dall’app; reload = perdita totale del lavoro.
2. **Ciclo di vita progetto assente:** non esiste creazione/apertura/salvataggio/rename/delete; esiste solo un progetto demo transitorio con id fisso.
3. **Modello di export incapace di rappresentare il canvas:** il layout viene ricostruito a righe/colonne, perde x/y e tutte le geometrie delle forme; il contratto canvas→email non è definito.
4. **Quality gate di rilascio rotto:** lint e Prettier falliscono in CI; i test non coprono persistenza, asset, zoom, snap e fedeltà export.

---

## 2. Architettura reale

### 2.1 Mappa dei moduli

```text
index.tsx
└─ App.tsx
   ├─ ExportPanel ──────────────► compiler/
   │                                buildLayoutTree
   │                                buildEmailLayoutTree
   │                                buildHtml
   │                                applyVmlFallback
   │                                safeOutlookValidator
   ├─ Toolbox ──────────────────► store/elementFactory (TOOLBOX_ITEMS)
   ├─ CanvasStage ──────────────► CanvasLayer
   │                                ├─ ElementRenderer
   │                                │  └─ shapeRenderer (Konva)
   │                                ├─ Transformer (resize/rotate)
   │                                └─ marquee selection
   ├─ LayersPanel ──────────────► useProjectStore
   ├─ PropertiesPanel ──────────► useProjectStore + utils/elementCss
   └─ ShortcutListener ─────────► useProjectStore

useProjectStore (Zustand)
├─ elements, selectedIds
├─ page, view
├─ history (undo/redo in memoria)
└─ dirty

storage/ (ProjectRepository, AssetRepository, LockManager, fallback)
└─ NON importato da App/store/UI (solo test)

presets/ (PresetRegistry, applyPresetToElement)
└─ NON importato da App/UI (solo test)

DOCS/design-tokens.css
└─ importato da src/main.css tramite path relativo fuori da app/
```

### 2.2 Flusso dati effettivo

1. `App` esegue il seed di un progetto demo se `elements` è vuoto (`src/App.tsx:46-68`).
2. Le interazioni UI aggiornano lo store Zustand in memoria (`src/store/useProjectStore.ts`).
3. L’export legge direttamente `elements` e `page` dallo store e costruisce un oggetto `Project` transitorio (`src/components/ExportPanel.tsx:86-104`).
4. Il compiler produce un albero di layout, poi una tabella email, poi applica VML e validazione.
5. Non esiste alcun passaggio store → repository → IndexedDB/localStorage, né repository → store in apertura.
6. Non esiste alcun passaggio store → AssetRepository, né asset → resolver per l’export.

### 2.3 Persistenza dichiarata ma non collegata

- `ProjectRepository` gestisce `loadProject`, `saveProject`, `listProjects`, `autosave`, `startAutosave`, `setCurrentProject`, lock multi-tab.
- `AssetRepository` gestisce upload, hash SHA-256, deduplica, cleanup orfani, delete.
- `localStorageFallback` gestisce solo progetti, non asset.
- Il README del modulo dichiara esplicitamente: **“Integrazione store: non ancora cablata”** (`src/storage/README.md:57`).

### 2.4 Modello dati

- `CanvasElement` contiene sia campi “moderni” (`content`, `src`) sia campi legacy (`text`, `imageSrc`, `label`), oltre a `scaleX/scaleY` e `zIndex` ridondanti rispetto all’ordine dell’array (`src/store/types.ts:29-67`).
- `Project`/`ProjectData` vivono in `src/storage/types.ts` e non sono il tipo usato dallo store (`ProjectState`/`ProjectStore` in `src/store/types.ts`).
- `Preset` ha due definizioni incompatibili: `src/storage/types.ts:20-25` e `src/presets/presets.ts:22-39`.
- Il compiler usa `LayoutNode` senza `shapeType` (`src/compiler/types.ts:7-35`): non ha informazione per esportare la geometria delle forme.

---

## 3. Completezza end-to-end dei flussi

| Flusso | Stato | Evidenza |
|---|---|---|
| Creazione progetto | **Assente** | Nessuna UI; `App` esegue solo il seed demo (`App.tsx:46-68`). |
| Apertura progetto | **Assente** | Nessun import di `ProjectRepository` in `src/` fuori dai test. |
| Salvataggio manuale | **Assente** | Nessun pulsante/azione; `saveProject` mai chiamato dall’app. |
| Autosave | **Assente** | `startAutosave`/`autosave` mai chiamati; timer non avviato. |
| Modifica elementi | **Funzionante in memoria** | Store, canvas, proprietà, layers, undo/redo. |
| Persistenza al reload | **Rotto** | Verifica runtime: 3 elementi → reload → 2 elementi demo; localStorage vuoto; IndexedDB senza database. |
| Gestione asset | **Assente** | `upsertAsset` mai chiamato; nessun file input; export `assets: []`. |
| Upload immagine | **Assente** | Solo campo testo `src` in `PropertiesPanel.tsx:562-566`. |
| Drag & drop da toolbox | **Funzionante** | E2E phase6/phase9 passano. |
| Click da toolbox | **Funzionante ma sospetto** | Aggiunge sempre a `(100,100)` (`App.tsx:28-34`). |
| Selezione/multi-selezione/marquee | **Funzionante** | `CanvasLayer.tsx:276-355`; verificato anche dopo pan. |
| Drag/resize/rotate | **Funzionante con caveat** | Transformer; container e discendenti hanno logica approssimata. |
| Zoom | **Non raggiungibile** | `setZoom` mai chiamato; stage scale senza ridimensionamento contenitore. |
| Pan | **Parziale** | Space+trascinamento su vuoto; Space fa scroll della pagina; non funziona sopra un elemento. |
| Preview | **Assente** | `view.preview` toggled da `P` ma mai letto dal canvas. |
| Griglia | **Funzionante** | Toggle G; dimensione fissa 10. |
| Snap | **Non raggiungibile** | `setSnap` mai chiamato; `snap` resta `null`. |
| Clipboard elementi | **Assente** | Nessun copy/paste; solo export clipboard. |
| Undo/redo | **Funzionante** | Stack max 100; testato. |
| Export HTML | **Tecnicamente funzionante, fedeltà insufficiente** | HTML/VML prodotti; posizioni e forme perse. |
| Copy/download export | **Funzionante** | E2E copy; download non testato. |
| Salvataggio stato vista | **Assente** | `setProject` resetta zoom/grid/snap/wireframe/preview (`useProjectStore.ts:385-399`). |

---

## 4. Finding completi

Legenda severità:

- **Blocker:** impedisce un flusso core o rende il prodotto non utilizzabile per lo scopo dichiarato.
- **High:** impatto forte su correttezza, dati, export, accessibilità o CI; workaround costoso.
- **Medium:** difetto reale con workaround o rischio concreto.
- **Low:** debito, UX minore, manutenzione.
- **Info:** osservazione o qualità positiva.

### A. End-to-end, architettura, contratti

#### A01 — [BLOCKER] Persistenza non collegata: reload perde tutto
**File/riga:** `src/App.tsx:46-68`, `src/storage/README.md:57`, `src/storage/projectRepository.ts:69-191`  
**Impatto:** il lavoro dell’utente esiste solo in memoria. Nessun progetto può essere riaperto.  
**Evidenza:** runtime: aggiunto un terzo elemento, reload → tornano i 2 elementi demo; `localStorage` vuoto; `indexedDB.databases()` restituisce `[]`. `ProjectRepository`/`AssetRepository` non compaiono in nessun import di `src/` fuori dai test.  
**Fix consigliato:** introdurre un `ProjectService`/controller che carichi il progetto all’avvio, sottoscriva lo store per autosave debounced, gestisca `dirty`/`savedAt`, flush su `visibilitychange`/`beforeunload` e mostri lo stato di salvataggio.

#### A02 — [BLOCKER] Pipeline asset non collegata: upload, deduplica e resolver assenti
**File/riga:** `src/components/PropertiesPanel.tsx:562-566`, `src/storage/assetRepository.ts:82-126`, `src/components/ExportPanel.tsx:92`, `src/compiler/safeOutlookValidator.ts:246-262`  
**Impatto:** non è possibile caricare immagini dal disco; l’unica immagine possibile è un URL remoto digitato a mano. Anche collegando lo store, gli asset locali non sarebbero esportabili: `asset:/blob:` sono considerati non risolvibili.  
**Evidenza:** `upsertAsset` non è mai chiamato dall’app; `buildProject` crea `assets: []`; non esiste un resolver asset→URL/data-URI; il validator rifiuta `asset:`/`blob:`.  
**Fix consigliato:** file picker + drag&drop immagine, `Project.data.assets` popolato, gestione object URL, resolver per export (data URI o upload pubblico), cleanup su delete.

#### A03 — [BLOCKER] Ciclo di vita progetto assente
**File/riga:** `src/App.tsx:46-68`, `src/components/ExportPanel.tsx:86-95`  
**Impatto:** non esiste “Nuovo progetto”, “Apri”, “Salva con nome”, “Rinomina”, “Elimina”, lista progetti o nome progetto. L’unico documento è un demo transitorio con id fisso `lookout-project`.  
**Evidenza:** nessun import di `ProjectRepository`/`listProjects` fuori dai test; `buildProject` usa id e nome costanti; header con solo logo.  
**Fix consigliato:** modello progetto persistito con id/uuid, schermata o menu progetti, creazione da blank/template, rename/delete, routing o parametro `projectId`.

#### A04 — [HIGH] Nessuna protezione per modifiche non salvate e nessun indicatore `dirty`
**File/riga:** `src/store/useProjectStore.ts:878-884` (`setDirty`/`markClean` mai usati), `src/App.tsx` (nessun `beforeunload`)  
**Impatto:** chiusura/reload perdono modifiche senza avviso; l’utente non sa se il progetto è salvato.  
**Evidenza:** `dirty` viene impostato dallo store ma non è mai visualizzato né consumato; il reload runtime perde gli elementi.  
**Fix consigliato:** badge “Non salvato/Salvato”, salvataggio manuale, prompt `beforeunload` quando `dirty`, flush autosave.

#### A05 — [HIGH] L’export costruisce un `Project` transitorio, non il progetto canonico
**File/riga:** `src/components/ExportPanel.tsx:86-95`  
**Impatto:** due rappresentazioni dello stesso documento (store e `Project`) possono divergere. Il progetto esportato ha id/nome fissi, `version: 1`, `assets: []`, `presets: []` e `dirty` assente. Un’eventuale autosave su questo oggetto non salverebbe nulla.  
**Evidenza:** `buildProject` crea l’oggetto al volo a ogni export; `Project` in storage ha `dirty?` e `data.assets: AssetRef[]`.  
**Fix consigliato:** costruire un unico oggetto `Project` canonico da store+assets+presets e passarlo a export e storage; centralizzare le conversioni.

#### A06 — [HIGH] Impostazioni pagina non gestibili; `safeOutlook` è morto
**File/riga:** `src/App.tsx:20-25,52-60`, `src/store/types.ts:13-19`, `src/store/useProjectStore.ts:369-374`  
**Impatto:** non si possono cambiare larghezza/altezza/sfondo/griglia della pagina; l’altezza è fissata a 900; `page.safeOutlook` non è letto da nessun componente o validatore.  
**Evidenza:** larghezza letta da token `--canvas-600`, altezza hardcoded; `safeOutlook: false` compare solo in default e tipo.  
**Fix consigliato:** pannello Impostazioni pagina con width/height/background/gridSize/safeOutlook; persistenza e uso nel compiler/validator.

#### A07 — [MEDIUM] Impostazioni vista incomplete o non veritiere: preview, zoom, snap, wireframe
**File/riga:** `src/components/ShortcutListener.tsx:16-18,68-70`, `src/canvas/CanvasLayer.tsx:141,216-218,468`, `src/canvas/CanvasStage.tsx:230-233`, `src/store/useProjectStore.ts:940-956`  
**Impatto:**  
- `P` cambia `view.preview` ma nessun componente lo legge: la modalità anteprima non esiste.  
- `setZoom` non è mai chiamato: non c’è controllo zoom. Se venisse collegato, `Stage` scala il contenuto ma mantiene `width/height` 600×900, quindi il canvas verrebbe ritagliato/ingrandito dentro un buffer fisso.  
- `setSnap` non è mai chiamato: lo snap resta `null` e non è attivabile.  
- `W` chiama “wireframe” ma cambia solo il tratteggio del bordo del Transformer, non il rendering degli elementi.  
**Evidenza:** grep delle chiamate: `setZoom`/`setSnap` solo definizioni; `preview` solo ShortcutListener; `borderDash` unico uso di `wireframe`.  
**Fix consigliato:** toolbar vista con zoom/snap/grid/preview reali; ridimensionare il contenitore dello stage in base allo zoom; implementare un vero preview (nascondere selezione/guide e mostrare solo output); rimuovere o rinominare il wireframe.

#### A08 — [MEDIUM] Modulo preset completamente morto
**File/riga:** `src/presets/presets.ts:184-310`, `src/storage/types.ts:20-25`, `src/components/ExportPanel.tsx:92`  
**Impatto:** non esiste UI per creare, salvare, importare, esportare o applicare preset; il lavoro del modulo è solo coperto dai test.  
**Evidenza:** nessun import di `presets` fuori dai test; `Project.data.presets` sempre `[]` nell’export.  
**Fix consigliato:** integrare registry+persistenza+UI, oppure rimuovere il modulo e il tipo `Preset` per non mantenere codice morto.

#### A09 — [MEDIUM] L’app non è standalone: dipende da `DOCS/` e scrive nella root del workspace
**File/riga:** `src/main.css:5`, `scripts/copy-root-build.mjs:7-16`, `package.json:7`  
**Impatto:** `npm run dev/build` dentro `app/` dipende da `../../DOCS/design-tokens.css`; il build copia `index.html` e `_assets/` nella root del repository. Il pacchetto `app/` non è distribuibile o testabile isolatamente.  
**Evidenza:** import CSS con path esterno; script con `workspaceDirectory = resolve(appDirectory, '..')`; build script che scrive fuori da `app/`.  
**Fix consigliato:** spostare i token in `app/src` o in un package condiviso; output solo in `app/dist`; demandare la copia/deploy a uno step separato.

#### A10 — [LOW] Modelli duplicati o incoerenti
**File/riga:** `src/storage/types.ts:20-51`, `src/presets/presets.ts:22-39`, `src/storage/README.md:35`, `src/storage/types.ts:37`  
**Impatto:** `ProjectStore` esiste sia in storage sia come tipo dello store Zustand; `Preset` ha due shape incompatibili; il README dichiara `assets: Asset[]` mentre il tipo usa `AssetRef[]`; `Project.version` non è usato per migrazioni.  
**Evidenza:** confronto diretto dei tipi; nessun consumer di `ProjectStore` storage; nessun uso di `Project.version`.  
**Fix consigliato:** un solo package/domain types, schema versionato e migrazioni; eliminare i duplicati.

---

### B. Editor e interazioni

#### B01 — [HIGH] Pannello Proprietà tagliato già a 1440px; nessuno scroll orizzontale
**File/riga:** `src/App.tsx:118-126`, `src/components/Toolbox.tsx:260-261`, `src/components/PropertiesPanel.tsx:432-433,463-464`, `src/layers/LayersPanel.tsx:260`  
**Impatto:** a viewport 1440×900 il pannello Proprietà è largo 320px ma solo 186px sono visibili (`right=1574`); a 1280 il taglio è peggiore. `main` ha `overflow:hidden`, quindi non c’è scroll orizzontale e i controlli a destra sono irraggiungibili.  
**Evidenza runtime:** `getBoundingClientRect` del pannello: `x=1254, right=1574, w=320`; `innerWidth=1440`; `main overflowX:hidden`. La pagina è alta 4247px per la toolbox completamente espansa.  
**Fix consigliato:** layout a pannelli collassabili o con `min-width:0` e scroll interno; nascondere la toolbox su viewport strette; definire breakpoint; impedire che i pannelli fixed superino il viewport.

#### B02 — [MEDIUM] Space fa scrollare la pagina invece di (o insieme a) pan
**File/riga:** `src/canvas/CanvasStage.tsx:118-133`, `src/App.tsx:89`  
**Impatto:** il gesto pan con Space non è affidabile; la pagina scrolla di una viewport, il canvas esce dalla vista e il pan parte con coordinate sbagliate.  
**Evidenza runtime:** `keyboard.down('Space')` ha prodotto `scrollY=787`; il canvas è passato a `y=-625`. La pagina è scrollabile (altezza 4247), quindi il default del browser scatta.  
**Fix consigliato:** `preventDefault()` su Space quando il target non è editabile e il canvas è attivo; cursore “grab”; eventualmente pulsante pan dedicato.

#### B03 — [LOW] Space+trascinamento sopra un elemento non esegue il pan
**File/riga:** `src/canvas/CanvasStage.tsx:170-185`  
**Impatto:** il pan funziona solo se il pointer down colpisce lo Stage, non un elemento. Sopra un elemento si seleziona o si trascina l’elemento.  
**Evidenza:** condizione `isSpaceDown && e.target === stageRef.current`.  
**Fix consigliato:** quando Space è premuto, intercettare il drag a livello stage e disabilitare il drag degli elementi.

#### B04 — [MEDIUM] Click da toolbox aggiunge sempre a (100,100)
**File/riga:** `src/App.tsx:28-34,78-83`, `src/components/Toolbox.tsx:246-252`  
**Impatto:** aggiunte multiple si sovrappongono nello stesso punto; l’utente deve spostarle; l’export produce warning di overlap.  
**Evidenza:** `createElementFromToolboxItem(item, ..., 100, 100, ...)`; nessun offset/cascata o posizione viewport.  
**Fix consigliato:** posizionare al centro della viewport, con offset incrementale per click successivi e clamp nei bounds.

#### B05 — [MEDIUM] Modifiche x/y/width del container da Proprietà non spostano/riscalano i figli
**File/riga:** `src/components/PropertiesPanel.tsx:345-360`, `src/store/useProjectStore.ts:402-486` vs `535-582`, `src/canvas/CanvasLayer.tsx:225-285`  
**Impatto:** il drag del container e il Transformer spostano/trasformano i discendenti, ma modificare x/y/width/height dal pannello aggiorna solo il container. La relazione visiva container-figli si rompe; l’export eredita la rappresentazione sbagliata.  
**Evidenza:** `updateElement` non ha logica discendenti; `moveElement` e `handleTransformEnd` sì.  
**Fix consigliato:** unificare la geometria container in un’unica azione che applichi delta/scale ai discendenti anche da Proprietà; test dedicati.

#### B06 — [MEDIUM] Nesting UI incompleto: niente attach di elementi esistenti, niente detach
**File/riga:** `src/components/PropertiesPanel.tsx:668-685`, `src/store/useProjectStore.ts:677-712`, `src/layers/LayersPanel.tsx:327`  
**Impatto:** l’unico modo per creare un figlio è il pulsante “Aggiungi container/testo figlio”, che crea un elemento nuovo. Non si può trascinare un elemento esistente dentro un container né staccarlo; `removeChildFromContainer` esiste ma non è usato dalla UI. La funzionalità di nesting è quindi demo-only.  
**Evidenza:** `removeChildFromContainer` solo nei test; `addChildToContainer` chiamato solo con elementi appena creati; LayersPanel è una lista piatta.  
**Fix consigliato:** drag-in/drag-out con drop target, azione “Rimuovi dal container”, tree view con parent/child.

#### B07 — [MEDIUM] Pannello Livelli piatto, senza gerarchia né drag-reorder
**File/riga:** `src/layers/LayersPanel.tsx:284-327`, `src/store/useProjectStore.ts:735-813`  
**Impatto:** i figli non sono indentati né raggruppati; l’ordine z può essere cambiato indipendentemente dalla gerarchia; `reorderElements` (drag reorder) non è collegato.  
**Evidenza:** `elements.map(renderLayerRow)` su array piatto; solo pulsanti su/giù; `reorderElements` non usato.  
**Fix consigliato:** rendering ad albero con depth/indent, drag-and-drop con vincoli parent, separazione visiva container/figli.

#### B08 — [MEDIUM] “Gruppo” non è un gruppo: è solo un rettangolo tratteggiato
**File/riga:** `src/canvas/ElementRenderer.tsx:250-258`, `src/compiler/htmlBuilder.ts:110-113`, `src/store/elementFactory.ts:513-529`  
**Impatto:** il tool “Gruppo” non raggruppa, non può contenere figli e in export produce una cella vuota (il caso `GROUP` restituisce stringa vuota). L’utente si aspetta un comportamento di grouping.  
**Evidenza:** `GROUP` non è trattato come `CONTAINER` né nel renderer né nel layout builder; `renderLeafContent` per GROUP non produce contenuto.  
**Fix consigliato:** implementare GROUP come container (senza sfondo) o rimuovere la voce dalla toolbox; definire l’export.

#### B09 — [LOW] Duplicare un container non duplica i figli
**File/riga:** `src/store/useProjectStore.ts:645-663`  
**Impatto:** la copia di un container è un container vuoto; i figli restano legati all’originale.  
**Evidenza:** `delete copy.parentId`; nessuna copia del sottoalbero; test `duplicates nested elements as roots` documenta il comportamento attuale.  
**Fix consigliato:** deep clone con nuovi id e rimappatura `parentId`, oppure disabilitare/avvisare per i container.

#### B10 — [LOW] Guardie z-order incoerenti e lock non gerarchico
**File/riga:** `src/store/useProjectStore.ts:815-853,547-566`  
**Impatto:** `moveToTop` blocca i container con discendenti, `moveToBottom` no; un container può finire sotto i propri figli. `moveElement` sposta anche discendenti locked.  
**Evidenza:** confronto delle due funzioni; nessun controllo `locked` nei discendenti di `moveElement`.  
**Fix consigliato:** regole comuni per sottoalberi e lock; test di z-order gerarchico.

#### B11 — [MEDIUM] Nessun copy/paste di elementi e scorciatoie incomplete
**File/riga:** `src/components/ShortcutListener.tsx:24-74`  
**Impatto:** mancano copy/paste, taglia, nudge con frecce, Escape per deselezionare, `Ctrl+Shift+Z` per redo, gestione Meta su macOS e Backspace come Delete.  
**Evidenza:** gestiti solo Ctrl+Z/Y/D, Delete, G, W, P; nessun metaKey/Backspace/Arrow/Escape.  
**Fix consigliato:** mappa scorciatoie centralizzata, platform-aware, con clipboard interna e test keyboard.

#### B12 — [LOW] Feedback e stato UI minori
**File/riga:** `src/components/Toolbox.tsx:41-90,246-252`, `src/components/PropertiesPanel.tsx:316,687-695`, `src/layers/LayersPanel.tsx`  
**Impatto:**  
- `activeId` della toolbox resta evidenziato dopo l’aggiunta e non riflette la selezione reale.  
- Le icone dei tre elementi Testo sono tutte “•”: `getItemIcon` riceve `type` (`TEXT`) ma la mappa usa chiavi `text-title`/`text-subtitle`/`text-paragraph`.  
- `nestingFeedback` non viene azzerato cambiando elemento: il messaggio può riferirsi all’elemento precedente.  
- In Layers non ci sono azioni esplicite elimina/duplica.  
**Evidenza runtime:** snapshot toolbox con “•” per Titolo/Sottotitolo/Paragrafo; stato activeId persistente nel codice.  
**Fix consigliato:** stato attivo derivato dalla selezione o reset; correggere la chiave icone; reset feedback su cambio elemento; aggiungere azioni layer.

#### B13 — [MEDIUM] Immagine: solo URL testuale, reload a ogni carattere, `fit` non applicato al canvas
**File/riga:** `src/components/PropertiesPanel.tsx:562-566`, `src/canvas/ElementRenderer.tsx:52-90`  
**Impatto:** nessun upload (vedi A02); digitando l’URL ogni carattere ricrea un `Image` e genera richieste/errori; `fit` (cover/contain) è modificabile ma il canvas ignora `object-fit` e mostra sempre dimensioni fisse.  
**Evidenza:** `useEffect` con dipendenza `imageSource`; `Image width/height` senza fit; nessun file input.  
**Fix consigliato:** doppia modalità URL/upload, debounce/commit su blur, placeholder/errore, rendering cover/contain o crop esplicito.

#### B14 — [MEDIUM] Origine di rotazione diversa tra canvas e CSS/export
**File/riga:** `src/canvas/ElementRenderer.tsx` (rotazione Konva), `src/utils/elementCss.ts:86-90`  
**Impatto:** Konva ruota attorno all’origine del nodo (tipicamente top-left); `transform: rotate()` in CSS ruota attorno al centro. L’anteprima CSS del pannello Proprietà e un eventuale export CSS non corrispondono al canvas.  
**Evidenza:** mapping `transform` senza `transform-origin`; il compiler poi rimuove `transform` (editor-only), ma la preview CSS lo mostra.  
**Fix consigliato:** usare `transform-origin: top left` nella preview o centrare l’offset Konva; documentare che la rotazione non è esportata.

#### B15 — [MEDIUM] Opacità del container non si applica ai figli nel canvas, ma sì nell’export CSS
**File/riga:** `src/canvas/ElementRenderer.tsx:250-258`, `src/compiler/htmlBuilder.ts:123-139`  
**Impatto:** nel canvas il container è un Rect separato dai figli; l’opacità vale solo per il rettangolo. Nell’export il container table/td ha opacity e i figli ereditano visivamente. WYSIWYG rotto.  
**Evidenza:** figli Konva sono nodi fratelli, non discendenti del Group del container; CSS `opacity` sul wrapper.  
**Fix consigliato:** raggruppare i figli in un Group Konva con l’opacità del parent, o calcolare l’opacità effettiva per i figli.

#### B16 — [MEDIUM] Allineamento verticale e overflow di testo/CTA diversi tra canvas ed export
**File/riga:** `src/canvas/ElementRenderer.tsx:236-246` (BUTTON), `src/compiler/htmlBuilder.ts:102-105`  
**Impatto:** il button Konva centra verticalmente (`verticalAlign="middle"`), l’export `<a>` non ha centratura verticale né padding. Il testo canvas può eccedere l’altezza senza clip; l’export può andare a capo diversamente.  
**Evidenza:** nessun `vertical-align`/`line-height` calcolato per l’anchor; nessun padding nel modello.  
**Fix consigliato:** layout CTA table-based con cella vertical-align middle e padding; controlli di allineamento verticale; test visuali.

#### B17 — [LOW] Spacer visibile, guide assenti, pan/zoom senza reset
**File/riga:** `src/canvas/shapeRenderer.tsx:302`, `src/store/elementFactory.ts:565-575`, `src/canvas/CanvasLayer.tsx`  
**Impatto:** lo “Spacer” usa `rectNode` con stroke/border di default e appare come un box bordato invece che invisibile. Non ci sono guide di allineamento né un comando “fit/reset view”.  
**Evidenza:** `spacer: rectNode`; default `stroke` del tema e `borderStyle: 'solid'`.  
**Fix consigliato:** Spacer con `fill: transparent`, `strokeWidth: 0`, `borderStyle: none`; guide e reset view.

---

### C. Store e contratti dati

#### C01 — [HIGH] `updateElements` accetta `zIndex` ma non riordina l’array
**File/riga:** `src/store/useProjectStore.ts:488-531` vs `445-486`  
**Impatto:** `updateElement({zIndex})` riordina l’array; `updateElements([{patch:{zIndex}}])` scrive solo il campo numerico. Il compiler ordina i root per `zIndex`, mentre il canvas li rende nell’ordine dell’array: rappresentazioni divergenti.  
**Evidenza:** `updateElements` mappa gli elementi senza `orderAtZIndex`; `updateElement` ha un ramo zIndex dedicato.  
**Fix consigliato:** riusare un’unica funzione di ordinamento o vietare `zIndex` in `updateElements`; eliminare `zIndex` ridondante se possibile.

#### C02 — [MEDIUM] Campi duplicati `text/content` e `src/imageSrc`
**File/riga:** `src/store/types.ts:42-64`, `src/canvas/ElementRenderer.tsx:38-43,54`, `src/compiler/layoutTreeBuilder.ts:13-18`  
**Impatto:** due fonti di verità; la UI scrive solo `text`/`src`, il renderer/compiler usano fallback. Se un elemento importato ha `imageSrc` valorizzato e l’utente svuota `src`, il fallback ripristina l’immagine vecchia: non si può “cancellare” l’immagine.  
**Evidenza:** `textOf`/`element.src || element.imageSrc`; PropertiesPanel aggiorna solo un campo.  
**Fix consigliato:** migrazione a un solo campo con normalizzazione in load; rimuovere i legacy o gestirli esplicitamente.

#### C03 — [MEDIUM] Validazione debole di store/load: tipi, colori, URL, id, cicli
**File/riga:** `src/store/useProjectStore.ts:46-120,402-486`, `src/storage/projectRepository.ts:11-25`  
**Impatto:** `updateElement` sanifica solo parte dei numeri; può cambiare `type`, accettare colori/URL arbitrari e `parentId` non validi su load. `setProject` non valida duplicati di id o cicli. Dati corrotti/caricati possono rompere rendering o export.  
**Evidenza:** `sanitizeElementPatch` non valida enum/stringhe; `isProject` controlla solo id/elements/page; `setProject` assegna zIndex senza schema check.  
**Fix consigliato:** schema runtime (zod o validatori dedicati), normalizzazione in ingresso, rifiuto con errori leggibili, test su dati corrotti.

#### C04 — [MEDIUM] History con snapshot completi: memoria elevata
**File/riga:** `src/store/useProjectStore.ts:252-269,512-530,591-643`, `MAX_HISTORY=100`  
**Impatto:** ogni comando di reorder/delete/updateElements conserva interi array di elementi. Con molti elementi (200+) e 100 comandi la memoria cresce rapidamente; undo/redo può diventare pesante.  
**Evidenza:** `buildReorderCommand(prev, next)`, `prevElements = state.elements` nei comandi; nessuna condivisione strutturale dei sottoalberi.  
**Fix consigliato:** comandi a delta con inverse patch, o snapshot strutturali/immutabili con limiti dinamici; misurare con 500+ elementi.

#### C05 — [LOW] API interne non collegate alla UI (dead code funzionale)
**File/riga:** `src/store/types.ts:114-140`, `src/store/useProjectStore.ts:704-956`, `src/storage/*`, `src/presets/*`  
**Impatto:** superficie API ampia non consumata; aumenta manutenzione e suggerisce funzionalità inesistenti.  
**Evidenza:** senza chiamate fuori dai test: `reorderElements`, `moveToTop`, `moveToBottom`, `removeChildFromContainer`, `getContainerChildren`, `getMaxNestingDepth`, `setDirty`, `markClean`, `pushHistory`, `setSnap`, `setZoom`; interi moduli `storage/`, `presets/`; `AssetRepository.listAssets/deleteAsset/cleanupOrphanAssets`; `PresetRegistry` completo.  
**Fix consigliato:** collegare o rimuovere; mantenere una matrice API/UI in CI.

#### C06 — [LOW] Cancellare un container stacca i figli, non li elimina
**File/riga:** `src/store/useProjectStore.ts:591-643`  
**Impatto:** semantica sorprendente: i figli restano sulla canvas come root, senza avviso. L’utente può credere di aver eliminato il sottoalbero.  
**Evidenza:** ramo `hasChildren` che rimuove `parentId`; undo ripristina il legame.  
**Fix consigliato:** scelta esplicita “elimina solo container / intero sottoalbero” o conferma.

#### C07 — [LOW] Duplicazione: non seleziona la copia, ignora il lock, non clona i figli
**File/riga:** `src/store/useProjectStore.ts:645-663`  
**Impatto:** dopo Ctrl+D la selezione resta sull’originale; un elemento locked può essere duplicato; i container restano vuoti (B09).  
**Evidenza:** nessun controllo `element.locked`; nessun `selectElement(copy.id)`; `delete copy.parentId`.  
**Fix consigliato:** selezionare la copia, rispettare il lock, deep duplicate per container.

#### C08 — [LOW] Selezione di elementi locked/hidden e id duplicati non gestiti
**File/riga:** `src/canvas/CanvasLayer.tsx:199-210`, `src/store/useProjectStore.ts:855-876`, `src/store/useProjectStore.ts:385-399`  
**Impatto:** `selectedIds` può contenere elementi nascosti/locked; il click canvas su un locked non deseleziona; `setProject` non controlla id duplicati, causando React key duplicate e history ambigua.  
**Evidenza:** early return su locked; nessun pruning in `selectElement`; `setProject` mappa senza unicità.  
**Fix consigliato:** pruning selezione su lock/visibility, validazione id su load, click locked che pulisce la selezione.

---

### D. Compiler ed export HTML

#### D01 — [HIGH] `display:block` viene applicato a `<td>` e `<table>`: semantica tabellare rotta
**File/riga:** `src/utils/elementCss.ts:90-97`, `src/compiler/cssRules.ts:70`, `src/compiler/htmlBuilder.ts:66-71,123-139`  
**Impatto:** ogni elemento visibile produce `display:block` nel CSS; il compiler lo mantiene perché `display` è in whitelist e lo applica al `<td>` e alla `<table>` annidata. Un `<td style="display:block">` non è più una cella tabellare; in Outlook/email client il layout può collassare o comportarsi in modo imprevedibile. Lo status può comunque risultare SAFE.  
**Evidenza runtime:** l’HTML esportato per il progetto demo contiene `<td style="...display:block...">` su tutte le celle; il validator non segnala nulla.  
**Fix consigliato:** non mappare `visible` su `display:block` per l’export (gli hidden sono già filtrati); rimuovere `display` dal CSS dei `<td>`/`<table>` o limitarlo a `none` per elementi nascosti; aggiungere test dedicati.

#### D02 — [HIGH] Le posizioni x/y del canvas vengono perse nell’export
**File/riga:** `src/compiler/cssRules.ts:83-91`, `src/compiler/emailLayoutTreeBuilder.ts:23-50`, `src/compiler/rowGrouping.ts:10-31`  
**Impatto:** `left`/`top`/`position`/`transform` sono editor-only e vengono rimossi. Il layout email raggruppa solo per Y e ordina per X, ma non emette offset X: un elemento a x=400 in una riga da solo finisce al bordo sinistro. L’export non è WYSIWYG.  
**Evidenza runtime:** due elementi sovrapposti/sfalsati vengono trasformati in celle adiacenti; il testo a x=120 e il cerchio a x=100 finiscono in una riga senza spacing.  
**Fix consigliato:** definire un modello di export esplicito (righe/colonne, oppure tabelle con offset/padding espliciti, oppure immagini renderizzate); mostrare una preview di conversione e warning quando la posizione non è rappresentabile.

#### D03 — [HIGH] Tutte le forme diventano rettangoli/div: geometria persa
**File/riga:** `src/compiler/types.ts:7-35` (nessun `shapeType`), `src/compiler/htmlBuilder.ts:99-100`  
**Impatto:** cerchi, ellissi, stelle, frecce, banner, callout, badge, tag e sigilli sono esportati come `<div>` con background/bordo. La forma non è preservata.  
**Evidenza runtime:** cerchio 120×120 esportato come `<div style="width:120px;height:120px;..."></div>`, nessun path/SVG/VML di forma.  
**Fix consigliato:** mappare le forme a immagini (PNG/SVG rasterizzato) o a VML/SVG compatibile; includere `shapeType` nel LayoutNode; dichiarare le forme non esportabili con warning bloccante.

#### D04 — [HIGH] Il modello colspan/columns non rappresenta le larghezze
**File/riga:** `src/compiler/emailLayoutTreeBuilder.ts:23-50,58-84`  
**Impatto:** `pageWidth` e `totalCols` sono calcolati, ma il numero di colonne effettivo è il massimo della somma dei colspan per riga. Righe con celle di larghezza diversa producono un numero di colonne incoerente e proporzioni sbagliate.  
**Evidenza runtime:** riga con cerchio (120px, colspan 1) + testo (220px, colspan 2) genera 3 colonne: il cerchio occupa 1/3 e il testo 2/3, non 120/220. La seconda riga ha colspan 2, quindi la tabella ha 3 colonne totali, non 6.  
**Fix consigliato:** usare `<colgroup>`/larghezze fisse o una tabella per riga con celle width esplicite; calcolare le colonne da una griglia stabile, non dal massimo delle righe; test visuali.

#### D05 — [MEDIUM] Larghezza esterna e larghezza del layout non coincidono
**File/riga:** `src/compiler/emailLayoutTreeBuilder.ts:29-32`, `src/compiler/htmlBuilder.ts:147-158,178`  
**Impatto:** `buildEmailLayoutTree` calcola `pageWidth` dal contenuto (minimo 600), ma `buildHtml` usa `page.width` (default 600) per la tabella esterna. Se il contenuto è più largo, viene tagliato; se la pagina è più stretta di 600, il minimo 600 la ignora.  
**Evidenza:** due fonti di width nel pipeline; `pageWidth` non viene passato a `buildHtml`.  
**Fix consigliato:** una sola width contract; passare la width calcolata/validata a `buildHtml`, con clamp e test.

#### D06 — [MEDIUM] CSS del container duplicato su td, tabella annidata e wrapper VML
**File/riga:** `src/compiler/htmlBuilder.ts:66-71,92,123-139`, `src/compiler/vmlFallback.ts:143-160`  
**Impatto:** background, bordi, width/height e radius del container vengono applicati sia al `<td>` sia alla `<table>` annidata; il wrapper VML aggiunge un terzo `<div>` con lo stesso CSS. Possibili doppi bordi/background e rendering diverso tra client.  
**Evidenza runtime:** per una forma root, td e div interno hanno lo stesso set di stili; per un container il td e la tabella interna hanno lo stesso CSS.  
**Fix consigliato:** separare CSS della cella da CSS del contenuto; applicare il background al wrapper corretto; test snapshot su struttura HTML.

#### D07 — [MEDIUM] GROUP e container vuoti non hanno contenuto nell’export
**File/riga:** `src/compiler/htmlBuilder.ts:110-113`, `src/compiler/layoutTreeBuilder.ts:66-84`  
**Impatto:** `GROUP` è un leaf e restituisce stringa vuota; un container senza figli produce una cella vuota (con solo CSS). La voce “Gruppo” non ha semantica di gruppo (B08).  
**Evidenza:** `case 'GROUP': return ''`; `GROUP` non è `isContainer` nel layout tree.  
**Fix consigliato:** GROUP come container senza stile o rimosso; placeholder/validazione per container vuoti.

#### D08 — [MEDIUM] CTA esportata come `<a>` inline/block senza centratura verticale
**File/riga:** `src/compiler/htmlBuilder.ts:102-105`, `src/utils/elementCss.ts:90-97`  
**Impatto:** il bottone perde la centratura verticale del canvas; la resa dipende dal client (Outlook gestisce male width/height su anchor).  
**Evidenza:** `<a href="..." style="...display:block;width/height...">testo</a>` senza padding/line-height/table wrapper.  
**Fix consigliato:** button table-based (td con bg/padding) o VML roundrect con v:textbox; test Outlook.

#### D09 — [MEDIUM] `object-fit` non esiste né nel canvas né nell’export
**File/riga:** `src/utils/elementCss.ts:178-183`, `src/canvas/ElementRenderer.tsx:84-90`, `src/compiler/cssRules.ts:90`, `src/compiler/safeOutlookValidator.ts:266-273`  
**Impatto:** il canvas mostra l’immagine stirata; l’export rimuove `object-fit`; il validator avvisa solo se `fit` è esplicito e diverso da fill. Con `fit` undefined l’immagine viene comunque stirata senza warning.  
**Evidenza:** Image Konva con width/height fissi; `object-fit` in EDITOR_ONLY_CSS; warning solo per `element.fit && fit !== 'fill'`.  
**Fix consigliato:** implementare cover/contain con wrapper/crop; warning per il default fill; oppure rimuovere il controllo `fit` dalla UI.

#### D10 — [MEDIUM] VML composto in modo fragile: wrapper annidati e fill bianco forzato
**File/riga:** `src/compiler/vmlFallback.ts:111-160,171-200,226-231`  
**Impatto:** gradient e roundrect vengono applicati in sequenza sullo stesso `<td>`, producendo conditional comments annidati dentro `<v:textbox>`. Inoltre `wrapRoundRect` forza `fillcolor="#ffffff"` se il fill è `transparent`, alterando elementi trasparenti. Il comportamento in Outlook non è coperto da test reali.  
**Evidenza:** ordine `wrapGradient` poi `wrapRoundRect`; `rawFill === 'transparent' ? '#ffffff' : rawFill`; nessun test Outlook.  
**Fix consigliato:** comporre un solo fallback VML per cella, preservare la trasparenza, testare con un client/HTML parser Outlook-like; documentare i limiti.

#### D11 — [MEDIUM] Lo status SAFE è quasi irraggiungibile: qualsiasi border-radius genera PARTIAL
**File/riga:** `src/compiler/safeOutlookValidator.ts:180-205,278-287`  
**Impatto:** anche con VML applicato, ogni elemento con cornerRadius > 0 produce un warning e status PARTIAL. L’utente non distingue “sicuro con fallback” da “non sicuro”; il badge perde valore.  
**Evidenza:** test `BORDER_RADIUS_NOT_SUPPORTED` e E2E “PARTIAL for simple elements” confermano il comportamento.  
**Fix consigliato:** distinguere INFO/fallback applicato da WARNING reale; validare la presenza del VML; aggiornare UI e test.

#### D12 — [MEDIUM] Output UNSAFE può comunque essere copiato/scaricato
**File/riga:** `src/components/ExportPanel.tsx:453-476,570-646`  
**Impatto:** l’utente vede un alert UNSAFE ma i pulsanti Copia/Scarica restano attivi (solo `isStale` li disabilita). Può esportare HTML con errori di compatibilità o URL non consentiti.  
**Evidenza:** `copyDisabled = isStale`; nessun controllo `output.status === 'UNSAFE'`.  
**Fix consigliato:** disabilitare copy/download o richiedere conferma esplicita; mostrare gli issue bloccanti.

#### D13 — [MEDIUM] Errori di compilazione generici: ciclo/depth non arrivano all’utente come issue
**File/riga:** `src/compiler/layoutTreeBuilder.ts:27-29,60-62`, `src/components/ExportPanel.tsx:468-477`  
**Impatto:** un progetto con ciclo `parentId` o depth eccessiva fa fallire il compiler con `Error`; l’UI mostra “Impossibile compilare... Riprova.” senza elemento/riga. Il validator ha `PARENT_CYCLE` ma non viene raggiunto perché il compiler lancia prima.  
**Evidenza:** throw in buildLayoutTree; catch generico in ExportPanel; validator `PARENT_CYCLE` definito ma inutilizzato in quel percorso.  
**Fix consigliato:** restituire un risultato strutturato `{ html, issues }` senza throw; mappare gli errori a issue con `elementId`; mostrare i dettagli.

#### D14 — [MEDIUM] Overlap validation incompleta: scala ignorata, solo root
**File/riga:** `src/compiler/safeOutlookValidator.ts:340-360`  
**Impatto:** usa `width/height` non scalati (`getScaledSize` non applicato) e considera solo i root; overlap tra figli di container, o causati da scaleX/scaleY, non vengono rilevati. L’export può produrre sovrapposizioni non segnalate.  
**Evidenza:** confronto `first.width`/`height`; `roots` filtrati; nessuna ricorsione nei children.  
**Fix consigliato:** usare dimensioni scalate, includere i figli e verificare containment/clipping; test con scale e container.

#### D15 — [MEDIUM] Compilazione sincrona sul main thread
**File/riga:** `src/components/ExportPanel.tsx:458-477`  
**Impatto:** il compiler è sincrono dentro `setTimeout(0)`: con molti elementi l’UI si blocca nonostante lo spinner. Il test dichiara <2s per 100 elementi, ma non c’è un limite/worker.  
**Evidenza:** pipeline eseguita interamente nel callback; nessun worker o chunking.  
**Fix consigliato:** Web Worker o compiler incrementale; progress/cancel; test su 500+ elementi.

#### D16 — [LOW] Debito e buchi del compiler/validator
**File/riga:** `src/compiler/types.ts:40-61`, `src/compiler/layoutTreeBuilder.ts:59-84`, `src/compiler/safeOutlookValidator.ts:278-284,433-510`, `src/compiler/vmlFallback.ts:172-177`, `src/compiler/htmlBuilder.ts:107-108`  
**Impatto:**  
- `EmailTableNode.rowspan` e `EmailLayoutNode.columnCount` non sono usati dal builder; `EmailNodeKind` e `LayoutNode.depth` sono dead.  
- Il check `BUTTON shapeType === 'rounded'` non scatta mai: la toolbox usa `cta`.  
- `wrapGradient` estrae solo colori hex; gradient con rgb/named usano default.  
- `<hr>` divider non resetta bordi/margini di default.  
- `validateHtmlString` è regex-based e non valida le proprietà CSS nell’attributo style (solo valori unsafe).  
**Evidenza:** grep dei campi; nessun consumer.  
**Fix consigliato:** rimuovere i campi dead, correggere il check, parsing HTML/CSS reale o validazione strutturata, reset divider.

---

### E. Storage e resilienza

#### E01 — [HIGH] Il fallback LocalStorage non salva gli asset
**File/riga:** `src/storage/localStorageFallback.ts:1-103`, `src/storage/assetRepository.ts` (solo DB), `src/components/ExportPanel.tsx:92`  
**Impatto:** se IndexedDB non è disponibile, i progetti possono essere salvati ma le immagini locali no. Anche con IndexedDB, l’export non ha un resolver asset→URL.  
**Evidenza:** fallback scrive solo JSON progetto; `AssetRepository` richiede `Database`; nessun path asset nel fallback.  
**Fix consigliato:** salvare asset come data URI nel fallback (con limiti) o disabilitare asset locali quando il fallback è attivo; resolver unico per export.

#### E02 — [MEDIUM] `listProjects` non unisce i progetti salvati nel fallback quando IndexedDB funziona
**File/riga:** `src/storage/projectRepository.ts:132-145`  
**Impatto:** un progetto creato in una sessione senza IndexedDB è caricabile per id (`loadProject` controlla il fallback), ma non compare nella lista se il DB è tornato disponibile.  
**Evidenza:** `listProjects` ritorna subito i risultati DB; il fallback è usato solo se il DB manca o fallisce.  
**Fix consigliato:** unire DB+fallback, dedupe per id/updatedAt, migrare i fallback nel DB.

#### E03 — [MEDIUM] Se la scrittura IndexedDB fallisce non c’è fallback di salvataggio
**File/riga:** `src/storage/projectRepository.ts:112-127`  
**Impatto:** un errore di quota/DB chiuso fa fallire `saveProject` senza tentare LocalStorage; l’autosave lo logga soltanto.  
**Evidenza:** `if (this.db) { put } else { fallback }`, nessun catch/fallback nel ramo DB.  
**Fix consigliato:** su errore DB, tentare fallback (con avviso) e notificare l’utente.

#### E04 — [MEDIUM] Validazione progetto superficiale
**File/riga:** `src/storage/projectRepository.ts:11-25`  
**Impatto:** `isProject` verifica solo id, elements array e page object; elementi corrotti (tipi/colori/scale) passano e possono rompere render/export.  
**Evidenza:** nessun controllo su `CanvasElement`/`PageSettings`; nessun controllo versione.  
**Fix consigliato:** schema runtime condiviso, migrazione per `version`, normalizzazione all’ingresso.

#### E05 — [MEDIUM] Autosave con soglia arbitraria 500 caratteri/30s e nessun flush su chiusura
**File/riga:** `src/storage/projectRepository.ts:149-170,177-191`  
**Impatto:** modifiche piccole possono attendere fino a 30s; chiudere la tab prima perde le ultime modifiche; non c’è salvataggio su `visibilitychange`/`beforeunload`.  
**Evidenza:** `Math.abs(json.length - lastJson.length) >= 500` oppure `Date.now()-lastSavedAt >= 30_000`; timer 30s.  
**Fix consigliato:** debounce breve (1-2s) + max intervallo, flush su hidden/unload, stato UI; non usare la lunghezza JSON come metrica di modifica.

#### E06 — [MEDIUM] Lock multi-tab limitato: un solo `currentLock`, nessuna revisione
**File/riga:** `src/storage/lock.ts:42-140,174-250`, `src/storage/projectRepository.ts:91-109`  
**Impatto:** il lock protegge solo la scrittura, non read-modify-write; due tab possono sovrascriversi. Il fallback BroadcastChannel concede dopo 100ms anche se un’altra tab è lenta/crashata; `currentLock` è singolo per istanza, quindi salvataggi di progetti diversi possono interferire.  
**Evidenza:** `currentLock` stringa singola; settle window `SETTLE_MS=100`; nessun `updatedAt`/revision check nel save.  
**Fix consigliato:** revision/version optimistic con conflitto, lock per progetto, Web Locks come percorso primario, timeout/lease espliciti.

#### E07 — [LOW] Hardening storage mancante: blocking, close, memoria asset, cleanup, versioning
**File/riga:** `src/storage/db.ts:40-45`, `src/storage/assetRepository.ts:34-50,129-162,197-211`, `src/storage/projectRepository.ts:35-43,193-203`  
**Impatto:** `blocking` non chiude il DB, un upgrade può restare bloccato; `AssetRepository` carica tutti i blob in memoria; cleanup ignora i progetti nel fallback; le Map `lastSavedAt/lastJson` crescono senza limite; `close()` non chiude DB/BroadcastChannel; non esiste `deleteProject`; `Project.version` non guida migrazioni.  
**Evidenza:** codice citato; nessun `db.close()`/`channel.close()` in `close()`; `getAll` in `init`.  
**Fix consigliato:** chiusura esplicita in blocking/unmount, cache asset LRU, cleanup che legge anche fallback, migrazioni versionate, deleteProject.

---

### F. Configurazione, build, test

#### F01 — [HIGH] Lint fallisce: CI rossa
**File/riga:** `src/compiler/safeOutlookValidator.ts:306`, `.github/workflows/ci.yml:34`, `package.json:9`  
**Impatto:** `npm run lint` esce con errore `Unused eslint-disable directive (no problems were reported from 'complexity')`; il job CI “Lint” fallisce prima di test/build.  
**Evidenza:** esecuzione reale: 1 error, 0 warnings, max-warnings 0.  
**Fix consigliato:** rimuovere la direttiva inutilizzata o configurare correttamente la regola; aggiungere il comando lint come gate locale pre-commit.

#### F02 — [HIGH] Prettier check fallisce su 14 file: CI rossa
**File/riga:** `.github/workflows/ci.yml:37`, `package.json:10`  
**Impatto:** il job “Format check (Prettier)” fallisce; la CI non arriva a build/deploy.  
**Evidenza:** file segnalati: `compiler.test.ts`, `projectStore.test.ts`, `validation.test.ts`, `CanvasLayer.tsx`, `shapeRenderer.tsx`, `htmlBuilder.ts`, `layoutTreeBuilder.ts`, `safeOutlookValidator.ts`, `vmlFallback.ts`, `ExportPanel.tsx`, `PropertiesPanel.tsx`, `localStorageFallback.ts`, `useProjectStore.ts`, `elementTree.ts`.  
**Fix consigliato:** eseguire `prettier --write` una volta, aggiungere hook/CI check; decidere se il repo vuole davvero Prettier come gate.

#### F03 — [MEDIUM] Dipendenze ESLint non dichiarate e dipendenza Airbnb inutilizzata
**File/riga:** `eslint.config.js:1-3`, `package.json:25-43`  
**Impatto:** `@eslint/js` e `globals` sono importati dal config ma non sono dipendenze dirette; oggi funzionano perché transitive di `eslint`, domani possono sparire. `eslint-config-airbnb-typescript` è installato ma mai importato, nonostante il nome del job “Airbnb”.  
**Evidenza:** `npm ls --depth=0` non mostra `@eslint/js`/`globals`; `npm ls @eslint/js globals --all` li mostra sotto `eslint`; config non importa Airbnb.  
**Fix consigliato:** dichiararli in devDependencies e rimuovere Airbnb o usarlo davvero.

#### F04 — [MEDIUM] E2E su dev server, non su build di produzione
**File/riga:** `playwright.config.ts:1-13`  
**Impatto:** i test E2E non verificano il bundle `dist`, il base path `./`, la copia in root, la minificazione o differenze dev/prod.  
**Evidenza:** `webServer.command: npm run dev -- --port 4173`; nessun `vite preview`/build step.  
**Fix consigliato:** creare un progetto Playwright “production” che esegue `npm run build` e `vite preview` (o serve `dist`) e testa gli stessi flussi; mantenere il dev per feedback rapido.

#### F05 — [MEDIUM] Logo da 2,7MB servito a 40px
**File/riga:** `public/lookout_LOGO.png` (2.737.935 byte), `src/App.tsx:111-113`  
**Impatto:** +2,7MB al primo caricamento (e potenzialmente alla cache) per un logo alto 40px; impatto forte su performance mobile/rete lenta.  
**Evidenza:** file size; `img` height 40px; dist contiene il logo.  
**Fix consigliato:** esportare una versione 80-120px WebP/AVIF/PNG compressa, `srcset`, `loading="eager"` solo se necessario; non includere il master nel bundle pubblico.

#### F06 — [MEDIUM] Bundle unico da 509,6KB/153KB gzip, senza code splitting
**File/riga:** `app/dist/_assets/main.js`, `vite.config.ts:16-19`  
**Impatto:** Konva + React + compiler + UI sono tutti nel bundle iniziale; l’editor paga il compiler anche prima del primo export. Nessun chunk lazy.  
**Evidenza:** main.js 509.650 byte raw / 153.023 gzip; main.css 5.085/1.686.  
**Fix consigliato:** lazy import di `ExportPanel`/`compiler`, manualChunks per Konva/React, analisi bundle; misurare LCP.

#### F07 — [MEDIUM] Asset senza hash + copia in root: cache e deploy fragili
**File/riga:** `vite.config.ts:16-19`, `scripts/copy-root-build.mjs:11-16`  
**Impatto:** `_assets/main.js` e `main.css` non hanno content hash; un deploy può lasciare in cache il bundle precedente. La copia in root non copia il logo e cerca di mantenere due alberi sincronizzati.  
**Evidenza:** `entryFileNames: '_assets/[name].js'`, `assetFileNames: '_assets/[name].[ext]'`; script copia solo index/_assets.  
**Fix consigliato:** `[name]-[hash]` e un unico output; deploy di `app/dist`; niente copia manuale.

#### F08 — [MEDIUM] Logo con path assoluto in un’app con `base: './'`
**File/riga:** `src/App.tsx:111`, `vite.config.ts:6`, `app/dist/_assets/main.js`  
**Impatto:** il bundle compilato contiene `/lookout_LOGO.png`, non `./lookout_LOGO.png`; con deploy su sottopath il logo si rompe. La base relativa non è rispettata.  
**Evidenza:** stringa `/lookout_LOGO.png` nel bundle; `base: './'`.  
**Fix consigliato:** importare il logo come asset Vite (`import logo from ...`) o usare `new URL('./lookout_LOGO.png', import.meta.url)`; testare un deploy su sottopath.

#### F09 — [MEDIUM] Build e formattazione non sono standalone: scrivono/leggono fuori da `app/`
**File/riga:** `scripts/copy-root-build.mjs:7-16`, `src/main.css:5`, `package.json:10,13`  
**Impatto:** build/modifica dipendono dalla root del repository; `prepare: cd .. && husky`; `format:check` include `../.github/workflows/*.yml`. Il pacchetto `app/` non è installabile/testabile isolatamente e la CI può fallire per file esterni non presenti.  
**Evidenza:** path espliciti; app con package.json proprio.  
**Fix consigliato:** rendere `app` self-contained, spostare i token in `src`, usare uno script di deploy esterno; rimuovere `../` dai comandi.

#### F10 — [LOW] Scope TypeScript e config non allineati
**File/riga:** `tsconfig.json:33-34`, `tsconfig.node.json:10`, `tsconfig.eslint.json:3`, `vite.config.ts:23-25`  
**Impatto:** `tsc` controlla solo `src`; E2E e config non sono typechecked dal build (solo dal parser ESLint). `tsconfig.node` include solo `vite.config.ts`, non `vitest/playwright`; l’alias `@` è configurato ma non usato.  
**Evidenza:** include/references; grep alias senza import.  
**Fix consigliato:** un `tsconfig` per test/e2e e config, CI `tsc -p` multipli; rimuovere alias morto.

#### F11 — [LOW] E2E duplicati e copertura mancante; config Playwright/Vitest migliorabile
**File/riga:** `e2e/app.spec.ts`, `e2e/phase6.spec.ts`, `e2e/phase9.spec.ts`, `playwright.config.ts`, `vitest.config.ts`  
**Impatto:** 15 test E2E, 6 duplicati (tutti i 5 di phase6 + render di app.spec sono ripetuti in phase9). Mancano E2E per persistenza, asset, copy/paste, zoom/snap, download, keyboard, responsive. Playwright non ha progetti/trace/screenshot/retry; Vitest crea jsdom 17 volte (warning) e non ha coverage threshold.  
**Evidenza:** esecuzione 15 passed in 10,7s; output Vitest “jsdom created 17 times”; nessun `coverage` script.  
**Fix consigliato:** dedupe, test per i flussi mancanti, `trace: on-first-retry`, `screenshot: only-on-failure`, coverage gate.

#### F12 — [INFO] Base tecnica positiva
**File/riga:** `tsconfig.json`, test suite, runtime  
**Impatto:** nessuno; è un punto di forza da preservare.  
**Evidenza:** `tsc --noEmit` passa; Vitest 179/179 in 8,06s; Playwright 15/15; nessun errore/warning console al caricamento; escaping HTML e sandbox iframe presenti.  
**Fix consigliato:** mantenere questi gate e aggiungere quelli mancanti (lint/format/coverage).

---

### G. Sicurezza, osservabilità, accessibilità, UX

#### G01 — [MEDIUM] Nessun Error Boundary
**File/riga:** `src/index.tsx:20-36`  
**Impatto:** un errore di rendering (token mancante, dato corrotto, bug Konva) lascia l’app bianca; gli handler globali loggano solo in console.  
**Evidenza:** nessun `componentDidCatch`/error boundary; `ReactDOM.createRoot(...).render(<App/>)` diretto.  
**Fix consigliato:** ErrorBoundary con fallback e pulsante “ricarica/azzera progetto”; logging centralizzato.

#### G02 — [MEDIUM] Canvas non accessibile da tastiera
**File/riga:** `src/canvas/CanvasLayer.tsx`, `src/components/ShortcutListener.tsx`, `src/layers/LayersPanel.tsx`  
**Impatto:** selezione e movimento richiedono mouse; non ci sono focus sul canvas, frecce per nudge, tab order significativo. La Layers list è un’alternativa parziale.  
**Evidenza:** nessun `tabIndex`/keyboard handler sul canvas; shortcut solo globali.  
**Fix consigliato:** focus canvas, navigazione tab tra elementi, frecce+shift, comandi accessibili; label ARIA.

#### G03 — [LOW] Errori storage/export solo console, senza feedback utente
**File/riga:** `src/storage/projectRepository.ts:58,79,140,191`, `src/storage/assetRepository.ts:54,135,154,191,207`, `src/components/ExportPanel.tsx:470-475`  
**Impatto:** l’utente non sa che un salvataggio/cleanup/export è fallito; i log sono l’unica traccia.  
**Evidenza:** `console.warn`/`console.error`; messaggio export generico.  
**Fix consigliato:** stato/notifiche UI, retry, dettagli issue, logging con correlation id.

#### G04 — [LOW] Accessibilità e qualità dei controlli proprietà
**File/riga:** `src/components/PropertiesPanel.tsx:482-525` (tab), `src/components/PropertiesPanel.tsx` (PropertyRow)  
**Impatto:** le tab Design/Layout/Effetti/Avanzate sono bottoni senza `role="tab"`/`aria-selected`; le label sono nomi tecnici (`strokeWidth`, `zIndex`); i campi sono input testuali liberi per colori/enum, senza picker/select/validazione.  
**Evidenza:** markup; `PropertyRow` usa `type=text` per colori, `borderStyle`, `textAlign`, `fit`.  
**Fix consigliato:** tab ARIA, etichette leggibili, color picker/select, validazione inline e messaggi di errore.

#### G05 — [LOW] Fallback clipboard deprecato e senza diagnosi
**File/riga:** `src/components/ExportPanel.tsx:479-512`  
**Impatto:** se `navigator.clipboard` non è disponibile, usa `document.execCommand('copy')` (deprecato) e mostra solo “Copia fallita”; nessun dettaglio su permessi/contesto.  
**Evidenza:** percorso `execCommand`; stato `failed` generico.  
**Fix consigliato:** mantenere fallback ma con messaggio e istruzioni; test su browser/permessi.

#### G06 — [LOW] `data:image/` è consentito anche come `href`
**File/riga:** `src/compiler/safeOutlookValidator.ts:134-143,288-296,489-503`  
**Impatto:** l’allowlist URL usata per `src` e `href` consente `data:image/...` anche nei link CTA. Non è un XSS diretto nell’email, ma è una superficie inutile e va separata.  
**Evidenza:** stessa `isAllowedUrl` per entrambi.  
**Fix consigliato:** allowlist separata per `href` (http/https/mailto/tel/relativi) e per `src` (anche data image/cid).

#### G07 — [INFO] Postura di sicurezza positiva su escaping/XSS
**File/riga:** `src/utils/htmlEscape.ts`, `src/compiler/htmlBuilder.ts:36-41`, `src/components/ExportPanel.tsx:298`  
**Impatto:** nessuno; riduce il rischio di injection nell’export.  
**Evidenza:** escaping `& < > " '`, sanitizzazione CSS, nessun `dangerouslySetInnerHTML`, iframe `sandbox=""`; test XSS passano.  
**Fix consigliato:** mantenere e aggiungere test per `href`/`src` e VML.

#### G08 — [LOW] Tema/font/icone non rifiniti
**File/riga:** `DOCS/design-tokens.css` (dark theme e token zoom/snap/guide non usati), `src/main.css:1-5` (nessun font Inter), `src/components/Toolbox.tsx:41-90` (emoji)  
**Impatto:** tema dark dichiarato ma non attivabile; font UI Inter non caricato (fallback di sistema); icone emoji con resa diversa tra OS; token zoom/snap/guide inutilizzati.  
**Evidenza:** `:root.dark` mai applicato; nessun `@font-face`/link font; icone testuali.  
**Fix consigliato:** decidere se rimuovere il dark o implementarlo; caricare Inter o cambiare token; icone SVG coerenti.

---

## 5. Dead code, stato non consumato, API non collegate

### 5.1 Moduli interi non collegati

| Modulo | Stato | Evidenza |
|---|---|---|
| `src/storage/projectRepository.ts` | Solo test | Nessun import in `src/` fuori da `__tests__` |
| `src/storage/assetRepository.ts` | Solo test | Nessun import in `src/` fuori da `__tests__` |
| `src/storage/lock.ts` | Solo storage/test | `lockManager` usato solo dal repository |
| `src/presets/presets.ts` | Solo test | Nessun import UI/store |
| `src/storage/localStorageFallback.ts` | Solo repository/test | Usato solo dal repository |

### 5.2 Store/API non consumati dalla UI

- `reorderElements`, `moveToTop`, `moveToBottom`
- `removeChildFromContainer`, `getContainerChildren`, `getMaxNestingDepth`
- `setDirty`, `markClean`, `pushHistory`
- `setSnap`, `setZoom`
- `setPreview` (chiamato solo da ShortcutListener, ma `preview` non è letto da nessun renderer)
- `page.safeOutlook`
- `view.snap` (solo default, mai attivato)
- `view.preview` (stato scritto, mai consumato)
- `Toolbox.activeId` (solo evidenziazione locale)
- `useElementDrag.dragType` (ritornato ma non usato)
- `hasCssMapping`, `STYLE_PROPERTIES` (solo test)
- `EmailNodeKind`, `EmailTableNode.rowspan`, `EmailLayoutNode.columnCount`, `LayoutNode.depth`
- `AssetRepository.listAssets/deleteAsset/cleanupOrphanAssets` (non chiamati dall’app)
- `PresetRegistry.*`, `defaultPresetRegistry`, `applyPresetToElement`, `presetCategoryLabel`
- `localStorageFallback.clear/isAvailable`
- `LockManager.isLocked` (solo test)

### 5.3 Stato potenzialmente incoerente

- `CanvasElement.text` vs `content`, `src` vs `imageSrc`.
- `CanvasElement.zIndex` vs ordine dell’array.
- `ProjectData.assets` vs `AssetRef` + `src` URL/asset id.
- `Project.version` vs nessuna migrazione.
- `dirty` store vs `Project.dirty` storage vs export senza dirty.
- `page.safeOutlook` vs nessun consumer.
- `view.preview` vs nessun renderer.
- `selectedIds` vs elementi hidden/locked.
- `Toolbox.activeId` vs selezione reale.

---

## 6. Verifiche eseguite e quality gate

| Verifica | Comando | Esito |
|---|---|---|
| TypeScript strict | `.\node_modules\.bin\tsc.cmd --noEmit` | **PASS** (nessun output) |
| Lint | `npm run lint` | **FAIL**: 1 errore, `safeOutlookValidator.ts:306` unused eslint-disable |
| Format | `npm run format:check` | **FAIL**: 14 file non formattati |
| Unit test | `npm test` | **PASS**: 17 file, 179 test, 8,06s |
| E2E | `npm run test:e2e` | **PASS**: 15 test, 10,7s |
| Build | `npm run build` | **NON ESEGUITO** per vincolo (non sovrascrivere root/artefatti) |
| Bundle esistente | ispezione `app/dist` | main.js 509.650 byte / 153.023 gzip; main.css 5.085 / 1.686; logo 2.737.935 |
| Runtime | browser su `127.0.0.1:5173` | nessun errore/warning console; UI dipinta |
| Persistenza runtime | aggiunta elemento + reload | 3 → 2 elementi; localStorage vuoto; IndexedDB vuoto |
| Export runtime | cerchio + export | HTML con `<div>` rettangolare, nessuna geometria; status PARTIAL |
| Layout runtime | viewport 1440×900 | Properties panel `right=1574`, visibile 186/320; `main overflowX:hidden` |
| Space/pan runtime | keydown Space | `scrollY=787`; canvas fuori viewport |

Nota: il build non è stato eseguito per non modificare `index.html`/`_assets` nella root. Le dimensioni bundle sono quelle dell’artefatto `app/dist` già presente.

---

## 7. Top 10 per impatto

1. **A01 — Persistenza non collegata**: reload perde tutto; nessun save/load/autosave.
2. **A02 — Asset pipeline non collegata**: nessun upload; export immagini non risolvibile.
3. **A03 — Ciclo di vita progetto assente**: non si crea/apre/rinomina/elimina un progetto.
4. **D02 — Posizioni x/y perse nell’export**: il layout email non rappresenta il canvas.
5. **D01 — `display:block` su `<td>`/`<table>`**: rischio concreto di layout Outlook rotto con status SAFE.
6. **D03 — Geometrie delle forme perse**: cerchi/stelle/frecce diventano div.
7. **D04 — Colspan/columns matematicamente incoerenti**: proporzioni e righe sbagliate.
8. **B01 — Pannello Proprietà tagliato a 1440px**: editing non accessibile su desktop comune.
9. **F01/F02 — CI rossa (lint + format)**: nessun rilascio affidabile finché non si sistemano i gate.
10. **A04 — Nessuna protezione modifiche non salvate**: rischio data loss anche dopo l’integrazione storage.

---

## 8. Piano di remediation consigliato

### P0 — Sbloccare il prodotto (prima di nuove feature)

1. Collegare `ProjectRepository` all’app: load all’avvio, save manuale, autosave debounced, dirty indicator, `beforeunload`, lista/new/open/rename/delete.
2. Definire un unico `Project` canonico condiviso da store, storage, export; includere `assets`/`presets`/`version`/`updatedAt`.
3. Implementare asset upload + resolver export (data URI o URL pubblico) e gestione object URL.
4. Riparare il quality gate: lint (direttiva inutilizzata) e Prettier; aggiungere i controlli a un pre-commit locale.
5. Correggere il layout responsive del guscio (pannelli collassabili/scroll interno) e il pan con Space.

### P1 — Export affidabile

1. Rimuovere `display:block` da `<td>`/`<table>` e distinguere editor CSS da email CSS.
2. Definire un modello di export esplicito per x/y (righe/colonne, padding, o rendering immagine) e mostrare la conversione.
3. Rappresentare le forme (immagine/VML/SVG) o dichiararle non esportabili con errore bloccante.
4. Correggere colspan con `<colgroup>`/width fisse o tabelle per riga.
5. Aggiungere test visuali/snapshot sull’HTML e test su Outlook-like parser; testare il bundle di produzione.

### P2 — Robustezza e UX

1. Validazione schema in load/update, migrazioni `version`, gestione dati corrotti, error boundary.
2. Copy/paste elementi, scorciatoie complete, accessibilità canvas, guide di allineamento.
3. Completare o rimuovere preview/zoom/snap/wireframe/preset; niente stato apparente senza effetto.
4. Performance: lazy export/compiler, logo ottimizzato, selector Zustand mirati, memoizzazione Canvas/ElementRenderer, hash asset.
5. Hardening storage: fallback asset, conflitti multi-tab, chiusura DB, cleanup, delete project.

---

## 9. Handoff sintetico per i team

### team-backend / piattaforma

- Costruire il `ProjectService` (load/save/autosave/list/delete) e il resolver asset.
- Definire il contratto `Project` canonico e la schema validation.
- Hardening lock/revisione multi-tab.

### team-frontend

- Layout responsive con pannelli collassabili e scroll interno.
- Toolbar vista (zoom/snap/grid/preview) o rimozione delle false affordance.
- Copy/paste, scorciatoie complete, accessibilità canvas.
- UI progetto (new/open/save/list/rename/delete) e stato dirty.

### team-data

- Schema fisico IndexedDB e migrazioni `version`.
- Cleanup asset cross-progetto, inclusi fallback.
- Indici/quote e limiti asset.

### team-qa

- Test E2E su persistenza, asset, copy/paste, zoom/snap, download, responsive.
- Test export con posizioni non-zero, forme, container annidati, VML e `display:block`.
- Test di produzione su `dist` (base path, logo, cache hash).
- Coverage gate e deduplica E2E.

---

## 10. Appendice — evidenze principali

### 10.1 Runtime persistenza

```text
Prima del reload: 3 elementi (2 seed + cerchio aggiunto)
localStorage: []
indexedDB.databases(): []
Dopo reload: 2 elementi seed
```

### 10.2 Runtime export cerchio

```html
<td style="width:120px;height:120px;display:block;background-color:#FFFFFF;
border-color:#CBD5E1;border-width:1px;border-style:solid;border-radius:0px;...">
  <div style="...stessi stili..."></div>
</td>
```

Nessun `<circle>`, `<svg>`, `<path>` o VML di forma: la geometria del cerchio è persa.

### 10.3 Runtime layout 1440×900

```text
innerWidth: 1440
main: width 1432, overflow-x hidden
Toolbox:  x=24,   right=304,  width=280
Canvas:   x=328,  right=928,  width=600
Layers:   x=952,  right=1230, width=278
Props:    x=1254, right=1574, width=320  ← 134px oltre il viewport
Props visibile: 186/320 px
```

### 10.4 Runtime Space

```text
keyboard.down('Space')
scrollY: 787
canvas top: -625.6 (era 161.6)
```

### 10.5 Quality gate

```text
tsc: PASS
lint: FAIL (safeOutlookValidator.ts:306 unused eslint-disable)
prettier: FAIL (14 file)
vitest: 179/179 PASS
playwright: 15/15 PASS
build: non eseguito per vincolo
```

### 10.6 Bundle esistente

```text
main.js  = 509.650 byte raw / 153.023 byte gzip
main.css =   5.085 byte raw /   1.686 byte gzip
logo     = 2.737.935 byte
```

---

**Fine report.** Questo documento elenca tutti i finding rilevati nel perimetro dell’audit (78 voci, incluse le voci composite di debito minore). Non sono state apportate modifiche a `app/`, dipendenze o configurazioni.
