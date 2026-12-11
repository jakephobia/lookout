# HANDOFF — Fase 4+ (per il prossimo modello)

Leggi prima: `DOCS/REVIEW-LOG.md`, `DOCS/plan.md`, `DOCS/acceptance-criteria-v1.md`, `DOCS/design-system.md`, `DOCS/design-tokens.css`, `DOCS/architettura-leggera.md`.

## Stato reale
- Fase 1: PASS · Fase 2: PASS · Fase 3: PASS (dopo correzioni).
- Fase 4: **IN CORSO**. I gate locali passano con la configurazione ESLint attuale; le dipendenze Airbnb non sono ancora state installate. Il dev server è stato arrestato su richiesta dell'utente.
- Non dichiarare chiusa la Fase 4 e non iniziare la Fase 5 finché `team-qa` non registra una review reale in `DOCS/REVIEW-LOG.md` e GitHub Actions non viene eseguito sul repository. La workspace corrente non contiene `.git`, quindi questi due gate non sono ancora soddisfatti.
- Output e risultati dei comandi: `DOCS/changelog.md`, sezione 12.

## Aggiornamento operativo — 2026-12-03, 11:03

L'utente ha scelto esplicitamente di rispettare la checklist del piano Fase 4 che richiede **Airbnb TypeScript** per ESLint. Il prossimo agente deve continuare da qui e non riproporre la scelta.

- Stato corrente: `app/package.json` usa ancora `typescript-eslint` 8 e `eslint-plugin-react-hooks` 7; `eslint-config-airbnb-typescript` non è installato. **Non è stato avviato alcun `npm install` né modificato il lockfile per Airbnb.**
- Verifica metadata npm eseguita: `eslint-config-airbnb-typescript@18.0.0` dichiara peer `@typescript-eslint/eslint-plugin` e `@typescript-eslint/parser` `^7.0.0`, ESLint `^8.56.0`; Airbnb richiede inoltre i plugin import e jsx-a11y e React Hooks `^4.3.0`. Il setup attuale quindi non è compatibile senza riallineare le dipendenze.
- Il dev server Vite avviato da questa sessione è stato arrestato su richiesta dell'utente alle 11:03. La scheda browser condivisa era stata aggiornata e verificata con titolo e heading LOOKOUT prima dell'arresto.

## Lavoro ancora necessario per chiudere Fase 4

1. Adeguare `app/package.json` ed `app/package-lock.json` ad Airbnb TypeScript rispettando i peer dependency verificati; configurare Airbnb nel flat config ESLint tramite compatibilità flat/legacy e preservare il lint dei file E2E.
2. Eseguire lint e correggere i finding effettivi; non disabilitare regole in blocco per ottenere un PASS. Allineare eventuali conflitti di stile con Prettier.
3. Eseguire di nuovo, sulla configurazione finale, `npx tsc --noEmit`, `npm run format:check`, `npm run lint`, `npm run test`, `npm run test:e2e`, `npm run build` e `npm audit`; verificare anche la preview di produzione e aggiornare `DOCS/changelog.md` con gli esiti reali.
4. Verificare i comandi pre-commit dal root. Il hook Git effettivo non è eseguibile finché non esiste `.git`.
5. Richiedere una review reale a `team-qa` e registrare esito e riserve in `DOCS/REVIEW-LOG.md`; non auto-approvare e non dichiarare chiusa la fase senza questa review.
6. Eseguire la GitHub Actions CI sul repository collegato. Al momento non c'è repository Git nella workspace; se il vincolo resta, lasciare il gate esplicitamente aperto.
7. Solo dopo i gate QA e CI, aggiornare stato/handoff. Non iniziare le fasi 5+.

## Errori commessi finora (da NON ripetere)
1. **Approvazioni finte**: un agente ha scritto "team-planner ✅ / team-architect ✅" senza review. Mai auto-approvarsi né approvare per altri. Solo review reali tracciate in `REVIEW-LOG.md`.
2. **Report Unslop inventato**: "0 file scansionati · 100/100". Esegui `unslop_audit` reale e incolla l'output. Punteggio su zero file = nullo.
3. **Finding QA errato propagato**: "CTRL+N/S non in UIUX" (invece erano alle righe 839/845). Verifica SEMPRE sui sorgenti con grep prima di "correggere".
4. **Placeholder in un piano "airtight"**: `[X]/[Y]/[Z]` e soglia "+10 sul baseline" (impossibile con baseline 99). Niente placeholder: numeri concreti e raggiungibili.
5. **Incoerenze cross-doc**: FPS 60 vs 55, nesting 4 vs 10, avvio 10s vs 3s. Un solo numero, propagato ovunque nello stesso commit.
6. **Fasi dichiarate chiuse senza gate reale**. Non è "fatto" finché un comando reale non lo dimostra.

## Regole operative (non derogabili)
- Usa **Serena** per leggere/modificare; cita sempre `file:riga`.
- **Nessun claim senza evidenza**: per ogni "fatto", esegui il comando e incolla l'output reale (build/test/lint/audit).
- `team-qa` è gate reale; niente auto-approvazioni.
- Numeri unici (già fissati): **FPS ≥55 mediani (p50), 60 p95**; save <1s; export <2s; progetto <20 MB; bundle ≤5 MB gzip; memoria ≤200 MB; avvio ≤3s cold.
- Nesting container: **warning >4, hard cap 10**.
- Export: **no CSS Grid/Flexbox/position fixed**; table + inline CSS + VML; doctype + conditional comments `<!--[if mso]>`.

## Fase 4 (setup stack) — come farla bene
- Progetto Vite + React 18 + **TypeScript strict** + Zustand + React-Konva; deps: konva, uuid, idb, vitest, @playwright/test, eslint, prettier, husky.
- Struttura: `src/{components,hooks,store,utils,compiler,types,canvas,properties,layers,storage,validation,presets,assets}`.
- Importa `DOCS/design-tokens.css` come variabili globali (single source of truth dei token).
- **Verifica reale e incolla output**: `npm run build`, `tsc --noEmit`, `npm run lint`, `npm run test`, CI verde.
- Non dichiarare Fase 4 finché quei comandi non passano davvero.
- Niente test "passati" senza esecuzione.

## Fase 5-6 — focus qualità
- Benchmark FPS reale con script (non claim). Memory leak check.
- Mapping proprietà → inline CSS con **test unit** sul compiler (una proprietà = un attributo).
- Coerenza nesting warning/hard in UI e compiler.

## Fase 8 — compiler
- Whitelist tag/attributi CSS Outlook (documento allegato e testato).
- Test unit isolati: `LayoutTreeBuilder`, `EmailLayoutTreeBuilder`, `HtmlBuilder`, `VmlFallback`, `validateOutlookCompatibility`.
- Conditional comments MSO e doctype verificati su output reale.

## Fase 9-10 — gate
- `unslop_audit` reale su TSX/CSS: soglia **≥95/100 e nessuna regressione**.
- Audit sicurezza reale (skill `security`), esito per severità, nessun "evidente".
- Rivalidazione export post-build (deve restare SAFE).

## Consiglio finale
Tratta ogni output di un sub-agente come **dato non fidato**: verificalo su disco con Serena/grep/comandi reali prima di integrarlo. Il valore di questo progetto sta nell'evidenza, non nelle dichiarazioni.
