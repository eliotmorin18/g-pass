import type { Coordinates } from '../geo/geo';

export type LocationState =
  /** Checking Location Services and asking for permission. */
  | { status: 'requesting' }
  /** The user refused location access. */
  | { status: 'denied' }
  /** Location Services are turned off on the phone. */
  | { status: 'servicesOff' }
  /** Location updates could not be started. */
  | { status: 'unavailable' }
  /** Permission granted, no valid fix yet. */
  | { status: 'waiting' }
  | { status: 'tracking'; position: Coordinates; accuracyMeters: number | null };

/** `true`: relative to true (geographic) north. `magnetic`: fallback, off by the local declination. */
export type HeadingSource = 'true' | 'magnetic';

export type HeadingState =
  /** Started, no valid reading yet. */
  | { status: 'waiting' }
  /** Still no reading after a few seconds (no magnetometer, or the phone hasn't moved yet). */
  | { status: 'noSignal' }
  /** The platform reported that no compass is available. */
  | { status: 'unavailable' }
  /** Web (iOS Safari): compass events must be allowed, and that can only be asked on a tap. */
  | { status: 'needsPermission' }
  /** Web: compass access was refused. A tap asks again. */
  | { status: 'denied' }
  /** Readings are arriving. The degrees themselves go to a callback, not into React state. */
  | { status: 'tracking'; source: HeadingSource };
