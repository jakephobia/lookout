# UI/UX improvements — review esperto (2026-12-11)

## Stato implementazione (2026-12-11)

- **P0-2 Impostazioni pagina → FATTO.** Aggiunti in `main.css` gli stili mancanti
  `.lookout-dialog`/`.lookout-dialog-backdrop`: modale centrata 560px con backdrop,
  X a 32px, corpo scrollabile, titolo unico (rimosso l'h2 duplicato in
  `PageSettingsPanel`), unità `px` dentro i campi.
- **P0-3 Canvas → FATTO (base).** Bordo visibile sul foglio
  (`.konvajs-content` con `--color-primary-300` + raggio) e stroke di default
  delle forme portato a `--color-primary-300` (era `primary-200`, quasi invisibile).
  Restano da fare toolbar fissa in testa e coachmark.
- **P0-1 Shell a 900px → PARZIALE.** Topbar `flex-wrap: nowrap` sotto 1024 e gruppo
  progetto a scroll orizzontale (niente più wrap verticale); sotto 1024 nascosti
  "Anteprima" e chip Outlook per liberare spazio. Resta il menu "Documento ⌄" e la
  riorganizzazione completa dei gruppi.
- **Quick wins fatti:** QW2 (foglio + shape), QW4 (impostazioni modale), QW5
  (unità px dentro i campi), QW3 (toolbar spostata in alto a sinistra e nascosta
  sotto 1024: non copre più selezione/toggle), QW6 (chip Outlook neutro, niente
  anello ambra), QW7 (hit area 26px sulle azioni Layers), QW8 (corpo export già
  `min-height:0; overflow:auto`), QW10 (toast "Progetto salvato" al salvataggio;
  la copia ha già il feedback "Copiato!").
- **QW1 fatto:** rimossa la barra export duplicata (`ExportPanel showToolbar={false}`);
  il flusso parte dalla CTA primaria "Esporta HTML" in topbar (`exportSignal`).
  Aggiornate le spec `phase9`/`export-preview` e i test `App-shell`.
- **QW9 fatto:** freccia del popover scorciatoie verso il FAB (scroll spostato su
  contenitore interno per non tagliare la freccia).
- **Ancora aperto:** solo P0-1 completo (menu "Documento ⌄" e riorganizzazione dei
  gruppi topbar), che richiede una riprogettazione della navigazione e aggiornamento
  delle spec responsive.

**Verifiche:** `typecheck` OK, `lint` OK, 370/370 unit, 15/15 e2e
(responsive, focus-trap, export-preview, axe).

Fonte: review `team-uiux` su screenshot reali `app/test-results/ui-review/01‑09.png`
(1440×900 e 900×700). Verifica CTO: i P0 sotto sono confermati a vista
(screenshot 05 = banda full-width, non modale; 08 = topbar in wrap; 01 = doppia CTA export).
Vincoli: nessuna libreria UI esterna; proposte realizzabili con token/CSS esistenti.

## 1. Impressione e direzione
- Buono: struttura rail → pannello → canvas → inspector; empty state; diagnostica Outlook; palette sobria.
- Da modernizzare: superfici tutte uguali, testo 12–13px piatto, bottoni blu di default, card con doppio bordo, nessuna elevazione → "dashboard 2018".
- Direzione consigliata: **SaaS editoriale neutro (Linear/Stripe) con canvas "carta"**.
  Chrome grigio freddo, pannelli bianchi con hairline, canvas sunken, foglio bianco elevato,
  un solo accento blu per selezione/azione primaria, tipografia 20/16/13/12, densità nei pannelli, aria sul canvas.

## 2. Top 10 (P0/P1/P2)

### P0-1 — Shell rotta a 900px (08, 09)
Topbar va a capo senza contenitore ("Pro"/"Progetto" clippati, "Nessun progi", Esporta su 2 righe, Importa JSON isolato), rail senza Asset, banner inerte.
Proposta: breakpoint 1280/1100/1024; <1100 menu "Documento ⌄"; <1024 rail icon-only 56px, inspector overlay 320, topbar `flex-wrap:nowrap`, notice dismissibile, zoom sempre visibile. Sforzo L.

### P0-2 — Impostazioni pagina non è una modale (05)
Banda full-width in fondo, titolo duplicato, label e input separati da ~1300px, swatch 46×17, contenuto tagliato, nessuno scrim, canvas che si restringe.
Proposta: modale centrata 560px con header + X, sezioni Dimensioni/Sfondo/Griglia, coppie numeriche 2 colonne, colore con hex + preset, segmented griglia, footer Annulla/Salva, corpo scrollabile. Sforzo M.

