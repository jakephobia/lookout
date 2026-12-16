import type { Project } from '../storage/types';

export type ElementType =
  'TEXT' | 'IMAGE' | 'SHAPE' | 'BUTTON' | 'DIVIDER' | 'GROUP' | 'CONTAINER';

export type NestingStatus = 'added' | 'warning' | 'blocked';

export const MAX_NESTING_LEVEL = 10;
export const NESTING_WARNING_LEVEL = 4;

export type BorderStyle = 'none' | 'solid' | 'dashed' | 'dotted';

export type FitMode = 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';

export interface PageSettings {
  width: number;
  height: number;
  backgroundColor: string;
  gridSize: 5 | 10 | 20;
  safeOutlook: boolean;
  /**
   * Forza il tema chiaro nell'email esportata (best effort, W14).
   * Campo opzionale per i progetti esistenti: il default è true (`?? true`).
   */
  forceLightTheme?: boolean;
}

export interface ViewSettings {
  zoom: number;
  grid: boolean;
  /** Aggancio alle colonne Outlook da 12 durante il drag (default true). */
  snapEnabled: boolean;
  wireframe: boolean;
  preview: boolean;
}

/**
 * Porzione di testo con formattazione locale opzionale.
 * Il testo canonico dell'elemento resta in `text`/`content`: `richText`
 * è solo un livello di stile aggiuntivo e viene ignorato se assente o se
 * non coincide con il plain text canonico.
 */
export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
}

export interface CanvasElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
  opacity: number;
  locked: boolean;
  visible: boolean;
  /**
   * Mantiene le proporzioni durante il resize (default true).
   * Campo opzionale: assente/undefined equivale a true per compatibilità
   * con gli elementi esistenti.
   */
  preserveAspectRatio?: boolean;
  parentId?: string;
  content?: string;
  /** Formattazione locale per porzioni di testo (opzionale, compatibile con i testi esistenti). */
  richText?: TextRun[];
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string | number;
  color?: string;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  borderStyle?: BorderStyle;
  shapeType?: string;
  fit?: FitMode;
  alt?: string;
  src?: string;
  /** Riferimento locale a un asset della libreria (non pubblicabile). */
  assetId?: string;
  /** URL di destinazione per i pulsanti CTA. */
  href?: string;
  /* --- Campi legacy mantenuti per compatibilità con canvas/renderer --- */
  scaleX: number;
  scaleY: number;
  text: string;
  imageSrc: string | null;
  cornerRadius: number;
  label: string;
}

/** Stile trasferibile con il format painter: solo tipografia, colori e bordi. */
export type ElementStyle = Partial<
  Pick<
    CanvasElement,
    | 'fontFamily'
    | 'fontSize'
    | 'fontWeight'
    | 'textAlign'
    | 'lineHeight'
    | 'letterSpacing'
    | 'fill'
    | 'color'
    | 'stroke'
    | 'strokeWidth'
    | 'borderStyle'
    | 'cornerRadius'
  >
> & {
  /** Sfondo elemento quando presente nel modello. */
  backgroundColor?: string;
};

export interface History {
  undoStack: Command[];
  redoStack: Command[];
}

export type CommandType =
  | 'ADD_ELEMENT'
  | 'UPDATE_ELEMENT'
  | 'DELETE_ELEMENT'
  | 'DUPLICATE_ELEMENT'
  | 'REORDER_ELEMENTS';

export interface Command {
  id: string;
  type: CommandType;
  payload: unknown;
  timestamp: number;
  undo: () => void;
  redo: () => void;
}

export interface ProjectState {
  elements: CanvasElement[];
  selectedIds: string[];
  page: PageSettings;
  view: ViewSettings;
  history: History;
  dirty: boolean;
  currentProject: Project | null;
  /** Buffer interno per copy/cut/paste (deep clone con nuovi ID, mai salvato negli elementi). */
  clipboard: { elements: CanvasElement[] } | null;
  /** Stile copiato dal format painter (solo tipografia, colori e bordi). */
  copiedStyle: ElementStyle | null;
}

export interface ProjectActions {
  setProject: (project: {
    elements: CanvasElement[];
    page: PageSettings;
  }) => void;
  updateElement: (id: string, patch: Partial<CanvasElement>) => void;
  /** Aggiorna più elementi con un singolo comando di undo (es. transform). */
  updateElements: (
    updates: Array<{ id: string; patch: Partial<CanvasElement> }>,
  ) => void;
  /** Sposta un elemento e, se è un container, anche tutti i suoi discendenti. */
  moveElement: (id: string, x: number, y: number) => void;
  addElement: (element: CanvasElement) => void;
  deleteElement: (id: string) => void;
  duplicateElement: (id: string) => void;
  reorderElements: (orderedIds: string[]) => void;
  moveElementUp: (id: string) => void;
  moveElementDown: (id: string) => void;
  moveToTop: (id: string) => void;
  moveToBottom: (id: string) => void;
  promoteToContainer: (id: string) => void;
  addChildToContainer: (
    containerId: string,
    child: CanvasElement,
  ) => NestingStatus;
  removeChildFromContainer: (childId: string) => void;
  getContainerChildren: (containerId: string) => CanvasElement[];
  getElementDepth: (id: string) => number;
  getMaxNestingDepth: () => number;
  getEffectiveVisible: (id: string) => boolean;
  selectElement: (id: string, options?: { multi?: boolean }) => void;
  selectMulti: (ids: string[]) => void;
  clearSelection: () => void;
  setDirty: () => void;
  markClean: () => void;
  pushHistory: (command: Command) => void;
  undo: () => void;
  redo: () => void;
  toggleGrid: () => void;
  toggleSnap: () => void;
  toggleWireframe: () => void;
  setPreview: (preview: boolean) => void;
  setZoom: (zoom: number) => void;
  /** Aggiorna impostazioni pagina con validazione; dirty=true se un valore cambia. */
  setPage: (patch: Partial<PageSettings>) => void;
  /** Copia gli elementi selezionati nel buffer interno (deep clone, nuovi ID). */
  copyElements: () => void;
  /** Copia gli elementi selezionati nel buffer e li rimuove (comandi di undo separati). */
  cutElements: () => void;
  /** Incolla gli elementi dal buffer con nuovi ID, offset e gerarchia preservata. */
  pasteElements: () => void;
  /** Copia lo stile dell'unico elemento selezionato (solo tipografia, colori, bordi). */
  copyStyle: () => void;
  /** Incolla lo stile copiato su tutti gli elementi selezionati con un solo undo. */
  pasteStyle: () => void;
  getSelectedElements: () => CanvasElement[];
  getSelectedElement: () => CanvasElement | null;
  /** Carica metadati e dati di un progetto nello store, resetta history e dirty. */
  loadProject: (project: Project) => void;
  /** Serializza il progetto corrente via repository; dirty=false dopo save. */
  saveProject: () => Promise<void>;
  startAutosave: () => void;
  stopAutosave: () => void;
  setCurrentProject: (project: Project | null) => void;
}

export type ProjectStore = ProjectState & ProjectActions;
