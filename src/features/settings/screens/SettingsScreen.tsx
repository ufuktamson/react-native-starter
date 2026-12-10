import { useTranslation } from 'react-i18next';

import type { LanguagePreference } from '@/core/i18n';
import type { ThemePreference } from '@/core/theme';
import { Card, Screen, Text } from '@/core/ui';

import { SegmentedControl } from '../components/SegmentedControl';
import { LANGUAGE_PREFERENCES, THEME_PREFERENCES, useSettingsStore } from '../store';

export function SettingsScreen() {
  const { t } = useTranslation('settings');
  const language = useSettingsStore((state) => state.language);
  const theme = useSettingsStore((state) => state.theme);
  const setLanguage = useSettingsStore((state) => state.setLanguage);
  const setTheme = useSettingsStore((state) => state.setTheme);

  return (
    <Screen testID="settings-screen">
      <Card>
        <Text variant="heading">{t('language.title')}</Text>
        <Text tone="muted">{t('language.description')}</Text>
        <SegmentedControl<LanguagePreference>
          label={t('language.title')}
          testID="language"
          value={language}
          onChange={setLanguage}
          options={LANGUAGE_PREFERENCES.map((value) => ({
            value,
            label: t(`language.options.${value}`),
          }))}
        />
      </Card>
      <Card>
        <Text variant="heading">{t('theme.title')}</Text>
        <Text tone="muted">{t('theme.description')}</Text>
        <SegmentedControl<ThemePreference>
          label={t('theme.title')}
          testID="theme"
          value={theme}
          onChange={setTheme}
          options={THEME_PREFERENCES.map((value) => ({
            value,
            label: t(`theme.options.${value}`),
          }))}
        />
      </Card>
    </Screen>
  );
}
