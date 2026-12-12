import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

import { colors } from './theme';

// A 24 × 24 drawing, shown at ICON_SIZE points like the refresh icon: a speaker, with two
// sound waves when the sound is on, a cross when it's off.
const ICON_SIZE = 22;
const SPEAKER = '4,9.5 7.5,9.5 12,5.5 12,18.5 7.5,14.5 4,14.5';
// Arcs of radius 4 and 8 around (12, 12), from 45° above to 45° below the horizontal.
const WAVES = 'M 14.83 9.17 A 4 4 0 0 1 14.83 14.83 M 17.66 6.34 A 8 8 0 0 1 17.66 17.66';
const CROSS = 'M 15.5 9.5 L 20.5 14.5 M 20.5 9.5 L 15.5 14.5';

/** Small and grey in the top-left corner, mirroring the refresh button. */
export function SoundButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? 'Mute music' : 'Play music'}
      hitSlop={14}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <SoundIcon on={on} />
    </Pressable>
  );
}

const SoundIcon = memo(function SoundIcon({ on }: { on: boolean }) {
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
      <Polygon
        points={SPEAKER}
        fill={colors.muted}
        stroke={colors.muted}
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <Path
        d={on ? WAVES : CROSS}
        stroke={colors.muted}
        strokeWidth={2.2}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
});

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    top: 58,
    left: 20,
  },
  pressed: {
    opacity: 0.5,
  },
});
