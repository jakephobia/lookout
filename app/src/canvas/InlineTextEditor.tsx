import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type { Stage as KonvaStage } from 'konva/lib/Stage';
import type { CanvasElement, TextRun } from '../store/types';
import { useProjectStore } from '../store/useProjectStore';
import { parseColorToHex } from '../utils/color';
import {
  applyTextStyle,
  clearTextStyle,
  getEffectiveStyleForRange,
  hasRichTextFormatting,
  normalizeRichText,
  resolveTextRuns,
  richTextToPlainText,
  toggleTextStyle,
  type TextRunStyle,
  type ToggleableTextStyle,
} from '../utils/richText';

interface InlineTextEditorProps {
  editingElementId: string | null;
  onDone: () => void;
  stage: KonvaStage | null;
  zoom: number;
}

// Valore esplicito undefined per azzerare richText nei patch dello store.
// eslint-disable-next-line no-undefined
const CLEARED_RICH_TEXT = undefined;

function safeScaleFactor(value: number): number {
  return Number.isFinite(value) && value !== 0 ? Math.abs(value) : 1;
}

function firstNonEmptyText(...values: Array<string | undefined>): string {
  for (const value of values) {
    if (value) {
      return value;
    }
  }
  return '';
}

export function getInlineEditableText(element: CanvasElement): string {
  if (element.type === 'BUTTON') {
    return firstNonEmptyText(element.label, element.text, element.content);
  }
  if (element.type === 'TEXT') {
    return firstNonEmptyText(element.text, element.content);
  }
  return firstNonEmptyText(element.text, element.content, element.label);
}

/**
 * Patch coerente per il commit dell'editor inline: `text` e `content`
 * restano allineati (come nel pannello Proprietà) e per i pulsanti anche
 * `label`, che è il campo mostrato dal renderer del canvas.
 *
 * Se vengono passati dei run, `richText` viene salvato solo quando esiste
 * almeno uno stile reale; se la formattazione è stata rimossa e l'elemento
 * aveva già `richText`, viene azzerato. Senza il terzo argomento il patch
 * resta identico a prima (compatibilità con i chiamanti esistenti).
 */
export function buildInlineTextPatch(
  element: CanvasElement,
  value: string,
  richText?: TextRun[],
): Partial<CanvasElement> {
  const patch: Partial<CanvasElement> =
    element.type === 'BUTTON'
      ? { text: value, content: value, label: value }
      : { text: value, content: value };
  if (typeof richText !== 'undefined') {
    const normalized = normalizeRichText(richText);
    if (hasRichTextFormatting(normalized)) {
      patch.richText = normalized;
    } else if (typeof element.richText !== 'undefined') {
      patch.richText = CLEARED_RICH_TEXT;
    }
  } else if (typeof element.richText !== 'undefined') {
    patch.richText = CLEARED_RICH_TEXT;
  }
  return patch;
}

interface EditorFrame {
  scaleX: number;
  scaleY: number;
  panX: number;
  panY: number;
  boxWidth: number;
  boxHeight: number;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  color: string;
  fontFamily: string;
  fontWeight: string;
  isButton: boolean;
  textAlign: 'left' | 'center' | 'right' | 'justify';
  background: string;
}

// eslint-disable-next-line complexity
function computeEditorFrame(
  element: CanvasElement,
  stage: KonvaStage | null,
  zoom: number,
): EditorFrame {
  const stageScaleX =
    stage && Number.isFinite(stage.scaleX()) && stage.scaleX() !== 0
      ? Math.abs(stage.scaleX())
      : 1;
  const stageScaleY =
    stage && Number.isFinite(stage.scaleY()) && stage.scaleY() !== 0
      ? Math.abs(stage.scaleY())
      : 1;
  const fallbackScale = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const scaleX = stage ? stageScaleX : fallbackScale;
  const scaleY = stage ? stageScaleY : fallbackScale;
  const panX = stage?.x() ?? 0;
  const panY = stage?.y() ?? 0;
  const elementScaleX = safeScaleFactor(element.scaleX);
  const elementScaleY = safeScaleFactor(element.scaleY);
  const boxWidth = Math.max(1, element.width * elementScaleX * scaleX);
  const boxHeight = Math.max(1, element.height * elementScaleY * scaleY);
  const fontSize = Math.max(
    1,
    (element.fontSize ?? 16) * elementScaleY * scaleY,
  );
  const lineHeight =
    typeof element.lineHeight === 'number' &&
    Number.isFinite(element.lineHeight) &&
    element.lineHeight > 0
      ? element.lineHeight
      : 1;
  const letterSpacing = (element.letterSpacing ?? 0) * elementScaleX * scaleX;
  const color = element.color ?? '#1e293b';
  const fontFamily = element.fontFamily ?? 'Arial, sans-serif';
  const fontWeight =
    typeof element.fontWeight === 'undefined'
      ? 'normal'
      : String(element.fontWeight);
  const isButton = element.type === 'BUTTON';
  const textAlign = isButton ? 'center' : (element.textAlign ?? 'left');
  const background =
    element.type === 'TEXT' || !element.fill || element.fill === 'transparent'
      ? 'transparent'
      : element.fill;
  return {
    scaleX,
    scaleY,
    panX,
    panY,
    boxWidth,
    boxHeight,
    fontSize,
    lineHeight,
    letterSpacing,
    color,
    fontFamily,
    fontWeight,
    isButton,
    textAlign,
    background,
  };
}

