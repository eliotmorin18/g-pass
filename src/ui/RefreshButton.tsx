import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

import { colors } from './theme';

// A 24 × 24 drawing, shown at ICON_SIZE points: a 270° clockwise arc ending in an arrowhead.
const ICON_SIZE = 22;
const CENTER = 12;
const RADIUS = 7;
const START = 60; // degrees clockwise from the top
const END = 330;
const ARROW = 3;

function pointAt(angleDegrees: number, radius = RADIUS) {
  const radians = (angleDegrees * Math.PI) / 180;
  return { x: CENTER + radius * Math.sin(radians), y: CENTER - radius * Math.cos(radians) };
}

const from = pointAt(START);
const to = pointAt(END);
const arc = `M ${from.x} ${from.y} A ${RADIUS} ${RADIUS} 0 1 1 ${to.x} ${to.y}`;
// Arrowhead at the end of the arc, pointing along it (clockwise).
const end = (END * Math.PI) / 180;
const along = { x: Math.cos(end), y: Math.sin(end) };
const outward = { x: Math.sin(end), y: -Math.cos(end) };
const arrow = [
  { x: to.x + 1.2 * ARROW * along.x, y: to.y + 1.2 * ARROW * along.y },
  { x: to.x + ARROW * outward.x, y: to.y + ARROW * outward.y },
  { x: to.x - ARROW * outward.x, y: to.y - ARROW * outward.y },
]
  .map(({ x, y }) => `${x},${y}`)
  .join(' ');

/** Small and grey in the top-right corner. Taps are rate-limited by whoever handles them. */
export function RefreshButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Refresh"
      hitSlop={14}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <RefreshIcon />
    </Pressable>
  );
}

const RefreshIcon = memo(function RefreshIcon() {
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
      <Path d={arc} stroke={colors.muted} strokeWidth={2.2} strokeLinecap="round" fill="none" />
      <Polygon points={arrow} fill={colors.muted} />
    </Svg>
  );
});

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    top: 58,
    right: 20,
  },
  pressed: {
    opacity: 0.5,
  },
});
