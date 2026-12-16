import type { CanvasElement, TextRun } from '../store/types';

/**
 * Metadati del blocco composito overlay: immagine di sfondo + elementi
 * (TEXT/BUTTON/SHAPE) posizionati sopra. `backgroundSrc` è già risolto e
 * sicuro per l'export; `fallbackColor` garantisce contrasto se l'immagine
 * non viene caricata.
 */
export interface OverlayBackgroundBox {
  backgroundColor?: string;
  backgroundImage?: string;
  borderColor?: string;
  borderWidth?: string;
  borderStyle?: string;
  cornerRadius?: string;
}

export interface OverlayMeta {
  /** Presente per gli overlay con sfondo IMAGE (compatibilità invariata). */
  backgroundSrc?: string;
  backgroundAlt?: string;
  fallbackColor: string;
  /** Presente per overlay con sfondo SHAPE/CONTAINER/GROUP. */
  backgroundType?: 'shape' | 'container';
  background?: OverlayBackgroundBox;
}

/**
 * Livello di annidamento del layout (container → figli).
 * Il campo `depth` indica l'annidamento del nodo rispetto alla radice.
 */
export interface LayoutNode {
  /** Identificativo dell'elemento originale nella proiezione del canvas */
  id: string;
  /** Tipologia elementale ('TEXT' | 'IMAGE' | 'SHAPE' | 'BUTTON' | 'DIVIDER') */
  type: CanvasElement['type'];
  /** x,y in coordinate del canvas */
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  /** Proprietà CSS inline rilevanti per il rendering */
  css: Record<string, string>;
  /** Children annidati (soli container) */
  children: LayoutNode[];
  /** Depth relativo alla radice (container ha depth 0) */
  depth: number;
  /** true se l'elemento è un container */
  isContainer: boolean;
  /** true se l'elemento ha figli visibili nel progetto (anche GROUP) */
  hasChildren?: boolean;
  /** Testo dell'elemento (per TEXT, BUTTON, SHAPE) */
  text?: string;
  /** Formattazione locale del testo (solo TEXT, se presente e coerente con `text`) */
  richText?: TextRun[];
  /** Sotto-tipologia geometrica delle forme (per SHAPE) */
  shapeType?: string;
  /** Sorgente immagine (per IMAGE) */
  src?: string;
  /** Testo alternativo immagine */
  alt?: string;
  /** URL di destinazione (per BUTTON) */
  href?: string;
  /** Etichetta legacy dell'elemento (usata come fallback per l'alt) */
  label?: string;
  /** PNG data URL con sfondo arrotondato generato in fase di export */
  roundedBackgroundSrc?: string;
  /**
   * True quando il PNG in `roundedBackgroundSrc` contiene già anche il testo
   * del box (figli TEXT del container o testo proprio della SHAPE box): in
   * export il nodo diventa una vera `<img>` senza testi HTML duplicati.
   */
  roundedBackgroundComposite?: boolean;
  /**
   * Presente solo sull'immagine capofila di un gruppo overlay: i figli
   * sovrapposti sono in `children` e il nodo occupa il rettangolo dell'immagine.
   */
  overlay?: OverlayMeta;
}

/** Albero di annidamento delle colonne delle tabelle Outlook */
export interface EmailTableNode {
  node: LayoutNode;
  /** numero di colonne occupate */
  colspan?: number;
  rowspan?: number;
}

/** Albero di annidamento delle righe */
export interface EmailRowNode {
  nodes: EmailTableNode[];
}

export interface EmailLayoutNode {
  rows: EmailRowNode[];
  /** numero di colonne della griglia stabile, derivato da page.width */
  columnCount: number;
  /** id della proiezione canvas */
  id: string;
  type: CanvasElement['type'];
}

/**
 * Sotto-tipologia per il rendering (text o shape, ecc.)
 */
export type EmailNodeKind = 'TEXT' | 'IMAGE' | 'SHAPE' | 'BUTTON' | 'DIVIDER';

/**
 * Issue di validazione di compatibilità Outlook
 */
export interface ValidationIssue {
  elementId: string;
  type: 'WARNING' | 'ERROR';
  code: string;
  message: string;
  fixHint?: string;
}

export type GlobalStatus = 'SAFE' | 'PARTIAL' | 'UNSAFE';
