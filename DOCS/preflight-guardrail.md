# Pre-flight e guardrail export (W14)

Documento operativo dei controlli pre-flight introdotti nello Step 6 e dei
guardrail sulle immagini e sul tema chiaro forzato.

## Controlli pre-flight

Implementazione: `app/src/utils/preflight.ts` (`runPreflight`).

| Controllo | Codice | Gravità | Condizione | Azione "Vai al problema" |
|---|---|---|---|---|
| Immagine senza descrizione | `MISSING_ALT` | errore | `IMAGE` visibile con `alt` vuoto/mancante | seleziona l'immagine |
| Pulsante senza link | `EMPTY_LINK` | errore | `BUTTON` visibile con `href` vuoto o `#` | seleziona il pulsante |
| Contrasto insufficiente | `LOW_CONTRAST` | avviso | rapporto WCAG sotto 4.5:1 (3:1 per testo grande ≥ 24 px o ≥ 18.5 px in grassetto) | seleziona il testo/forma/pulsante |
| Immagine pesante | `HEAVY_IMAGE` | avviso | peso stimato oltre 300 KB (data URI o asset noto) | seleziona l'immagine |
| Email troppo grande | `HTML_TOO_LARGE` | avviso | HTML esportato oltre 500 KB | apre Impostazioni pagina |

Ulteriori dettagli:

- I controlli girano solo sugli elementi visibili (un elemento nascosto o
  dentro un contenitore nascosto non entra nell'export e non viene segnalato).
- Il contrasto del testo usa lo sfondo del container padre più vicino o, in
  mancanza, lo sfondo della pagina; i pulsanti usano il proprio riempimento
  (default bianco come nel compiler).
- La lista problemi è visibile nel modal di anteprima export con il pulsante
  "Vai al problema". Per i problemi legati a un elemento viene selezionato
  l'elemento nello store; per i problemi di pagina viene aperto il pannello
  "Impostazioni pagina".
- La diagnostica Outlook esistente (`safeOutlookValidator`) resta invariata e
  separata dalla lista pre-flight.

## Condizione di blocco export

L'export si blocca **solo** quando:

1. `safeOutlook` (Impostazioni pagina) è attivo, **e**
2. la diagnostica Outlook contiene un errore bloccante **oppure** la pre-flight
   contiene un errore (`severity: 'error'`).

Con `safeOutlook` spento, oppure con soli avvisi (contrasto, immagini pesanti,
dimensione HTML), l'export resta possibile e la pre-flight è informativa.
Messaggi e etichette sono in italiano semplice (D17), senza gergo tecnico.

## Guardrail immagini

- **Descrizione obbligatoria**: un'immagine senza descrizione è un errore
  pre-flight; con Safe Outlook attivo blocca l'export.
- **Fallback sfondo**: per elementi con `background-image`/gradiente senza
  colore solido di riserva, `htmlBuilder` aggiunge un `background-color`
  esplicito derivato dal primo colore del gradiente; il fallback VML
  (`fillcolor`, `v:fill color`) continua a coprire Outlook Desktop.
  Nota di compatibilità: l'attributo HTML legacy `bgcolor` non è nella
  whitelist `ALLOWED_ATTRIBUTES` di `safeOutlookValidator.ts` (file non di
  proprietà W14), quindi il fallback solido viene emesso come
  `background-color` inline, equivalente funzionale ammesso dal validator.

## Forza tema chiaro nell'email (best effort)

Opzione in Impostazioni pagina: **"Forza tema chiaro nell'email (best effort)"**,
attiva di default (`page.forceLightTheme ?? true`). Il campo `forceLightTheme`
è additivo e opzionale in `PageSettings`: per i progetti esistenti che non lo
hanno vale `true` senza migrazione dati.

Quando attivo, `buildHtml` emette:

- `<meta name="color-scheme" content="light only" />` e
  `<meta name="supported-color-schemes" content="light only" />`;
- `:root { color-scheme: only light; }`;
- classe `lk-force-light` sul `body` e colori espliciti inline sugli elementi;
- fallback stile per Outlook.com (`[data-ogsc]`, `[data-ogsb]`) e Gmail
  (`u + .lk-force-light`, `#MessageViewBody .lk-force-light`).

Non viene emesso alcun `@media (prefers-color-scheme: dark)` (vincolo del
golden/compiler) e resta un best effort: nessun client è obbligato a rispettare
i meta o gli stili di fallback.

## Matrice client

| Client | Tema chiaro forzato | Note |
|---|---|---|
| Outlook Desktop (Windows/Mac classico, motore Word) | Buono | Di solito rispetta i colori espliciti inline e VML; `color-scheme` è best effort |
| Nuova Outlook / Outlook.com web | Buono / parziale | Supporta `[data-ogsc]`/`[data-ogsb]`; può comunque scurire in alcuni temi |
| Gmail web | Parziale | Gmail può invertire i colori; meta `color-scheme` parzialmente supportato, fallback `#MessageViewBody` best effort |
| App Gmail (Android/iOS) | Parziale | Può invertire i colori; fallback `u + .lk-force-light` best effort |
| Apple Mail (macOS/iOS) | Limitato | Può invertire in dark mode; i meta aiutano ma senza media query dark non c'è controllo pieno |
| Outlook Mobile (iOS/Android) | Buono / parziale | Di solito rispetta i colori espliciti; dipende dal tema del dispositivo |
| Altri client (Yahoo, Samsung Mail, ecc.) | Variabile | Colori espliciti come base, nessuna garanzia di blocco dell'inversione |

**Nota UI**: Outlook desktop di solito rispetta i colori espliciti; Gmail e
Apple Mail possono invertirli nonostante il tema chiaro forzato.

## Test mirati

- `app/src/__tests__/preflight.test.ts`: regole, soglie, blocco condizionato.
- `app/src/__tests__/post-build-export-validation.test.ts`: meta/tema chiaro
  attivo e disattivo, fallback sfondo gradiente, validità HTML.
- `app/src/__tests__/page-settings.test.tsx`: opzione default ON, note UI,
  persistenza nello store e dirty.
- `app/src/__tests__/compiler-golden.test.ts`: golden aggiornati perché il
  tema chiaro è attivo di default (diff intenzionale su head/body/style).
