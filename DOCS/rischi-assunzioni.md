# Rischi e Assunzioni — LOOKOUT V1

Fonte: requisiti estratti da `DOCS/lookout_MASTER.md`, `DOCS/lookout_TECH.md`, `DOCS/lookout_UIUX.md`.

---

## Rischi (≥5 con mitigazione esplicita)

### R-1 — Output HTML non renderizzato correttamente in Outlook

**Descrizione:** Il motore di rendering di Outlook (Word engine per desktop) non supporta CSS moderno. Un errore nella conversione Table Layout / Inline CSS / VML potrebbe produrre email rotte.

**Impatto:** Alto — l'output non è utilizzabile nello scenario target.

**Probabilità:** Media.

**Mitigazione:** Implementare il Safe Outlook Validator prima dell'export; esportare solo Table Layout, Inline CSS e VML consentiti; testare l'export in un ambiente Outlook di test (desktop, web, mobile) prima del rilascio V1.

**Owner:** team-backend (compilatore) con supporto team-frontend (preview/export).

---

### R-2 — Prestazioni canvas insufficienti con 100+ elementi

**Descrizione:** Il canvas React-Konva potrebbe scendere sotto i 60 FPS target con 100+ elementi simultanei, rendendo l'editor inutilizzabile.

**Impatto:** Alto — degrada l'esperienza Canva-like attesa.

**Probabilità:** Media.

**Mitigazione:** Benchmark automatizzato su 100 elementi per 30s (target ≥55 FPS mediani); ottimizzazione React-Konva (strati, memoizzazione); detection di memory leak; test di prestazione prima di chiudere la fase canvas.

**Owner:** team-frontend.

---

### R-3 — Corruzione o perdita del progetto salvato (.maildesigner JSON)

**Descrizione:** Problemi di persistenza su IndexedDB/LocalStorage o conflitti multi-tab potrebbero corrompere o perdere i progetti degli utenti.

**Impatto:** Alto — perdita di dati utente.

**Probabilità:** Bassa-Media.

**Mitigazione:** Schema versionato con migrazioni idb; lock concorrenza via BroadcastChannel; autosave ogni 30 secondi o dirty flag (soglia 500 caratteri/proprietà modificate — *scelta implementativa da ADR, non requisito sorgente*); test di ricaricabilità del progetto salvato; fallback atomico LocalStorage.

**Owner:** team-data.

---

### R-4 — Dimensione progetto oltre il limite di 20 MB

**Descrizione:** Progetti con molte immagini incorporate potrebbero superare il limite di memoria dichiarato (< 20 MB), causando rallentamenti o crash.

**Impatto:** Medio — degrado prestazionale su progetti grandi.

**Probabilità:** Media.

**Mitigazione:** Asset library deduplicata per hash SHA-256 (*scelta implementativa da ADR-009, non requisito sorgente*); cleanup asset orfani; monitoraggio dimensione progetto; limite di dimensione con avviso UI.

**Owner:** team-data.

---

### R-5 — Safe Outlook Validator genera falsi positivi/negativi

**Descrizione:** Il validatore potrebbe segnalare elementi sicuri come problematici (falso positivo) o viceversa (falso negativo), minando la fiducia nello strumento.

**Impatto:** Medio — riduce utilità del pannello diagnostico.

**Probabilità:** Media.

**Mitigazione:** Matrice di compatibilità definita (SAFE: testo, immagini, bordi, tabelle; PARTIAL: gradienti, ombre; UNSAFE: overlay multipli, trasparenze complesse); output per elemento `{type, code, message, fixHint}`; test di validazione su casi noti prima del rilascio.

**Owner:** team-backend.

---

### R-6 — Annidamento container oltre il limite consigliato

**Descrizione:** Gli utenti potrebbero annidare container oltre il limite. I sorgenti (`lookout_TECH.md`) consigliano max 10 livelli; per compatibilità Outlook si applica come [DECISIONE] ADR-006: warning UI oltre 4 livelli, hard cap 10.

**Impatto:** Medio — output HTML potenzialmente problematico.

**Probabilità:** Bassa.

**Mitigazione:** Warning UI quando l'annidamento supera 4 livelli; hard cap tecnico a 10 livelli (ADR-006); documentazione del comportamento.

**Owner:** team-frontend.

---

## Assumption Register (ipotesi da validare)

| ID | Assunzione | Area | Da validare con | Priorità |
|---|---|---|---|---|
| A-1 | React 18 + TypeScript strict + Vite è lo stack definitivo accettato dal CTO | Stack | team-architect | Alta |
| A-2 | React-Konva è sufficiente per drag&drop, zoom, pan, rotazione, ridimensionamento con 100+ elementi | Canvas | team-architect | Alta |
| A-3 | Zustand è adeguato per la gestione dello stato dell'editor e undo/redo (Command Pattern, 100 operazioni) | State | team-architect | Alta |
| A-4 | IndexedDB con fallback LocalStorage soddisfa i requisiti di persistenza e autosave | Storage | team-data | Alta |
| A-5 | Il formato `.maildesigner` JSON con schema (Metadata, Page Settings, Layers, Assets, Elements, Presets) è sufficiente per V1 | Dati | team-architect | Alta |
| A-6 | Table Layout + Inline CSS + VML producono output accettabile su Outlook Desktop, Outlook Web e Mobile | Compiler | team-backend + team-qa | Alta |
| A-7 | La preview simulata Outlook (iframe con CSS Outlook-specifico) è rappresentativa sufficiente per V1 | Preview | team-frontend | Media |
| A-8 | L'annidamento massimo di 4 livelli per container con warning UI è accettabile per gli utenti target | UX | team-uiux | Media |
| A-9 | Il salvataggio in < 1 secondo e export in < 2 secondi sono raggiungibili sull'hardware target dichiarato | Performance | team-qa | Alta |
| A-10 | Nessuna integrazione SMTP/Exchange/campagne è richiesta per V1 (conferma dal business) | Scope | CTO | Alta |
