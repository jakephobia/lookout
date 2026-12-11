import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { useProjectStore } from '../store/useProjectStore';
import { CanvasLayer, getTransformPatch } from '../canvas/CanvasLayer';
import { CanvasStage } from '../canvas/CanvasStage';
import type { CanvasElement, ElementType } from '../store/types';

const mockCanvas = vi.hoisted(() => ({}));
const mockKonva = vi.hoisted(() => ({ default: {} }));

vi.mock('canvas', () => mockCanvas);
vi.mock('konva', () => mockKonva);

vi.mock('react-konva', () => {
  function Stage(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-stage">{props.children}</div>;
  }
  function Layer(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-layer">{props.children}</div>;
  }
  function Rect(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-rect">{props.children}</div>;
  }
  function Text(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-text">{props.children}</div>;
  }
  function Group(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-group">{props.children}</div>;
  }
  function Image(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-image">{props.children}</div>;
  }
  function Line(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-line">{props.children}</div>;
  }
  function Transformer(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-transformer">{props.children}</div>;
  }
  function Arrow(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-arrow">{props.children}</div>;
  }
  function Circle(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-circle">{props.children}</div>;
  }
  function Ellipse(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-ellipse">{props.children}</div>;
  }
  function Path(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-path">{props.children}</div>;
  }
  function RegularPolygon(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-regular-polygon">{props.children}</div>;
  }
  function Star(props: { children?: React.ReactNode }) {
    return <div data-testid="konva-star">{props.children}</div>;
  }
  return {
    Stage,
    Layer,
    Rect,
    Text,
    Group,
    Image,
    Line,
    Transformer,
    Arrow,
    Circle,
    Ellipse,
    Path,
    RegularPolygon,
    Star,
  };
});

const tokenStyles = new Map<string, string>([
  ['--color-neutral-0', '#ffffff'],
  ['--shadow-lg', '0 12px 24px 0 rgba(15,23,42,.20)'],
  ['--color-accent-600', '#2563eb'],
  ['--color-accent-100', '#dbeafe'],
  ['--color-primary-300', '#94a3b8'],
  ['--state-error', '#dc2626'],
  ['--color-primary-900', '#0f172a'],
  ['--color-primary-200', '#cbd5e1'],
  ['--color-primary-500', '#334155'],
  ['--canvas-600', '600px'],
]);

function mockTokens() {
  const mockImplementation = (_element: Element) =>
    ({
      getPropertyValue: (name: string) => tokenStyles.get(name) || '',
    }) as unknown as CSSStyleDeclaration;
  vi.spyOn(window, 'getComputedStyle').mockImplementation(mockImplementation);
  (globalThis as unknown as { getComputedStyle: unknown }).getComputedStyle =
    mockImplementation;
}

function makeElement(
  id: string,
  overrides: Partial<CanvasElement> = {},
): CanvasElement {
  return {
    id,
    type: 'SHAPE' as ElementType,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    locked: false,
    visible: true,
    fill: '#ffffff',
    stroke: '#cbd5e1',
    strokeWidth: 1,
    opacity: 1,
    text: '',
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#1e293b',
    textAlign: 'left',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    ...overrides,
  };
}

describe('CanvasLayer', () => {
  let container: HTMLDivElement = document.createElement('div');
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;

  beforeEach(() => {
    mockTokens();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);

    const state = useProjectStore.getState();
    state.setProject({
      elements: [
        makeElement('text-1', {
          type: 'TEXT',
          x: 100,
          y: 100,
          width: 220,
          height: 56,
          text: 'Ciao',
        }),
        makeElement('shape-1', { type: 'SHAPE', x: 200, y: 200 }),
      ],
      page: {
        width: 600,
        height: 900,
        backgroundColor: '#ffffff',
        gridSize: 10,
        safeOutlook: false,
      },
    });
  });

  afterEach(() => {
    act(() => {
      root!.unmount();
    });
    document.body.removeChild(container);
    vi.restoreAllMocks();
  });

  it('renders a canvas stage', () => {
    act(() => {
      root!.render(
        <CanvasStage width={600} height={900} zoom={1}>
          <CanvasLayer />
        </CanvasStage>,
      );
    });
    expect(
      container.querySelector('[data-testid="konva-stage"]'),
    ).not.toBeNull();
  });

  it('renders a layer with the canvas elements', () => {
    act(() => {
      root!.render(
        <CanvasStage width={600} height={900} zoom={1}>
          <CanvasLayer />
        </CanvasStage>,
      );
    });
    const layer = container.querySelector('[data-testid="konva-layer"]');
    expect(layer).not.toBeNull();
    expect(
      container.querySelectorAll('[data-testid="konva-rect"]').length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      container.querySelector('[data-testid="konva-text"]'),
    ).not.toBeNull();
  });

  it('renders the transformer when an element is selected', () => {
    const state = useProjectStore.getState();
    state.selectMulti(['text-1']);
    act(() => {
      root!.render(
        <CanvasStage width={600} height={900} zoom={1}>
          <CanvasLayer />
        </CanvasStage>,
      );
    });
    expect(
      container.querySelector('[data-testid="konva-transformer"]'),
    ).not.toBeNull();
  });

  it('does not persist width/height when the node does not expose them', () => {
    const patch = getTransformPatch({
      x: () => 10,
      y: () => 20,
      rotation: () => 45,
      scaleX: () => 2,
      scaleY: () => 1.5,
      width: () => 0,
      height: () => Number.NaN,
    });

    expect(patch).toEqual({
      x: 10,
      y: 20,
      rotation: 45,
      scaleX: 2,
      scaleY: 1.5,
    });
  });

  it('produces a stable render snapshot', () => {
    act(() => {
      root!.render(
        <CanvasStage width={600} height={900} zoom={1}>
          <CanvasLayer />
        </CanvasStage>,
      );
    });
    expect(container.innerHTML).toMatchSnapshot();
  });
});
