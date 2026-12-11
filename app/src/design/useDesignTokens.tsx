import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { getRequiredDesignToken } from '../utils/designTokens';

export interface KonvaTokens {
  canvasBackground: string;
  shadow: string;
  selectionColor: string;
  selectionBg: string;
  gridColor: string;
  anchorSize: number;
}

const DEFAULT_TOKENS: KonvaTokens = {
  canvasBackground: '#ffffff',
  shadow: '0 12px 24px 0 rgba(15, 23, 42, 0.2)',
  selectionColor: '#2563eb',
  selectionBg: '#dbeafe',
  gridColor: '#94a3b8',
  anchorSize: 8,
};

const DesignTokensContext = createContext<KonvaTokens>(DEFAULT_TOKENS);

function readTokens(): KonvaTokens {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof window.getComputedStyle !== 'function'
  ) {
    return DEFAULT_TOKENS;
  }

  try {
    const styles = window.getComputedStyle(document.documentElement);
    const canvasBackground = getRequiredDesignToken(
      styles,
      '--color-neutral-0',
    );
    const shadow = getRequiredDesignToken(styles, '--shadow-lg');
    const selectionColor = getRequiredDesignToken(styles, '--color-accent-600');
    const selectionBg = getRequiredDesignToken(styles, '--color-accent-100');
    const gridColor = getRequiredDesignToken(styles, '--color-primary-300');

    return {
      canvasBackground,
      shadow,
      selectionColor,
      selectionBg,
      gridColor,
      anchorSize: 8,
    };
  } catch {
    return DEFAULT_TOKENS;
  }
}

export function DesignTokensProvider({ children }: { children: ReactNode }) {
  const [tokens, setTokens] = useState<KonvaTokens>(DEFAULT_TOKENS);

  useEffect(() => {
    setTokens(readTokens());
  }, []);

  useEffect(() => {
    const onTokensChange = () => setTokens(readTokens());

    window.addEventListener('design-tokens:update', onTokensChange);

    return () => {
      window.removeEventListener('design-tokens:update', onTokensChange);
    };
  }, []);

  return (
    <DesignTokensContext.Provider value={tokens}>
      {children}
    </DesignTokensContext.Provider>
  );
}

export function useDesignTokens(): KonvaTokens {
  return useContext(DesignTokensContext);
}
