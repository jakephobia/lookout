import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type { Stage as KonvaStage } from 'konva/lib/Stage';
import type { CanvasElement } from '../store/types';
import { useProjectStore } from '../store/useProjectStore';

interface InlineTextEditorProps {
  editingElementId: string | null;
  onDone: () => void;
  stage: KonvaStage | null;
  zoom: number;
}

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
 */
export function buildInlineTextPatch(
  element: CanvasElement,
  value: string,
): Partial<CanvasElement> {
  if (element.type === 'BUTTON') {
    return { text: value, content: value, label: value };
  }
  return { text: value, content: value };
}

interface EditorSessionProps {
  element: CanvasElement;
  onDone: () => void;
  stage: KonvaStage | null;
  zoom: number;
}

// eslint-disable-next-line complexity
function InlineTextEditorSession({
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
  const lineCount = value.split('\n').length;
  const paddingTop = isButton
    ? Math.max(0, (boxHeight - lineCount * fontSize * lineHeight) / 2)
    : 0;

  const wrapperStyle: CSSProperties = {
    position: 'absolute',
    left: `${panX + element.x * scaleX}px`,
    top: `${panY + element.y * scaleY}px`,
    width: `${boxWidth}px`,
    height: `${boxHeight}px`,
    transform:
      element.rotation !== 0 ? `rotate(${element.rotation}deg)` : 'none',
    transformOrigin: '0 0',
    zIndex: 20,
    pointerEvents: 'auto',
  };
  const textareaStyle: CSSProperties = {
    display: 'block',
    width: '100%',
    height: '100%',
    margin: 0,
    padding: `${paddingTop}px 0 0 0`,
    boxSizing: 'border-box',
    border: 'none',
    borderRadius:
      element.cornerRadius > 0
        ? `${element.cornerRadius * elementScaleY * scaleY}px`
        : '2px',
    outline: '2px solid var(--color-accent-600, #2563eb)',
    outlineOffset: '1px',
    backgroundColor: background,
    color,
    fontFamily,
    fontSize: `${fontSize}px`,
    fontWeight,
    lineHeight,
    letterSpacing: `${letterSpacing}px`,
    textAlign,
    resize: 'none',
    overflow: 'hidden',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    caretColor: color,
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

  return (
    <InlineTextEditorSession
      key={element.id}
      element={element}
      onDone={onDone}
      stage={stage}
      zoom={zoom}
    />
  );
}
