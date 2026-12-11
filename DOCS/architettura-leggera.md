# Architettura Leggera — LOOKOUT

> Documento derivato da: `lookout_MASTER.md`, `lookout_TECH.md`, `lookout_UIUX.md`, `plan.md`  
> Principio guida: **"Massima libertà durante la progettazione, massima sicurezza durante l'esportazione"**

---

## 1. Contesto e Obiettivi

Editor visuale **Canva-like** per email compatibili con Outlook (Desktop, Web, Microsoft 365).  
Output: file `.maildesigner` (JSON) + export HTML table-based / copia appunti.  
Nessun invio email, SMTP, campagne, multi-utente (V1).

**Utenti target**: amministrativi (primario), marketing, web designer, utenti M365.

---

## 2. Vincoli e Assunzioni

| Vincolo | Dettaglio |
|---------|-----------|
| **Output HTML** | Solo Table Layout, Inline CSS, VML dove necessario. **Vietati**: CSS Grid, Flexbox, `position: fixed/absolute` complesso. |
| **Canvas** | React-Konva, 100+ elementi simultanei, target **≥55 FPS mediani (p50); 60 FPS p95** per 30s. |
| **Persistenza** | IndexedDB primario, LocalStorage fallback atomico. Progetto **< 20 MB**. |
| **Salvataggio** | Autosave 30s **o** dirty flag + soglia 500 caratteri/proprietà modificate *(scelta implementativa, non requisito sorgente)*. **< 1s**. |
| **Export** | **< 2s**. HTML5 doctype + conditional comments `<!--[if mso]>` per VML. |
| **Container annidamento** | Warning UI oltre **4** livelli; hard cap **10** livelli. |
| **Undo/Redo** | Command Pattern, stack profondità **≥100** operazioni. |

---

## 3. Stile Architetturale Scelto

**Monolite modulare a 3 livelli** (layered), single-page React, zero backend.  
Ogni livello ha responsabilità singola e confini espliciti. Nessun microservizio.

```mermaid
graph TD
    UI[UI Layer<br/>React Components] --> Engine[Editor Engine<br/>Canvas, Selection, Guides, Layers]
    Engine --> Store[State Store<br/>Zustand]
    Store --> Persistence[Persistence<br/>IndexedDB / LocalStorage]
    Store --> Export[Export Engine]
    Export --> Compiler[Outlook Compiler<br/>LayoutTree → HtmlBuilder → VmlFallback]
    Compiler --> Validator[Safe Outlook Validator<br/>SAFE / PARTIAL / UNSAFE]
```

---

## 4. Componenti e Confini tra Moduli

| Modulo | Responsabilità | Confine (cosa NON fa) |
|--------|----------------|------------------------|
| **Visual Editor (Layer 1)** | Drag&drop, zoom/pan, selezione, guide, snap, layers panel, toolbox, properties panel, wireframe mode | Non conosce HTML Outlook, non valida compatibilità, non persiste |
| **Project Model (Layer 2)** | Stato progetto (JSON), elementi, asset, preset, page settings, undo/redo, dirty flag | Non renderizza canvas, non genera HTML |
| **Outlook Compiler (Layer 3)** | Pipeline: Canvas JSON → LayoutTree → EmailLayoutTree → HtmlBuilder → VmlFallback → HTML Safe | Non modifica stato editor, non gestisce UI |
| **Storage** | IndexedDB (schema versionato, migrazioni idb), BroadcastChannel lock, deduplicazione asset SHA-256 | Non conosce struttura elementi oltre serializzazione |
| **Validation** | Safe Outlook Validator: per elemento `{type, code, message, fixHint}` + esito globale | Non modifica progetto, sola lettura |

### Interfacce tra moduli (contract-first)

```
Visual Editor  ──► Project Model     : CanvasElement[] + PageSettings + Assets + Presets
Project Model  ──► Outlook Compiler   : Project JSON (serializzato)
Outlook Compiler ──► UI (Export/Preview): HTML string + ValidationReport[]
Storage        ◄──► Project Model    : Project JSON (load/save/autosave)
```

---

## 5. Flusso Dati (End-to-End)

