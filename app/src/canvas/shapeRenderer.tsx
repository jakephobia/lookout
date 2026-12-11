/* LOOKOUT — Renderer Konva per gli elementi SHAPE della toolbox (Fase 6).
 *
 * Ogni `shapeType` mappa a un nodo react-konva. `x`, `y`, `width`, `height`,
 * `rotation`, `fill`, `stroke`, `strokeWidth`, `opacity`, `scaleX`, `scaleY`
 * vengono letti dall'elemento del canvas.
 */

import type { ReactElement } from 'react';
import {
  Arrow,
  Circle,
  Ellipse,
  Group,
  Line,
  Path,
  Rect,
  RegularPolygon,
  Star,
} from 'react-konva';
import type { CanvasElement } from '../store/types';

interface ShapeNodeProps {
  element: CanvasElement;
}

/* Percorsi SVG disegnati su una griglia 100x100. Il nodo Path li ridimensiona
 * con scaleX/scaleY, quindi i numeri restano assoluti (0-100). */
const SHAPE_PATHS: Record<string, string> = {
  ribbon: 'M0,0 L100,0 L100,60 L90,100 L0,100 L10,60 Z',
  chevron: 'M0,50 L80,0 L100,50 L80,100 Z',
  streamer: 'M0,0 L100,0 L70,100 L0,100 Z',
  balloon:
    'M40,0 C70,0 90,30 90,60 L110,80 C120,85 120,100 110,105 L90,115 C80,125 60,125 50,115 L30,100 C20,90 20,60 30,40 Z',
  speech: 'M0,0 L80,0 L80,70 L100,70 L50,100 L0,70 Z',
  'callout-rect': 'M0,0 L70,0 L70,80 L100,80 L50,100 L30,80 L0,80 Z',
  tag: 'M20,0 L100,0 L100,100 L0,100 L0,20 Z',
};

function rectNode(element: CanvasElement) {
  return (
    <Rect
      x={element.x}
      y={element.y}
      width={element.width}
      height={element.height}
      rotation={element.rotation}
      scaleX={element.scaleX}
      scaleY={element.scaleY}
      opacity={element.opacity}
      fill={element.fill}
      stroke={element.stroke}
      strokeWidth={element.strokeWidth}
      cornerRadius={element.cornerRadius}
      draggable={!element.locked}
      listening={element.visible}
    />
  );
}

function imagePlaceholderNode(element: CanvasElement) {
  return (
    <Group
      x={element.x}
      y={element.y}
      rotation={element.rotation}
      scaleX={element.scaleX}
      scaleY={element.scaleY}
      opacity={element.opacity}
      draggable={!element.locked}
      listening={element.visible}
    >
      <Rect
        width={element.width}
        height={element.height}
        fill={element.fill}
        stroke={element.stroke}
        strokeWidth={element.strokeWidth}
        cornerRadius={element.cornerRadius}
      />
    </Group>
  );
}

