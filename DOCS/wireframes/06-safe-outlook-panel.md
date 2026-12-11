# Wireframe 06 — Safe Outlook Panel

> Fonte: UIUX § "Safe Outlook Panel", § "Click Warning", § "Visualizzazione"; MASTER § "Safe Outlook Engine"; TECH § "Output Validator", § "Compatibilità Matrix".

## Descrizione
Pannello diagnostico che mostra la compatibilità Outlook per elemento ed esito globale. Segnala ma non impedisce il lavoro (Principio 5). Click su un warning porta all'elemento.

## Elementi presenti
- **Esito globale**: SAFE / PARTIAL / UNSAFE
- **Icone + testo** (non solo colore):
  - ✔ Compatibile (verde, SAFE)
  - ⚠ Compatibile Parzialmente (giallo, PARTIAL)
  - ✖ Problematico (rosso, UNSAFE)
- **Lista report per elemento**: `{type, code, message, fixHint}`
- **Click warning** → seleziona/centra l'elemento sul canvas

## Interazioni
- Il report si aggiorna all'apertura o su refresh del pannello (real-time non richiesto dai sorgenti).
- Click warning → porta all'elemento (evidenzia bounding box).
- `fixHint` suggerisce la correzione (es. "Sostituisci con colore solido").

## Esempi compatibilità (MASTER § "Esempi Compatibilità")
| Elemento | Stato |
|---|---|
| Rettangolo, Cerchio, Immagine | SAFE (verde) |
| Gradienti, Shadow avanzate | PARTIAL (giallo) |
| Sovrapposizioni complesse, Trasparenze multiple | UNSAFE (rosso) |

## Shortcut collegati
- `P` → Preview per verificare l'output prima dell'export.

## Stato revisione (Fase 3)
**Approvazione formale: CHIUSA (PASS) dopo correzioni.** Dettaglio e firme in `DOCS/REVIEW-LOG.md`.