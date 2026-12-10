import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { resolveColorScheme, themes, type Theme, type ThemePreference } from './tokens';

const ThemeContext = createContext<Theme | null>(null);

interface Props {
  preference: ThemePreference;
  children: ReactNode;
}

export function ThemeProvider({ preference, children }: Props) {
  const systemScheme = useColorScheme();

  // Keep native UI (alerts, keyboard, status bar) consistent with an explicit choice.
  useEffect(() => {
    Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  }, [preference]);

  const theme = useMemo(
    () => themes[resolveColorScheme(preference, systemScheme)],
    [preference, systemScheme],
  );
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>');
  return theme;
}
