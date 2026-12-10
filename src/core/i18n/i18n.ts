import i18next, { type i18n as I18n, type ResourceLanguage } from 'i18next';
import { initReactI18next } from 'react-i18next';

import commonEn from './locales/en.json';
import commonTr from './locales/tr.json';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, type Language } from './languages';

/** Translations a feature contributes under its own namespace. */
export interface FeatureTranslations {
  namespace: string;
  resources: Record<Language, ResourceLanguage>;
}

/**
 * Creates and initializes an i18next instance with the core `common` namespace plus every
 * feature namespace. Resources are bundled, so initialization is synchronous.
 */
export function createI18n(features: readonly FeatureTranslations[], language: Language): I18n {
  const instance = i18next.createInstance();
  const resources: Record<string, Record<string, ResourceLanguage>> = {
    en: { common: commonEn },
    tr: { common: commonTr },
  };
  for (const feature of features) {
    for (const lng of SUPPORTED_LANGUAGES) {
      (resources[lng] ??= {})[feature.namespace] = feature.resources[lng];
    }
  }
  void instance.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...SUPPORTED_LANGUAGES],
    ns: ['common', ...features.map((feature) => feature.namespace)],
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    initAsync: false,
    returnNull: false,
  });
  return instance;
}
