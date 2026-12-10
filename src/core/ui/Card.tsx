import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/core/theme';

interface Props {
  children: ReactNode;
  testID?: string;
}

/** Grouped content on a raised surface. */
export function Card({ children, testID }: Props) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: spacing.lg,
        gap: spacing.md,
      }}
    >
      {children}
    </View>
  );
}
