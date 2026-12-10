import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { HeadingFeed } from '../sensors/headingFeed';
import { CompassDial } from './CompassDial';
import { formatDistanceFeet } from './formatDistance';
import { Needle } from './Needle';
import { colors, fonts } from './theme';

/** Shown in place of the distance until there is a GPS fix; same width class, so nothing shifts. */
const NO_DISTANCE = '--- ft';

interface Props {
  title: string;
  label: string;
  venueName: string;
  /** null until there is a GPS fix. */
  distanceMeters: number | null;
  /** Device heading readings: they turn the dial and the needle without re-rendering. */
  headingFeed: HeadingFeed;
  /** True bearing to the destination. null hides the needle. */
  needleBearing: number | null;
  /** Status text shown in the middle of the dial (only when the needle is hidden). */
  notice: string | null;
}

export function CompassScreen({
  title,
  label,
  venueName,
  distanceMeters,
  headingFeed,
  needleBearing,
  notice,
}: Props) {
  const { width, height } = useWindowDimensions();
  const compassSize = Math.min(width - 48, height * 0.52);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <Text style={styles.title}>{title}</Text>

      <View style={{ width: compassSize, height: compassSize }}>
        <CompassDial size={compassSize} headingFeed={headingFeed} />
        {needleBearing !== null && (
          <Needle size={compassSize} bearing={needleBearing} headingFeed={headingFeed} />
        )}
        {notice !== null && (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.noticeLayer, { padding: compassSize * 0.24 }]}
          >
            <Text style={styles.notice}>{notice}</Text>
          </View>
        )}
      </View>

      <View style={styles.readout}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.venue} numberOfLines={2}>
          {venueName}
        </Text>
        <Text style={styles.distance}>
          {distanceMeters === null ? NO_DISTANCE : formatDistanceFeet(distanceMeters)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingTop: 56,
    paddingBottom: 40,
    paddingHorizontal: 24,
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 13,
    letterSpacing: 4,
    textTransform: 'uppercase',
    color: colors.marking,
  },
  readout: {
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontFamily: fonts.mono,
    fontSize: 11,
    letterSpacing: 3,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  venue: {
    fontFamily: fonts.mono,
    fontSize: 20,
    color: colors.marking,
    textAlign: 'center',
  },
  distance: {
    fontFamily: fonts.mono,
    fontSize: 32,
    color: colors.marking,
  },
  noticeLayer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    fontFamily: fonts.mono,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
    textAlign: 'center',
  },
});
