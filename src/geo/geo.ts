/**
 * Pure geographic math. No React Native imports, no side effects.
 *
 * Conventions:
 * - Angles are in degrees. Bearings and headings are clockwise from north, in [0, 360).
 * - Distances are in meters, on a spherical Earth.
 */

export interface Coordinates {
  /** Degrees, -90 (south) to 90 (north). */
  latitude: number;
  /** Degrees, -180 (west) to 180 (east). */
  longitude: number;
}

/**
 * IUGG mean Earth radius. The sphere approximates the real (WGS84) ellipsoid
 * to within about 0.5% for distance and a fraction of a degree for bearing.
 */
export const EARTH_RADIUS_METERS = 6_371_008.8;

/** Separation below which two points count as the same place (bearing undefined). */
const COINCIDENT_DISTANCE_METERS = 0.001;

/** International foot, exact by definition. */
const METERS_PER_FOOT = 0.3048;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

/** Maps any angle onto [0, 360). Examples: -90 → 270, 370 → 10, 360 → 0. */
export function normalizeDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/**
 * Great-circle distance, using the haversine formula:
 *   a = sin²(Δφ/2) + cos φ1 · cos φ2 · sin²(Δλ/2)
 *   d = 2R · asin(√a)
 * where φ is latitude, λ is longitude (radians) and R the Earth radius.
 */
export function distanceMeters(from: Coordinates, to: Coordinates): number {
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const sinHalfDeltaLat = Math.sin((lat2 - lat1) / 2);
  const sinHalfDeltaLon = Math.sin(toRadians(to.longitude - from.longitude) / 2);

  const a =
    sinHalfDeltaLat * sinHalfDeltaLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfDeltaLon * sinHalfDeltaLon;

  // Rounding can push `a` slightly above 1 for antipodal points. Clamping is a defensive
  // guard so asin never sees a value above 1 (in practice the square root rounds back to 1).
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(Math.min(1, a)));
}

/**
 * Initial bearing (forward azimuth) of the great circle from `from` to `to`:
 *   θ = atan2(sin Δλ · cos φ2, cos φ1 · sin φ2 − sin φ1 · cos φ2 · cos Δλ)
 * normalized to [0, 360), clockwise from true north.
 *
 * Returns null when the two points coincide, because a point has no direction to itself.
 * Without this check, Math.atan2(0, 0) would silently return 0 ("due north").
 */
export function initialBearingDegrees(from: Coordinates, to: Coordinates): number | null {
  if (distanceMeters(from, to) < COINCIDENT_DISTANCE_METERS) {
    return null;
  }

  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const deltaLon = toRadians(to.longitude - from.longitude);

  const y = Math.sin(deltaLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon);

  return normalizeDegrees(toDegrees(Math.atan2(y, x)));
}

/**
 * Shortest signed rotation from angle `from` to angle `to`, in (-180, 180].
 * Positive means clockwise. Example: 350 → 10 is +20, not -340.
 * For exactly opposite angles (a 180° turn either way), returns +180.
 */
export function signedAngleDifference(from: number, to: number): number {
  const clockwise = normalizeDegrees(to - from);
  return clockwise > 180 ? clockwise - 360 : clockwise;
}

/**
 * The angle equivalent to `next` (mod 360) that is closest to `previous`, for animating
 * rotations continuously:
 *   unwrapped = previous + signedAngleDifference(previous, next)
 * `previous` is the last unwrapped value and may be outside [0, 360). Example: going from
 * 359° to 1° gives 361°, so the animation turns 2° forward instead of 358° backward.
 */
export function unwrapAngle(previous: number, next: number): number {
  return previous + signedAngleDifference(previous, next);
}

export function metersToFeet(meters: number): number {
  return meters / METERS_PER_FOOT;
}

/**
 * Needle angle, clockwise from the top edge of the phone, in [0, 360):
 *   rotation = bearing to target − device heading
 * Both inputs are clockwise from north. Example: facing east (heading 90°) with the
 * target due north (bearing 0°) gives 270°, so the needle points to the phone's left edge.
 */
export function needleRotationDegrees(bearingDegrees: number, headingDegrees: number): number {
  return normalizeDegrees(bearingDegrees - headingDegrees);
}
