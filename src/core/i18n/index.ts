import type commonEn from './locales/en.json';

export { createI18n, type FeatureTranslations } from './i18n';
export {
  DEFAULT_LANGUAGE,
  detectDeviceLanguage,
  isSupportedLanguage,
  resolveLanguage,
  SUPPORTED_LANGUAGES,
  type Language,
  type LanguagePreference,
} from './languages';

/** Shape of the core `common` namespace, for typed keys. */
export type CommonResources = typeof commonEn;
