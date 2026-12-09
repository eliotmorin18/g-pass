import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polygon } from 'react-native-svg';

import { colors } from './theme';

// Same 200 × 200 box as the dial.
const CENTER = 100;
const TIP_LENGTH = 82; // red half, pointing at the venue
const TAIL_LENGTH = 58; // grey half, only there to read as a needle
const HALF_WIDTH = 4.2;
const PIVOT_RADIUS = 2.6;

const tip = `${CENTER},${CENTER - TIP_LENGTH} ${CENTER + HALF_WIDTH},${CENTER} ${CENTER - HALF_WIDTH},${CENTER}`;
const tail = `${CENTER},${CENTER + TAIL_LENGTH} ${CENTER + HALF_WIDTH},${CENTER} ${CENTER - HALF_WIDTH},${CENTER}`;

interface Props {
  size: number;
  /** Clockwise from the top of the phone, in degrees. */
  rotation: number;
}

export function Needle({ size, rotation }: Props) {
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${rotation}deg` }] }]}
    >
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Polygon points={tail} fill={colors.secondary} />
        <Polygon points={tip} fill={colors.needle} />
        <Circle cx={CENTER} cy={CENTER} r={PIVOT_RADIUS} fill={colors.marking} />
      </Svg>
    </View>
  );
}
