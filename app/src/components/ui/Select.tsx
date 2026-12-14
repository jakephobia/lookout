import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cx } from './classNames';
import { Icon } from './Icon';

export type SelectSize = 'sm' | 'md';

const SELECT_CHEVRON_SIZE = 14;

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'children'
> {
  options: readonly SelectOption[];
  selectSize?: SelectSize;
  block?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ options, selectSize = 'md', block = false, className, ...rest }, ref) => (
    <span
      className={cx(
        'ui-select-wrap',
        `ui-select-wrap--${selectSize}`,
        block && 'ui-select-wrap--block',
      )}
    >
      <select
        ref={ref}
        className={cx('ui-select', `ui-select--${selectSize}`, className)}
        {...rest}
      >
        {options.map(option => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
      <Icon
        name="chevron-down"
        size={SELECT_CHEVRON_SIZE}
        className="ui-select-arrow"
      />
    </span>
  ),
);
