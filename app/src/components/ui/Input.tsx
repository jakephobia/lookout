import { forwardRef, type InputHTMLAttributes } from 'react';
import { cx } from './classNames';

export type InputVariant = 'default' | 'ghost';
export type InputSize = 'sm' | 'md';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  variant?: InputVariant;
  inputSize?: InputSize;
  block?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      variant = 'default',
      inputSize = 'md',
      block = false,
      className,
      ...rest
    },
    ref,
  ) => (
    <input
      ref={ref}
      className={cx(
        'ui-input',
        `ui-input--${variant}`,
        `ui-input--${inputSize}`,
        block && 'ui-input--block',
        className,
      )}
      {...rest}
    />
  ),
);
