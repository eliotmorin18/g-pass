import { memo, useCallback, useMemo } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Svg, { Circle, Polygon } from 'react-native-svg';

import type { HeadingFeed } from '../sensors/headingFeed';
import { needleRotationFor } from './compassView';
import { colors } from './theme';
import { useSmoothRotation } from './useSmoothRotation';

// Same 200 × 200 box as the dial.
const CENTER = 100;
const TIP_LENGTH = 82; // red half, pointing at the venue
const TAIL_LENGTH = 58; // grey half, only there to read as a needle
const HALF_WIDTH = 7;
const PIVOT_RADIUS = 2.6;

const tip = `${CENTER},${CENTER - TIP_LENGTH} ${CENTER + HALF_WIDTH},${CENTER} ${CENTER - HALF_WIDTH},${CENTER}`;
const tail = `${CENTER},${CENTER + TAIL_LENGTH} ${CENTER + HALF_WIDTH},${CENTER} ${CENTER - HALF_WIDTH},${CENTER}`;

interface Props {
  size: number;
  /**
   * True bearing to the destination, clockwise from north, in degrees. null: no
   * destination (searching, or nothing nearby), so the needle spins slowly.
   */
  bearing: number | null;
  /** Device heading readings. */
  headingFeed: HeadingFeed;
}

/**
 * Drawn on top of the dial as a separate view (not inside it), turned by
 * bearing − heading: its own rotation is the needle's on-screen angle. Keep it mounted
 * from spinning to pointing, so the same animation swings smoothly onto the destination.
 */
export function Needle({ size, bearing, headingFeed }: Props) {
  const targetFor = useCallback(
    (heading: number | null) => (bearing === null ? null : needleRotationFor(bearing, heading)),
    [bearing],
  );
  const rotate = useSmoothRotation(headingFeed, targetFor, bearing === null);

  const style = useMemo(() => [StyleSheet.absoluteFill, { transform: [{ rotate }] }], [rotate]);

  return (
    <Animated.View pointerEvents="none" style={style}>
      <NeedleShape size={size} />
    </Animated.View>
  );
}

/** The static drawing. Memoized so heading updates never re-render the SVG. */
const NeedleShape = memo(function NeedleShape({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Polygon points={tail} fill={colors.secondary} />
      <Polygon points={tip} fill={colors.needle} />
      <Circle cx={CENTER} cy={CENTER} r={PIVOT_RADIUS} fill={colors.marking} />
    </Svg>
  );
});
