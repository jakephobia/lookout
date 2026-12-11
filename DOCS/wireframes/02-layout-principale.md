# Wireframe 02 — Layout Principale

> Fonte: UIUX § "Layout Principale", § "Menu Bar", § "Toolbar", § "Canvas", § "Proprietà", § "Layers Panel".

## Descrizione
Layout a 6 regioni: **Menu Bar** (alto), **Toolbar** (sotto menu), **Toolbox** (sinistra), **Canvas** (centro), **Properties Panel** (destra), **Layers Panel** (basso).

```text
┌─────────────────────────────────────────────────────────────────┐
│ MENU BAR                                                        │
├─────────────────────────────────────────────────────────────────┤
│ TOOLBAR                                                         │
├────────────┬─────────────────────────────┬──────────────────────┤
│ TOOLBOX    │          CANVAS             │     PROPERTIES       │
├────────────┴─────────────────────────────┴──────────────────────┤
│ LAYERS PANEL                                                    │
└─────────────────────────────────────────────────────────────────┘
```

## Elementi presenti
- **Menu Bar**: File · Edit · View · Insert · Project · Export · Help
- **Toolbar**: Undo · Redo · Zoom − · 100% · Zoom + · Grid · Guides · Safe Outlook · Preview
- **Toolbox** (sx): categorie elementi (vedi wireframe 03)
- **Canvas** (centro): area sicura centrata (es. 600px), righelli orizzontale/verticale, snap grid
- **Properties Panel** (dx): tab Design / Layout / Effects / Advanced (vedi wireframe 04)
- **Layers Panel** (basso): elenco layer (vedi wireframe 05)

## Interazioni
- Selezione elemento → bounding box con resize/rotate handle + Properties Panel si aggiorna.
- `SPACE` + drag → pan canvas.
- Zoom − / + → scala 25–200%.
- Grid / Guides → toggle visibilità.
- P → Preview.

## Shortcut collegati
`CTRL+Z` undo · `CTRL+Y` redo · `SPACE` pan · `G` grid · `W` wireframe · `P` preview.

## Stato revisione (Fase 3)
**Approvazione formale: CHIUSA (PASS) dopo correzioni.** Dettaglio e firme in `DOCS/REVIEW-LOG.md`.