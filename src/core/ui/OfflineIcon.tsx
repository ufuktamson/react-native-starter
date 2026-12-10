import Svg, { Path } from 'react-native-svg';

/** Decorative icon. Pair it with a visible label that explains the connection state. */
export function OfflineIcon({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Path
        d="M3 3l18 18M3 9a14 14 0 0 1 3-2m4-1a14 14 0 0 1 11 3M6 13a9 9 0 0 1 4-2m5 0a9 9 0 0 1 3 2m-9 4a4 4 0 0 1 5-1m-2 4h.01"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}