```mermaid
flowchart LR
    A[User Interaction\nDrag, Edit, Props] --> B[Visual Editor\nReact-Konva Canvas]
    B --> C[Zustand Store\nProject State]
    C --> D[Autosave / Manual Save\nIndexedDB]
    C --> E[Export Click]
    E --> F[Project JSON]
    F --> G[LayoutTreeBuilder\nFlatten + Resolve Containers]
    G --> H[EmailLayoutTreeBuilder\nTable Structure Mapping]
    H --> I[HtmlBuilder\nInline CSS + Tables]
    I --> J[VmlFallback\nBackgrounds, Rounded Rects, Buttons]
    J --> K[HTML Outlook Safe]
    K --> L[Safe Outlook Validator]
    L --> M[Validation Report\nSAFE/PARTIAL/UNSAFE per elemento]
    K --> N[Preview Iframe\nMSO CSS Simulation]
    K --> O[Clipboard / .html File]
```

### Dettaglio step compiler (da TECH § "Processo Export")

1. **Canvas** → **Element Tree** (stato React-Konva)
2. **Element Tree** → **Layout Tree** (risoluzione container, z-index, positioning assoluto → relativo)
3. **Layout Tree** → **Email Layout Tree** (mappatura a struttura tabellare: righe/celle, colspan/rowspan)
4. **Email Layout Tree** → **HTML Builder** (generazione `<table>`, `<tr>`, `<td>`, inline CSS)
5. **HTML Builder** → **VML Fallback** (per gradienti, ombre, bordi arrotondati, bottoni CTA)
6. **Output** → **Safe Outlook Validator** (whitelist tag/attr, matrix compatibilità)

---

## 6. Modello Dati (Alto Livello)

```typescript
// Root Project
interface Project {
  id: string;
  name: string;
  version: string;           // schema version per migrazioni
  page: PageSettings;
  assets: Asset[];
  presets: Preset[];
  elements: CanvasElement[]; // flat list, relazioni via parentId / zIndex
  createdAt: string;
  updatedAt: string;
}

interface PageSettings {
  width: number;             // 600–800 px preset + custom
  height: number;            // auto-grows
  backgroundColor: string;
  gridSize: 5 | 10 | 20;
  safeOutlook: boolean;      // abilita il Safe Outlook Validator
}

// Elemento base (da TECH)
interface CanvasElement {
  id: string;
  type: 'TEXT' | 'IMAGE' | 'SHAPE' | 'BUTTON' | 'DIVIDER' | 'GROUP' | 'CONTAINER';
  x: number; y: number;
  width: number; height: number;
  rotation: number;
  opacity: number;           // 0–1
  locked: boolean;
  visible: boolean;
  zIndex: number;
  parentId?: string;         // per container annidati
}

// Estensioni per tipo (da TECH)
interface TextElement extends CanvasElement {
  content: string;
  fontFamily: string;        // whitelist: Arial, Calibri, Verdana, Tahoma, Georgia, Trebuchet MS, Times New Roman
  fontSize: number;
  fontWeight: number;
  color: string;
  lineHeight: number;
  letterSpacing: number;
  textAlign: 'left' | 'center' | 'right' | 'justify';
}

interface ImageElement extends CanvasElement {
  src: string;               // blob URL o data URI (asset library)
  alt: string;
  fit: 'contain' | 'cover';
  borderRadius: number;
}

interface ShapeElement extends CanvasElement {
  shapeType: string;         // 25+ tipi da TECH
  fill: string;              // solid | linear-gradient | radial-gradient
  stroke: string;
  strokeWidth: number;
  borderStyle: 'none' | 'solid' | 'dashed' | 'dotted';
}

interface ContainerElement extends ShapeElement {
  children: string[];        // ids figli
  padding?: number;
  spacing?: number;
  direction?: 'vertical' | 'horizontal';
  alignment?: 'start' | 'center' | 'end' | 'stretch';
}
```

**Asset**: `{ id, type, name, path, hash: string }` — deduplicazione SHA-256.  
**Preset**: versionato, categorie `TextPreset | ShapePreset | ButtonPreset`.

---

## 7. Database Scelto e Motivazione

| Scelta | Motivazione |
|--------|-------------|
| **IndexedDB (idb wrapper)** | Storage strutturato, transazioni, indici, supporta >20 MB, async non-blocking. |
| **LocalStorage fallback** | Solo se IndexedDB indisponibile (Safari private mode, quota exceeded). Scrittura atomica via `localStorage.setItem` singolo. |
| **BroadcastChannel** | Lock concorrenza multi-tab per autosave/salvataggio. |
| **Schema versionato** | Migrazioni idb automatiche al caricamento (campo `Project.version`). |

Nessun database server-side (architettura fully client-side).

