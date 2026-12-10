import type { FeatureTranslations } from '@/core/i18n';

import en from './i18n/en.json';
import tr from './i18n/tr.json';

/** Shape of this feature's translations, for typed keys in src/app/i18next.d.ts. */
export type HomeResources = typeof en;

export { HomeScreen } from './screens/HomeScreen';

export const homeTranslations: FeatureTranslations = {
  namespace: 'home',
  resources: { en, tr },
};
