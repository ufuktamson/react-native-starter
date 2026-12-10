import type { FeatureTranslations } from '@/core/i18n';

import en from './i18n/en.json';
import tr from './i18n/tr.json';

/** Shape of this feature's translations, for typed keys in src/app/i18next.d.ts. */
export type AuthResources = typeof en;

export { AccountSection } from './components/AccountSection';
export { AuthProvider, useAuthServices, type AuthServices } from './AuthProvider';
export { useCurrentUser, useIsSignedIn, useIsSignedOut, useSessionStatus } from './hooks';
export { AccountScreen } from './screens/AccountScreen';
export { RegisterScreen } from './screens/RegisterScreen';
export { SignInScreen } from './screens/SignInScreen';
export { createAuthHooks } from './session/authHooks';

export const authTranslations: FeatureTranslations = {
  namespace: 'auth',
  resources: { en, tr },
};
