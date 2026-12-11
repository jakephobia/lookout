# Wireframe 05 — Layers Panel

> Fonte: MASTER § "Sistema Layers", UIUX § "Layers Panel", § "Azioni Layer", § "Drag Layer", TECH § "Layer Manager", § "Layer Operations".

## Descrizione
Pannello in basso che elenca gli elementi del progetto in ordine di z-index. Ogni riga mostra titolo/etichetta, stato lock e visibility.

## Elementi presenti
- Elenco layer (es. `Titolo`, `Rettangolo 1`, `Immagine`, `Pulsante`)
- Per ogni layer: **z-index**, **lock** (blocca), **visibility** (nascondi/mostra)
- Azioni layer: **Blocca**, **Nascondi**, **Duplica**, **Elimina**
- Operazioni di ordinamento: porta avanti, porta indietro, porta in primo piano, porta sullo sfondo

## Interazioni
- Trascinamento layer → riordina z-index.
- Click occhio → toggle visibility.
- Click lucchetto → toggle lock.
- Drag layer → reorder.

## Shortcut collegati
- `CTRL+D` duplica layer selezionato.
- `DELETE` elimina layer selezionato.

## Stato revisione (Fase 3)
**Approvazione formale: CHIUSA (PASS) dopo correzioni.** Dettaglio e firme in `DOCS/REVIEW-LOG.md`.