# DESIGN SYSTEM — LOOKOUT V1

> Fase 3 — Design System e Wireframe UI/UX
> Fonte dei requisiti: `DOCS/lookout_MASTER.md`, `DOCS/lookout_TECH.md`, `DOCS/lookout_UIUX.md`.
> Ogni token marcato **[SORGENTE]** deriva direttamente dai documenti soprastanti.
> Ogni token marcato **[DECISIONE]** è una scelta di design del UI/UX Designer (non presente nei sorgenti) e va validata in approvazione.

---

## 0. Principi di design (da UIUX § "Design Principles")

1. Si inizia a progettare entro 10 secondi dall'apertura.
2. Ogni funzione importante è raggiungibile in massimo 2 click.
3. La selezione mostra immediatamente tutte le proprietà modificabili.
4. Feedback visivo costante.
5. Le limitazioni Outlook segnalano ma non impediscono il lavoro.

Archetipo di coerenza usato per il controllo Unslop: **Linear Precision** (editor professionale, tool-based, alta densità controllata).

---

## 1. Colori

> Policy tema: **single-theme LIGHT** in V1 **[DECISIONE]** (nessun dark theme).

### 1.1 Palette primaria **[DECISIONE]**
Neutri freddi + accento blu affidabile (coerente con un prodotto "ufficio/email").

| Token | Valore | Uso |
|---|---|---|
| `--color-primary-900` | `#0F172A` | Testo primario, header |
| `--color-primary-700` | `#1E293B` | Testo secondario |
| `--color-primary-500` | `#334155` | Icone, bordi forti |
| `--color-primary-200` | `#CBD5E1` | Bordi, divisori |
| `--color-primary-300` | `#94A3B8` | Thumb scrollbar |
| `--color-primary-100` | `#E2E8F0` | Superfici pannelli |
| `--color-primary-50`  | `#F8FAFC` | Sfondo app |
| `--color-accent-100`  | `#DBEAFE` | Superficie azzurra leggera |
| `--color-accent-600`  | `#2563EB` | Azione primaria, selezione |
| `--color-accent-500`  | `#3B82F6` | Hover azione primaria |

### 1.2 Palette secondaria **[DECISIONE]**
Per stati informativi e accenti non-azione.

| Token | Valore | Uso |
|---|---|---|
| `--color-secondary-500` | `#0EA5E9` | Link, info |
| `--color-secondary-100` | `#E0F2FE` | Sfondo info |
| `--color-neutral-0`    | `#FFFFFF` | Superfici pure |
| `--color-neutral-900`  | `#111827` | Testo su chiaro |

### 1.3 Guide di allineamento **[SORGENTE (viola Canva) / DECISIONE (esadecimali)]**
Colore: **Viola Canva**.

| Token | Valore | Uso |
|---|---|---|
| `--guide-alignment` | `#A855F7` | Smart guide allineamento verticale/orizzontale |
| `--guide-center`    | `#C084FC` | Guide centro canvas/oggetto |
| `--guide-distance`  | `#9333EA` | Etichette distanza (es. "20px") |

> Nota: il valore esatto esadecimale è **[DECISIONE]**; la fonte impone solo "Viola Canva".

### 1.4 Stati Safe Outlook **[SORGENTE (semantica SAFE/PARTIAL/UNSAFE) / DECISIONE (valori esadecimali)]**

| Token | Valore | Stato | Significato (sorgente) |
|---|---|---|---|
| `--safe-green`  | `#22C55E` | **SAFE** / ✔ Compatibile | Compatibilità completa |
| `--safe-green-bg` | `#DCFCE7` | sfondo SAFE | |
| `--safe-yellow` | `#EAB308` | **PARTIAL** / ⚠ Compatibile Parzialmente | Compatibilità parziale |
| `--safe-yellow-bg` | `#FEF9C3` | sfondo PARTIAL | |
| `--safe-red`    | `#EF4444` | **UNSAFE** / ✖ Problematico | Possibili problemi |
| `--safe-red-bg` | `#FEE2E2` | sfondo UNSAFE | |

### 1.5 Stati funzionali **[DECISIONE]**

| Token | Valore | Uso |
|---|---|---|
| `--state-hover`  | `#F1F5F9` | Hover generico |
| `--state-focus`  | `#2563EB` | Outline focus (2px) |
| `--state-disabled` | `#94A3B8` | Testo/icone disabilitati |
| `--state-error`  | `#DC2626` | Errori form |
| `--state-warning`| `#D97706` | Avvisi non bloccanti |

