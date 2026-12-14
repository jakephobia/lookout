import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cx } from './classNames';
import { Icon, type IconName } from './Icon';

export type IconButtonTone = 'default' | 'accent' | 'muted' | 'danger';
export type IconButtonAppearance = 'ghost' | 'outline';

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  /** Nome accessibile obbligatorio: il pulsante è composto solo dall'icona. */
  label: string;
  icon: IconName;
  iconSize?: number;
  pressed?: boolean;
  tone?: IconButtonTone;
  appearance?: IconButtonAppearance;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      label,
      icon,
      iconSize,
      pressed,
      tone = 'default',
      appearance = 'ghost',
      className,
      type = 'button',
      title,
      ...rest
    },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      className={cx(
        'ui-icon-button',
        `ui-icon-button--${appearance}`,
        `ui-icon-button--${tone}`,
        className,
      )}
      aria-label={label}
      aria-pressed={pressed}
      title={title ?? label}
      {...rest}
    >
      <Icon name={icon} size={iconSize} />
    </button>
  ),
);
