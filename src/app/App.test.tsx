import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { loadAsync } from 'expo-font';
import { Linking, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { appIdentity } from '@/core/config';
import { STORAGE_PREFIX } from '@/core/storage';
import { themes } from '@/core/theme';
import { DEFAULT_PREFERENCES, useSettingsStore } from '@/features/settings';
import { setDeviceLanguages } from '@/test-utils/device';
import { renderWithProviders } from '@/test-utils/render';

import { App } from './App';
import { NetworkStatus } from './NetworkStatus';

// The app schedules long-lived timers (for example TanStack Query garbage collection);
// fake timers keep them from holding the test process open.
beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
  await useSettingsStore.persist.rehydrate();
  useSettingsStore.setState(DEFAULT_PREFERENCES);
  setDeviceLanguages('en');
  // No app launch URL unless a test sets one.
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
});

afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

describe('App', () => {
  it('starts on home with no API server, .env file or stored data', async () => {
    await render(<App />);

    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: appIdentity.displayName })).toBeOnTheScreen();
    expect(screen.getByText('Development')).toBeOnTheScreen();
  });

  it('navigates from home to settings', async () => {
    await render(<App />);
    await screen.findByTestId('home-screen');

    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole('button', { name: 'Open settings' }));

    expect(await screen.findByTestId('settings-screen')).toBeOnTheScreen();
  });

  it('validates and previews a local note without an account', async () => {
    await render(<App />);
    const submit = await screen.findByRole('button', { name: 'Preview note' });
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(submit);
    expect(await screen.findByText('Enter a note.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Note'), 'x'.repeat(81));
    await user.press(submit);
    expect(await screen.findByText('Use 80 characters or fewer.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Note'), '  Check the lights  ');
    await user.press(submit);
    expect(await screen.findByText('Preview: Check the lights')).toBeOnTheScreen();
  });

  it('announces offline state and keeps navigation in place on reconnection', async () => {
    await render(<App />);
    await screen.findByTestId('home-screen');
    await act(() => {
      onlineManager.setOnline(false);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'You’re offline. Network reads resume when you reconnect.',
    );
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole('button', { name: 'Open settings' }));
    expect(await screen.findByTestId('settings-screen')).toBeOnTheScreen();

    await act(() => {
      onlineManager.setOnline(true);
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('settings-screen')).toBeOnTheScreen();
  });

  it('can start when the native font loader fails', async () => {
    jest.mocked(loadAsync).mockRejectedValueOnce(new Error('font unavailable'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await render(<App />);
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
  });

  it(`opens settings from the ${appIdentity.scheme}://settings deep link`, async () => {
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(`${appIdentity.scheme}://settings`);

    await render(<App />);

    expect(await screen.findByTestId('settings-screen')).toBeOnTheScreen();
  });

  it('starts with persisted preferences already applied', async () => {
    await AsyncStorage.setItem(
      `${STORAGE_PREFIX}settings`,
      JSON.stringify({ state: { language: 'tr', theme: 'dark' }, version: 1 }),
    );
    await useSettingsStore.persist.rehydrate();

    await render(<App />);

    const home = await screen.findByTestId('home-screen');
    expect(screen.getByRole('button', { name: 'Ayarları aç' })).toBeOnTheScreen();
    expect(home).toHaveStyle({ backgroundColor: themes.dark.colors.background });
  });
});

it('passes the navigator the remaining insets when the banner consumes the top', async () => {
  function NavigatorInsets() {
    const { top, bottom } = useSafeAreaInsets();
    return <Text>{`${top}/${bottom}`}</Text>;
  }
  await renderWithProviders(
    <NetworkStatus>
      <NavigatorInsets />
    </NetworkStatus>,
  );
  expect(screen.getByText('47/34')).toBeOnTheScreen();
  await act(() => {
    onlineManager.setOnline(false);
  });
  expect(screen.getByText('0/34')).toBeOnTheScreen();
  await act(() => {
    onlineManager.setOnline(true);
  });
  expect(screen.getByText('47/34')).toBeOnTheScreen();
});