---

## 2. Tipografia

### 2.1 Font whitelist per output email **[SORGENTE — MASTER § "Sistema Testo", TECH, brief]**
Font primari selezionabili SOLO tra questi (massima compatibilità Outlook). Le famiglie di fallback nei token (es. Helvetica, Carlito, Geneva, Times) servono solo al rendering e non sono selezionabili:

`Arial`, `Calibri`, `Verdana`, `Tahoma`, `Georgia`, `Trebuchet MS`, `Times New Roman`

| Token | Valore |
|---|---|
| `--font-email-1` | `Arial, Helvetica, sans-serif` |
| `--font-email-2` | `Calibri, Carlito, sans-serif` |
| `--font-email-3` | `Verdana, Geneva, sans-serif` |
| `--font-email-4` | `Tahoma, Verdana, sans-serif` |
| `--font-email-5` | `Georgia, 'Times New Roman', serif` |
| `--font-email-6` | `'Trebuchet MS', Tahoma, sans-serif` |
| `--font-email-7` | `'Times New Roman', Times, serif` |

### 2.2 Font interfaccia (chrome editor) **[DECISIONE]**
L'UI dell'editor (menu, pannelli, toolbar) usa un font di sistema; NON è soggetto alla whitelist perché non finisce nell'HTML esportato.

| Token | Valore |
|---|---|
| `--font-ui` | `Inter, 'Segoe UI', system-ui, -apple-system, sans-serif` |
| `--font-mono` | `'JetBrains Mono', 'Cascadia Code', Consolas, monospace` |

### 2.3 Scala tipografica UI **[DECISIONE]**

| Token | Size | Weight | Uso |
|---|---|---|---|
| `--text-xs`   | 11px | 500 | Label pannelli, badge |
| `--text-sm`   | 12px | 400/500 | Testo secondario |
| `--text-base` | 14px | 400 | Testo base UI |
| `--text-md`   | 16px | 500 | Titoli sezione |
| `--text-lg`   | 20px | 600 | Titoli pannello |
| `--text-xl`   | 28px | 700 | Schermata iniziale |

### 2.4 Proprietà testo supportate (elementi email) **[SORGENTE — MASTER § "Sistema Testo", UIUX § "Proprietà Testo"]**
- Formattazione: Bold, Italic, Underline, Strike, Uppercase
- `font-size`, `line-height`, `letter-spacing`
- Allineamento: Left, Center, Right, Justify

---

## 3. Spacing scale **[DECISIONE]**
Base 4px, allineata allo snap grid 5/10/20px della sorgente.

| Token | Valore |
|---|---|
| `--space-1` | 4px |
| `--space-2` | 8px |
| `--space-3` | 12px |
| `--space-4` | 16px |
| `--space-5` | 20px |
| `--space-6` | 24px |
| `--space-8` | 32px |
| `--space-10` | 40px |
| `--space-12` | 48px |
| `--space-16` | 64px |

---

## 4. Border radius **[SORGENTE (proprietà) / DECISIONE (valori)]**
Configurabile **uniforme** oppure **per angolo** (Top Left, Top Right, Bottom Left, Bottom Right).

| Token | Valore | Uso |
|---|---|---|
| `--radius-none` | 0px | |
| `--radius-sm`   | 2px | |
| `--radius-md`   | 4px | default UI |
| `--radius-lg`   | 8px | card |
| `--radius-xl`   | 12px | pannelli |
| `--radius-pill` | 9999px | badge/CTA |

> Il valore per-elemento è libero (0– illimitato) e mappato a `border-radius` inline nell'export; per Outlook Desktop i bordi arrotondati passano da **VML fallback** (TECH § "Button Renderer", ADR-008).

---

## 5. Bordi **[SORGENTE — MASTER § "Bordi", "Spessore Bordo", UIUX § "Border Panel"]**

### 5.1 Stili
`none` · `solid` · `dashed` · `dotted`

| Token | Valore |
|---|---|
| `--border-style-none` | none |
| `--border-style-solid` | solid |
| `--border-style-dashed` | dashed |
| `--border-style-dotted` | dotted |

### 5.2 Spessore
Range **0 – 20 px** (per elemento).

