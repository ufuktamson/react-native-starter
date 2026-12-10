import { getLocales } from 'expo-localization';

export const SUPPORTED_LANGUAGES = ['en', 'tr'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];
export type LanguagePreference = Language | 'system';
export const DEFAULT_LANGUAGE: Language = 'en';

export function isSupportedLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/** First supported language among the device's preferred languages, else English. */
export function detectDeviceLanguage(): Language {
  for (const locale of getLocales()) {
    if (isSupportedLanguage(locale.languageCode)) return locale.languageCode;
  }
  return DEFAULT_LANGUAGE;
}

export function resolveLanguage(preference: LanguagePreference): Language {
  return preference === 'system' ? detectDeviceLanguage() : preference;
}
