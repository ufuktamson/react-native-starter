import { Image, type ImageProps } from 'expo-image';

/** Supply an accessibility label for meaningful images; omit it for decoration. */
export function AppImage({ accessibilityLabel, ...props }: ImageProps) {
  return (
    <Image
      cachePolicy="memory-disk"
      contentFit="cover"
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      {...props}
    />
  );
}
