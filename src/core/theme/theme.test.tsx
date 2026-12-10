import { render, screen } from '@testing-library/react-native';
import { Appearance, Text } from 'react-native';

import { ThemeProvider, useTheme } from './ThemeProvider';
import { resolveColorScheme, themes } from './tokens';

function SchemeProbe() {
  const theme = useTheme();
  return <Text>{`${theme.scheme}:${theme.colors.background}`}</Text>;
}

describe('resolveColorScheme', () => {
  it('follows the system only when the preference is system', () => {
    expect(resolveColorScheme('system', 'dark')).toBe('dark');
    expect(resolveColorScheme('system', 'light')).toBe('light');
    expect(resolveColorScheme('system', null)).toBe('light');
    expect(resolveColorScheme('light', 'dark')).toBe('light');
    expect(resolveColorScheme('dark', 'light')).toBe('dark');
  });
});

describe('ThemeProvider', () => {
  it('provides the chosen theme and applies it to native appearance', async () => {
    const setColorScheme = jest.spyOn(Appearance, 'setColorScheme');

    const view = await render(
      <ThemeProvider preference="dark">
        <SchemeProbe />
      </ThemeProvider>,
    );
    expect(screen.getByText(`dark:${themes.dark.colors.background}`)).toBeOnTheScreen();
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');

    await view.rerender(
      <ThemeProvider preference="system">
        <SchemeProbe />
      </ThemeProvider>,
    );
    expect(setColorScheme).toHaveBeenLastCalledWith('unspecified');
  });

  it('fails loudly when used outside the provider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<SchemeProbe />)).rejects.toThrow(/ThemeProvider/);
  });
});
