import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/core/theme';
import { Card, Screen, Text } from '@/core/ui';

export function AuthScreen({
  description,
  testID,
  children,
  footer,
}: {
  description: string;
  testID: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { spacing } = useTheme();
  return (
    <Screen testID={testID} keyboardAware>
      <View style={{ gap: spacing.sm, paddingVertical: spacing.md }}>
        <Text tone="muted">{description}</Text>
      </View>
      <Card>{children}</Card>
      {footer}
    </Screen>
  );
}