function buildWrapperStyle(
  element: CanvasElement,
  frame: EditorFrame,
): CSSProperties {
  return {
    position: 'absolute',
    left: `${frame.panX + element.x * frame.scaleX}px`,
    top: `${frame.panY + element.y * frame.scaleY}px`,
    width: `${frame.boxWidth}px`,
    height: `${frame.boxHeight}px`,
    transform:
      element.rotation !== 0 ? `rotate(${element.rotation}deg)` : 'none',
    transformOrigin: '0 0',
    zIndex: 20,
    pointerEvents: 'auto',
  };
}

function buildEditorBoxStyle(
  element: CanvasElement,
  frame: EditorFrame,
  lineCount: number,
): CSSProperties {
  const lineHeightPx = frame.lineHeight * frame.fontSize;
  const paddingTop = frame.isButton
    ? Math.max(0, (frame.boxHeight - lineCount * lineHeightPx) / 2)
    : 0;
  return {
    display: 'block',
    width: '100%',
    height: '100%',
    margin: 0,
    padding: `${paddingTop}px 0 0 0`,
    boxSizing: 'border-box',
    border: 'none',
    borderRadius:
      element.cornerRadius > 0
        ? `${element.cornerRadius * safeScaleFactor(element.scaleY) * frame.scaleY}px`
        : '2px',
    outline: '2px solid var(--color-accent-600, #2563eb)',
    outlineOffset: '1px',
    backgroundColor: frame.background,
    color: frame.color,
    fontFamily: frame.fontFamily,
    fontSize: `${frame.fontSize}px`,
    fontWeight: frame.fontWeight,
    lineHeight: frame.lineHeight,
    letterSpacing: `${frame.letterSpacing}px`,
    textAlign: frame.textAlign,
  };
}

interface EditorSessionProps {
  element: CanvasElement;
  onDone: () => void;
  stage: KonvaStage | null;
  zoom: number;
}

/* ------------------------------------------------------------------ */
/* Editor plain text (BUTTON/SHAPE): resta la textarea overlay          */
/* ------------------------------------------------------------------ */

