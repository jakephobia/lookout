/* LOOKOUT — ColorPicker (workstream W3, smoke test).
 *
 * Verifica apertura/chiusura popover (Esc, click esterno), trigger
 * compatto/disabilitato, emissione HEX valida (e non-emissione se
 * invalida), palette documento, contagocce nativo se presente e
 * assenza di crash in jsdom senza canvas 2D.
 * Convenzione del repo: react-dom/client + act, niente testing-library.
 */

import { act, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ColorPicker } from '../components/ColorPicker';
import { useProjectStore } from '../store/useProjectStore';
import type { CanvasElement } from '../store/types';

interface HarnessProps {
  initial: string;
  label?: string;
  compact?: boolean;
  disabled?: boolean;
  emitted: string[];
}

function ControlledPicker({
  initial,
  label,
  compact,
  disabled,
  emitted,
}: HarnessProps) {
  const [value, setValue] = useState(initial);
  return (
    <ColorPicker
      id="w3-color"
      label={label}
      value={value}
      compact={compact}
      disabled={disabled}
      onChange={hex => {
        emitted.push(hex);
        setValue(hex);
      }}
    />
  );
}

function makeElement(patch: Partial<CanvasElement>): CanvasElement {
  return {
    id: patch.id ?? 'el-base',
    type: 'SHAPE',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    zIndex: 1,
    opacity: 1,
    locked: false,
    visible: true,
    scaleX: 1,
    scaleY: 1,
    text: '',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    ...patch,
  };
}

function resetStore(elements: CanvasElement[] = []): void {
  useProjectStore.getState().setProject({
    elements,
    page: {
      width: 600,
      height: 900,
      backgroundColor: '#abcdef',
      gridSize: 10,
      safeOutlook: false,
    },
  });
}

