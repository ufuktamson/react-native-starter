import { useNavigation } from '@react-navigation/native';
import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { appConfig, appIdentity } from '@/core/config';
import { useTheme } from '@/core/theme';
import { Button, Card, Screen, Text } from '@/core/ui';

interface Props {
  /** Sections contributed by optional modules, registered in src/app/features.ts. */
  sections?: readonly ComponentType[];
}

export function HomeScreen({ sections = [] }: Props) {
  const { t } = useTranslation(['home', 'common']);
  const navigation = useNavigation();
  const { colors, radius, spacing } = useTheme();

  return (
    <Screen testID="home-screen">
      <View style={{ gap: spacing.sm }}>
        <Text variant="title" testID="home-title">
          {appIdentity.displayName}
        </Text>
        <Text tone="muted">{t('home:subtitle')}</Text>
        <View
          accessibilityLabel={t('home:environment', { env: t(`common:env.${appConfig.appEnv}`) })}
          style={{
            alignSelf: 'flex-start',
            backgroundColor: colors.surfaceMuted,
            borderRadius: radius.pill,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.xs,
          }}
        >
          <Text variant="caption">{t(`common:env.${appConfig.appEnv}`)}</Text>
        </View>
      </View>

      <Card>
        <Text variant="heading">{t('home:nextSteps.title')}</Text>
        <Text>{t('home:nextSteps.features')}</Text>
        <Text>{t('home:nextSteps.docs')}</Text>
      </Card>

      {sections.map((Section, index) => (
        <Section key={Section.displayName ?? index} />
      ))}

      <Button
        label={t('home:openSettings')}
        variant="secondary"
        testID="open-settings"
        onPress={() => {
          navigation.navigate('Settings');
        }}
      />
    </Screen>
  );
}