function PlainInlineTextEditorSession({
  element,
  onDone,
  stage,
  zoom,
}: EditorSessionProps) {
  const initialValueRef = useRef(getInlineEditableText(element));
  const [value, setValue] = useState(initialValueRef.current);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) {
      return;
    }
    node.focus();
    const end = node.value.length;
    node.setSelectionRange(end, end);
  }, []);

  const finish = useCallback(
    (commit: boolean) => {
      if (finishedRef.current) {
        return;
      }
      finishedRef.current = true;
      if (commit && value !== initialValueRef.current) {
        const state = useProjectStore.getState();
        const current = state.elements.find(item => item.id === element.id);
        if (current) {
          state.updateElement(element.id, buildInlineTextPatch(current, value));
        }
      }
      onDone();
    },
    [element.id, onDone, value],
  );

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish(false);
        return;
      }
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        event.stopPropagation();
        finish(true);
      }
    },
    [finish],
  );

  const frame = computeEditorFrame(element, stage, zoom);
  const wrapperStyle = buildWrapperStyle(element, frame);
  const lineCount = value.split('\n').length;
  const textareaStyle: CSSProperties = {
    ...buildEditorBoxStyle(element, frame, lineCount),
    resize: 'none',
    overflow: 'hidden',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    caretColor: frame.color,
  };

  return (
    <div style={wrapperStyle}>
      <textarea
        ref={textareaRef}
        data-testid="inline-text-editor"
        aria-label="Modifica testo"
        value={value}
        style={textareaStyle}
        onChange={event => {
          setValue(event.target.value);
        }}
        onBlur={() => {
          finish(true);
        }}
        onKeyDown={handleKeyDown}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Editor rich text (TEXT): contentEditable con run + toolbar           */
/* ------------------------------------------------------------------ */

interface ToolbarState {
  start: number;
  end: number;
  collapsed: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
}

function computeToolbarState(
  runs: TextRun[],
  start: number,
  end: number,
  baseColor: string,
): ToolbarState {
  const style = getEffectiveStyleForRange(runs, start, end);
  return {
    start,
    end,
    collapsed: end <= start,
    bold: style.bold === true,
    italic: style.italic === true,
    underline: style.underline === true,
    color: style.color ?? baseColor,
  };
}

function toolbarStatesEqual(a: ToolbarState, b: ToolbarState): boolean {
  return (
    a.start === b.start &&
    a.end === b.end &&
    a.collapsed === b.collapsed &&
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.color === b.color
  );
}

function runsEqual(first: TextRun[], second: TextRun[]): boolean {
  return (
    JSON.stringify(normalizeRichText(first)) ===
    JSON.stringify(normalizeRichText(second))
  );
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      const inner = trimmed.slice(1, -1);
      if (!inner.includes(',')) {
        return inner;
      }
    }
  }
  return trimmed;
}

// eslint-disable-next-line complexity
function readElementStyle(
  element: HTMLElement,
  inherited: TextRunStyle,
  fontScaleY: number,
): TextRunStyle {
  const next: TextRunStyle = { ...inherited };
  const tag = element.tagName.toLowerCase();
  const { dataset } = element;
  const css = element.style;
  const weight = (css.fontWeight || '').trim().toLowerCase();
  const numericWeight = Number.parseInt(weight, 10);
  if (
    tag === 'b' ||
    tag === 'strong' ||
    dataset.lkBold === 'true' ||
    weight === 'bold' ||
    weight === 'bolder' ||
    (Number.isFinite(numericWeight) && numericWeight >= 600)
  ) {
    next.bold = true;
  }
  const fontStyle = (css.fontStyle || '').trim().toLowerCase();
  if (
    tag === 'i' ||
    tag === 'em' ||
    dataset.lkItalic === 'true' ||
    fontStyle === 'italic' ||
    fontStyle === 'oblique'
  ) {
    next.italic = true;
  }
  if (
    tag === 'u' ||
    dataset.lkUnderline === 'true' ||
    (css.textDecoration || '').toLowerCase().includes('underline')
  ) {
    next.underline = true;
  }
  const color = dataset.lkColor || css.color;
  if (color) {
    next.color = color;
  }
  if (dataset.lkFontSize) {
    const parsed = Number.parseFloat(dataset.lkFontSize);
    if (Number.isFinite(parsed) && parsed > 0) {
      next.fontSize = parsed;
    }
  } else if (css.fontSize && css.fontSize.endsWith('px')) {
    const parsed = Number.parseFloat(css.fontSize);
    if (Number.isFinite(parsed) && parsed > 0 && fontScaleY > 0) {
      next.fontSize = Math.round((parsed / fontScaleY) * 100) / 100;
    }
  }
  const family = dataset.lkFontFamily || css.fontFamily;
  if (family) {
    next.fontFamily = stripOuterQuotes(family);
  }
  return next;
}

const SKIPPED_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed']);

// eslint-disable-next-line complexity
function collectRunsFromNode(
  node: Node,
  inherited: TextRunStyle,
  fontScaleY: number,
  out: TextRun[],
): void {
  if (node.nodeType === 3) {
    const text = (node.textContent ?? '').replace(/\u00a0/g, ' ');
    if (text.length > 0) {
      out.push({ ...inherited, text });
    }
    return;
  }
  if (node.nodeType !== 1) {
    return;
  }
  const element = node as HTMLElement;
  const tag = element.tagName.toLowerCase();
  if (SKIPPED_TAGS.has(tag)) {
    return;
  }
  if (tag === 'br') {
    out.push({ ...inherited, text: '\n' });
    return;
  }
  if (tag === 'div' || tag === 'p') {
    if (out.length > 0) {
      const last = out[out.length - 1]!;
      if (!last.text.endsWith('\n')) {
        out.push({ ...inherited, text: '\n' });
      }
    }
  }
  const nextStyle = readElementStyle(element, inherited, fontScaleY);
  for (const child of Array.from(element.childNodes)) {
    collectRunsFromNode(child, nextStyle, fontScaleY, out);
  }
}

