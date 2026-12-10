import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/core/theme';

interface Props {
  children: ReactNode;
  /** Scrollable content (default). Set false for screens that manage their own layout. */
  scroll?: boolean;
  /** Use native keyboard tracking to keep the focused field visible on form screens. */
  keyboardAware?: boolean;
  testID?: string;
}

/** Screen container: safe area, theme background, keyboard avoidance and consistent padding. */
export function Screen({ children, scroll = true, keyboardAware = false, testID }: Props) {
  const { colors, spacing } = useTheme();
  const contentStyle = { padding: spacing.lg, gap: spacing.lg };

  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={[styles.flex, { backgroundColor: colors.background }]}
      testID={testID}
    >
      {scroll && keyboardAware ? (
        <KeyboardAwareScrollView
          bottomOffset={spacing.lg}
          contentContainerStyle={contentStyle}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </KeyboardAwareScrollView>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          {scroll ? (
            <ScrollView contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          ) : (
            <>{children}</>
          )}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
