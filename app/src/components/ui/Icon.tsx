import type { ReactElement } from 'react';
import { cx } from './classNames';

const DEFAULT_ICON_SIZE = 20;
const ICON_STROKE_WIDTH = 1.5;
const ICON_VIEW_BOX = '0 0 20 20';

export type IconName =
  | 'align-center'
  | 'align-justify'
  | 'align-left'
  | 'align-right'
  | 'alert'
  | 'arrow-double'
  | 'arrow-down'
  | 'arrow-left'
  | 'arrow-right'
  | 'arrow-up'
  | 'attach'
  | 'badge'
  | 'balloon'
  | 'callout'
  | 'check'
  | 'chevron'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-up'
  | 'circle'
  | 'close'
  | 'container'
  | 'copy'
  | 'corner-down-right'
  | 'cta'
  | 'divider'
  | 'download'
  | 'ellipse'
  | 'eye'
  | 'eye-off'
  | 'gif'
  | 'grid'
  | 'group'
  | 'hexagon'
  | 'image'
  | 'label'
  | 'line'
  | 'lock'
  | 'lock-open'
  | 'magnet'
  | 'minus'
  | 'move-bottom'
  | 'move-down'
  | 'move-top'
  | 'move-up'
  | 'octagon'
  | 'pentagon'
  | 'plus'
  | 'rect'
  | 'refresh'
  | 'ribbon'
  | 'seal'
  | 'search'
  | 'spacer'
  | 'speech'
  | 'spinner'
  | 'square'
  | 'star-5'
  | 'star-6'
  | 'star-8'
  | 'streamer'
  | 'svg'
  | 'tag'
  | 'text'
  | 'triangle'
  | 'undo'
  | 'redo'
  | 'x-circle';

