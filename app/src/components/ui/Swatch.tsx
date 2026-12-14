import { cx } from './classNames';

export type SwatchSize = 'sm' | 'md';

export interface SwatchProps {
  /** Colore CSS già validato dal chiamante (es. HEX da ColorPicker). */
  color: string;
  label?: string;
  size?: SwatchSize;
  className?: string;
}

export function Swatch({ color, label, size = 'md', className }: SwatchProps) {
  const accessibilityProps =
    typeof label === 'string' && label.length > 0
      ? { role: 'img' as const, 'aria-label': label }
      : { 'aria-hidden': true as const };
  return (
    <span
      className={cx('ui-swatch', `ui-swatch--${size}`, className)}
      style={{ backgroundColor: color }}
      {...accessibilityProps}
    />
  );
}
