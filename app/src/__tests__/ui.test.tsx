/* LOOKOUT — mini design system ui: verifica dei contratti accessibili base. */

import { act, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import {
  Button,
  Icon,
  IconButton,
  Input,
  SegmentedControl,
  Select,
  Slider,
  Swatch,
  type SegmentedOption,
} from '../components/ui';

function mount(node: ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(node);
  });
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

function click(element: Element): void {
  act(() => {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

describe('ui — Icon e IconButton', () => {
  it('icona decorativa: aria-hidden e nessun ruolo immagine', () => {
    const { container, unmount } = mount(<Icon name="check" />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg!.getAttribute('aria-hidden')).toBe('true');
    expect(svg!.getAttribute('role')).toBeNull();
    unmount();
  });

  it('icona con etichetta: ruolo immagine e nome accessibile', () => {
    const { container, unmount } = mount(
      <Icon name="check" label="Confermato" />,
    );
    const svg = container.querySelector('svg');
    expect(svg!.getAttribute('role')).toBe('img');
    expect(svg!.getAttribute('aria-label')).toBe('Confermato');
    expect(svg!.getAttribute('aria-hidden')).toBeNull();
    unmount();
  });

  it('IconButton espone label, title, aria-pressed e disabled', () => {
    const { container, unmount } = mount(
      <IconButton label="Blocca elemento" icon="lock" pressed disabled />,
    );
    const button = container.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Blocca elemento');
    expect(button.getAttribute('title')).toBe('Blocca elemento');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.disabled).toBe(true);
    unmount();
  });
});

describe('ui — controlli', () => {
  it('Button, Input, Select e Slider inoltrano i cambiamenti', () => {
    const changes: string[] = [];
    const { container, unmount } = mount(
      <div>
        <Button variant="primary" onClick={() => changes.push('button')}>
          Salva
        </Button>
        <Input
          aria-label="Titolo"
          value="ciao"
          onChange={event => changes.push(`input:${event.target.value}`)}
        />
        <Select
          aria-label="Griglia"
          value="10"
          options={[
            { value: '5', label: '5 px' },
            { value: '10', label: '10 px' },
          ]}
          onChange={event => changes.push(`select:${event.target.value}`)}
        />
        <Slider
          aria-label="Opacità"
          value={0.5}
          min={0}
          max={1}
          step={0.1}
          onChange={value => changes.push(`slider:${value}`)}
        />
      </div>,
    );

    const button = container.querySelector('button')!;
    expect(button.type).toBe('button');
    click(button);

    const input = container.querySelector(
      'input[aria-label="Titolo"]',
    ) as HTMLInputElement;
    const inputSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    )?.set;
    act(() => {
      inputSetter?.call(input, 'nuovo');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const select = container.querySelector('select') as HTMLSelectElement;
    const selectSetter = Object.getOwnPropertyDescriptor(
      window.HTMLSelectElement.prototype,
      'value',
    )?.set;
    act(() => {
      selectSetter?.call(select, '5');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const slider = container.querySelector(
      'input[type="range"]',
    ) as HTMLInputElement;
    act(() => {
      inputSetter?.call(slider, '0.8');
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(changes).toEqual([
      'button',
      'input:nuovo',
      'select:5',
      'slider:0.8',
    ]);
    unmount();
  });

  it('Swatch decorativo e con etichetta', () => {
    const { container, unmount } = mount(
      <div>
        <Swatch color="var(--color-accent-600)" />
        <Swatch color="var(--color-accent-600)" label="Colore accento" />
      </div>,
    );
    const swatches = container.querySelectorAll('span');
    expect(swatches[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(swatches[1]!.getAttribute('role')).toBe('img');
    expect(swatches[1]!.getAttribute('aria-label')).toBe('Colore accento');
    unmount();
  });
});

function SegmentedHarness({
  options,
}: {
  options: readonly SegmentedOption<string>[];
}) {
  const [value, setValue] = useState(options[0]?.value ?? '');
  return (
    <SegmentedControl
      value={value}
      options={options}
      onChange={setValue}
      ariaLabel="Scelta"
    />
  );
}

function TabsHarness({
  options,
}: {
  options: readonly SegmentedOption<string>[];
}) {
  const [value, setValue] = useState('visual');
  return (
    <SegmentedControl
      value={value}
      options={options}
      onChange={setValue}
      mode="tabs"
      ariaLabel="Viste"
    />
  );
}

describe('ui — SegmentedControl', () => {
  it('gruppo: aria-pressed e cambio valore al click', () => {
    const options: readonly SegmentedOption<string>[] = [
      { value: 'a', label: 'Uno' },
      { value: 'b', label: 'Due' },
    ];
    const { container, unmount } = mount(
      <SegmentedHarness options={options} />,
    );
    const group = container.querySelector(
      '[role="group"][aria-label="Scelta"]',
    );
    expect(group).not.toBeNull();
    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.map(button => button.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
    ]);
    click(buttons[1]!);
    expect(
      Array.from(container.querySelectorAll('button')).map(button =>
        button.getAttribute('aria-pressed'),
      ),
    ).toEqual(['false', 'true']);
    unmount();
  });

  it('schede: ruoli tab, roving tabindex e frecce da tastiera', () => {
    const options: readonly SegmentedOption<string>[] = [
      {
        value: 'visual',
        label: 'Visuale',
        id: 'tab-visual',
        controls: 'panel-visual',
      },
      {
        value: 'code',
        label: 'Codice',
        id: 'tab-code',
        controls: 'panel-code',
      },
    ];
    const { container, unmount } = mount(<TabsHarness options={options} />);
    const tablist = container.querySelector('[role="tablist"]');
    expect(tablist).not.toBeNull();
    const tabs = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    );
    expect(tabs).toHaveLength(2);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    expect(tabs[0]!.tabIndex).toBe(0);
    expect(tabs[1]!.tabIndex).toBe(-1);
    expect(tabs[0]!.getAttribute('aria-controls')).toBe('panel-visual');

    act(() => {
      tabs[0]!.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'ArrowRight',
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    const updatedTabs = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    );
    expect(updatedTabs[1]!.getAttribute('aria-selected')).toBe('true');
    expect(updatedTabs[1]!.tabIndex).toBe(0);
    expect(document.activeElement).toBe(updatedTabs[1]);
    unmount();
  });
});
