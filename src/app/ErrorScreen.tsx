import * as SplashScreen from 'expo-splash-screen';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/core/theme';
import { Button, Text } from '@/core/ui';

interface Props {
  onRetry: () => void;
}

/** Recovery screen shown by the root error boundary. */
export function ErrorScreen({ onRetry }: Props) {
  const { t } = useTranslation('common');
  const { colors, spacing } = useTheme();
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      onLayout={() => void SplashScreen.hideAsync()}
    >
      <View
        style={{ flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg }}
        testID="error-screen"
      >
        <Text variant="title">{t('errorScreen.title')}</Text>
        <Text tone="muted">{t('errorScreen.body')}</Text>
        <Button label={t('actions.tryAgain')} onPress={onRetry} testID="error-retry" />
      </View>
    </SafeAreaView>
  );
}