### P0-3 — Canvas illeggibile e forma invisibile (01, 02)
Foglio bianco su grigio con bordo ~1.2:1 e nessuna ombra; forma z3 senza fill/stroke (solo maniglie); toolbar Selezione/Forma/Testo flottante copre la selezione; maniglie 8px; nessun empty state canvas.
Proposta: canvas sunken + dot grid, foglio bordo + `--shadow-md` + raggio 8, forma default fill bianco/stroke grigio, toolbar fissa in testa al canvas, maniglie 9px con hit 12, coachmark dentro il foglio. Sforzo S/M.

### P1-4 — Topbar: gerarchia e gruppi (01, 05, 08)
11 controlli, 6 stili, "Progetto" duplicato, due CTA blu, anello ambra ambiguo, undo/redo minuscoli, azioni che cambiano dopo export.
Proposta: gruppi Progetto · Documento · Output; un solo filled; undo/redo accanto al canvas; chip stato "Outlook · Parziale"; niente CTA flottante; Impostazioni nel menu Documento. Sforzo M.

### P1-5 — Campi geometrici inspector (02)
Righe ~52px, label su 2 righe, px fuori bordo, zIndex dentro Layout, input 88px, numeri non tabulari.
Proposta: griglia 2 colonne (X/Y, W/H + catena), rotazione + z in Avanzate, unità dentro il campo, stepper hover, righe 32px. Sforzo M.

### P1-6 — Layers illeggibile (01, 02)
5 micro-icone 10–12px a ~2.6:1, "z1/z2", thumb 32px, checkbox sempre visibile, righe 40px.
Proposta: riga 36–40 con thumb 24 + nome automatico + tipo, max 3 azioni (visibilità/blocco/overflow), selezione con barra accento + tint, checkbox solo hover, empty state. Sforzo M.

### P1-7 — Modale export: tagli e azioni ambigue (03, 04)
Terzo warning coperto dal footer; codice tagliato a 10–11px; due segmented diversi; azioni incoerenti; codici inglesi dentro copy italiano.
Proposta: colonna flex con header/toolbar/body scrollabile/footer sticky; diagnostica in `<details>` con titolo italiano e codice come dettaglio; code viewer con copia + wrap; "Aggiorna anteprima", "Scarica .html". Sforzo M.

### P1-8 — Sistema visivo (tutte)
Scala 11–14px, pesi indistinti, 4 accenti senza semantica, raggi 4/6/8/12 misti, ombre rarissime.
Proposta: ruoli tipografici fissi (20/16/13/12 + tabular-nums), 3 superfici, 3 elevazioni, raggi 4/8/12; ambra=warning, rosso=errore, verde=safe; alias semantici (`--surface-*`, `--border-*`, `--text-1/2/3`) sopra le primitive. Sforzo L.

### P2-9 — Libreria asset (07)
Drawer 424px, tre affordance di upload ridondanti, nessuna griglia/metadati, copre la topbar, scrim solo sul canvas.
Proposta: drawer 360 sotto la topbar, unica dropzone con formati/limite, griglia 2 colonne con card 16:9 + nome/dimensioni/peso, azioni hover, empty state. Sforzo M.

### P2-10 — Microcopy, help, feedback (03, 06, tutte)
"PARTIAL", codici inglesi, "z1", "Nuovo/Salva" senza oggetto, nessun feedback salvataggio/copia/export, help senza ricerca.
Proposta: glossario italiano sentence case, chip stato con popover problemi, toast `aria-live`, "Salvato · 12:04" + dot dirty, help 320px con categorie/ricerca e freccia. Sforzo S/M.

## 3. Navigazione/IA (sintesi)
- Topbar: 4 gruppi con divisori, un filled; collasso 1280→1100 menu→1024 icone.
- Rail: 56px icon-only, pill attiva inset, tooltip; un solo close (X chiude, rail commuta).
- Inspector: tab Contenuto/Layout/Stile/Avanzate, breadcrumb selezione, resizable 280–360.
- Un solo modello di inserimento (drawer o draw-mode), dichiarato nel tooltip.

