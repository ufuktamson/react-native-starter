import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useTheme } from '@/core/theme';
import { Text } from '@/core/ui';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}

/**
 * Single-choice selector exposed to assistive technology as a radio group. The selection
 * indicator slides with a spring on the UI thread; it jumps instead when the system
 * "reduce motion" setting is on.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: Props<T>) {
  const { colors, radius, spacing } = useTheme();
  const [segmentWidth, setSegmentWidth] = useState(0);
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const offset = useSharedValue(0);
  const positioned = useRef(false);

  useEffect(() => {
    if (segmentWidth === 0) return;
    const target = selectedIndex * segmentWidth;
    if (!positioned.current) {
      // First layout: place the indicator without animating from the start.
      positioned.current = true;
      offset.value = target;
      return;
    }
    offset.value = withSpring(target, {
      damping: 20,
      stiffness: 220,
      reduceMotion: ReduceMotion.System,
    });
  }, [offset, selectedIndex, segmentWidth]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  const onLayout = (event: LayoutChangeEvent) => {
    const width = (event.nativeEvent.layout.width - spacing.xs * 2) / options.length;
    setSegmentWidth(width);
  };

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID={testID}
      onLayout={onLayout}
      style={[
        styles.container,
        { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: spacing.xs },
      ]}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            {
              width: segmentWidth,
              top: spacing.xs,
              bottom: spacing.xs,
              left: spacing.xs,
              borderRadius: radius.sm,
              backgroundColor: colors.surface,
              borderColor: colors.primary,
            },
            indicatorStyle,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected }}
            testID={testID ? `${testID}-${option.value}` : undefined}
            onPress={() => {
              if (!selected) onChange(option.value);
            }}
            style={styles.segment}
          >
            <Text variant="label" tone={selected ? 'default' : 'muted'}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row' },
  indicator: { position: 'absolute', borderWidth: 1.5 },
  segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
