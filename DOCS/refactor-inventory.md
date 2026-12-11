# Inventario token hardcoded post-refactor — scansione 6.3

**Data:** 2026-12-11 · **Ambito:** CSS sorgente in `app/src/` · **Esito: PASS — 0 occorrenze fuori dai token**

## Perimetro e definizioni

- File CSS in `app/src/` (2): `app/src/main.css` (781 righe) e `app/src/styles/design-tokens.css` (168 righe). `main.css:13` importa `./styles/design-tokens.css`.
- **Fuori token** = file CSS con nome diverso da `design-tokens.css`, cioè solo `app/src/main.css`.
- Esclusi dal perimetro sorgente: CSS di build (`app/dist/_assets/*.css`, `_assets/*.css`) e il file token separato `DOCS/design-tokens.css` (basename escluso; conteggio di controllo in fondo).
- Controlli richiesti (passo 6.3, subset da brief): hex e `rgb/rgba/hsl/hsla` nei CSS fuori token; `!important`; dichiarazioni `z-index` con valore diverso da `var(--z-*)`.

## Comandi eseguiti (evidenza, PowerShell)

```powershell
# File CSS sorgente
Get-ChildItem -LiteralPath "app\src" -Recurse -Filter "*.css"
# -> app\src\main.css ; app\src\styles\design-tokens.css

# Hex fuori token
Get-ChildItem -LiteralPath "app\src" -Recurse -Filter "*.css" |
  Where-Object { $_.Name -ne 'design-tokens.css' } |
  Select-String -Pattern '#[0-9a-fA-F]{3,8}\b' -AllMatches
# -> (0 occorrenze)

# rgb/rgba/hsl/hsla fuori token
Get-ChildItem -LiteralPath "app\src" -Recurse -Filter "*.css" |
  Where-Object { $_.Name -ne 'design-tokens.css' } |
  Select-String -Pattern '\b(rgba?|hsla?)\s*\(' -AllMatches
# -> (0 occorrenze)

# !important in tutti i CSS di app/src (token inclusi)
Get-ChildItem -LiteralPath "app\src" -Recurse -Filter "*.css" |
  Select-String -Pattern '!important' -AllMatches
# -> (0 occorrenze)

# z-index dichiarati fuori token
Select-String -LiteralPath "app\src\main.css" -Pattern 'z-index\s*:'
# -> 5 occorrenze, tutte var(--z-*) (righe in tabella sotto)
```

Conteggio occorrenze (non solo righe) verificato anche con scansione regex Python inline sugli stessi pattern: stessi risultati.

## Inventario

| Valore | File:riga | Esito |
|---|---|---|
| `∅` hex `#…` fuori token (0 occorrenze in `app/src/main.css`) | `app/src/main.css` (intero file) | PASS — nessun hex hardcoded fuori `design-tokens.css` |
| `∅` `rgb()/rgba()/hsl()/hsla()` fuori token (0 occorrenze) | `app/src/main.css` (intero file) | PASS — nessun colore funzionale hardcoded fuori token |
| `∅` `!important` (0 occorrenze in `main.css` e in `design-tokens.css`) | `app/src/main.css`; `app/src/styles/design-tokens.css` | PASS — neppure l'eccezione `prefers-reduced-motion` è usata |
| `z-index: var(--z-10)` | `app/src/main.css:574` | PASS — solo `var(--z-*)` |
| `z-index: var(--z-30)` | `app/src/main.css:586` | PASS — solo `var(--z-*)` |
| `z-index: var(--z-30)` | `app/src/main.css:600` | PASS — solo `var(--z-*)` |
| `z-index: var(--z-40)` | `app/src/main.css:703` | PASS — solo `var(--z-*)` |
| `z-index: var(--z-41)` | `app/src/main.css:736` | PASS — solo `var(--z-*)` |
| `∅` `z-index` non-`var` (numeri/`auto` fuori token: 0 su 5 dichiarazioni) | `app/src/main.css` (intero file) | PASS — zero z-index arbitrari |

**Totale fuori token: 0 valori hardcoded** per hex, `rgb/rgba/hsl/hsla`, `!important` e `z-index` non-`var`. Nessun valore da mappare a un token in questa scansione.

## Controllo positivo (i pattern trovano davvero i valori, dentro i token)

Stessi pattern applicati a `app/src/styles/design-tokens.css`: hex **34 occorrenze** (es. riga 10 `--color-primary-900: #0f172a`), `rgb/rgba/hsl/hsla` **6 occorrenze** (`rgba(15, 23, 42, …)` alle righe 106–108 e 165; `rgba(255, 255, 255, 0.85)` riga 161; `rgba(0, 0, 0, 0.06)` riga 162), `!important` **0**. Le definizioni z-index sono dichiarazioni di token, non usi: `--z-10: 10` … `--z-41: 41` a `design-tokens.css:154-158` (`--z-20` definito ma non usato in `main.css`).

Per trasparenza, fuori perimetro sorgente: `DOCS/design-tokens.css` (167 righe, file token separato non importato da `app/src/main.css`) contiene 60 hex e 3 `rgb/rgba`, 0 `!important`, 0 dichiarazioni `z-index`.

## Limite di questa scansione

Solo i tre controlli del brief (hex/`rgba`, `!important`, `z-index`): non copre altri hardcoded (raggi, ombre, spacing, font) né i restanti controlli 6.3 del piano (CSS orfani, `getComputedStyle`, policy-check), qui non rieseguiti.