## 4. Craft visivo (sintesi)
- Tipografia: usare la scala, eyebrow per gruppi, tabular-nums.
- Spaziature: righe 32, gap 8, sezioni 20, padding pannello 12; canvas con respiro.
- Colore: un accento; superfici canvas `#eef1f5`, pannelli `#fff`, sunken `#f8fafc`; ambra solo warning.
- Elevazione: 0/1(hairline)/2(`--shadow-md`)/3(`--shadow-lg`).
- Raggi 4/8/12; icone stroke 1.5 su griglia 16/20, hit 24–28.
- Stati: hover/active/focus/disabled/selected/dragging coerenti; empty state standard.

## 5. UX (sintesi)
- First-run: coach panel non modale (Email 600×900 / Importa / Carica immagine / Apri esempio).
- Feedback: dot dirty, "Salvato · 12:04", toast per Copiato/Export, bottone Copia→"Copiato" 1.5s.
- Export in due passi (anteprima vs export) + diagnostica collassabile con conteggio.
- Impostazioni pagina: preset dimensioni, lettura live "600 × 900", hex+preset colore, griglia 0/10/20, Ripristina.
- Multi-selezione: barra contestuale Allinea/Distribuisci/Raggruppa/Elimina; oggi assente.
- Asset: ciclo di vita (rinomina/sostituisci/elimina/metadati/alt text in inspector immagine).
- Loading/empty/error progettati; help con categorie e ricerca.

## 6. Accessibilità (rischi visti)
- Icone Layers ~2.6:1 e 10–12px → `--color-primary-500` min, 16px, `aria-label`.
- Bordi significativi (foglio/dropzone) troppo deboli.
- Target size: X drawer 20px, zoom ~25px, icone 10px → 28–32 desktop, 44 narrow.
- Stato solo-colore (PARTIAL, pallino rosso) → icona+testo.
- Impostazioni/Export: `role=dialog`, `aria-modal`, focus trap, Esc, restore.
- Layers come listbox con `aria-activedescendant` + live region per la selezione.
- Reflow a zoom 200%/900px: ogni area scroll interno + `min-height:0`; reduced motion.

## 7. Quick wins (≤1 giorno)
1. Rimuovere CTA flottante e label "Progetto" duplicata.
2. Ombra+bordo foglio, forma default con fill/stroke.
3. Toolbar Selezione/Forma/Testo fissa in testa al canvas.
4. Impostazioni pagina: centrare 560px, corpo scrollabile, 2 colonne.
5. Inspector: unità px dentro il campo, righe 32, z in Avanzate.
6. Outlook: chip neutro al posto dell'anello ambra.
7. Icone Layers: `aria-label` + hit 28; X drawer 28.
8. Export: `min-height:0; overflow:auto` sul corpo.
9. Keycap coerenti + freccia al popover.
10. Toast salvataggio/copia + "Copiato" temporaneo.

## 8. Refactor strutturali (1–2 settimane)
1. Token semantici + audit componenti.
2. Shell responsive (grid, breakpoint, overlay, focus).
3. Layers completo (nomi, thumb, DnD, multiselezione, azioni).
4. Inspector con allineamento/catena/multi-edit.
5. Export in due passi con diagnostica strutturata.
6. Libreria asset completa (upload/griglia/sostituzione/alt/drag).
7. First-run e gestione progetto (dirty/salva/esempio).
8. Accessibilità completa (tastiera, live region, contrasti, reduced motion).

## 9. Anomalie/bug visivi confermati
- 05: Impostazioni pagina full-width in flow, titolo duplicato, input lontani, nessuno scrim, canvas ristretto.
- 01/08: due CTA di export; topbar a 900 in wrap libero; rail asset mancante a 900.
- 01: Layers illeggibile e scrollbar interna; drawer Strumenti tagliato (Poligoni) senza fade.
- 02: forma selezionata invisibile; toolbar flottante sopra la selezione; "PARTIAL" tagliato.
- 03/04: footer sopra l'ultimo warning; codice tagliato; due segmented di stile diverso.

**Misure rilevate:** topbar ~52px con controlli 26–28; rail 72; drawer 272; inspector 304;
modale export 912×764 con footer 32; campi geometrici 88; righe inspector ~52; righe layers 40;
drawer asset 424; FAB 40; target X 20.

**Esito: non raggiunto.** Base solida; tre P0 bloccano l'uso reale (shell 900, impostazioni pagina,
leggibilità/visibilità canvas). Il resto è rifinitura sistematica, non restyling.
