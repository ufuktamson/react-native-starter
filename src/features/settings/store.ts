import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { isSupportedLanguage, type LanguagePreference } from '@/core/i18n';
import { createPersistStorage } from '@/core/storage';
import type { ThemePreference } from '@/core/theme';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export const LANGUAGE_PREFERENCES = ['system', 'en', 'tr'] as const;

export interface Preferences {
  language: LanguagePreference;
  theme: ThemePreference;
}

interface SettingsState extends Preferences {
  setLanguage: (language: LanguagePreference) => void;
  setTheme: (theme: ThemePreference) => void;
}

export const DEFAULT_PREFERENCES: Preferences = { language: 'system', theme: 'system' };

function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'system' || isSupportedLanguage(value);
}

function isThemePreference(value: unknown): value is ThemePreference {
  return (THEME_PREFERENCES as readonly unknown[]).includes(value);
}

/** Keeps only valid stored values, so corrupted or outdated storage falls back to defaults. */
export function sanitizePreferences(stored: unknown): Preferences {
  const candidate = (stored ?? {}) as Partial<Record<keyof Preferences, unknown>>;
  return {
    language: isLanguagePreference(candidate.language)
      ? candidate.language
      : DEFAULT_PREFERENCES.language,
    theme: isThemePreference(candidate.theme) ? candidate.theme : DEFAULT_PREFERENCES.theme,
  };
}

export const SETTINGS_STORAGE_KEY = 'settings';

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFERENCES,
      setLanguage: (language) => {
        set({ language });
      },
      setTheme: (theme) => {
        set({ theme });
      },
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: 1,
      storage: createPersistStorage<Preferences>(),
      partialize: ({ language, theme }) => ({ language, theme }),
      merge: (persisted, current) => ({ ...current, ...sanitizePreferences(persisted) }),
    },
  ),
);

export const useThemePreference = () => useSettingsStore((state) => state.theme);
export const useLanguagePreference = () => useSettingsStore((state) => state.language);