---

## 8. Stack Candidato (Confermato da TECH)

| Layer | Tecnologia | Versione / Note |
|-------|------------|-----------------|
| UI Framework | React | 18+ |
| Linguaggio | TypeScript | **Strict Mode obbligatorio** |
| Build | Vite | |
| State | Zustand | Single store, middleware `persist` solo per UI prefs (non progetto) |
| Canvas | React-Konva | Wrapper Konva.js |
| Utility | uuid | v4 per id elementi |
| Testing | Vitest (unit), Playwright (e2e) | |
| Lint/Format | ESLint (airbnb-typescript), Prettier | |
| Git Hooks | Husky (pre-commit) | |
| CI | GitHub Actions | |

---

## 9. Contratti API (Interni — TypeScript Interfaces)

Non essendoci backend, i "contratti" sono **interfacce TypeScript** tra moduli.

### Store (Zustand) — Selettori / Azioni principali

```typescript
interface ProjectState {
  project: Project | null;
  dirty: boolean;
  history: { undoStack: Command[]; redoStack: Command[] };
  
  // Actions
  setProject: (p: Project) => void;
  updateElement: (id: string, patch: Partial<CanvasElement>) => void;
  addElement: (el: CanvasElement, parentId?: string) => void;
  deleteElement: (id: string) => void;
  reorderElements: (ids: string[]) => void;  // z-index bulk
  pushHistory: (cmd: Command) => void;
  undo: () => void;
  redo: () => void;
  markDirty: () => void;
  markClean: () => void;
}
```

### Compiler — Pipeline Functions (pure, testabili)

```typescript
// Input: Project JSON → Output: LayoutNode[]
function buildLayoutTree(project: Project): LayoutNode[];

// LayoutNode[] → EmailLayoutNode[] (table structure)
function buildEmailLayoutTree(layout: LayoutNode[]): EmailLayoutNode[];

// EmailLayoutNode[] → HTML string (inline CSS, tables)
function buildHtml(emailTree: EmailLayoutNode[]): string;

// HTML string → HTML + VML (conditional comments)
function applyVmlFallback(html: string): string;

// Validation
interface ValidationIssue {
  elementId: string;
  type: 'WARNING' | 'ERROR';
  code: string;           // es. 'GRADIENT_NOT_SUPPORTED'
  message: string;
  fixHint?: string;       // es. 'Sostituisci con colore solido'
}
function validateOutlookCompatibility(project: Project): ValidationIssue[];
function getGlobalStatus(issues: ValidationIssue[]): 'SAFE' | 'PARTIAL' | 'UNSAFE';
```

---

## 10. Autenticazione e Autorizzazione

**Nessuna** (applicazione locale single-user).  
Se futuro: aggiungere auth solo se serve cloud sync / marketplace.

---

## 11. Requisiti Non Funzionali (NFR)

| NFR | Target | Metodo Verifica |
|-----|--------|-----------------|
| **Canvas FPS** | ≥55 FPS mediani (p50); 60 FPS p95 con 100 elementi per 30s | Benchmark automatizzato (script Playwright + `requestAnimationFrame` sampling) |
| **Salvataggio** | < 1s (progetto 20 MB) | Misurazione `performance.now()` in autosave/manual save |
| **Export HTML** | < 2s | Misurazione pipeline compiler end-to-end |
| **Memoria** | < 200 MB heap su progetto max | Chrome DevTools heap snapshot + test automatizzato |
| **Avvio** | < 3s (cold start) | Lighthouse / Vite build metrics |
| **Bundle size** | < 5 MB gzipped | `vite build --report` |
| **Accessibilità** | WCAG 2.1 AA | `axe-core` in CI |
| **Compatibilità Outlook** | Validator 0 ERROR su elementi SAFE | Unit test matrix (vedi TECH § "Compatibilità Matrix") |

---

## 12. Strategia di Test

