import ReactDOM from 'react-dom/client';
import { act, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementRenderer } from '../canvas/ElementRenderer';
import type { CanvasElement, ElementType } from '../store/types';

vi.mock('react-konva', async () => {
  const ReactModule = await import('react');
  const createNode = (name: string) =>
    ReactModule.forwardRef<HTMLDivElement, Record<string, unknown>>(
      (props, ref) =>
        ReactModule.createElement(
          'div',
          {
            ref,
            'data-testid': `konva-${name}`,
            'data-sides': props.sides ? String(props.sides) : null,
            'data-num-points': props.numPoints ? String(props.numPoints) : null,
          },
          props.children as ReactNode,
        ),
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
          { ref, 'data-testid': 'konva-text' },
          typeof props.text === 'string' ? props.text : null,
        ),
    ),
  };
});

function makeElement(overrides: Partial<CanvasElement> = {}): CanvasElement {
  return {
    id: 'shape-1',
    type: 'SHAPE' as ElementType,
    x: 10,
    y: 20,
    width: 120,
    height: 120,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    locked: false,
    visible: true,
    fill: '#ffffff',
    stroke: '#334155',
    strokeWidth: 0,
    opacity: 1,
    text: '',
    fontFamily: 'Arial',
    fontSize: 16,
    color: '#0f172a',
    textAlign: 'left',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    ...overrides,
  };
}

describe('ElementRenderer shape dispatch', () => {
  let container = document.createElement('div');
  let root = ReactDOM.createRoot(container);

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  function renderElement(element: CanvasElement): HTMLElement {
    act(() => {
      root.render(
        <ElementRenderer
          element={element}
          registerNode={vi.fn()}
          unregisterNode={vi.fn()}
          onSelect={vi.fn()}
          onDragEnd={vi.fn()}
        />,
      );
    });
    return container;
  }

  it.each([
    ['rect', 'rect'],
    ['square', 'rect'],
    ['circle', 'circle'],
    ['ellipse', 'ellipse'],
    ['line', 'line'],
    ['triangle', 'regular-polygon'],
    ['pentagon', 'regular-polygon'],
    ['hexagon', 'regular-polygon'],
    ['octagon', 'regular-polygon'],
    ['arrow-right', 'arrow'],
    ['arrow-left', 'arrow'],
    ['arrow-up', 'arrow'],
    ['arrow-down', 'arrow'],
    ['arrow-double', 'group'],
    ['star-5', 'star'],
    ['star-6', 'star'],
    ['star-8', 'star'],
    ['badge', 'rect'],
    ['seal', 'circle'],
    ['label', 'rect'],
    ['ribbon', 'path'],
    ['chevron', 'path'],
    ['streamer', 'path'],
    ['balloon', 'path'],
    ['speech', 'path'],
    ['callout-rect', 'path'],
    ['tag', 'path'],
  ])('renders %s using the %s Konva node', (shapeType, expectedNode) => {
    const returned = renderElement(makeElement({ shapeType }));
    expect(
      returned.querySelector(`[data-testid="konva-${expectedNode}"]`),
    ).not.toBeNull();
  });

  it('renders stars with the right number of points', () => {
    const five = renderElement(makeElement({ shapeType: 'star-5' }));
    expect(
      five
        .querySelector('[data-testid="konva-star"]')
        ?.getAttribute('data-num-points'),
    ).toBe('5');

    const six = renderElement(makeElement({ shapeType: 'star-6' }));
    expect(
      six
        .querySelector('[data-testid="konva-star"]')
        ?.getAttribute('data-num-points'),
    ).toBe('6');

    const eight = renderElement(makeElement({ shapeType: 'star-8' }));
    expect(
      eight
        .querySelector('[data-testid="konva-star"]')
        ?.getAttribute('data-num-points'),
    ).toBe('8');
  });

  it('renders an IMAGE placeholder when imageSrc is null', () => {
    const returned = renderElement(
      makeElement({ type: 'IMAGE', shapeType: 'image', imageSrc: null }),
    );
    expect(returned.querySelector('[data-testid="konva-image"]')).toBeNull();
    expect(
      returned.querySelector('[data-testid="konva-group"]'),
    ).not.toBeNull();
    expect(returned.textContent).toContain('Immagine');
  });
});
