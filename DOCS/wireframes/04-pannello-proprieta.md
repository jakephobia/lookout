# Wireframe 04 — Pannello Proprietà

> Fonte: UIUX § "Proprietà", § "Tab Proprietà", § "Proprietà Testo/Forma/Immagine/Container", § "Border Panel", § "Fill Panel", § "Effects Panel".

## Descrizione
Pannello destro che cambia in base all'elemento selezionato (Principio 3). Quattro tab: **Design**, **Layout**, **Effects**, **Advanced**.

## Elementi presenti

### Tab Design
- **Testo**: Font (whitelist 7), Dimensione, Peso, Stile, Colore, Allineamento, Line Height, Letter Spacing
- **Forma**: Fill (Solid / Linear Gradient / Radial Gradient), Border, Border Width (0–20px), Border Style (None/Solid/Dashed/Dotted), Opacity, Rotation (0–360°)
- **Border Radius**: Top Left / Top Right / Bottom Left / Bottom Right oppure Uniforme
- **Immagine**: Replace, Crop, Border, Radius, Opacity, Link

### Tab Layout
- Posizione X/Y, Dimensioni W/H, rotazione, allineamento, z-index *(X/Y/W/H: estensione [DECISIONE], non esplicita in UIUX)*
- **Container**: Padding, Spacing, Direction, Alignment

### Tab Effects
- Shadow (offset X/Y, blur, spread, colore), Opacity, Blur, Glow

### Tab Advanced
- Proprietà avanzate elemento, lock, visibility, dati preset *(estensione [DECISIONE])*

## Interazioni
- Selezione elemento → tab si popola con i valori correnti.
- Modifica proprietà → aggiorna canvas in tempo reale + feedback visivo.
- Editor gradienti visuale con stop multipli (`●────●`).
- Modalità crop overlay interno stile Canva.

## Shortcut collegati
- `CTRL+Z` / `CTRL+Y` per annullare/ripristinare modifiche proprietà.

## Stato revisione (Fase 3)
**Approvazione formale: CHIUSA (PASS) dopo correzioni.** Dettaglio e firme in `DOCS/REVIEW-LOG.md`.