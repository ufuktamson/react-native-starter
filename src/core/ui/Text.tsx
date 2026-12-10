import { Text as NativeText, type TextProps } from 'react-native';

import { useTheme, type Theme } from '@/core/theme';

export type TextVariant = keyof Theme['typography'];
export type TextTone = 'default' | 'muted' | 'danger' | 'success';

interface Props extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
}

/** Themed text. `title` and `heading` are exposed to screen readers as headers. */
export function Text({ variant = 'body', tone = 'default', style, ...rest }: Props) {
  const { colors, typography } = useTheme();
  const color = {
    default: colors.text,
    muted: colors.textMuted,
    danger: colors.danger,
    success: colors.success,
  }[tone];
  const isHeader = variant === 'title' || variant === 'heading';
  return (
    <NativeText
      accessibilityRole={isHeader ? 'header' : undefined}
      maxFontSizeMultiplier={2}
      style={[typography[variant], { color }, style]}
      {...rest}
    />
  );
}
