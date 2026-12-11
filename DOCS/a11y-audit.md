# Audit accessibilità — Fase 4

**Data:** 2026-12-11
**Ambito:** token CSS→Konva (`useDesignTokens`) + superfici principali della shell editor.

## Esito sintetico

| Controllo | Esito |
| --- | --- |
| axe-core (WCAG 2.0/2.1 A+AA) su shell editor | **PASS** (0 violazioni `serious`/`critical`) |
| Focus trap — Help popover | **PASS** |
| Focus trap — Asset drawer | **PASS** |
| Focus trap — Dialog "Impostazioni pagina" | **PASS** |
| `tsc --noEmit` (sorgente) | **PASS** |
| `vitest run src` | **PASS** (363 test) |
| `guard-untouchable.mjs` | **PASS** |
| `policy-check.mjs` | **PASS** |
| `npm run lint` (repo intero) | **BLOCCATO da CRLF preesistente** (env Windows/OneDrive), non dal codice |

Spec: `app/e2e/a11y.spec.ts`, `app/e2e/modal-focus-trap.spec.ts`.

## Percorsi tastiera verificati (code + test)

- **Dialog** (`app/src/components/Dialog.tsx`): `role="dialog"`, `aria-modal="true"`,
  focus al primo focusabile all'apertura, Tab/Shift+Tab ciclici, Esc chiude,
  focus ripristinato sul trigger. Verificato a viewport desktop (drawer chiuso).
- **Asset drawer** (`app/src/components/AssetDrawer.tsx`): dialog modale, focus trap,
  Esc/backdrop chiudono, focus ripristinato sul toggle `shell-toggle-assets`.
- **Help popover** (`app/src/components/HelpPopover.tsx`): dialog non modale
  (`aria-modal=false`), focus sul pulsante chiudi all'apertura, Esc chiude,
  focus ripristinato sul trigger "Scorciatoie da tastiera".
- **Export preview** (`app/src/components/ExportPreviewModal.tsx`): focus trap
  coerente (Tab ciclici, Esc chiude, ripristino focus) implementato nel componente;
  non coperto da test e2e dedicato (flusso di export da aprire).

## Violazioni axe trovate e corrette

Il primo run di `a11y.spec.ts` ha rilevato violazioni `serious` reali, poi corrette:

1. **color-contrast** — CTA primaria bianco su `#3b82f6` (3.67:1).
   Fix: `.lookout-topbar-button-primary` e CTA di `ExportPanel` passano a
   `--color-accent-600` (#2563eb, contrasto ≥ 4.5:1).
2. **color-contrast** — toggle rail attivo `#2563eb` su `#dbeafe` (4.23:1).
   Fix: testo attivo rail a `--color-primary-900` su `--color-accent-100`.
3. **color-contrast** — etichetta z-index `#858d99` su bianco (3.35:1).
   Fix: `LayersPanel` usa `--color-primary-700` senza `opacity: 0.6`.
4. **label-content-name-mismatch** — toggle drawer: `aria-label` non conteneva il
   testo visibile. Fix: `aria-label` = testo visibile ("Nascondi strumenti"/
   "Strumenti").

Nessuna violazione soppressa o filtrata: le regole axe restano attive in `a11y.spec.ts`.

## Riserve / rischi residui

- **Drawer aperto + Esc a desktop**: **RISOLTO**. L'handler Escape della shell
  cede il passo al Dialog (`pageSettingsOpen`): il 1° Esc chiude il Dialog
  lasciando il drawer, il 2° Esc chiude il drawer. Regressione coperta da
  `app/e2e/modal-focus-trap.spec.ts`.
- **ExportPreviewModal**: focus trap implementato ma senza e2e dedicato.
- **Lint repo**: i 3749 errori `linebreak-style` CRLF sono preesistenti
  (checkout Windows/OneDrive). Lint sui soli file toccati (regola CRLF esclusa) è verde.
- **`npm run typecheck`**: il secondo passo `tsc -p tsconfig.e2e.json` fallisce
  perché `tsconfig.e2e.json` è assente (preesistente, non introdotto qui);
  `tsc --noEmit` sul sorgente passa.

**Firma:** esito prodotto dalla verifica diretta (CTO) con test eseguiti su disco.
