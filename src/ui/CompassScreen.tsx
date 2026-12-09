import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CompassDial } from './CompassDial';
import { formatDistanceFeet } from './formatDistance';
import { Needle } from './Needle';
import { colors, fonts } from './theme';

interface Props {
  title: string;
  label: string;
  venueName: string;
  distanceMeters: number;
  /** Clockwise from the top of the phone. null = no direction (hide the needle). */
  needleRotation: number | null;
  /** Clockwise rotation of the dial, so that N can follow true north. */
  dialRotation: number;
}

export function CompassScreen({
  title,
  label,
  venueName,
  distanceMeters,
  needleRotation,
  dialRotation,
}: Props) {
  const { width, height } = useWindowDimensions();
  const compassSize = Math.min(width - 48, height * 0.52);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <Text style={styles.title}>{title}</Text>

      <View style={{ width: compassSize, height: compassSize }}>
        <CompassDial size={compassSize} rotation={dialRotation} />
        {needleRotation !== null && <Needle size={compassSize} rotation={needleRotation} />}
      </View>

      <View style={styles.readout}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.venue} numberOfLines={2}>
          {venueName}
        </Text>
        <Text style={styles.distance}>{formatDistanceFeet(distanceMeters)}</Text>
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
});
