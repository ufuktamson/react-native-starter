import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useTranslation } from 'react-i18next';

import { resolveLanguage } from '@/core/i18n';

import { useLanguagePreference } from './store';

/**
 * Applies the language preference to i18next, and re-detects the device language when the
 * app returns to the foreground (the user may have changed it in system settings).
 */
export function useApplyLanguage(): void {
  const preference = useLanguagePreference();
  const { i18n } = useTranslation();

  useEffect(() => {
    const apply = () => {
      const language = resolveLanguage(preference);
      if (i18n.language !== language) void i18n.changeLanguage(language);
    };
    apply();
    if (preference !== 'system') return undefined;
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') apply();
    });
    return () => {
      subscription.remove();
    };
  }, [preference, i18n]);
}
