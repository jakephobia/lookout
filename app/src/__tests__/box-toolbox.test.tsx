import { act, createElement, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementRenderer } from '../canvas/ElementRenderer';
import { Toolbox } from '../components/Toolbox';
import { compileExport } from '../compiler/compileExport';
import { OUTLOOK_BOX_PRESETS } from '../presets/presets';
import {
  createBoxElementsFromToolboxItem,
  defaultTheme,
  toolboxItemsByCategory,
} from '../store/elementFactory';
import type { PageSettings } from '../store/types';
import { useProjectStore } from '../store/useProjectStore';

vi.mock('react-konva', async () => {
  const ReactModule = await import('react');
  const createNode = (name: string) =>
    ReactModule.forwardRef<HTMLDivElement, Record<string, unknown>>(
      (props, ref) => {
        const attrs: Record<string, string | null> = {
          ref: null as unknown as string,
          'data-testid': `konva-${name}`,
          'data-fill': props.fill ? String(props.fill) : null,
          'data-stroke': props.stroke ? String(props.stroke) : null,
          'data-stroke-width':
            typeof props.strokeWidth === 'number'
              ? String(props.strokeWidth)
              : null,
          'data-corner-radius': Array.isArray(props.cornerRadius)
            ? (props.cornerRadius as number[]).join(',')
            : typeof props.cornerRadius === 'number'
              ? String(props.cornerRadius)
              : null,
          'data-dash': Array.isArray(props.dash)
            ? (props.dash as number[]).join(',')
            : null,
          'data-width':
            typeof props.width === 'number' ? String(props.width) : null,
          'data-height':
            typeof props.height === 'number' ? String(props.height) : null,
          'data-x': typeof props.x === 'number' ? String(props.x) : null,
        };
        return ReactModule.createElement(
          'div',
          { ...attrs, ref },
          props.children as ReactNode,
        );
      },
    );

  return {
    Arrow: createNode('arrow'),
    Circle: createNode('circle'),
    Ellipse: createNode('ellipse'),
    Group: createNode('group'),
    Image: createNode('image'),
    Line: createNode('line'),
    Path: createNode('path'),
    Rect: createNode('rect'),
    RegularPolygon: createNode('regular-polygon'),
    Star: createNode('star'),
    Text: ReactModule.forwardRef<HTMLDivElement, Record<string, unknown>>(
      (props, ref) =>
        ReactModule.createElement(
          'div',
          {
            ref,
            'data-testid': 'konva-text',
            'data-font-size':
              typeof props.fontSize === 'number'
                ? String(props.fontSize)
                : null,
            'data-fill': props.fill ? String(props.fill) : null,
          },
          typeof props.text === 'string' ? props.text : null,
        ),
    ),
  };
});

const PAGE: PageSettings = {
  width: 600,
  height: 900,
  backgroundColor: '#ffffff',
  gridSize: 10,
  safeOutlook: true,
};

const tokenStyles = new Map<string, string>([
  ['--color-neutral-0', '#ffffff'],
  ['--color-primary-300', '#94a3b8'],
  ['--color-primary-900', '#0f172a'],
  ['--font-email-2', 'Calibri, Carlito, sans-serif'],
]);

function mockTokens(): void {
  const mockImplementation = (_element: Element) =>
    ({
      getPropertyValue: (name: string) => tokenStyles.get(name) || '',
    }) as unknown as CSSStyleDeclaration;
  vi.spyOn(window, 'getComputedStyle').mockImplementation(mockImplementation);
  (globalThis as unknown as { getComputedStyle: unknown }).getComputedStyle =
    mockImplementation;
}

function resetStore(): void {
  useProjectStore.getState().setProject({ elements: [], page: { ...PAGE } });
}

function mountToolbox() {
  mockTokens();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  const onAdd = vi.fn();
  act(() => {
    root.render(createElement(Toolbox, { onAdd }));
  });
  return {
    container,
    onAdd,
    unmount: () => {
      act(() => root.unmount());
      document.body.removeChild(container);
      vi.restoreAllMocks();
    },
  };
}

function clickElement(element: Element): void {
  act(() => {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
  });
}

