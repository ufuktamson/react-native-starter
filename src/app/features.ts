/**
 * The single registry of enabled features. Optional modules register here and in
 * src/app/navigation; lines tagged `@module <name>` are removed when initialization drops
 * that module (see starter.modules.json).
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
