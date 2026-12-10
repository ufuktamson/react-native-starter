import * as Localization from 'expo-localization';

interface LocalizationMock {
  __state: { locales: { languageCode: string | null; languageTag: string }[] };
}

/** Simulates the device's preferred languages (the expo-localization native module). */
export function setDeviceLanguages(...languageCodes: string[]): void {
  (Localization as unknown as LocalizationMock).__state.locales = languageCodes.map((code) => ({
    languageCode: code,
    languageTag: code,
  }));
}
