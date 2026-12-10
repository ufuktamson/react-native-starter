import * as Localization from 'expo-localization';
import * as SecureStore from 'expo-secure-store';

interface LocalizationMock {
  __state: { locales: { languageCode: string | null; languageTag: string }[] };
}
interface SecureStoreMock {
  __store: Map<string, string>;
}

/** Simulates the device's preferred languages (the expo-localization native module). */
export function setDeviceLanguages(...languageCodes: string[]): void {
  (Localization as unknown as LocalizationMock).__state.locales = languageCodes.map((code) => ({
    languageCode: code,
    languageTag: code,
  }));
}

/** Direct access to the in-memory secure store that replaces the native keystore. */
export function secureStoreContents(): Map<string, string> {
  return (SecureStore as unknown as SecureStoreMock).__store;
}