describe('Toolbox Box — inserimento multi-elemento', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('cliccando un box crea radice CONTAINER e figlio TEXT e seleziona la radice', () => {
    const { container, onAdd, unmount } = mountToolbox();
    const header = Array.from(
      container.querySelectorAll('button[aria-expanded]'),
    ).find(button => button.textContent?.includes('Box'));
    expect(header).toBeDefined();
    clickElement(header!);

    const card = container.querySelector(
      '[aria-label="Aggiungi Card arrotondata (Box)"]',
    );
    expect(card).not.toBeNull();
    expect(card?.getAttribute('draggable')).toBe('false');
    clickElement(card!);

    const state = useProjectStore.getState();
    expect(state.elements).toHaveLength(2);
    const roots = state.elements.filter(element => !element.parentId);
    const children = state.elements.filter(element => element.parentId);
    expect(roots).toHaveLength(1);
    expect(roots[0]?.type).toBe('CONTAINER');
    expect(roots[0]?.shapeType).toBe('box-card');
    expect(roots[0]?.cornerRadius).toBe(12);
    expect(children).toHaveLength(1);
    expect(children[0]?.type).toBe('TEXT');
    expect(children[0]?.parentId).toBe(roots[0]?.id);
    expect(state.selectedIds).toEqual([roots[0]?.id]);
    expect(onAdd).not.toHaveBeenCalled();

    const result = compileExport(state.elements, state.page);
    expect(result.html).toContain('Titolo della card');
    expect(result.html).toContain('background-color:#f1f5f9');
    unmount();
  });

  it('ogni box della categoria Box inserisce container + testo con stili default coerenti', () => {
    const { container, unmount } = mountToolbox();
    const header = Array.from(
      container.querySelectorAll('button[aria-expanded]'),
    ).find(button => button.textContent?.includes('Box'));
    expect(header).toBeDefined();
    clickElement(header!);

    const items = toolboxItemsByCategory('Box');
    expect(items.length).toBeGreaterThanOrEqual(5);
    for (const item of items) {
      resetStore();
      const card = container.querySelector(
        `[aria-label="Aggiungi ${item.label} (Box)"]`,
      );
      expect(card, item.id).not.toBeNull();
      clickElement(card!);

      const state = useProjectStore.getState();
      expect(state.elements, item.id).toHaveLength(2);
      const root = state.elements.find(element => !element.parentId);
      const child = state.elements.find(element => element.parentId);
      expect(root, item.id).toBeDefined();
      expect(child, item.id).toBeDefined();
      expect(root?.type, item.id).toBe('CONTAINER');
      expect(root?.shapeType, item.id).toBe(item.shapeType);
      expect(root?.fill, item.id).toBeTruthy();
      expect(root?.stroke, item.id).toBeTruthy();
      expect(root?.cornerRadius, item.id).toBeGreaterThanOrEqual(0);
      expect(root?.borderStyle, item.id).toBeDefined();
      // Solo "con bordo" e "tratteggiato" hanno spessore 1 visibile da subito;
      // tutti gli altri box restano a bordo 0 come gli elementi generici.
      const expectedBorder =
        item.id === 'box-bordered' || item.id === 'box-dashed' ? 1 : 0;
      expect(root?.strokeWidth, item.id).toBe(expectedBorder);
      expect(child?.type, item.id).toBe('TEXT');
      expect(child?.parentId, item.id).toBe(root?.id);
      expect(child?.text, item.id).toBeTruthy();
      expect(child?.fontSize, item.id).toBeGreaterThan(0);
      expect(child?.fill, item.id).toBe('transparent');
      expect(child?.strokeWidth, item.id).toBe(0);
      expect(child!.x, item.id).toBeGreaterThan(root!.x);
      expect(child!.y, item.id).toBeGreaterThan(root!.y);
      expect(child!.x + child!.width, item.id).toBeLessThanOrEqual(
        root!.x + root!.width,
      );
      expect(child!.y + child!.height, item.id).toBeLessThanOrEqual(
        root!.y + root!.height,
      );
    }
    unmount();
  });

  it('container e figlio testo restano modificabili e si muovono insieme', () => {
    const { container, unmount } = mountToolbox();
    const header = Array.from(
      container.querySelectorAll('button[aria-expanded]'),
    ).find(button => button.textContent?.includes('Box'));
    clickElement(header!);
    const card = container.querySelector(
      '[aria-label="Aggiungi Banner / Striscia (Box)"]',
    );
    expect(card).not.toBeNull();
    clickElement(card!);

    const store = useProjectStore.getState();
    const root = store.elements.find(element => !element.parentId)!;
    const child = store.elements.find(element => element.parentId)!;

    // Proprietà modificabili dal PropertiesPanel sul container.
    act(() => {
      store.updateElement(root.id, {
        fill: '#112233',
        stroke: '#445566',
        strokeWidth: 3,
        borderStyle: 'dashed',
        cornerRadius: 16,
      });
    });
    // Tipografia e testo del figlio modificabili dal PropertiesPanel.
    act(() => {
      store.updateElement(child.id, {
        text: 'Nuovo banner',
        color: '#ffee00',
        fontSize: 18,
        fontFamily: 'Georgia',
      });
    });

    let state = useProjectStore.getState();
    const updatedRoot = state.elements.find(element => element.id === root.id)!;
    const updatedChild = state.elements.find(
      element => element.id === child.id,
    )!;
    expect(updatedRoot).toMatchObject({
      fill: '#112233',
      stroke: '#445566',
      strokeWidth: 3,
      borderStyle: 'dashed',
      cornerRadius: 16,
    });
    expect(updatedChild).toMatchObject({
      text: 'Nuovo banner',
      color: '#ffee00',
      fontSize: 18,
      fontFamily: 'Georgia',
      parentId: root.id,
    });

    // Spostando il container si muovono anche i figli (gerarchia/drag).
    act(() => {
      state.moveElement(root.id, root.x + 40, root.y + 30);
    });
    state = useProjectStore.getState();
    const movedRoot = state.elements.find(element => element.id === root.id)!;
    const movedChild = state.elements.find(element => element.id === child.id)!;
    expect(movedRoot.x).toBe(root.x + 40);
    expect(movedRoot.y).toBe(root.y + 30);
    expect(movedChild.x).toBe(child.x + 40);
    expect(movedChild.y).toBe(child.y + 30);
    expect(movedChild.parentId).toBe(root.id);

    unmount();
  });

  it('ogni box della categoria Box mostra la preview visiva fedele al preset', () => {
    const { container, unmount } = mountToolbox();
    const header = Array.from(
      container.querySelectorAll('button[aria-expanded]'),
    ).find(button => button.textContent?.includes('Box'));
    expect(header).toBeDefined();
    clickElement(header!);

    const items = toolboxItemsByCategory('Box');
    const previews = container.querySelectorAll('[data-box-preview]');
    expect(previews).toHaveLength(items.length);

    for (const item of items) {
      const preset = OUTLOOK_BOX_PRESETS.find(
        candidate => candidate.kind === item.box,
      );
      expect(preset, item.id).toBeDefined();
      const preview = container.querySelector(
        `[data-testid="box-preview-${item.id}"]`,
      );
      expect(preview, item.id).not.toBeNull();
      expect(preview?.getAttribute('data-box-preview')).toBe(item.box);
      expect(preview?.getAttribute('title')).toBe(`Anteprima: ${item.label}`);
      expect(preview?.getAttribute('aria-label')).toBe(
        `Anteprima: ${item.label}`,
      );
      const card = preview?.closest('[role="button"]');
      expect(card).not.toBeNull();

      const surface = preview?.querySelector(
        '[data-box-preview-surface="true"]',
      );
      expect(surface, item.id).not.toBeNull();
      expect(surface?.getAttribute('data-preview-fill')).toBe(
        preset?.rootDefaults.fill,
      );
      expect(surface?.getAttribute('data-preview-stroke')).toBe(
        preset?.rootDefaults.stroke,
      );
      const expectedBorder =
        item.id === 'box-bordered' || item.id === 'box-dashed' ? '1' : '0';
      expect(surface?.getAttribute('data-preview-stroke-width')).toBe(
        expectedBorder,
      );
      expect(surface?.getAttribute('data-preview-border-style')).toBe(
        preset?.rootDefaults.borderStyle,
      );
      if (item.id === 'box-bordered' || item.id === 'box-dashed') {
        expect((surface as HTMLElement).style.borderStyle).toBe(
          item.id === 'box-bordered' ? 'solid' : 'dashed',
        );
      } else {
        expect((surface as HTMLElement).style.borderStyle).toBe('none');
      }

      const text = preview?.querySelector('[data-box-preview-text="true"]');
      const textChild = preset?.children[0]?.defaults;
      expect(text?.textContent).toBe(textChild?.text);
      expect(text?.getAttribute('data-preview-color')).toBe(textChild?.color);
      expect(text?.getAttribute('data-preview-text-align')).toBe(
        textChild?.textAlign,
      );
      expect(text?.getAttribute('data-preview-font-weight')).toBe(
        String(textChild?.fontWeight ?? 'normal'),
      );
      expect(
        parseInt((text as HTMLElement).style.fontSize, 10),
      ).toBeGreaterThan(0);

      const accent = preview?.querySelector('[data-box-preview-accent="true"]');
      if (item.id === 'box-accent') {
        expect(accent, item.id).not.toBeNull();
        expect(accent?.getAttribute('data-preview-accent-color')).toBe(
          preset?.rootDefaults.stroke,
        );
      } else {
        expect(accent, item.id).toBeNull();
      }
    }
    unmount();
  });

  it('renderizza dash proporzionale al bordo e barra accento su Konva', () => {
    const render = (
      element: ReturnType<typeof createBoxElementsFromToolboxItem>[number],
    ) => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const reactRoot = ReactDOM.createRoot(container);
      act(() => {
        reactRoot.render(
          <ElementRenderer
            element={element}
            registerNode={vi.fn()}
            unregisterNode={vi.fn()}
            onSelect={vi.fn()}
            onDragEnd={vi.fn()}
          />,
        );
      });
      return {
        container,
        unmount: () => {
          act(() => {
            reactRoot.unmount();
          });
          document.body.removeChild(container);
        },
      };
    };
    const item = (id: string) =>
      toolboxItemsByCategory('Box').find(candidate => candidate.id === id)!;

    const dashed = render(
      createBoxElementsFromToolboxItem(
        item('box-dashed'),
        'dashed',
        0,
        10,
        defaultTheme(),
      )[0]!,
    );
    const dashedRect = dashed.container.querySelector(
      '[data-testid="konva-rect"]',
    );
    expect(dashedRect?.getAttribute('data-stroke-width')).toBe('1');
    expect(dashedRect?.getAttribute('data-dash')).toBe('3,2');
    dashed.unmount();

    const bordered = render(
      createBoxElementsFromToolboxItem(
        item('box-bordered'),
        'bordered',
        0,
        10,
        defaultTheme(),
      )[0]!,
    );
    const borderedRect = bordered.container.querySelector(
      '[data-testid="konva-rect"]',
    );
    expect(borderedRect?.getAttribute('data-stroke-width')).toBe('1');
    expect(borderedRect?.getAttribute('data-dash')).toBeNull();
    bordered.unmount();

    const accent = render(
      createBoxElementsFromToolboxItem(
        item('box-accent'),
        'accent',
        0,
        10,
        defaultTheme(),
      )[0]!,
    );
    const accentRects = accent.container.querySelectorAll(
      '[data-testid="konva-rect"]',
    );
    expect(accentRects).toHaveLength(2);
    expect(accentRects[1]?.getAttribute('data-fill')).toBe('#2563eb');
    expect(accentRects[1]?.getAttribute('data-width')).toBe('5');
    expect(accentRects[1]?.getAttribute('data-height')).toBe('96');
    expect(accentRects[1]?.getAttribute('data-corner-radius')).toBe('8,0,0,8');
    accent.unmount();

    const dotted = render({
      ...createBoxElementsFromToolboxItem(
        item('box-dashed'),
        'dotted',
        0,
        10,
        defaultTheme(),
      )[0]!,
      borderStyle: 'dotted',
      strokeWidth: 2,
    });
    const dottedRect = dotted.container.querySelector(
      '[data-testid="konva-rect"]',
    );
    expect(dottedRect?.getAttribute('data-dash')).toBe('2,2');
    dotted.unmount();
  });

  it('renderizza container e testo del box su Konva', () => {
    const [root, child] = createBoxElementsFromToolboxItem(
      toolboxItemsByCategory('Box').find(item => item.id === 'box-card')!,
      'box-root',
      20,
      30,
      defaultTheme(),
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    const reactRoot = ReactDOM.createRoot(container);
    const registerNode = vi.fn();
    const unregisterNode = vi.fn();
    act(() => {
      reactRoot.render(
        <>
          <ElementRenderer
            element={root!}
            registerNode={registerNode}
            unregisterNode={unregisterNode}
            onSelect={vi.fn()}
            onDragEnd={vi.fn()}
          />
          <ElementRenderer
            element={child!}
            registerNode={registerNode}
            unregisterNode={unregisterNode}
            onSelect={vi.fn()}
            onDragEnd={vi.fn()}
          />
        </>,
      );
    });
    const rect = container.querySelector('[data-testid="konva-rect"]');
    expect(rect).not.toBeNull();
    expect(rect?.getAttribute('data-fill')).toBe('#f1f5f9');
    expect(rect?.getAttribute('data-corner-radius')).toBe('12');
    expect(rect?.getAttribute('data-stroke-width')).toBe('0');
    const text = container.querySelector('[data-testid="konva-text"]');
    expect(text).not.toBeNull();
    expect(text?.textContent).toBe('Titolo della card');
    expect(text?.getAttribute('data-font-size')).toBe('16');
    act(() => {
      reactRoot.unmount();
    });
    document.body.removeChild(container);
  });
});
