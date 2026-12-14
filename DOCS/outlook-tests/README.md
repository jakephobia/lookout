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
- Valida PARTIAL (avvisi attesi: border-radius sul pulsante, `OVERLAP_NOT_SUPPORTED` perché testo e pulsante sono sovrapposti all'immagine).
- Controlla: immagine banner con titolo/sottotitolo/paragrafo/pulsante sovrapposti sul canvas + testo di controllo sotto.
- Outlook non supporta l'overlay assoluto: annota dove finiscono i testi sovrapposti (sopra/sotto l'immagine), se restano leggibili, l'ordine di lettura e se il pulsante resta cliccabile. Serve a decidere se aggiungere un fallback (immagine piatta con testo bruciato dentro oppure VML background).

## Note tecniche
- File generati con `compileExport()` e `buildTestEml()` dell'app; nessuno script nel file HTML.
- Avvisi/status: 01 e 04 SAFE; 02, 03, 05, 06 PARTIAL con soli warning (nessun errore bloccante).
- **Rigenerazione v2** dopo fix compiler: righe/colonne con offset e gap reali, divider singola linea, stili non duplicati, fallback VML per le forme; aggiunto Test 06. Riapri questi file aggiornati in Outlook Desktop per la seconda prova.
- Dettaglio regole e matrice client: `DOCS/preflight-guardrail.md`.
