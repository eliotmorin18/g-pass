import { type Coordinates, normalizeDegrees } from '../geo/geo';
import type { HeadingSource } from './types';

// Pure validation of raw sensor readings. No React Native or Expo imports.

/** expo-location reports `trueHeading: -1` when true north can't be computed. */
const TRUE_HEADING_UNAVAILABLE = -1;

/**
 * Picks the heading to use from a compass reading: true heading when available,
 * otherwise magnetic heading. Returns null if neither is usable.
 *
 * Any finite true heading other than the -1 sentinel is accepted and normalized. Android
 * computes it as (magnetic + declination) % 360, which can be slightly negative where the
 * declination is west; rejecting those would make the needle jump to magnetic near north.
 */
export function headingFromReading(reading: {
  trueHeading: number;
  magHeading: number;
}): { degrees: number; source: HeadingSource } | null {
  const { trueHeading, magHeading } = reading;
  if (Number.isFinite(trueHeading) && trueHeading !== TRUE_HEADING_UNAVAILABLE) {
    return { degrees: normalizeDegrees(trueHeading), source: 'true' };
  }
  if (Number.isFinite(magHeading)) {
    return { degrees: normalizeDegrees(magHeading), source: 'magnetic' };
  }
  return null;
}

/**
 * Validates a GPS fix. Rejects non-finite or out-of-range coordinates, the (0°, 0°)
 * "null island" placeholder some devices emit before a real fix, and a negative accuracy
 * (iOS's marker for an invalid fix). Returns null for an invalid reading.
 */
export function positionFromReading(coords: {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}): { position: Coordinates; accuracyMeters: number | null } | null {
  const { latitude, longitude, accuracy } = coords;
  const inRange =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180;
  const nullIsland = latitude === 0 && longitude === 0;
  const invalidAccuracy = accuracy !== null && !(accuracy >= 0);

  if (!inRange || nullIsland || invalidAccuracy) {
    return null;
  }
  return { position: { latitude, longitude }, accuracyMeters: accuracy };
}
