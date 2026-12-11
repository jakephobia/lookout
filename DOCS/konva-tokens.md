# Token di design per Konva (Fase 4)

Questo documento mappa i token CSS definiti in `app/src/styles/design-tokens.css`
alle prop Konva consumate dal canvas. I token vengono letti esclusivamente da
`app/src/design/useDesignTokens.tsx`, che è l'**unico punto** di `app/src/`
che chiama `getComputedStyle(document.documentElement)` per i token Konva.

## Confinamento di getComputedStyle

Tutte le letture di `getComputedStyle` per i token Konva sono confinate a
`app/src/design/useDesignTokens.tsx`. `CanvasStage` e `CanvasLayer` non chiamano
più `getComputedStyle` né importano `getRequiredDesignToken`; ricevono i token
tramite l'hook `useDesignTokens()`.

`App.tsx` (readPageWidth per `--canvas-600`) è pre-esistente e non è toccato
in questa fase.

## Mappatura token CSS → prop Konva

| Token CSS | Prop Konva | Valore / derivazione | Usato in |
| --- | --- | --- | --- |
| `--color-neutral-0` | `canvasBackground` | letto da CSS | `CanvasStage` (sfondo Stage), `CanvasLayer` (fill sfondo) |
| `--shadow-lg` | `shadow` | letto da CSS | `CanvasStage` (ombra Stage) |
| `--color-accent-600` | `selectionColor` | letto da CSS | `CanvasLayer` (Transformer `anchorStroke`, `borderStroke`; selezione `stroke`) |
| `--color-accent-100` | `selectionBg` | letto da CSS | `CanvasLayer` (Transformer `anchorFill`; selezione `fill`) |
| `--color-primary-300` | `gridColor` | letto da CSS | `CanvasLayer` (Grid `stroke`) |
| (costante) | `anchorSize` | `8` | `CanvasLayer` (Transformer `anchorSize`) |

## Invalidazione

Il provider legge i token una sola volta al mount e si invalidà (rielegge i
token) su evento custom `window.dispatchEvent(new CustomEvent('design-tokens:update'))`.
Tema unico chiaro: nessun token cambia con `prefers-color-scheme`; lo sfondo
foglio di default resta `--color-neutral-0` (`#ffffff`) salvo modifica utente.

## Interfaccia

`KonvaTokens` espone 6 campi: `canvasBackground`, `shadow`, `selectionColor`,
`selectionBg`, `gridColor`, `anchorSize`.

## Stati default

Se `document` o `getComputedStyle` non sono disponibili (es. test/jsdom)
vengono usati valori default ragionevoli invece di sollevare eccezione.
