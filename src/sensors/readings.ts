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

/**
 * Web: the heading of the top of the *screen* (degrees clockwise from north) from a
 * `deviceorientation` or `deviceorientationabsolute` event, or null if it carries none.
 *
 * - iOS Safari: `webkitCompassHeading`, clockwise from *magnetic* north (WebKit reads
 *   CoreLocation's magnetic heading), negative when it has none.
 * - Other browsers: an absolute `alpha`, counter-clockwise from north: 360 − alpha.
 *
 * Both describe the top edge of the *device*. When the page is shown rotated, the top of
 * the screen is another edge, so the screen's rotation is added: `window.orientation`,
 * 90 when the phone is turned counter-clockwise, −90 clockwise, 180 upside down.
 */
export function headingFromOrientation(
  event: { webkitCompassHeading?: number | null; alpha: number | null; absolute: boolean },
  screenAngleDegrees: number,
): number | null {
  const { webkitCompassHeading: compass, alpha, absolute } = event;
  let device: number;
  if (typeof compass === 'number' && Number.isFinite(compass) && compass >= 0) {
    device = compass;
  } else if (absolute && typeof alpha === 'number' && Number.isFinite(alpha)) {
    device = 360 - alpha;
  } else {
    return null;
  }
  const screenAngle = Number.isFinite(screenAngleDegrees) ? screenAngleDegrees : 0;
  return normalizeDegrees(device + screenAngle);
}
