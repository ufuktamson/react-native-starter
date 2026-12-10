import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useIsOnline } from '@/core/query';
import { useTheme } from '@/core/theme';
import { OfflineIcon, Text } from '@/core/ui';

export function NetworkStatus() {
  const online = useIsOnline();
  const { t } = useTranslation('common');
  const { colors, spacing } = useTheme();

  if (online) return null;
  return (
    <SafeAreaView edges={['top', 'right', 'left']} style={{ backgroundColor: colors.surfaceMuted }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.sm,
        }}
      >
        <OfflineIcon color={colors.text} />
        <Text variant="caption" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {t('offline')}
        </Text>
      </View>
    </SafeAreaView>
  );
}