| Livello | Scope | Tool | Criteri |
|---------|-------|------|---------|
| **Unit** | Command Pattern undo/redo, `validateOutlookCompatibility`, `buildLayoutTree`, `buildHtml`, `applyVmlFallback` | Vitest | 100% funzioni pure compiler; mutation testing ≥80% |
| **Integration** | Salvataggio `.maildesigner` + migrazione IndexedDB, autosave concorrenza, pipeline export completa | Vitest + `fake-indexeddb` | Progetto round-trip identico; lock BroadcastChannel funziona |
| **E2E** | Flusso 8 step (UIUX § "UX Workflow Principale") + export→apertura Outlook test | Playwright | Tutti gli step completabili; HTML esportato valido per validator |
| **Performance** | Canvas 100 elementi 30s, memoria, export time | Playwright + custom benchmark | ≥55 FPS mediani (p50), <1s save, <2s export |
| **Visual Regression** | Canvas rendering, wireframe mode, preview iframe | Playwright + pixelmatch | Soglia diff ≤0.5% |
| **Security** | Nessun segreto in codice/log, CSP, sanitizzazione HTML output | `security` skill audit | 0 finding blocker/critical |

**Regression test obbligatorio**: ogni bug fix → test che falliva (red) poi passa (green).

---

## 13. ADR (Decisioni Architetturali e Trade-off)

| ADR | Decisione | Alternative | Conseguenze |
|-----|-----------|-------------|-------------|
| **ADR-001** | Monolite modulare 3-layer (no microservizi) | Micro-frontend / plugin architecture | Semplifica build, deploy, debugging. Nessun overhead rete. Scala per V1. |
| **ADR-002** | React-Konva per canvas | Fabric.js, Canvas API nativo, Excalidraw | Konva: drag&drop nativo, gruppi, layer, performance nota. Bundle +~50KB. |
| **ADR-003** | Zustand per state (no Redux, no Context+Reducer) | Redux Toolkit, Jotai, Context | Minimo boilerplate, TypeScript-first, middleware facili. Meno devtools built-in. |
| **ADR-004** | IndexedDB + LocalStorage fallback | Solo LocalStorage, OPFS (File System Access API) | IndexedDB supporta >20MB, query, transazioni. OPFS non ancora ovunque. Fallback garantisce robustezza. |
| **ADR-005** | Compiler a step puri e testabili (LayoutTree → EmailLayoutTree → HtmlBuilder → VmlFallback) | Single-pass generator | Testabilità, isolamento responsabilità, facile estendere VML. Più codice boilerplate. |
| **ADR-006** | Container annidamento: warning UI oltre 4 livelli, hard cap 10 | Illimitato / flat only | 4 livelli copre 99% email reali; >4 genera HTML inutilmente profondo. Warning non blocca creatività. |
| **ADR-007** | Safe Outlook Validator **sola lettura**, non impedisce azioni editor | Bloccare elementi UNSAFE in editor | Rispetta principio "libertà progettazione / sicurezza export". Validator usato in export/preview. |
| **ADR-008** | VML Fallback solo per: gradienti, ombre, bordi arrotondati, bottoni CTA | VML per tutto / niente VML | Outlook Desktop richiede VML per questi. Output ibrido HTML+VML massimizza compatibilità. |
| **ADR-009** | Asset deduplicazione SHA-256 | Nome file / UUID | Evita duplicati reali, risparmia spazio. Costo CPU trascurabile (<10ms per asset). |

---

## 14. Rischi e Mitigazioni

**Fonte unica dei rischi:** `DOCS/rischi-assunzioni.md` (6 rischi R-1 a R-6 con mitigazione esplicita e owner).  
Questa sezione si riferisce a quel documento per evitare duplicazioni e divergenze.

---

## 15. Handoff per Team

### team-frontend (Visual Editor + UI)
- **Cosa costruire**: Toolbar, Toolbox, Canvas (React-Konva), Properties Panel (4 tab), Layers Panel, Asset Library, Preset Library, Safe Outlook Panel, Preview Modal (iframe), Wireframe Mode.
- **Contratto**: Consuma `ProjectState` da Zustand; azioni `updateElement`, `addElement`, `deleteElement`, `reorderElements`, `undo/redo`; subscribe a `dirty` per autosave trigger.
- **Accettazione**: Tutti gli elementi trascinabili/configurabili; proprietà mappate 1:1 a inline CSS Outlook-safe; preset salvabili/ricaricabili con versione; warning annidamento >4 livelli; benchmark ≥55 FPS.
- **Non fare**: Logica compiler, validazione Outlook, storage diretto IndexedDB.

### team-backend (Outlook Compiler + Validator)
- **Cosa costruire**: `LayoutTreeBuilder`, `EmailLayoutTreeBuilder`, `HtmlBuilder`, `VmlFallback`, `SafeOutlookValidator`, whitelist config.
- **Contratto**: Funzioni pure TypeScript (vedi §9). Input: `Project` JSON. Output: `string` HTML + `ValidationIssue[]` + `globalStatus`.
- **Accettazione**: Export HTML con doctype + conditional comments MSO; validator report per elemento + esito globale; whitelist rispettata; preview simulato via iframe confrontabile.
- **Non fare**: UI, stato editor, persistenza.

