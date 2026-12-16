import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { PropertiesPanel } from '../components/PropertiesPanel';
import type { CanvasElement, PageSettings } from '../store/types';
import { useProjectStore } from '../store/useProjectStore';

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: false,
};

function makeTextElement(): CanvasElement {
  return {
    id: 'text-1',
    type: 'TEXT',
    x: 10,
    y: 20,
    width: 200,
    height: 50,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: 'Ciao mondo',
    content: 'Ciao mondo',
    richText: [{ text: 'Ciao ', bold: true }, { text: 'mondo' }],
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#1e293b',
    fontWeight: 'normal',
    textAlign: 'left',
    lineHeight: 1.2,
    letterSpacing: 0,
    fill: 'transparent',
    stroke: '#cbd5e1',
    strokeWidth: 0,
    borderStyle: 'none',
    cornerRadius: 0,
    imageSrc: null,
    label: 'Ciao mondo',
  };
}

function setTextareaValue(textarea: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    'value',
  )?.set;
  act(() => {
    setter?.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function clickElement(element: Element): void {
  act(() => {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

describe('PropertiesPanel e richText', () => {
  let container: HTMLDivElement | null = null;
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    if (container?.parentNode) {
      document.body.removeChild(container);
    }
    container = null;
    root = null;
  });

  it('modificare il testo dal pannello azzera richText per evitare span orfani', () => {
    const element = makeTextElement();
    useProjectStore.getState().setProject({
      elements: [element],
      page: PAGE,
    });
    useProjectStore.getState().selectElement(element.id);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    act(() => {
      root!.render(
        <PropertiesPanel
          element={
            useProjectStore
              .getState()
              .elements.find(item => item.id === element.id) ?? null
          }
        />,
      );
    });

    const textarea = container.querySelector<HTMLTextAreaElement>(
      'textarea#element-content-text',
    );
    expect(textarea).not.toBeNull();
    expect(textarea!.value).toBe('Ciao mondo');

    setTextareaValue(textarea!, 'Testo modificato');

    const saved = useProjectStore
      .getState()
      .elements.find(item => item.id === element.id);
    expect(saved?.text).toBe('Testo modificato');
    expect(saved?.content).toBe('Testo modificato');
    expect(saved?.richText).toBeUndefined();
  });

  it('cambiare textAlign dal pannello a Giustifica preserva richText', () => {
    const element = makeTextElement();
    useProjectStore.getState().setProject({
      elements: [element],
      page: PAGE,
    });
    useProjectStore.getState().selectElement(element.id);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    act(() => {
      root!.render(
        <PropertiesPanel
          element={
            useProjectStore
              .getState()
              .elements.find(item => item.id === element.id) ?? null
          }
        />,
      );
    });

    const justifyButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="Giustifica testo"]',
    );
    expect(justifyButton).not.toBeNull();
    clickElement(justifyButton!);

    const saved = useProjectStore
      .getState()
      .elements.find(item => item.id === element.id);
    expect(saved?.textAlign).toBe('justify');
    expect(saved?.richText).toEqual(element.richText);
  });
});
