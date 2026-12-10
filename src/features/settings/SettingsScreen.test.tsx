import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, userEvent, within } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { ThemeProvider, themes } from '@/core/theme';
import { setDeviceLanguages } from '@/test-utils/device';
import { renderWithProviders } from '@/test-utils/render';

import { SettingsScreen } from './screens/SettingsScreen';
import { DEFAULT_PREFERENCES, useSettingsStore, useThemePreference } from './store';
import { useApplyLanguage } from './useApplyLanguage';

/** The settings screen wired the way src/app wires it: language and theme applied live. */
function Harness() {
  useApplyLanguage();
  return (
    <ThemeProvider preference={useThemePreference()}>
      <SettingsScreen />
    </ThemeProvider>
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await useSettingsStore.persist.rehydrate();
  useSettingsStore.setState(DEFAULT_PREFERENCES);
  setDeviceLanguages('en');
});

describe('SettingsScreen', () => {
  it('exposes both preferences as radio groups with the current choice checked', async () => {
    await renderWithProviders(<Harness />);

    // Containers stay non-accessible so each radio remains focusable on iOS; query by test id.
    const language = screen.getByTestId('language');
    expect(language).toHaveProp('accessibilityRole', 'radiogroup');
    expect(language).toHaveProp('accessibilityLabel', 'Language');
    expect(within(language).getByRole('radio', { name: 'System' })).toBeChecked();
    expect(within(language).getByRole('radio', { name: 'Türkçe' })).not.toBeChecked();
    const theme = screen.getByTestId('theme');
    expect(within(theme).getByRole('radio', { name: 'System' })).toBeChecked();
  });

  it('re-renders translated text when the language changes', async () => {
    await renderWithProviders(<Harness />);

    await userEvent.setup().press(screen.getByRole('radio', { name: 'Türkçe' }));

    expect(await screen.findByText('Dil')).toBeOnTheScreen();
    expect(screen.getByTestId('theme')).toHaveProp('accessibilityLabel', 'Görünüm');
    expect(screen.queryByText('Language')).toBeNull();
    expect(useSettingsStore.getState().language).toBe('tr');
  });

  it('applies a theme change to the screen', async () => {
    await renderWithProviders(<Harness />, { theme: 'light' });
    const background = () => screen.getByTestId('settings-screen');
    expect(background()).toHaveStyle({ backgroundColor: themes.light.colors.background });

    await userEvent.setup().press(screen.getByRole('radio', { name: 'Dark' }));

    expect(background()).toHaveStyle({ backgroundColor: themes.dark.colors.background });
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
  });

  it('follows a device language change when set to system', async () => {
    const listeners: ((status: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() };
    });
    await renderWithProviders(<Harness />);
    expect(screen.getByText('Language')).toBeOnTheScreen();

    setDeviceLanguages('tr');
    for (const listener of listeners) listener('active');

    expect(await screen.findByText('Dil')).toBeOnTheScreen();
  });

  it('positions the selection indicator once the control has a size', async () => {
    await renderWithProviders(<Harness />);
    const group = screen.getByTestId('theme');

    await fireEvent(group, 'layout', { nativeEvent: { layout: { width: 304, height: 52 } } });
    await userEvent.setup().press(screen.getByRole('radio', { name: 'Light' }));
    // Pressing the selected option again is a no-op.
    await userEvent.setup().press(screen.getByRole('radio', { name: 'Light' }));

    expect(useSettingsStore.getState().theme).toBe('light');
  });
});
