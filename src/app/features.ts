/**
 * The single registry of enabled features. A feature registers its translations, provider and
 * home sections here, and its screens in src/app/navigation.
 */
import type { ComponentType, ReactNode } from 'react';

import type { FeatureTranslations } from '@/core/i18n';
import { AccountSection, AuthProvider, authTranslations } from '@/features/auth'; // @module auth
import { homeTranslations } from '@/features/home';
import { settingsTranslations } from '@/features/settings';

export const featureTranslations: readonly FeatureTranslations[] = [
  homeTranslations,
  settingsTranslations,
  authTranslations, // @module auth
];

/** Providers contributed by features, outermost first. */
export const featureProviders: readonly ComponentType<{ children: ReactNode }>[] = [
  AuthProvider, // @module auth
];

/** Sections rendered on the home screen. */
export const homeSections: readonly ComponentType[] = [
  AccountSection, // @module auth
];
