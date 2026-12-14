import { forwardRef, type ChangeEvent, type InputHTMLAttributes } from 'react';
import { cx } from './classNames';

export interface SliderProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange'
> {
  value: number;
  onChange: (value: number) => void;
}

export const Slider = forwardRef<HTMLInputElement, SliderProps>(
  ({ value, onChange, className, ...rest }, ref) => {
    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
      onChange(Number(event.currentTarget.value));
    };
    return (
      <input
        ref={ref}
        type="range"
        value={value}
        onChange={handleChange}
        className={cx('ui-slider', className)}
        {...rest}
      />
    );
  },
);