function clickElement(element: Element): void {
  act(() => {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

async function flushAsync(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

interface Mounted {
  container: HTMLDivElement;
  emitted: string[];
  unmount: () => void;
}

function mountPicker(props: Partial<HarnessProps> = {}): Mounted {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  const emitted: string[] = [];
  act(() => {
    root.render(
      <ControlledPicker
        initial={props.initial ?? '#ff0000'}
        label={props.label}
        compact={props.compact}
        disabled={props.disabled}
        emitted={emitted}
      />,
    );
  });
  return {
    container,
    emitted,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

function getTrigger(container: HTMLElement): HTMLButtonElement {
  const trigger = container.querySelector<HTMLButtonElement>(
    '[aria-haspopup="dialog"]',
  );
  if (!trigger) {
    throw new Error('trigger non renderizzato');
  }
  return trigger;
}

function getDialog(container: HTMLElement): Element | null {
  return container.querySelector('[role="dialog"]');
}

describe('ColorPicker', () => {
  const eyeDropperWindow = window as unknown as { EyeDropper?: unknown };

  beforeEach(() => {
    resetStore();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete eyeDropperWindow.EyeDropper;
    document.body.innerHTML = '';
  });

  it('renderizza trigger con campione, HEX e label associata', () => {
    const { container, unmount } = mountPicker({ label: 'Riempimento' });

    const trigger = getTrigger(container);
    expect(trigger.id).toBe('w3-color');
    expect(container.textContent).toContain('#FF0000');
    expect(trigger.getAttribute('title')).toBe('#FF0000');
    const label = container.querySelector('label');
    expect(label?.textContent).toContain('Riempimento');
    expect(label?.getAttribute('for')).toBe(trigger.id);
    expect(
      container.querySelector('.lookout-color-picker-swatch'),
    ).not.toBeNull();

    unmount();
  });

  it('compact mostra solo campione e chevron (niente HEX testuale)', () => {
    const { container, unmount } = mountPicker({ compact: true });

    expect(container.textContent).not.toContain('#FF0000');
    expect(
      container.querySelector('.lookout-color-picker-swatch'),
    ).not.toBeNull();
    expect(
      container.querySelector('.lookout-color-picker-chevron'),
    ).not.toBeNull();

    unmount();
  });

  it('disabled: trigger disabilitato e popover non si apre', () => {
    const { container, unmount } = mountPicker({ disabled: true });

    const trigger = getTrigger(container);
    expect(trigger.disabled).toBe(true);
    clickElement(trigger);
    expect(getDialog(container)).toBeNull();

    unmount();
  });

  it('apre il popover dialog con spettro, hue e campo HEX', async () => {
    const { container, unmount } = mountPicker();

    clickElement(getTrigger(container));
    await flushAsync();

    const dialog = getDialog(container);
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-expanded')).toBeNull();
    expect(getTrigger(container).getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('[aria-label="Tonalità"]')).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Saturazione e valore"]'),
    ).not.toBeNull();
    const hexInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="#rrggbb"]',
    );
    expect(hexInput).not.toBeNull();
    expect(hexInput?.value).toBe('#ff0000');

    unmount();
  });

  it('chiude con Escape', async () => {
    const { container, unmount } = mountPicker();

    clickElement(getTrigger(container));
    await flushAsync();
    expect(getDialog(container)).not.toBeNull();

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(getDialog(container)).toBeNull();

    unmount();
  });

  it('chiude con click esterno', async () => {
    const { container, unmount } = mountPicker();

    clickElement(getTrigger(container));
    await flushAsync();
    expect(getDialog(container)).not.toBeNull();

    act(() => {
      document.body.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true }),
      );
    });
    expect(getDialog(container)).toBeNull();

    unmount();
  });

  it('emette su HEX valido normalizzato e non emette su invalido', async () => {
    const { container, emitted, unmount } = mountPicker();

    clickElement(getTrigger(container));
    await flushAsync();
    const hexInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="#rrggbb"]',
    );
    if (!hexInput) {
      throw new Error('campo HEX non renderizzato');
    }

    setInputValue(hexInput, '#0F0');
    expect(emitted).toEqual(['#00ff00']);

    setInputValue(hexInput, '#zzz');
    expect(emitted).toEqual(['#00ff00']);
    expect(hexInput.getAttribute('aria-invalid')).toBe('true');
    expect(container.textContent).toContain('Usa il formato #rgb o #rrggbb');

    unmount();
  });

  it('palette documento: deduplica e click emette e chiude', async () => {
    resetStore([
      makeElement({
        id: 'a',
        fill: '#FF0000',
        stroke: '#00ff00',
        color: '#0000ff',
      }),
      makeElement({
        id: 'b',
        fill: '#ff0000',
        stroke: 'rgb(0, 255, 0)',
        color: 'transparent',
      }),
    ]);
    const { container, emitted, unmount } = mountPicker();

    clickElement(getTrigger(container));
    await flushAsync();

    const background = container.querySelector(
      '[aria-label="Usa colore #ABCDEF"]',
    );
    const red = container.querySelector('[aria-label="Usa colore #FF0000"]');
    const green = container.querySelector('[aria-label="Usa colore #00FF00"]');
    const blue = container.querySelector('[aria-label="Usa colore #0000FF"]');
    expect(background).not.toBeNull();
    expect(red).not.toBeNull();
    expect(green).not.toBeNull();
    expect(blue).not.toBeNull();

    if (!blue) {
      throw new Error('swatch palette non trovato');
    }
    clickElement(blue);
    expect(emitted).toEqual(['#0000ff']);
    expect(getDialog(container)).toBeNull();

    unmount();
  });

  it('contagocce nativo: assente senza EyeDropper, emette se disponibile', async () => {
    const mounted = mountPicker();
    clickElement(getTrigger(mounted.container));
    await flushAsync();
    expect(
      mounted.container.querySelector('[aria-label^="Contagocce"]'),
    ).toBeNull();
    mounted.unmount();

    class MockEyeDropper {
      open(): Promise<{ sRGBHex: string }> {
        return Promise.resolve({ sRGBHex: '#123456' });
      }
    }
    eyeDropperWindow.EyeDropper = MockEyeDropper;

    const withDropper = mountPicker();
    clickElement(getTrigger(withDropper.container));
    await flushAsync();
    const dropperButton = withDropper.container.querySelector(
      '[aria-label^="Contagocce"]',
    );
    expect(dropperButton).not.toBeNull();
    if (!dropperButton) {
      throw new Error('bottone contagocce non trovato');
    }
    clickElement(dropperButton);
    await flushAsync();
    expect(withDropper.emitted).toEqual(['#123456']);
    expect(getDialog(withDropper.container)).toBeNull();

    withDropper.unmount();
  });

  it('sezione immagine del documento: nessun crash in jsdom senza canvas', async () => {
    resetStore([
      makeElement({
        id: 'img-1',
        type: 'IMAGE',
        imageSrc:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
        alt: 'Foto documento',
      }),
    ]);
    const { container, unmount } = mountPicker();

    clickElement(getTrigger(container));
    await flushAsync();

    expect(container.textContent).toContain('Da immagine');
    const thumb = container.querySelector(
      '[aria-label="Campionare colore da Foto documento (nel documento)"]',
    );
    expect(thumb).not.toBeNull();
    if (thumb) {
      clickElement(thumb);
      await flushAsync();
    }
    // Canvas 2D assente in jsdom: il popover resta aperto, nessun crash.
    expect(getDialog(container)).not.toBeNull();

    unmount();
  });

  it('risincronizza il trigger a un cambio esterno del valore', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = ReactDOM.createRoot(container);
    const emitted: string[] = [];
    const noop = (hex: string): void => {
      emitted.push(hex);
    };

    act(() => {
      root.render(
        <ColorPicker id="ext-color" value="#ff0000" onChange={noop} />,
      );
    });
    expect(container.textContent).toContain('#FF0000');

    act(() => {
      root.render(
        <ColorPicker id="ext-color" value="#0000FF" onChange={noop} />,
      );
    });
    expect(container.textContent).toContain('#0000FF');
    expect(emitted).toEqual([]);

    act(() => root.unmount());
    container.remove();
  });
});
