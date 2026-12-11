# FLUSSI UTENTE — LOOKOUT V1

> Fase 3 — Flusso principale in 8 step.
> Fonte: UIUX § "UX Workflow Principale" (Step 1→8), integrato con MASTER/TECH/brief.
> Principio guida: "Massima libertà durante la progettazione, massima sicurezza durante l'esportazione."

## Panoramica

```text
Step 1 Creazione progetto → Step 2 Inserimento layout → Step 3 Inserimento contenuti
→ Step 4 Formattazione → Step 5 Controllo Safe Outlook → Step 6 Preview
→ Step 7 Export HTML → Step 8 Incolla in Outlook
```

---

## Step 1 — Creazione progetto
**Cosa fa l'utente:** apre l'app, clicca **Nuovo Progetto**, inserisce nome, sceglie larghezza pagina (600/650/700/750/800/custom), attiva/disattiva Safe Outlook, clicca **CREA**.
**UI coinvolta:** Schermata iniziale + dialog Nuovo Progetto (wireframe 01).
**Output:** progetto vuoto `.maildesigner` (JSON) aperto nel layout principale.
**Criterio di accettazione:** creazione con nome + larghezza + toggle Safe Outlook (acceptance §2).

## Step 2 — Inserimento layout
**Cosa fa l'utente:** trascina dalla **Toolbox** le forme/container che definiscono la struttura (rettangoli, container annidati).
**UI coinvolta:** Toolbox (wireframe 03), Canvas (wireframe 02).
**Output:** struttura di container e forme sul canvas.
**Criterio:** drag&drop dalla Toolbox al Canvas (acceptance §3); container annidati (acceptance §5).

## Step 3 — Inserimento contenuti
**Cosa fa l'utente:** aggiunge testo, immagini, pulsanti CTA, divider, spacer nei container.
**UI coinvolta:** Toolbox categorie Testo/Media/Email, Asset Library.
**Output:** contenuti popolati dentro i container.
**Criterio:** categorie disponibili + elementi configurabili (acceptance §4).

## Step 4 — Formattazione
**Cosa fa l'utente:** seleziona ogni elemento e ne modifica le proprietà nel **Pannello Proprietà** (Design/Layout/Effects/Advanced): font, colori, bordi, radius, ombre, allineamento.
**UI coinvolta:** Pannello Proprietà (wireframe 04).
**Output:** stile applicato; mappato 1:1 a inline CSS Outlook-safe.
**Criterio:** proprietà Design/Layout/Effects/Advanced per ogni elemento (acceptance §4).

## Step 5 — Controllo Safe Outlook
**Cosa fa l'utente:** apre il **Safe Outlook Panel**, controlla esito globale (SAFE/PARTIAL/UNSAFE) e i warning per elemento; clicca un warning per essere portato all'elemento.
**UI coinvolta:** Safe Outlook Panel (wireframe 06).
**Output:** report `{type, code, message, fixHint}` + esito globale.
**Criterio:** validator SAFE/PARTIAL/UNSAFE + report per elemento (acceptance §8).

## Step 6 — Preview
**Cosa fa l'utente:** apre la **Preview** per confrontare editor e resa Outlook simulata.
**UI coinvolta:** toolbar Preview, modalità Editor | Preview affiancati; preview Outlook simulato (iframe).
**Output:** anteprima fedele dell'HTML Outlook.
**Criterio:** preview editor + preview Outlook simulato (acceptance §9).

## Step 7 — Export HTML
**Cosa fa l'utente:** apre **Export Dialog**, genera l'HTML, lo salva come `.html` o lo copia negli appunti.
**UI coinvolta:** Export Dialog (Esporta HTML / Copia HTML / Salva HTML / Annulla).
**Output:** HTML Outlook-safe (doctype HTML5 + conditional comments `<!--[if mso]>`, table layout, inline CSS, VML dove necessario) + messaggio "HTML copiato negli appunti".
**Criterio:** export senza Grid/Flexbox/Position Fixed; doctype + conditional comments; copia appunti (acceptance §7).

## Step 8 — Incolla in Outlook
**Cosa fa l'utente:** incolla il codice HTML nel client di posta Outlook (Desktop / Web / M365).
**UI coinvolta:** client Outlook esterno.
**Output:** email renderizzata correttamente nell'ecosistema Outlook.
**Criterio:** export HTML apribile in Outlook senza rotture (acceptance §7 + matrice compatibilità TECH).

---

## Stato revisione (Fase 3)

**Approvazione formale: CHIUSA (PASS) dopo correzioni.** Dettaglio e firme in `DOCS/REVIEW-LOG.md`.