function readRunsFromDom(editor: HTMLElement, fontScaleY: number): TextRun[] {
  const runs: TextRun[] = [];
  for (const child of Array.from(editor.childNodes)) {
    collectRunsFromNode(child, {}, fontScaleY, runs);
  }
  return normalizeRichText(runs);
}

function runHasStyle(run: TextRun): boolean {
  return (
    run.bold === true ||
    run.italic === true ||
    run.underline === true ||
    typeof run.color === 'string' ||
    typeof run.fontSize === 'number' ||
    typeof run.fontFamily === 'string'
  );
}

function renderRunsIntoDom(
  editor: HTMLElement,
  runs: TextRun[],
  fontScaleY: number,
): void {
  editor.replaceChildren();
  for (const run of normalizeRichText(runs)) {
    if (!runHasStyle(run)) {
      editor.appendChild(document.createTextNode(run.text));
      continue;
    }
    const span = document.createElement('span');
    if (run.bold === true) {
      span.style.fontWeight = '700';
      span.dataset.lkBold = 'true';
    }
    if (run.italic === true) {
      span.style.fontStyle = 'italic';
      span.dataset.lkItalic = 'true';
    }
    if (run.underline === true) {
      span.style.textDecoration = 'underline';
      span.dataset.lkUnderline = 'true';
    }
    if (run.color) {
      span.style.color = run.color;
      span.dataset.lkColor = run.color;
    }
    if (typeof run.fontSize === 'number') {
      span.style.fontSize = `${run.fontSize * fontScaleY}px`;
      span.dataset.lkFontSize = String(run.fontSize);
    }
    if (run.fontFamily) {
      span.style.fontFamily = run.fontFamily;
      span.dataset.lkFontFamily = run.fontFamily;
    }
    span.appendChild(document.createTextNode(run.text));
    editor.appendChild(span);
  }
}

function getSelectionOffsets(
  editor: HTMLElement,
): { start: number; end: number } | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (
    !editor.contains(range.startContainer) ||
    !editor.contains(range.endContainer)
  ) {
    return null;
  }
  const startRange = document.createRange();
  startRange.selectNodeContents(editor);
  startRange.setEnd(range.startContainer, range.startOffset);
  const endRange = document.createRange();
  endRange.selectNodeContents(editor);
  endRange.setEnd(range.endContainer, range.endOffset);
  return {
    start: startRange.toString().replace(/\u00a0/g, ' ').length,
    end: endRange.toString().replace(/\u00a0/g, ' ').length,
  };
}

function findTextPosition(
  root: Node,
  target: number,
): { node: Node; offset: number } {
  let remaining = Math.max(0, target);
  const tracked: { lastText: Text | null } = { lastText: null };
  const visit = (node: Node): { node: Node; offset: number } | null => {
    if (node.nodeType === 3) {
      const textNode = node as Text;
      tracked.lastText = textNode;
      const { length } = textNode.data;
      if (remaining <= length) {
        return { node: textNode, offset: remaining };
      }
      remaining -= length;
      return null;
    }
    if (node.nodeType === 1 && (node as HTMLElement).tagName === 'BR') {
      if (remaining === 0) {
        const parent = node.parentNode ?? root;
        const index = Array.prototype.indexOf.call(
          parent.childNodes,
          node,
        ) as number;
        return { node: parent, offset: index };
      }
      remaining -= 1;
      return null;
    }
    for (const child of Array.from(node.childNodes)) {
      const found = visit(child);
      if (found) {
        return found;
      }
    }
    return null;
  };
  const found = visit(root);
  if (found) {
    return found;
  }
  if (tracked.lastText) {
    return {
      node: tracked.lastText,
      offset: tracked.lastText.data.length,
    };
  }
  return { node: root, offset: 0 };
}

