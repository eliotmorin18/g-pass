import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { compassDebug } from '../sensors/useHeading.web';
import type * as Native from './DebugReadout';
import { needleRotationFor } from './compassView';
import { fonts } from './theme';

const REFRESH_MS = 250;

/**
 * TEMPORARY (web milestone W1): with `?debug` in the URL, shows the raw compass and GPS
 * values over the screen, to compare with the native app and Apple's Compass app.
 * Remove after validation.
 */
export function DebugReadout({ location, heading, needleBearing, headingFeed }: Native.DebugReadoutProps) {
  const [enabled] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug'),
  );
  const [rate, setRate] = useState(0);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let lastEvents = compassDebug.events;
    let lastTime = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      setRate(((compassDebug.events - lastEvents) * 1000) / (now - lastTime));
      lastEvents = compassDebug.events;
      lastTime = now;
      setTick((n) => n + 1);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [enabled]);

  if (!enabled) return null;

  const deg = (value: number | null) => (value === null ? '–' : `${value.toFixed(1)}°`);
  const current = headingFeed.current;
  const needle = needleBearing === null ? null : needleRotationFor(needleBearing, current);
  const gps =
    location.status === 'tracking'
      ? `±${location.accuracyMeters === null ? '?' : Math.round(location.accuracyMeters)} m`
      : location.status;
  const accuracy = compassDebug.accuracy;

  const lines = [
    `heading ${deg(current)} = compass ${deg(compassDebug.raw)} + screen ${compassDebug.screenAngle}°`,
    `compass ${heading.status === 'tracking' ? heading.source : heading.status}, ` +
      `±${accuracy === null || accuracy < 0 ? '?' : Math.round(accuracy)}°, ${Math.round(rate)}/s`,
    `gps ${gps}`,
    `bearing ${deg(needleBearing)}, needle on screen ${deg(needle)}`,
  ];

  return (
    <View pointerEvents="none" style={styles.box}>
      {lines.map((line) => (
        <Text key={line.slice(0, 7)} style={styles.line}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    top: 8,
    left: 8,
    maxWidth: '75%',
    padding: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
  },
  line: {
    fontFamily: fonts.mono,
    fontSize: 10,
    lineHeight: 14,
    color: '#8C8A83',
  },
});
