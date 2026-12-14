import { useRef, type KeyboardEvent } from 'react';
import { cx } from './classNames';
import { Icon, type IconName } from './Icon';

export type SegmentedControlMode = 'group' | 'tabs';
export type SegmentedControlSize = 'sm' | 'md';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  ariaLabel?: string;
  icon?: IconName;
  /** Solo modalità tabs: id del pulsante e id del pannello controllato. */
  id?: string;
  controls?: string;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  disabled?: boolean;
  mode?: SegmentedControlMode;
  size?: SegmentedControlSize;
  className?: string;
}

const ARROW_LEFT = 'ArrowLeft';
const ARROW_RIGHT = 'ArrowRight';
const PREVIOUS_OFFSET = -1;
const NEXT_OFFSET = 1;
const SEGMENT_ICON_SIZE = 14;

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  ariaLabelledBy,
  disabled = false,
  mode = 'group',
  size = 'md',
  className,
}: SegmentedControlProps<T>) {
  const buttonsRef = useRef(new Map<T, HTMLButtonElement>());
  const isTabs = mode === 'tabs';

  const focusOption = (nextValue: T) => {
    buttonsRef.current.get(nextValue)?.focus();
  };

  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (event.key !== ARROW_LEFT && event.key !== ARROW_RIGHT) {
      return;
    }
    event.preventDefault();
    const offset = event.key === ARROW_RIGHT ? NEXT_OFFSET : PREVIOUS_OFFSET;
    const nextIndex = (index + offset + options.length) % options.length;
    const nextOption = options[nextIndex];
    if (!nextOption) {
      return;
    }
    onChange(nextOption.value);
    focusOption(nextOption.value);
  };

  return (
    <div
      className={cx(
        'ui-segmented',
        `ui-segmented--${size}`,
        isTabs && 'ui-segmented--tabs',
        className,
      )}
      role={isTabs ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      {options.map((option, index) => {
        const active = option.value === value;
        const stateProps = isTabs
          ? {
              role: 'tab' as const,
              id: option.id,
              'aria-controls': option.controls,
              'aria-selected': active,
              tabIndex: active ? 0 : -1,
            }
          : { 'aria-pressed': active };
        return (
          <button
            key={option.value}
            ref={element => {
              if (element) {
                buttonsRef.current.set(option.value, element);
              } else {
                buttonsRef.current.delete(option.value);
              }
            }}
            type="button"
            {...stateProps}
            aria-label={option.ariaLabel}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={event => handleKeyDown(event, index)}
          >
            {option.icon ? (
              <Icon name={option.icon} size={SEGMENT_ICON_SIZE} />
            ) : null}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