function setSelectionOffsets(
  editor: HTMLElement,
  start: number,
  end: number,
): void {
  if (typeof window === 'undefined') {
    return;
  }
  const selection = window.getSelection();
  if (!selection) {
    return;
  }
  const range = document.createRange();
  const startPosition = findTextPosition(editor, start);
  const endPosition = findTextPosition(editor, Math.max(start, end));
  try {
    range.setStart(startPosition.node, startPosition.offset);
    range.setEnd(endPosition.node, endPosition.offset);
  } catch {
    return;
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

function insertPlainTextAtSelection(
  editor: HTMLElement,
  text: string,
): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return false;
  }
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) {
    return false;
  }
  range.deleteContents();
  const normalized = text.replace(/\r\n|\r/g, '\n');
  const node = document.createTextNode(normalized);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

const TOOLBAR_STYLE: CSSProperties = {
  position: 'absolute',
  left: 0,
  top: '-40px',
  zIndex: 30,
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  padding: '4px 6px',
  backgroundColor: 'var(--color-neutral-0, #ffffff)',
  border: '1px solid var(--color-primary-200, #cbd5e1)',
  borderRadius: 'var(--radius-md, 6px)',
  boxShadow: 'var(--shadow-md, 0 4px 12px rgba(15, 23, 42, 0.15))',
  pointerEvents: 'auto',
  whiteSpace: 'nowrap',
};

function toolbarButtonStyle(active: boolean): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: '24px',
    height: '24px',
    padding: '0 6px',
    border: `1px solid ${
      active
        ? 'var(--color-accent-600, #2563eb)'
        : 'var(--color-primary-300, #cbd5e1)'
    }`,
    borderRadius: 'var(--radius-sm, 4px)',
    backgroundColor: active
      ? 'var(--color-accent-100, #dbeafe)'
      : 'var(--color-neutral-0, #ffffff)',
    color: 'var(--color-primary-900, #0f172a)',
    fontSize: 'var(--text-xs, 12px)',
    fontWeight: active
      ? 'var(--font-weight-semibold, 600)'
      : 'var(--font-weight-medium, 500)',
    cursor: 'pointer',
    lineHeight: 1,
  };
}

