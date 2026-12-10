import AsyncStorage from '@react-native-async-storage/async-storage';

import { STORAGE_PREFIX } from '@/core/storage';

import {
  DEFAULT_PREFERENCES,
  sanitizePreferences,
  SETTINGS_STORAGE_KEY,
  useSettingsStore,
} from './store';

const storageKey = `${STORAGE_PREFIX}${SETTINGS_STORAGE_KEY}`;

beforeEach(async () => {
  await AsyncStorage.clear();
  useSettingsStore.setState(DEFAULT_PREFERENCES);
});

describe('sanitizePreferences', () => {
  it('keeps valid values and replaces invalid ones with defaults', () => {
    expect(sanitizePreferences({ language: 'tr', theme: 'dark' })).toEqual({
      language: 'tr',
      theme: 'dark',
    });
    expect(sanitizePreferences({ language: 'de', theme: 'sepia' })).toEqual(DEFAULT_PREFERENCES);
    expect(sanitizePreferences(undefined)).toEqual(DEFAULT_PREFERENCES);
  });
});

describe('settings store', () => {
  it('persists only the preferences', async () => {
    useSettingsStore.getState().setLanguage('tr');
    useSettingsStore.getState().setTheme('dark');

    const stored = JSON.parse((await AsyncStorage.getItem(storageKey)) ?? 'null') as {
      state: unknown;
      version: number;
    };
    expect(stored).toEqual({ state: { language: 'tr', theme: 'dark' }, version: 1 });
  });

  it('restores preferences when rehydrating, as after an app restart', async () => {
    await AsyncStorage.setItem(
      storageKey,
      JSON.stringify({ state: { language: 'tr', theme: 'light' }, version: 1 }),
    );

    await useSettingsStore.persist.rehydrate();

    expect(useSettingsStore.getState()).toMatchObject({ language: 'tr', theme: 'light' });
  });

  it('falls back to defaults when stored values are invalid', async () => {
    useSettingsStore.setState({ language: 'en', theme: 'dark' });
    await AsyncStorage.setItem(
      storageKey,
      JSON.stringify({ state: { language: 'xx', theme: 42 }, version: 1 }),
    );

    await useSettingsStore.persist.rehydrate();

    expect(useSettingsStore.getState()).toMatchObject(DEFAULT_PREFERENCES);
  });
});