function circleNode(element: CanvasElement) {
  const { width, height, fill, stroke, strokeWidth, x, y, ...common } = element;
  return (
    <Circle
      {...common}
      x={x + width / 2}
      y={y + height / 2}
      radius={Math.min(width, height) / 2}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

function ellipseNode(element: CanvasElement) {
  const { width, height, fill, stroke, strokeWidth, x, y, ...common } = element;
  return (
    <Ellipse
      {...common}
      x={x + width / 2}
      y={y + height / 2}
      radiusX={width / 2}
      radiusY={height / 2}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

function lineNode(element: CanvasElement) {
  const { width, fill, stroke, strokeWidth, ...common } = element;
  return (
    <Line
      {...common}
      points={[0, 0, width, 0]}
      stroke={stroke || fill}
      strokeWidth={strokeWidth}
      lineCap="round"
      lineJoin="round"
    />
  );
}

function regularPolygonNode(element: CanvasElement, sides: number) {
  const { width, height, fill, stroke, strokeWidth, x, y, ...common } = element;
  return (
    <RegularPolygon
      {...common}
      x={x + width / 2}
      y={y + height / 2}
      sides={sides}
      radius={Math.min(width, height) / 2}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

function starNode(element: CanvasElement, numPoints: number) {
  const { width, height, fill, stroke, strokeWidth, x, y, ...common } = element;
  const radius = Math.min(width, height) / 2;
  return (
    <Star
      {...common}
      x={x + width / 2}
      y={y + height / 2}
      numPoints={numPoints}
      innerRadius={radius * 0.5}
      outerRadius={radius}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

function arrowNode(
  element: CanvasElement,
  points: number[],
  pointerLength: number,
  pointerWidth: number,
) {
  const { stroke, fill, strokeWidth, ...common } = element;
  return (
    <Arrow
      {...common}
      points={points}
      stroke={stroke || fill}
      strokeWidth={strokeWidth}
      pointerLength={pointerLength}
      pointerWidth={pointerWidth}
    />
  );
}

function doubleArrowNode(element: CanvasElement) {
  const { width, height, stroke, fill, strokeWidth, ...common } = element;
  return (
    <Group {...common}>
      <Arrow
        points={[0, height / 2, width / 2, height / 2]}
        stroke={stroke || fill}
        strokeWidth={strokeWidth}
        pointerLength={width * 0.2}
        pointerWidth={height * 0.6}
      />
      <Arrow
        points={[width, height / 2, width / 2, height / 2]}
        stroke={stroke || fill}
        strokeWidth={strokeWidth}
        pointerLength={width * 0.2}
        pointerWidth={height * 0.6}
      />
    </Group>
  );
}

function badgeNode(element: CanvasElement) {
  const { width, height, fill, stroke, strokeWidth, ...common } = element;
  return (
    <Rect
      {...common}
      width={width}
      height={height}
      cornerRadius={height / 2}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

function pathNode(element: CanvasElement) {
  const { shapeType, width, height, fill, stroke, strokeWidth, ...common } =
    element;
  const data = SHAPE_PATHS[shapeType ?? ''];
  if (!data) {
    return null;
  }
  // Il path è disegnato in un box 100x100: il "fit" sulla dimensione
  // dell'elemento sta sul Path interno, mentre lo scale utente resta sul
  // Group esterno. Così il Transformer non moltiplica due volte il fit.
  return (
    <Group {...common}>
      <Path
        data={data}
        scaleX={width / 100}
        scaleY={height / 100}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    </Group>
  );
}

type ShapeNodeRenderer = (element: CanvasElement) => ReactElement | null;

const SHAPE_NODES: Record<string, ShapeNodeRenderer> = {
  circle: circleNode,
  ellipse: ellipseNode,
  line: lineNode,
  triangle: el => regularPolygonNode(el, 3),
  pentagon: el => regularPolygonNode(el, 5),
  hexagon: el => regularPolygonNode(el, 6),
  octagon: el => regularPolygonNode(el, 8),
  'star-5': el => starNode(el, 5),
  'star-6': el => starNode(el, 6),
  'star-8': el => starNode(el, 8),
  'arrow-right': el =>
    arrowNode(
      el,
      [0, el.height / 2, el.width, el.height / 2],
      el.width * 0.3,
      el.height * 0.6,
    ),
  'arrow-left': el =>
    arrowNode(
      el,
      [el.width, el.height / 2, 0, el.height / 2],
      el.width * 0.3,
      el.height * 0.6,
    ),
  'arrow-up': el =>
    arrowNode(
      el,
      [el.width / 2, el.height, el.width / 2, 0],
      el.height * 0.3,
      el.width * 0.6,
    ),
  'arrow-down': el =>
    arrowNode(
      el,
      [el.width / 2, 0, el.width / 2, el.height],
      el.height * 0.3,
      el.width * 0.6,
    ),
  'arrow-double': doubleArrowNode,
  badge: badgeNode,
  seal: circleNode,
  label: rectNode,
  ribbon: pathNode,
  chevron: pathNode,
  streamer: pathNode,
  balloon: pathNode,
  speech: pathNode,
  'callout-rect': pathNode,
  tag: pathNode,
  spacer: rectNode,
  image: imagePlaceholderNode,
  gif: imagePlaceholderNode,
  svg: imagePlaceholderNode,
};

export function renderShapeElement({
  element,
}: ShapeNodeProps): ReactElement | null {
  const { shapeType } = element;
  const shapeElement = { ...element };
  /* zIndex è gestito dall'ordine del Layer Konva, non dal singolo nodo. */
  delete (shapeElement as Partial<CanvasElement>).zIndex;
  const node = SHAPE_NODES[shapeType ?? ''];
  if (node) {
    return node(shapeElement);
  }
  return rectNode(shapeElement);
}
