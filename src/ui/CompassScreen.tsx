import { StatusBar } from 'expo-status-bar';
import { Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { Music } from '../audio/useMusic';
import type { HeadingFeed } from '../sensors/headingFeed';
import { OSM_ATTRIBUTION, OSM_COPYRIGHT_URL } from '../venues/overpass';
import { CompassDial } from './CompassDial';
import { formatDistanceFeet } from './formatDistance';
import { Needle } from './Needle';
import { RefreshButton } from './RefreshButton';
import { SoundButton } from './SoundButton';
import { colors, fonts } from './theme';

/** Shown in place of the distance without a GPS fix or a venue; same width class, so nothing shifts. */
const NO_DISTANCE = '--- ft';

/** Side margin, and in landscape the margin above and below the dial. */
const MARGIN = 24;

/**
 * Portrait height kept for everything but the dial: paddings (96), title (20), readout
 * with a two-line venue name (134) and enough spacing (44) for the distance to clear the
 * attribution. Only limits the dial below 613 pt of height (iPhone SE in Safari); every
 * phone screen is taller, so the native layout is unchanged.
 */
const PORTRAIT_RESERVED = 294;

interface Props {
  title: string;
  label: string;
  /** The venue's name, or the search status when there is no venue. */
  venueName: string;
  /** null without a GPS fix or a venue. */
  distanceMeters: number | null;
  /** Device heading readings: they turn the dial and the needle without re-rendering. */
  headingFeed: HeadingFeed;
  /** True bearing to the destination. null hides the needle, unless it's spinning. */
  needleBearing: number | null;
  /** No destination yet (searching) or none nearby: the needle spins slowly. */
  needleSpinning: boolean;
  /** Status text shown in the middle of the dial (only when the needle is hidden). */
  notice: string | null;
  /** The refresh button in the top-right corner. */
  onRefresh: () => void;
  /** Background music: the sound button in the top-left corner. null: no music, no button. */
  music: Music | null;
}

export function CompassScreen({
  title,
  label,
  venueName,
  distanceMeters,
  headingFeed,
  needleBearing,
  needleSpinning,
  notice,
  onRefresh,
  music,
}: Props) {
  const { width, height } = useWindowDimensions();
  // Portrait (the native app is locked to it): title, dial and readout in one column.
  // Landscape only happens on the web, where the orientation can't be locked: the dial on
  // the left at the full height, the text on the right.
  const landscape = width > height;
  const compassSize = landscape
    ? Math.min(height - 2 * MARGIN, (width - 2 * MARGIN) / 2)
    : Math.min(width - 2 * MARGIN, height * 0.52, height - PORTRAIT_RESERVED);

  const titleText = <Text style={styles.title}>{title}</Text>;

  const dial = (
    <View style={{ width: compassSize, height: compassSize }}>
      <CompassDial size={compassSize} headingFeed={headingFeed} />
      {/* One needle from spinning to pointing, so it swings onto the destination. */}
      {(needleBearing !== null || needleSpinning) && (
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
  );

  const readout = (
    <View style={styles.readout}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.venue} numberOfLines={2}>
        {venueName}
      </Text>
      <Text style={styles.distance}>
        {distanceMeters === null ? NO_DISTANCE : formatDistanceFeet(distanceMeters)}
      </Text>
    </View>
  );

  return (
    <View style={[styles.screen, landscape && styles.landscapeScreen]}>
      <StatusBar style="light" />

      {landscape ? (
        <>
          {dial}
          <View style={styles.landscapeText}>
            {titleText}
            {readout}
          </View>
        </>
      ) : (
        <>
          {titleText}
          {dial}
          {readout}
        </>
      )}

      {/* Positioned on their own, so they don't move the rest of the layout. */}
      <RefreshButton onPress={onRefresh} />
      {music && <SoundButton on={music.on} onPress={music.toggle} />}
      <View
        pointerEvents="box-none"
        // In landscape, centred under the text rather than across the dial.
        style={[styles.attributionLayer, landscape && { left: MARGIN + compassSize }]}
      >
        <Pressable
          accessibilityRole="link"
          hitSlop={12}
          onPress={() => Linking.openURL(OSM_COPYRIGHT_URL).catch(() => {})}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.attribution}>{OSM_ATTRIBUTION}</Text>
        </Pressable>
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
    paddingHorizontal: MARGIN,
  },
  landscapeScreen: {
    flexDirection: 'row',
    paddingTop: MARGIN,
    paddingBottom: MARGIN,
  },
  landscapeText: {
    flex: 1,
    alignItems: 'center',
    gap: 28,
    paddingLeft: MARGIN,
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
  attributionLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 36,
    alignItems: 'center',
  },
  attribution: {
    fontFamily: fonts.mono,
    fontSize: 10,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.5,
  },
});
