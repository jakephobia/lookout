# Wireframe 01 — Schermata Iniziale

> Fonte: UIUX § "Schermata Iniziale", § "Nuovo Progetto".

## Descrizione
All'apertura dell'app l'utente vede una schermata minimale con tre azioni: **Nuovo Progetto**, **Apri Progetto**, **Progetti Recenti**. Obiettivo: iniziare a progettare entro 10 secondi (Principio 1).

## Elementi presenti
- Titolo app: `LOOKOUT`
- Pulsante **Nuovo Progetto** (azione primaria)
- Pulsante **Apri Progetto**
- Pulsante **Progetti Recenti** (lista ultimi `.maildesigner`)
- Dialog **Nuovo Progetto** (sovrapposto):
  - Campo `Nome Progetto`
  - `Larghezza Pagina`: 600 / 650 / 700 / 750 / 800 / Custom
  - Toggle `Modalità Safe Outlook` (☑ Attiva)
  - Pulsante `CREA`

## Interazioni
- Click **Nuovo Progetto** → apre dialog → `CREA` genera il progetto vuoto e apre il layout principale.
- Click **Apri Progetto** → selezione file `.maildesigner`.
- Click **Progetti Recenti** → apre elenco progetti recenti.
- Toggle Safe Outlook: attiva/disattiva il Safe Outlook Validator.

## Shortcut collegati
- `CTRL+N` → Nuovo progetto (apre dialog).

## Stato revisione (Fase 3)
**Approvazione formale: CHIUSA (PASS) dopo correzioni.** Dettaglio e firme in `DOCS/REVIEW-LOG.md`.