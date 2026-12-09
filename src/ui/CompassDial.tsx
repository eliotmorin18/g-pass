import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { colors, fonts } from './theme';

// Drawn in a 200 × 200 box, scaled to `size`. Angles are clockwise from the top.
const CENTER = 100;
const RING_RADIUS = 97;
const RING_WIDTH = 2.2;
const CARDINAL_TOP = 20; // top edge of the N/E/S/W letters, from the top of the box
const CARDINAL_FONT = 13;

const TICKS = Array.from({ length: 72 }, (_, i) => {
  const angle = i * 5;
  if (angle % 90 === 0) return { angle, length: 14, width: 2.8, color: colors.marking };
  if (angle % 30 === 0) return { angle, length: 10, width: 2.2, color: colors.marking };
  return { angle, length: 6, width: 1.5, color: colors.secondary };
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
  /** Clockwise rotation of the whole dial, in degrees. */
  rotation: number;
}

export function CompassDial({ size, rotation }: Props) {
  const scale = size / 200;

  return (
    <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${rotation}deg` }] }]}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  letterLayer: {
    alignItems: 'center',
  },
  letter: {
    fontFamily: fonts.monoBold,
    color: colors.marking,
  },
});
