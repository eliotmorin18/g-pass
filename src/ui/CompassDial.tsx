import { memo, useMemo } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import type { HeadingFeed } from '../sensors/headingFeed';
import { dialRotationFor } from './compassView';
import { colors, fonts } from './theme';
import { useSmoothRotation } from './useSmoothRotation';

// Drawn in a 200 × 200 box, scaled to `size`. Angles are clockwise from the top.
const CENTER = 100;
const RING_RADIUS = 97;
const RING_WIDTH = 3.5;
const CARDINAL_TOP = 20; // top edge of the N/E/S/W letters, from the top of the box
const CARDINAL_FONT = 15.6; // 13 + 20%

const TICKS = Array.from({ length: 72 }, (_, i) => {
  const angle = i * 5;
  if (angle % 90 === 0) return { angle, length: 14, width: 4.5, color: colors.marking };
  if (angle % 30 === 0) return { angle, length: 10, width: 3.5, color: colors.marking };
  return { angle, length: 6, width: 2.5, color: colors.minorTick };
});

const CARDINALS = [
  { letter: 'N', angle: 0 },
  { letter: 'E', angle: 90 },
  { letter: 'S', angle: 180 },
  { letter: 'W', angle: 270 },
];

function pointAt(angleDegrees: number, radius: number) {
  const radians = (angleDegrees * Math.PI) / 180;
  return { x: CENTER + radius * Math.sin(radians), y: CENTER - radius * Math.cos(radians) };
}

interface Props {
  size: number;
  /** Device heading readings. The dial turns by −heading (option A), so N stays on true north. */
  headingFeed: HeadingFeed;
}

export function CompassDial({ size, headingFeed }: Props) {
  const rotate = useSmoothRotation(headingFeed, dialRotationFor);

  // Stable style: re-renders (e.g. on GPS updates) leave the animated view's props untouched.
  const style = useMemo(() => [StyleSheet.absoluteFill, { transform: [{ rotate }] }], [rotate]);

  return (
    <Animated.View style={style}>
      <DialFace size={size} />
    </Animated.View>
  );
}

/** The static drawing. Memoized so heading updates never re-render the SVG. */
const DialFace = memo(function DialFace({ size }: { size: number }) {
  const scale = size / 200;

  return (
    <>
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS}
          stroke={colors.marking}
          strokeWidth={RING_WIDTH}
          fill="none"
        />
        {TICKS.map(({ angle, length, width, color }) => {
          const outer = pointAt(angle, RING_RADIUS);
          const inner = pointAt(angle, RING_RADIUS - length);
          return (
            <Line
              key={angle}
              x1={outer.x}
              y1={outer.y}
              x2={inner.x}
              y2={inner.y}
              stroke={color}
              strokeWidth={width}
            />
          );
        })}
      </Svg>

      {/* Letters use RN Text so they render reliably in the bundled font. Each sits at the
          top of its own rotated layer, so it faces outward like on a real compass card. */}
      {CARDINALS.map(({ letter, angle }) => (
        <View
          key={letter}
          style={[StyleSheet.absoluteFill, styles.letterLayer, { transform: [{ rotate: `${angle}deg` }] }]}
        >
          <Text
            style={[
              styles.letter,
              {
                marginTop: CARDINAL_TOP * scale,
                fontSize: CARDINAL_FONT * scale,
                lineHeight: CARDINAL_FONT * scale * 1.2,
              },
            ]}
          >
            {letter}
          </Text>
        </View>
      ))}
    </>
  );
});

const styles = StyleSheet.create({
  letterLayer: {
    alignItems: 'center',
  },
  letter: {
    fontFamily: fonts.monoBold,
    color: colors.marking,
  },
});