function RichInlineTextEditorSession({
  element,
  onDone,
  stage,
  zoom,
}: EditorSessionProps) {
  const frame = computeEditorFrame(element, stage, zoom);
  const fontScaleY = safeScaleFactor(element.scaleY) * frame.scaleY;
  const initialTextRef = useRef(getInlineEditableText(element));
  const initialRunsRef = useRef<TextRun[]>(
    resolveTextRuns(initialTextRef.current, element.richText),
  );
  const runsRef = useRef<TextRun[]>(initialRunsRef.current);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const finishedRef = useRef(false);
  const lastSelectionRef = useRef({
    start: initialTextRef.current.length,
    end: initialTextRef.current.length,
  });
  const [toolbar, setToolbar] = useState<ToolbarState>(() =>
    computeToolbarState(
      initialRunsRef.current,
      initialTextRef.current.length,
      initialTextRef.current.length,
      frame.color,
    ),
  );

  const updateToolbar = useCallback(
    (
      runs: TextRun[],
      offsets?: { start: number; end: number } | null,
    ): void => {
      const editor = editorRef.current;
      const currentOffsets =
        offsets ??
        (editor ? getSelectionOffsets(editor) : null) ??
        lastSelectionRef.current;
      lastSelectionRef.current = currentOffsets;
      const next = computeToolbarState(
        runs,
        currentOffsets.start,
        currentOffsets.end,
        frame.color,
      );
      // eslint-disable-next-line no-confusing-arrow
      setToolbar(previous =>
        toolbarStatesEqual(previous, next) ? previous : next,
      );
    },
    [frame.color],
  );

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    renderRunsIntoDom(editor, runsRef.current, fontScaleY);
    editor.focus();
    const end = initialTextRef.current.length;
    setSelectionOffsets(editor, end, end);
    updateToolbar(runsRef.current, { start: end, end });
    // Popola il DOM solo al mount della sessione: da qui in poi il DOM è
    // gestito in modo imperativo per non perdere caret e selezione.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleSelectionChange = (): void => {
      if (finishedRef.current) {
        return;
      }
      const editor = editorRef.current;
      if (!editor) {
        return;
      }
      const offsets = getSelectionOffsets(editor);
      if (!offsets) {
        return;
      }
      lastSelectionRef.current = offsets;
      updateToolbar(runsRef.current, offsets);
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [updateToolbar]);

  const syncFromDom = useCallback((): TextRun[] => {
    const editor = editorRef.current;
    if (!editor) {
      return runsRef.current;
    }
    const domRuns = readRunsFromDom(editor, fontScaleY);
    runsRef.current = domRuns;
    updateToolbar(domRuns);
    return domRuns;
  }, [fontScaleY, updateToolbar]);

  const handleInput = useCallback((): void => {
    syncFromDom();
  }, [syncFromDom]);

  const applyToSelection = useCallback(
    (
      transform: (runs: TextRun[], start: number, end: number) => TextRun[],
    ): void => {
      const editor = editorRef.current;
      if (!editor) {
        return;
      }
      const currentRuns = readRunsFromDom(editor, fontScaleY);
      runsRef.current = currentRuns;
      const offsets = getSelectionOffsets(editor) ?? lastSelectionRef.current;
      const start = Math.max(0, offsets.start);
      const end = Math.max(start, offsets.end);
      if (end <= start) {
        updateToolbar(currentRuns, { start, end });
        return;
      }
      const nextRuns = normalizeRichText(transform(currentRuns, start, end));
      runsRef.current = nextRuns;
      renderRunsIntoDom(editor, nextRuns, fontScaleY);
      editor.focus();
      setSelectionOffsets(editor, start, end);
      lastSelectionRef.current = { start, end };
      updateToolbar(nextRuns, { start, end });
    },
    [fontScaleY, updateToolbar],
  );

  const toggleSelectionStyle = useCallback(
    (property: ToggleableTextStyle): void => {
      applyToSelection((runs, start, end) =>
        toggleTextStyle(runs, start, end, property),
      );
    },
    [applyToSelection],
  );

  const applyColor = useCallback(
    (color: string): void => {
      applyToSelection((runs, start, end) =>
        applyTextStyle(runs, start, end, { color }),
      );
    },
    [applyToSelection],
  );

  const clearSelectionFormatting = useCallback((): void => {
    applyToSelection((runs, start, end) => clearTextStyle(runs, start, end));
  }, [applyToSelection]);

  const finish = useCallback(
    (commit: boolean): void => {
      if (finishedRef.current) {
        return;
      }
      finishedRef.current = true;
      if (commit) {
        const editor = editorRef.current;
        const finalRuns = editor
          ? readRunsFromDom(editor, fontScaleY)
          : runsRef.current;
        const value = richTextToPlainText(finalRuns);
        const changed =
          value !== initialTextRef.current ||
          !runsEqual(finalRuns, initialRunsRef.current);
        if (changed) {
          const state = useProjectStore.getState();
          const current = state.elements.find(item => item.id === element.id);
          if (current) {
            state.updateElement(
              element.id,
              buildInlineTextPatch(current, value, finalRuns),
            );
          }
        }
      }
      onDone();
    },
    [element.id, fontScaleY, onDone],
  );

  const handleKeyDown = useCallback(
    // eslint-disable-next-line complexity
    (event: ReactKeyboardEvent<HTMLDivElement>): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish(false);
        return;
      }
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        event.stopPropagation();
        finish(true);
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        const editor = editorRef.current;
        if (editor && insertPlainTextAtSelection(editor, '\n')) {
          syncFromDom();
        }
        return;
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        const key = event.key.toLowerCase();
        if (key === 'b' || key === 'i' || key === 'u') {
          event.preventDefault();
          event.stopPropagation();
          if (key === 'b') {
            toggleSelectionStyle('bold');
          } else if (key === 'i') {
            toggleSelectionStyle('italic');
          } else {
            toggleSelectionStyle('underline');
          }
        }
      }
    },
    [finish, syncFromDom, toggleSelectionStyle],
  );

  const handlePaste = useCallback(
    (event: ReactClipboardEvent<HTMLDivElement>): void => {
      const text = event.clipboardData?.getData('text/plain') ?? '';
      event.preventDefault();
      const editor = editorRef.current;
      if (
        editor &&
        text.length > 0 &&
        insertPlainTextAtSelection(editor, text)
      ) {
        syncFromDom();
      }
    },
    [syncFromDom],
  );

  const handleDrop = useCallback(
    (event: ReactDragEvent<HTMLDivElement>): void => {
      event.preventDefault();
      const text = event.dataTransfer?.getData('text/plain') ?? '';
      const editor = editorRef.current;
      if (
        editor &&
        text.length > 0 &&
        insertPlainTextAtSelection(editor, text)
      ) {
        editor.focus();
        syncFromDom();
      }
    },
    [syncFromDom],
  );

  const handleWrapperBlur = useCallback(
    (event: ReactFocusEvent<HTMLDivElement>): void => {
      const next = event.relatedTarget as Node | null;
      if (next && event.currentTarget.contains(next)) {
        return;
      }
      finish(true);
    },
    [finish],
  );

  const handleSelectionActivity = useCallback((): void => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    const offsets = getSelectionOffsets(editor);
    if (offsets) {
      updateToolbar(runsRef.current, offsets);
    }
  }, [updateToolbar]);

  const wrapperStyle = buildWrapperStyle(element, frame);
  const editorStyle: CSSProperties = {
    ...buildEditorBoxStyle(element, frame, 1),
    overflow: 'hidden',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    caretColor: frame.color,
    minHeight: '1em',
  };
  const colorInputValue =
    parseColorToHex(toolbar.color) ?? parseColorToHex(frame.color) ?? '#000000';

  return (
    <div style={wrapperStyle} onBlur={handleWrapperBlur}>
      <div
        role="toolbar"
        aria-label="Formattazione testo"
        data-testid="inline-text-toolbar"
        style={TOOLBAR_STYLE}
        onMouseDown={event => {
          const target = event.target as HTMLElement | null;
          if (target?.tagName === 'BUTTON' || target === event.currentTarget) {
            event.preventDefault();
          }
        }}
      >
        <button
          type="button"
          data-testid="inline-format-bold"
          aria-label="Grassetto"
          title="Grassetto (Ctrl+B)"
          aria-pressed={toolbar.bold}
          style={toolbarButtonStyle(toolbar.bold)}
          onClick={() => toggleSelectionStyle('bold')}
        >
          B
        </button>
        <button
          type="button"
          data-testid="inline-format-italic"
          aria-label="Corsivo"
          title="Corsivo (Ctrl+I)"
          aria-pressed={toolbar.italic}
          style={{ ...toolbarButtonStyle(toolbar.italic), fontStyle: 'italic' }}
          onClick={() => toggleSelectionStyle('italic')}
        >
          I
        </button>
        <button
          type="button"
          data-testid="inline-format-underline"
          aria-label="Sottolineato"
          title="Sottolineato (Ctrl+U)"
          aria-pressed={toolbar.underline}
          style={{
            ...toolbarButtonStyle(toolbar.underline),
            textDecoration: 'underline',
          }}
          onClick={() => toggleSelectionStyle('underline')}
        >
          U
        </button>
        <input
          type="color"
          data-testid="inline-format-color"
          aria-label="Colore testo"
          title="Colore testo"
          value={colorInputValue}
          style={{
            width: '24px',
            height: '24px',
            padding: 0,
            border: '1px solid var(--color-primary-300, #cbd5e1)',
            borderRadius: 'var(--radius-sm, 4px)',
            backgroundColor: 'var(--color-neutral-0, #ffffff)',
            cursor: 'pointer',
          }}
          onChange={event => applyColor(event.currentTarget.value)}
        />
        <button
          type="button"
          data-testid="inline-format-clear"
          aria-label="Pulisci formattazione"
          title="Pulisci formattazione"
          style={toolbarButtonStyle(false)}
          onClick={clearSelectionFormatting}
        >
          Pulisci
        </button>
      </div>
      <div
        ref={editorRef}
        data-testid="inline-text-editor"
        role="textbox"
        tabIndex={0}
        aria-label="Modifica testo"
        aria-multiline="true"
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        style={editorStyle}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onKeyUp={handleSelectionActivity}
        onMouseUp={handleSelectionActivity}
        onPaste={handlePaste}
        onDrop={handleDrop}
      />
    </div>
  );
}

export function InlineTextEditor({
  editingElementId,
  onDone,
  stage,
  zoom,
}: InlineTextEditorProps) {
  const element = useProjectStore(state => {
    if (!editingElementId) {
      return null;
    }
    return state.elements.find(item => item.id === editingElementId) ?? null;
  });

  if (!editingElementId || !element) {
    return null;
  }

  if (element.type === 'TEXT') {
    return (
      <RichInlineTextEditorSession
        key={element.id}
        element={element}
        onDone={onDone}
        stage={stage}
        zoom={zoom}
      />
    );
  }

  return (
    <PlainInlineTextEditorSession
      key={element.id}
      element={element}
      onDone={onDone}
      stage={stage}
      zoom={zoom}
    />
  );
}
