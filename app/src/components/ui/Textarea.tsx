import {
  forwardRef,
  type CSSProperties,
  type TextareaHTMLAttributes,
} from 'react';
import { cx } from './classNames';

export type TextareaVariant = 'default' | 'ghost';
export type TextareaSize = 'sm' | 'md';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  variant?: TextareaVariant;
  textareaSize?: TextareaSize;
  block?: boolean;
}

const MULTILINE_STYLE: CSSProperties = {
  height: 'auto',
  minHeight: 'calc(var(--control-height-md) * 2)',
  padding: 'var(--space-2) var(--space-3)',
  lineHeight: 1.4,
  resize: 'vertical',
};

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      variant = 'default',
      textareaSize = 'md',
      block = false,
      rows = 3,
      className,
      style,
      ...rest
    },
    ref,
  ) => (
    <textarea
      ref={ref}
      rows={rows}
      className={cx(
        'ui-input',
        `ui-input--${variant}`,
        `ui-input--${textareaSize}`,
        block && 'ui-input--block',
        className,
      )}
      style={{ ...MULTILINE_STYLE, ...style }}
      {...rest}
    />
  ),
);
