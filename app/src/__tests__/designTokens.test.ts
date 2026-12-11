import { describe, expect, it } from 'vitest';
import { getRequiredDesignToken } from '../utils/designTokens';

describe('getRequiredDesignToken', () => {
  it('returns a trimmed token value', () => {
    const styles = {
      getPropertyValue: () => '  #ffffff  ',
    };

    expect(getRequiredDesignToken(styles, '--color-neutral-0')).toBe('#ffffff');
  });

  it('throws when the token is missing', () => {
    const styles = {
      getPropertyValue: () => '',
    };

    expect(() => getRequiredDesignToken(styles, '--color-missing')).toThrow(
      'Missing design token: --color-missing',
    );
  });
});
