import type { FeatureTranslations } from '@/core/i18n';

import en from './i18n/en.json';
import tr from './i18n/tr.json';

/** Shape of this feature's translations, for typed keys in src/app/i18next.d.ts. */
export type SettingsResources = typeof en;

export { SettingsScreen } from './screens/SettingsScreen';
export {
  DEFAULT_PREFERENCES,
  useLanguagePreference,
  useSettingsStore,
  useThemePreference,
  type Preferences,
} from './store';
export { useApplyLanguage } from './useApplyLanguage';

export const settingsTranslations: FeatureTranslations = {
  namespace: 'settings',
  resources: { en, tr },
};
