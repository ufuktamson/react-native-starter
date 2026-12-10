import type { ConfigContext, ExpoConfig } from 'expo/config';

import identityFile from './app.identity.json';

interface AppIdentity {
  name: string;
  displayName: string;
  slug: string;
  scheme: string;
  iosBundleIdentifier: string;
  androidApplicationId: string;
  easProjectId: string | null;
  easOwner: string | null;
}

const identity: AppIdentity = identityFile;

/**
 * App configuration. Identity values live in app.identity.json and are written
 * by `npm run init`. In the starter, ios/ and android/ are regenerated from this
 * file (see docs/architecture.md); in generated projects they are project-owned.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: identity.name,
  slug: identity.slug,
  scheme: identity.scheme,
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: identity.iosBundleIdentifier,
    supportsTablet: true,
    infoPlist: {
      CFBundleDisplayName: identity.displayName,
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: identity.androidApplicationId,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#4F46E5',
    },
  },
  plugins: [
    'expo-localization',
    'expo-asset',
    'expo-image',
    'expo-font',
    'expo-secure-store', // @module auth
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        backgroundColor: '#F8FAFC',
        dark: { image: './assets/splash-icon.png', backgroundColor: '#0B1120' },
      },
    ],
    ['./plugins/with-display-name', { displayName: identity.displayName }],
    './plugins/with-release-signing',
    './plugins/with-e2e-cleartext',
  ],
  ...(identity.easOwner ? { owner: identity.easOwner } : {}),
  extra: {
    ...(identity.easProjectId ? { eas: { projectId: identity.easProjectId } } : {}),
  },
});
