import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import {
  SafeAreaInsetsContext,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { useIsOnline } from '@/core/query';
import { useTheme } from '@/core/theme';
import { OfflineIcon, Text } from '@/core/ui';

export function NetworkStatus({ children }: { children: ReactNode }) {
  const online = useIsOnline();
  const { t } = useTranslation('common');
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  // The banner already puts the navigator below the top inset when it is visible.
  const navigationInsets = useMemo(
    () => (online ? insets : { ...insets, top: 0 }),
    [online, insets],
  );

  return (
    <>
      {!online && (
        <SafeAreaView
          edges={['top', 'right', 'left']}
          style={{ backgroundColor: colors.surfaceMuted }}
        >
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
      )}
      <SafeAreaInsetsContext.Provider value={navigationInsets}>
        {children}
      </SafeAreaInsetsContext.Provider>
    </>
  );
}
