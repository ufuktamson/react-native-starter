// Mocks replace native modules only (the process boundary); app code runs for real.
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';
import { View as MockView } from 'react-native';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

// @module auth:start
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
    getItemAsync: (key: string) => Promise.resolve(store.get(key) ?? null),
    setItemAsync: (key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve();
    },
    deleteItemAsync: (key: string) => {
      store.delete(key);
      return Promise.resolve();
    },
    __store: store,
  };
});
// @module auth:end

// Tests change the device languages through `setDeviceLanguages` in src/test-utils.
jest.mock('expo-localization', () => {
  const state = { locales: [{ languageCode: 'en', languageTag: 'en-US' }] };
  return { getLocales: () => state.locales, __state: state };
});

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: () => Promise.resolve(true),
  hideAsync: () => Promise.resolve(true),
}));

// Supplies fixed safe-area metrics; the native provider renders nothing until it measures.
jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);

jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual<object>('@react-native-community/netinfo/jest/netinfo-mock'),
);

jest.mock('react-native-keyboard-controller', () =>
  jest.requireActual<object>('react-native-keyboard-controller/jest'),
);

// Gesture Handler 3 installs native UI-runtime bindings that do not run on the Jest JS runtime.
jest.mock('react-native-gesture-handler', () => ({ GestureHandlerRootView: MockView }));

jest.mock('expo-font', () => ({
  loadAsync: jest.fn(() => Promise.resolve()),
  isLoaded: jest.fn(() => true),
}));
