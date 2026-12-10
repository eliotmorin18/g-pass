import {
  type Coordinates,
  distanceMeters,
  initialBearingDegrees,
  needleRotationDegrees,
  normalizeDegrees,
} from '../geo/geo';
import type { HeadingState, LocationState } from '../sensors/types';

export interface CompassView {
  /** null without a GPS fix or without a destination. */
  distanceMeters: number | null;
  /**
   * The destination's true bearing (clockwise from north) for the needle, which turns by
   * needleRotationFor(bearing, heading). The heading itself never goes through React: each
   * reading drives the dial and needle animations directly (see HeadingFeed).
   * null hides the needle (no fix, no heading, no destination, or already there).
   */
  needleBearing: number | null;
  /** Short status text shown in the middle of the dial when the needle can't be shown. */
  notice: string | null;
}

export const NOTICES = {
  waitingForGps: 'Waiting for GPS…',
  locationDenied: 'Location access denied. Allow it in Settings.',
  servicesOff: 'Location Services are off. Turn them on in Settings.',
  locationUnavailable: 'Location unavailable.',
  waitingForCompass: 'Waiting for compass…',
  noCompassSignal: 'No compass reading. Move the phone in a figure 8.',
  compassUnavailable: 'Compass unavailable on this device.',
  // Web only (iOS Safari asks for compass access on a tap).
  tapToEnableCompass: 'Tap to enable the compass.',
  compassDenied: 'Compass access denied. Tap to try again.',
} as const;

/** `destination` is null while there is no venue to point to (searching, none found, offline). */
export function buildCompassView(
  location: LocationState,
  heading: HeadingState,
  destination: Coordinates | null,
): CompassView {
  const position = location.status === 'tracking' ? location.position : null;
  const bearing = position && destination ? initialBearingDegrees(position, destination) : null;

  return {
    distanceMeters: position && destination ? distanceMeters(position, destination) : null,
    needleBearing: heading.status === 'tracking' ? bearing : null,
    notice: noticeFor(location, heading),
  };
}

/**
 * Option A: the dial turns by −heading so that N/E/S/W stay geographically correct.
 * Without a heading it rests north-up.
 */
export function dialRotationFor(heading: number | null): number {
  return heading === null ? 0 : normalizeDegrees(-heading);
}

/**
 * On-screen rotation of the needle, clockwise from the top of the phone: bearing − heading
 * (needleRotationDegrees). The needle is a separate view on top of the dial, not inside it,
 * so this is applied once and only once. null without a heading (keep the last angle).
 */
export function needleRotationFor(bearing: number, heading: number | null): number | null {
  return heading === null ? null : needleRotationDegrees(bearing, heading);
}

/** Location problems come first: without a position there is nothing to point at. */
function noticeFor(location: LocationState, heading: HeadingState): string | null {
  switch (location.status) {
    case 'requesting':
    case 'waiting':
      return NOTICES.waitingForGps;
    case 'denied':
      return NOTICES.locationDenied;
    case 'servicesOff':
      return NOTICES.servicesOff;
    case 'unavailable':
      return NOTICES.locationUnavailable;
    case 'tracking':
      break;
  }
  switch (heading.status) {
    case 'waiting':
      return NOTICES.waitingForCompass;
    case 'noSignal':
      return NOTICES.noCompassSignal;
    case 'unavailable':
      return NOTICES.compassUnavailable;
    case 'needsPermission':
      return NOTICES.tapToEnableCompass;
    case 'denied':
      return NOTICES.compassDenied;
    case 'tracking':
      return null;
  }
}
