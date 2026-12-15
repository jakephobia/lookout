# Test export Outlook — 5 casi (2026-12-14)

Questi file sono generati con la pipeline di compilazione reale di LOOKOUT (compiler + export). Per ogni test trovi:

- `.html` — email completa in un unico file (utile come riferimento nel browser; le immagini sono da URL https://).
- `.eml` — messaggio di prova con header MIME validi, da aprire in Outlook Desktop.

**Indirizzi finti**: From `lookout-test@example.com`, To `destinatario@example.com`. I link puntano a `example.com` e `mailto:test@example.com`.
**Immagini**: caricate da `placehold.co` (serve internet). Se Outlook mostra un avviso di protezione, clicca "Scarica immagini" per il test 3 e 5 (annotare se il destinatario le vede senza scaricarle). Nel test 3 c'è apposta un'immagine con URL non valido per verificare il testo alternativo.

## Cosa fare

Per ciascun test (01 → 05):

1. Apri il file `.eml` in Outlook Desktop (doppio clic o trascinalo nella Posta in arrivo).
2. Invia/inoltra il messaggio a un indirizzo destinatario di prova (es. il tuo stesso indirizzo su un altro client o un'altra casella).
3. Mandami gli screenshot:
   - **Outlook Desktop** (mittente/visualizzazione del messaggio aperto; se l'email è lunga, 2 screenshot coprendo inizio e fine).
   - **Destinatario** (come appare nell'altra casella/client, se disponibile).
   - Indica se Outlook ha chiesto di scaricare le immagini, se sei in tema chiaro/scuro e se hai cliccato i link.
4. Per il test 3: clicca entrambi i pulsanti come destinatario e dimmi se aprono `https://example.com/test-03` e la mail verso `test@example.com`.

## Checklist per test

### 01 — Tipografia e allineamento (`01-tipografia-allineamento`)
- Valida SAFE. Controlla i 9 font: Arial, Helvetica, Georgia, Verdana, Tahoma, Times New Roman, Trebuchet MS, Courier New, Segoe UI.
- Pesi 400/600/700, dimensioni, colori, allineamento sinistra/centro/destra/giustificato, interlinea e spaziatura lettere.
- Nota: alcuni font (es. Helvetica, Segoe UI) possono essere sostituiti dal fallback su Windows/Outlook; segnala quali vedi diversi.

### 02 — Colori, bordi e forme (`02-colori-bordi-forme`)
- Valida PARTIAL (avvisi attesi: border-radius non supportato, opacità non esportata).
- Controlla sfondo pagina `#f8fafc`, riquadri con bordo solido/tratteggiato/puntinato, riquadro opacità 60% (atteso: ignora la trasparenza), forme: cerchio, quadrato, triangolo, stella, freccia, ellisse, chevron, badge, ribbon, divider, pulsante blu.
- Attesi: angoli arrotondati che diventano squadrati in Outlook; colori pieni intatti; testi leggibili.

### 03 — Immagini e link (`03-immagini-link`)
- Valida PARTIAL (avvisi attesi: border-radius su immagine sinistra/pulsante, object-fit su immagine mancante).
- Controlla: banner blu, due immagini affiancate azzurra/arancione, immagine mancante con testo alternativo, due pulsanti-link (sito e email).
- Verifica se le immagini si caricano, se serve "Scarica immagini", e se il testo alternativo compare al posto dell'immagine rotta.

### 04 — Blocchi Outlook-safe e layout (`04-blocchi-layout`)
- Valida SAFE.
- Controlla i 4 blocchi: Intestazione, Apertura (hero con pulsante), Due colonne (sinistra/destra), Piè di pagina.
- Verifica che le due colonne restino affiancate in Outlook Desktop e nel destinatario (o si impilino senza rompersi), e che i link del CTA funzionino.

### 05 — Email completa realistica (`05-email-completa`)
- Valida PARTIAL (avviso atteso: border-radius sul pulsante).
- Pagina larga 700 px, tema chiaro forzato nell'email, combinazione di header/hero/testi/immagine/box tratteggiato/divider/due colonne/footer.
- Controlla: larghezza email, tema chiaro con Outlook in dark mode (dovrebbe restare chiaro per quanto possibile), testi, box con bordo tratteggiato, footer, e resa nel destinatario/inoltro.

### 06 — Immagine con testo sovrapposto (`06-immagine-testo-sovrapposto`)
- Valida PARTIAL (avviso atteso solo border-radius sul pulsante; l'overlap è gestito dal fallback overlay, niente più `OVERLAP_NOT_SUPPORTED`).
- Controlla: immagine banner con titolo/sottotitolo/paragrafo/pulsante sovrapposti sul canvas + testo di controllo sotto.
- **Fallback overlay**: l'export usa l'immagine come sfondo (CSS `background-image` per Nuovo Outlook/Chromium + VML `fill` per Outlook classico) con i testi/pulsanti posizionati sopra; se l'immagine non carica resta un fondo di contrasto scuro. Verifica che il testo sia leggibile sopra il banner e che il pulsante sia cliccabile. Annota differenze tra Nuovo Outlook e Outlook classico/Gmail.

### 07 — Immagini in box e con bordo (`07-immagini-box-bordo`)
- Valida SAFE.
- Controlla: immagine dentro un box/contenitore con sfondo e bordo (con testo didascalia a destra) e due immagini con bordo (solido rosso 4px e tratteggiato arancione 3px).
- Annota se il bordo immagine viene mostrato, se l'immagine resta dentro il box e se il layout regge.

## Note tecniche
- File generati con `compileExport()` e `buildTestEml()` dell'app; nessuno script nel file HTML.
- Avvisi/status: 01, 04, 07 SAFE; 02, 03, 05, 06 PARTIAL con soli warning (nessun errore bloccante).
- **Rigenerazione v3** dopo fix compiler: una tabella per riga (offset/colonne corretti), fallback overlay Test 06 (immagine di sfondo + testi sopra), fallback forme per Nuovo Outlook con `border-radius`/`clip-path` (VML resta per Outlook classico), preset header allargato; aggiunto Test 07.
- **Rigenerazione v4**: corretto il pulsante duplicato nel Test 06 (niente commenti condizionali annidati nel blocco MSO dell'overlay), sfondo del Test 06 pulito senza testo concorrente, `border-radius` applicato anche all'immagine nel fallback Nuovo Outlook (Test 03).
- Dettaglio regole e matrice client: `DOCS/preflight-guardrail.md`.

### Bonus — Per Arianna (`08-per-arianna`)
- Email sgargiante di prova: decorazioni colorate (stelle, cerchi, chevron, triangolo, badge, ribbon, freccia), hero overlay viola con "Ciao Arianna!", due box pastello affiancati ("Dolcezza" e "Energia"), divider rosa, frase in corsivo serif, due pulsanti-link e footer con firma.
- File: `08-per-arianna.html` (anteprima browser) e `08-per-arianna.eml` (da aprire/inviare in Outlook). Oggetto: "Per Arianna — una piccola sorpresa". Il campo To è un indirizzo di esempio: sostituiscilo con l'indirizzo reale di Arianna prima di inviare. I link puntano a `example.com/arianna` (da cambiare se serve).

### Bonus — Per Jess (`09-per-jess`)
- Email in stile nerd/terminale: sfondo scuro, verde neon/ciano/giallo, font monospace Courier New, hero overlay "CIAO JESS_", finta finestra terminale (`$ whoami`, `$ cat interessi.txt`, `[OK]`), box DEBUG/DEPLOY, forme geometriche neon, riga di codice `if (giornata.noiosa) { jess.fix(); }`, pulsanti "Apri il terminale" e "Esegui il sorriso", footer con exit code 0.
- File: `09-per-jess.html` (anteprima) e `09-per-jess.eml` (Outlook). Oggetto: "Per Jess — modalità nerd attivata". Sostituire l'indirizzo di esempio `jess@example.com` con quello reale di Jess prima di inviare; i link puntano a `example.com/jess`.

Aggiornamento `09-per-jess` (v2): aggiunta sezione **"// loot dalla rete"** con immagini online (Pikachu artwork da pokemondb, Iron Throne/Game of Thrones e dadi da Wikimedia Commons) con bordi neon e didascalie, più pulsante-link **Melodice** (`https://melodice.org/` — playlist musicali per ogni gioco da tavolo). Le immagini sono URL esterni: in Outlook potrebbero richiedere "Scarica immagini".
- **Rigenerazione v5 (ricezione Outlook.com/Nuovo Outlook)**: eliminato `clip-path` dai fallback; forme rese con glifi colorati (`★ ✶ ✷ ▲ ⬟ ⬢ → ← ↑ ↓ ↔ ❯`) o `border-radius`/bordi (cerchio, ellisse, badge, ribbon, tag, speech, callout, balloon); sfondo pagina applicato anche al wrapper esterno; fallback overlay scuro con testi chiari. Rigenerati Test 02, 08 Arianna e 09 Jess.

### Test unico (`10-test-unico`)
- Un'unica email con tutte le funzioni da provare: 9 font/pesi/colori, allineamenti sinistra/centro/destra/giustificato, interlinea/spaziatura; riquadri con bordi solidi/tratteggiati/puntinati, radius e opacità; tutte le forme (cerchio, quadrato, triangolo, pentagono, esagono, ottagono, stelle 5/6/8, frecce, chevron, ribbon, streamer, tag, speech, callout, balloon, badge, sigillo, etichetta, linea); immagini incorporate da URL, immagine dentro box, immagini con bordo solido/tratteggiato, immagine rotta con alt; link sito/https e mailto; overlay immagine+testi+pulsante; blocchi Intestazione, Apertura, Due colonne, Piè di pagina; sfondo pagina scuro.
- File: `10-test-unico.html` (anteprima) e `10-test-unico.eml` (Outlook). Oggetto: "Test unico — tutte le funzioni da provare". Destinatario di esempio `destinatario@example.com` da sostituire con l'indirizzo di prova. Le immagini esterne possono richiedere "Scarica immagini".
- **Rigenerazione v6 (ricezione Outlook.com — forme e pulsanti)**: SHAPE box e pulsanti non-MSO migrati da `div`/`a` a tabelle annidate (`lk-shape-table`, `lk-button-table`) con sfondo/bordo/raggio/larghezza/altezza sulla `<td>` e anchor interno per link/testo; cerchio/seal con glifo `●`. Rigenerato solo `10-test-unico` come mail di test unica.
