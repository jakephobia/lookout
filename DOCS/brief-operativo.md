# Brief Operativo — LOOKOUT V1

Fonte: requisiti estratti da `DOCS/lookout_MASTER.md`, `DOCS/lookout_TECH.md`, `DOCS/lookout_UIUX.md`.
Ogni requisito riportato deriva esclusivamente da questi documenti sorgenti.

---

## Obiettivo principale

Consentire la progettazione visuale di email tramite editor drag & drop, producendo output HTML compatibile con Microsoft Outlook, Outlook Web e Microsoft 365, senza che l'utente debba scrivere codice HTML.

Principio architetturale fondamentale: "Massima libertà durante la progettazione, massima sicurezza durante l'esportazione."

## Obiettivi secondari

- Supportare Outlook Desktop
- Supportare Outlook Web
- Supportare Microsoft 365
- Supportare esportazione HTML
- Supportare copia diretta negli appunti
- Consentire la creazione di template personalizzati (preset)
- Consentire il riutilizzo degli elementi grafici (Asset Library)

## Non obiettivi V1

- Invio email
- Integrazione SMTP
- Integrazione Exchange
- Sistema di campagne email
- Marketing automation
- Collaborazione multiutente

## Utente target

| Livello | Profilo | Esigenza principale |
|---|---|---|
| Primario | Personale amministrativo | Creare email visivamente ricche senza conoscenze HTML |
| Secondario | Marketing | Progettare e esportare template email per campagne Outlook |
| Terziario | Web Designer | Costruire layout email con controllo grafico completo |
| Quaternario | Utenti Microsoft 365 | Produrre email compatibili con l'ecosistema Microsoft |

## Flusso utente (8 step)

1. Creazione progetto (nome, larghezza pagina 600/650/700/750/800/custom, modalità Safe Outlook attiva/disattiva)
2. Inserimento layout (trascinamento elementi dalla Toolbox sul Canvas)
3. Inserimento contenuti (testo, immagini, forme, componenti email)
4. Formattazione (stile, colori, font, allineamento, effetti)
5. Controllo Safe Outlook (verifica compatibilità per elemento ed esito globale)
6. Preview (anteprima editor React-Konva e anteprima simulata Outlook)
7. Export HTML (generazione file HTML, copia negli appunti, salvataggio HTML)
8. Incolla in Outlook (incolla il codice HTML nel client di posta)

---

## Requisiti funzionali minimi (MVP V1)

### Canvas
- Drag & drop dalla Toolbox al Canvas
- Zoom e pan
- Layers con z-index, lock, visibility
- Smart guide (allineamento verticale, orizzontale, centro canvas, centro oggetti)
- Distance guide (visualizzazione distanza tra oggetti)
- Snap grid (5 px, 10 px, 20 px, attivabile/disattivabile)

### Forme (libreria completa iniziale)
- Testo: Titolo, Sottotitolo, Paragrafo
- Forme: Rettangolo, Quadrato, Cerchio, Ellisse, Linea
- Poligoni: Triangolo, Pentagono, Esagono, Ottagono
- Frecce: Destra, Sinistra, Su, Giù, Doppia
- Banner: Ribbon, Chevron, Nastro
- Stelle: 5 punte, 6 punte, 8 punte
- Business: Badge, Sigillo, Etichetta, Tag
- Callout: Balloon, Speech Bubble, Callout Rettangolare
- Media: Immagine, GIF, SVG
- Email: Bottone CTA, Divider, Spacer

### Testo (styling completo)
- Font: Arial, Calibri, Verdana, Tahoma, Georgia, Trebuchet MS, Times New Roman
- Formattazione: Bold, Italic, Underline, Strike, Uppercase
- Proprietà: Font Size, Line Height, Letter Spacing
- Allineamento: Left, Center, Right, Justify

### Immagini (gestione completa)
- Formati: JPG, PNG, SVG, GIF
- Proprietà: Crop, Resize, Border, Border Radius, Opacity, Shadow
- Azioni: Upload, Replace, Remove

### Container
- Qualsiasi Shape può essere promossa a Container
- Annidamento elementi (testo, immagini, altre forme, container)

### Salvataggio
- Progetti in formato `.maildesigner` (internamente JSON)
- Preset salvabili (Text Preset, Shape Preset, Button Preset)
- Autosave ogni 30 secondi o modifica significativa

### Export
- Export HTML (file .html)
- Copia HTML negli appunti con messaggio di conferma

### Safe Outlook
- Compatibilità visuale con esito SAFE / PARTIAL / UNSAFE
- Report per elemento `{type, code, message, fixHint}`

### Preview
- Preview editor (React-Konva)
- Preview Outlook simulato (iframe)

### Property Panel (Design / Layout / Effects / Advanced)
- Fill: Colore solido, Gradiente lineare, Gradiente radiale
- Trasparenza: 0 - 100%
- Bordi: none, solid, dashed, dotted
- Spessore bordo: 0 - 20 px
- Round corners: configurabile
- Rotazione: 0 - 360°
- Ombre: offset X, offset Y, blur, spread, colore

### Canvas e pagina
- Larghezza configurabile: 600 px, 650 px, 700 px, 750 px, 800 px + custom
- Wireframe mode (rendering semplificato senza effetti grafici)

### Storage e persistenza
- IndexedDB principale con fallback LocalStorage
- Formato file `.maildesigner` JSON
- Schema progetto: Metadata, Page Settings, Layers, Assets, Elements, Presets

### Asset Library
- Repository locale di immagini, loghi, SVG, icone
- Persistenza locale

### Shortcut keyboard
- CTRL+N nuovo progetto, CTRL+S salva, CTRL+Z undo, CTRL+Y redo, CTRL+D duplica, DELETE elimina, SPACE pan, G grid, W wireframe, P preview
  *(Tutti gli shortcut derivano da `lookout_UIUX.md` § "Shortcut Keyboard" e `lookout_TECH.md` § "Keyboard Shortcuts".)*

### Performance target
- Canvas: 100+ elementi simultanei
- Tempo salvataggio: < 1 secondo
- Tempo export: < 2 secondi

---

## Note sull'output HTML (Outlook-safe)

- NON usare CSS Grid, Flexbox, posizionamenti complessi
- Usare Table Layout, Nested Tables, Inline CSS
- VML dove necessario (es. bottone CTA versione avanzata)
- Doctype HTML5 e conditional comments `<!--[if mso]>` nell'export