| Token | Valore |
|---|---|
| `--border-width-0` | 0px |
| `--border-width-1` | 1px |
| `--border-width-2` | 2px |
| `--border-width-4` | 4px |
| `--border-width-8` | 8px |
| `--border-width-max` | 20px |

---

## 6. Ombre **[SORGENTE (parametri) / DECISIONE (valori)]**
Parametri: **offset X, offset Y, blur, spread, colore**.

| Token | offset X | offset Y | blur | spread | colore |
|---|---|---|---|---|---|
| `--shadow-sm` | 0 | 1px | 2px | 0 | `rgba(15,23,42,.12)` |
| `--shadow-md` | 0 | 4px | 8px | 0 | `rgba(15,23,42,.16)` |
| `--shadow-lg` | 0 | 12px | 24px | 0 | `rgba(15,23,42,.20)` |

> Nell'export le ombre sono **PARTIAL** (giallo): Outlook Desktop non supporta `box-shadow`; il compiler usa VML/immagine di fallback (TECH § "Compatibilità Matrix").

---

## 7. Layout — larghezze canvas **[SORGENTE — MASTER § "Canvas", UIUX § "Area Sicura", "Nuovo Progetto"]**

Preset larghezza pagina:

| Token | Valore |
|---|---|
| `--canvas-600` | 600px (default) |
| `--canvas-650` | 650px |
| `--canvas-700` | 700px |
| `--canvas-750` | 750px |
| `--canvas-800` | 800px |
| `--canvas-custom` | valore libero |

Area sicura centrata; larghezza visualizzata = larghezza pagina (es. 600px).

---

## 8. Snap grid **[SORGENTE — MASTER § "Snap Grid", TECH § "Snap Engine"]**

| Token | Valore |
|---|---|
| `--snap-none` | none (off) |
| `--snap-5`  | 5px |
| `--snap-10` | 10px |
| `--snap-20` | 20px |

Attivabile/disattivabile (toolbar "Grid", shortcut **G**).

---

## 9. Zoom levels **[SORGENTE — UIUX § "Zoom"]**

| Token | Valore |
|---|---|
| `--zoom-25`  | 25% |
| `--zoom-50`  | 50% |
| `--zoom-75`  | 75% |
| `--zoom-100` | 100% (default) |
| `--zoom-125` | 125% |
| `--zoom-150` | 150% |
| `--zoom-200` | 200% |

---

## 10. Accessibilità (WCAG 2.1 AA) **[DECISIONE, vincolo NFR da architettura-leggera §11]**

- Contrasto testo: minimo 4.5:1 (AA) per testo normale; 3:1 per testo grande.
- Focus visibile: outline 2px `--state-focus` su tutti gli elementi interattivi.
- Touch/click target: minimo 32×32px (UI desktop densa), 44×44px per azioni primarie.
- Tastiera: tutti gli shortcut documentati (vedi §11) + navigazione pannelli con Tab.
- Non solo colore: gli stati Safe Outlook usano anche icona (✔ / ⚠ / ✖) e testo.
- `prefers-reduced-motion`: guide e transizioni disattivate.

---

## 11. Shortcut keyboard **[SORGENTE — UIUX § "Shortcut Keyboard", TECH § "Keyboard Shortcuts"]**

| Shortcut | Azione |
|---|---|
| CTRL+N | Nuovo progetto |
| CTRL+S | Salva |
| CTRL+Z | Undo |
| CTRL+Y | Redo |
| CTRL+D | Duplica |
| DELETE | Elimina |
| SPACE | Pan (drag canvas) |
| G | Attiva/disattiva Grid |
| W | Wireframe mode |
| P | Preview |

---

## 12. Mappatura token → inline CSS Outlook-safe (handoff)
Ogni token usato in un elemento mappa 1:1 a proprietà inline nell'export (nessuna classe CSS esterna):
`fill→background-color`, `stroke→border`, `strokeWidth→border-width`, `borderStyle→border-style`, `radius→border-radius`, `opacity→opacity`, `shadow→box-shadow (PARTIAL)`, `font-family→font-family`, ecc.
Vincoli export: **no CSS Grid, no Flexbox, no position fixed/absolute complesso**; solo Table Layout, Inline CSS, VML dove necessario.

---

## Stato revisione (Fase 3)

**Approvazione formale: CHIUSA (PASS) dopo correzioni.** Dettaglio e firme in `DOCS/REVIEW-LOG.md`.