### team-data (Storage + Asset Library)
- **Cosa costruire**: IndexedDB schema (versionato), migrazioni `idb`, `ProjectRepository` (load/save/autosave/export/import), `AssetRepository` (upload, deduplicazione SHA-256, cleanup orfani), BroadcastChannel lock manager.
- **Contratto**: `saveProject(project: Project): Promise<void>`, `loadProject(id: string): Promise<Project>`, `autosave(project: Project): Promise<void>`, `upsertAsset(file: File): Promise<Asset>`.
- **Accettazione**: Progetto ricaricabile identico; migrazione testata v1→v2; deduplicazione attiva; conflitto multi-tab gestito; autosave per soglia definita; file < 20 MB; asset orfani puliti.
- **Non fare**: Logica elementi, compiler, UI.

### team-qa (Quality Gate Trasversale)
- **Suite obbligatorie**: Unit (compiler, validator, undo/redo), Integration (storage, export pipeline), E2E (8-step workflow + export→Outlook test), Performance (FPS, memoria, save/export time), Visual Regression, Security Audit.
- **Gate**: 0 blocker/critical; high solo con deroga scritta; suite verdi; 0 flaky; regression test per ogni bug; Unslop audit finale ≥ 95/100 e ≥ baseline misurato (nessuna regressione).
- **Non fare**: Implementazione feature.

---

## 16. Diagramma Mermaid — Architettura Completa

```mermaid
flowchart TB
    subgraph UI[UI Layer - React Components]
        TB[Toolbar]
        TX[Toolbox]
        CV[Canvas\nReact-Konva]
        PP[Properties Panel]
        LP[Layers Panel]
        AL[Asset Library]
        PL[Preset Library]
        SP[Safe Outlook Panel]
        PV[Preview Modal]
    end

    subgraph ENGINE[Editor Engine]
        SEL[Selection Manager]
        GUI[Guides & Snap]
        ZOOM[Zoom & Pan]
        UNDO[Undo/Redo\nCommand Pattern]
        WIRE[Wireframe Renderer]
    end

    subgraph STORE[State Store - Zustand]
        PROJ[Project State]
        HIST[History Stacks]
        DIRTY[Dirty Flag]
        PREFS[UI Preferences]
    end

    subgraph PERSIST[Persistence]
        IDB[(IndexedDB\nSchema Versionato)]
        LS[(LocalStorage\nFallback)]
        BC[BroadcastChannel\nLock Manager]
        ASSET[Asset Dedup\nSHA-256]
    end

    subgraph COMPILER[Outlook Compiler]
        LT[LayoutTreeBuilder]
        ELT[EmailLayoutTreeBuilder]
        HB[HtmlBuilder]
        VML[VmlFallback]
        VAL[Safe Outlook Validator]
    end

    UI --> ENGINE
    ENGINE --> STORE
    STORE --> PERSIST
    STORE --> COMPILER
    COMPILER --> VAL
    VAL --> SP
    COMPILER --> PV
    COMPILER --> EXPORT[HTML Output /\nClipboard / File]
    
    style UI fill:#e3f2fd,stroke:#1565c0
    style ENGINE fill:#f3e5f5,stroke:#7b1fa2
    style STORE fill:#e8f5e9,stroke:#2e7d32
    style PERSIST fill:#fff3e0,stroke:#ef6c00
    style COMPILER fill:#fce4ec,stroke:#c2185b
```

---

## 17. Checklist Conformità Principio Guida

| Principio | Rispettato? | Come |
|-----------|-------------|------|
| **Massima libertà durante la progettazione** | ✅ | Editor non blocca elementi UNSAFE; tutte le forme/effetti disponibili; container annidati liberi (fino a warning); gradienti, ombre, rotazioni libere. |
| **Massima sicurezza durante l'esportazione** | ✅ | Compiler trasforma in table-layout; VML fallback per feature critiche; validator report per elemento; preview simulato; export solo HTML safe. |

---

*Documento generato in Fase 2 — Analisi Requisiti e Architettura Leggera*  
*Derivato esclusivamente da: `lookout_MASTER.md`, `lookout_TECH.md`, `lookout_UIUX.md`, `plan.md`*