const ICON_SHAPES: Record<IconName, ReactElement> = {
  'align-center': (
    <>
      <path d="M3 5h14" />
      <path d="M5.5 10h9" />
      <path d="M4 15h12" />
    </>
  ),
  'align-justify': (
    <>
      <path d="M3 5h14" />
      <path d="M3 10h14" />
      <path d="M3 15h14" />
    </>
  ),
  'align-left': (
    <>
      <path d="M3 5h14" />
      <path d="M3 10h9" />
      <path d="M3 15h12" />
    </>
  ),
  'align-right': (
    <>
      <path d="M3 5h14" />
      <path d="M8 10h9" />
      <path d="M5 15h12" />
    </>
  ),
  alert: (
    <>
      <path d="M10 3 18 17H2L10 3Z" />
      <path d="M10 8v4" />
      <path d="M10 14.5h.01" />
    </>
  ),
  'arrow-double': (
    <>
      <path d="M4 10h12" />
      <path d="m7 7-3 3 3 3" />
      <path d="m13 7 3 3-3 3" />
    </>
  ),
  'arrow-down': (
    <>
      <path d="M10 4v12" />
      <path d="m6 12 4 4 4-4" />
    </>
  ),
  'arrow-left': (
    <>
      <path d="M16 10H4" />
      <path d="m8 6-4 4 4 4" />
    </>
  ),
  'arrow-right': (
    <>
      <path d="M4 10h12" />
      <path d="m12 6 4 4-4 4" />
    </>
  ),
  'arrow-up': (
    <>
      <path d="M10 16V4" />
      <path d="m6 8 4-4 4 4" />
    </>
  ),
  attach: (
    <>
      <path d="m13 6.5-5.3 5.3a2.1 2.1 0 0 0 3 3l5.5-5.5a4.1 4.1 0 0 0-5.8-5.8L5 8.8a6.1 6.1 0 0 0 8.6 8.6l3.4-3.4" />
    </>
  ),
  badge: (
    <>
      <circle cx="10" cy="8.5" r="5" />
      <path d="m7 12.8-1 4.2 4-2 4 2-1-4.2" />
    </>
  ),
  balloon: (
    <>
      <rect x="3" y="4" width="14" height="8" rx="3" />
      <path d="m7 12-1 4 4-4" />
    </>
  ),
  callout: (
    <>
      <path d="M3 4h14v8h-4l-2 3-2-3H3V4Z" />
    </>
  ),
  check: <path d="m4 10.5 4 4 8-9" />,
  chevron: <path d="M3 5h11l4 5-4 5H3l4-5-4-5Z" />,
  'chevron-down': <path d="m5 7.5 5 5 5-5" />,
  'chevron-left': <path d="m12.5 5-5 5 5 5" />,
  'chevron-right': <path d="m7.5 5 5 5-5 5" />,
  'chevron-up': <path d="m5 12.5 5-5 5 5" />,
  circle: <circle cx="10" cy="10" r="6.5" />,
  close: (
    <>
      <path d="M5 5l10 10" />
      <path d="M15 5 5 15" />
    </>
  ),
  container: (
    <>
      <rect x="3" y="3" width="14" height="14" rx="2" />
      <path d="M6 3v14" />
      <path d="M14 3v14" />
      <path d="M6 10h8" />
    </>
  ),
  copy: (
    <>
      <rect x="7" y="7" width="10" height="10" rx="2" />
      <path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
    </>
  ),
  'corner-down-right': (
    <>
      <path d="M5 4v6a3 3 0 0 0 3 3h7" />
      <path d="m12 10 3 3-3 3" />
    </>
  ),
  cta: (
    <>
      <rect x="3" y="6" width="14" height="8" rx="2" />
      <path d="M7 10h6" />
      <path d="m11 8 2 2-2 2" />
    </>
  ),
  divider: <path d="M3 10h14" />,
  download: (
    <>
      <path d="M10 3v10" />
      <path d="m6 9 4 4 4-4" />
      <path d="M4 16h12" />
    </>
  ),
  ellipse: <ellipse cx="10" cy="10" rx="7.5" ry="5.5" />,
  eye: (
    <>
      <path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5Z" />
      <circle cx="10" cy="10" r="2.5" />
    </>
  ),
  'eye-off': (
    <>
      <path d="M3 10s2.8-4.5 7-4.5c1.1 0 2.1.3 3 .7" />
      <path d="M17 10s-2.8 4.5-7 4.5c-1.1 0-2.1-.3-3-.7" />
      <path d="M3 3l14 14" />
    </>
  ),
  gif: (
    <>
      <rect x="3" y="4" width="14" height="12" rx="2" />
      <path d="m8 8 4 2-4 2V8Z" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="14" height="14" rx="2" />
      <path d="M8 3v14" />
      <path d="M12 3v14" />
      <path d="M3 8h14" />
      <path d="M3 12h14" />
    </>
  ),
  group: (
    <>
      <rect x="3" y="3" width="9" height="9" rx="1.5" />
      <rect x="8" y="8" width="9" height="9" rx="1.5" />
    </>
  ),
  hexagon: <path d="M10 3 16 6.5v7L10 17 4 13.5v-7L10 3Z" />,
  image: (
    <>
      <rect x="3" y="4" width="14" height="12" rx="2" />
      <circle cx="7.5" cy="8" r="1.5" />
      <path d="m4 14 3.5-3.5L11 14l2.5-2.5L17 15" />
    </>
  ),
  label: (
    <>
      <path d="M3 6h11l3 4-3 4H3V6Z" />
      <circle cx="6" cy="10" r="1" />
    </>
  ),
  line: <path d="M4 16 16 4" />,
  lock: (
    <>
      <rect x="4" y="9" width="12" height="8" rx="2" />
      <path d="M7 9V6a3 3 0 0 1 6 0v3" />
    </>
  ),
  'lock-open': (
    <>
      <rect x="4" y="9" width="12" height="8" rx="2" />
      <path d="M7 9V6a3 3 0 0 1 5.5-1.7" />
    </>
  ),
  magnet: (
    <>
      <path d="M6 3v7a4 4 0 0 0 8 0V3" />
      <path d="M6 3h3" />
      <path d="M11 3h3" />
      <path d="M6 7h3" />
      <path d="M11 7h3" />
    </>
  ),
  minus: <path d="M4 10h12" />,
  'move-bottom': (
    <>
      <path d="M10 3v10" />
      <path d="m6 9 4 4 4-4" />
      <path d="M4 17h12" />
    </>
  ),
  'move-down': (
    <>
      <path d="M10 3v11" />
      <path d="m6 10 4 4 4-4" />
    </>
  ),
  'move-top': (
    <>
      <path d="M10 17V7" />
      <path d="m6 11 4-4 4 4" />
      <path d="M4 3h12" />
    </>
  ),
  'move-up': (
    <>
      <path d="M10 17V6" />
      <path d="m6 10 4-4 4 4" />
    </>
  ),
  octagon: <path d="M7 3h6l4 4v6l-4 4H7l-4-4V7l4-4Z" />,
  pentagon: <path d="M10 3 16.5 7.8 14 15.5H6L3.5 7.8 10 3Z" />,
  plus: (
    <>
      <path d="M10 4v12" />
      <path d="M4 10h12" />
    </>
  ),
  rect: <rect x="3" y="5" width="14" height="10" rx="1.5" />,
  refresh: (
    <>
      <path d="M16 10a6 6 0 1 1-1.8-4.3" />
      <path d="M16 3v4h-4" />
    </>
  ),
  redo: (
    <>
      <path d="m12 5 4 4-4 4" />
      <path d="M16 9H9a4.5 4.5 0 0 0 0 9h1.5" />
    </>
  ),
  ribbon: <path d="M3 5h14v8l-3-2-2 2-2-2-2 2-2-2-3 2V5Z" />,
  seal: (
    <>
      <circle cx="10" cy="10" r="6" />
      <circle cx="10" cy="10" r="3" />
    </>
  ),
  search: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="m13 13 4 4" />
    </>
  ),
  spacer: (
    <>
      <path d="M5 3v14" />
      <path d="M15 3v14" />
      <path d="M8 10h4" />
    </>
  ),
  speech: (
    <>
      <rect x="3" y="4" width="14" height="8" rx="2" />
      <path d="m13 12 2 4-4-4" />
    </>
  ),
  spinner: (
    <>
      <circle cx="10" cy="10" r="7" opacity="0.25" />
      <path d="M10 3a7 7 0 0 1 7 7" />
    </>
  ),
  square: <rect x="4" y="4" width="12" height="12" rx="1.5" />,
  'star-5': (
    <path d="m10 3 2.1 4.3 4.7.7-3.4 3.3.8 4.7-4.2-2.2-4.2 2.2.8-4.7-3.4-3.3 4.7-.7L10 3Z" />
  ),
  'star-6': (
    <path d="m10 3 1.8 3.2 3.7-.5-1.4 3.5 2.7 2.6-3.8.6L10 17l-2-4.6-3.8-.6 2.7-2.6-1.4-3.5 3.7.5L10 3Z" />
  ),
  'star-8': (
    <path d="m10 2 1.7 3.9 4-1.6-1.6 4L18 10l-3.9 1.7 1.6 4-4-1.6L10 18l-1.7-3.9-4 1.6 1.6-4L2 10l3.9-1.7-1.6-4 4 1.6L10 2Z" />
  ),
  streamer: (
    <>
      <path d="M3 6h14v8H3V6Z" />
      <path d="M6 6v8" />
      <path d="M14 6v8" />
    </>
  ),
  svg: (
    <>
      <rect x="3" y="4" width="14" height="12" rx="2" />
      <path d="m5 14 3.5-4 2.5 2.5 2-1.5L17 15" />
    </>
  ),
  tag: (
    <>
      <path d="M3 4h7l7 7-6 6-7-7V4Z" />
      <circle cx="7" cy="8" r="1" />
    </>
  ),
  text: (
    <>
      <path d="M4 5h12" />
      <path d="M10 5v11" />
      <path d="M7 16h6" />
    </>
  ),
  triangle: <path d="M10 3.5 17 16H3L10 3.5Z" />,
  undo: (
    <>
      <path d="M8 5 4 9l4 4" />
      <path d="M4 9h7a4.5 4.5 0 0 1 0 9H9.5" />
    </>
  ),
  'x-circle': (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="m7.5 7.5 5 5" />
      <path d="m12.5 7.5-5 5" />
    </>
  ),
};

export interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  /** Se presente, l'icona diventa immagine accessibile con questo nome. */
  label?: string;
}

export function Icon({
  name,
  size = DEFAULT_ICON_SIZE,
  className,
  label,
}: IconProps) {
  const accessibilityProps =
    typeof label === 'string' && label.length > 0
      ? { role: 'img' as const, 'aria-label': label }
      : { 'aria-hidden': true as const };
  return (
    <svg
      width={size}
      height={size}
      viewBox={ICON_VIEW_BOX}
      fill="none"
      stroke="currentColor"
      strokeWidth={ICON_STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx('ui-icon', className)}
      focusable="false"
      {...accessibilityProps}
    >
      {ICON_SHAPES[name]}
    </svg>
  );
}
