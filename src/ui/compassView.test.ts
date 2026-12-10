import {
  type Coordinates,
  initialBearingDegrees,
  needleRotationDegrees,
  normalizeDegrees,
} from '../geo/geo';
import type { HeadingState, LocationState } from '../sensors/types';
import { NOTICES, buildCompassView, dialRotationFor, needleRotationFor } from './compassView';

const HERE: Coordinates = { latitude: 48.852968, longitude: 2.349902 };
const NORTH_OF_HERE: Coordinates = { latitude: 48.862968, longitude: 2.349902 }; // ≈ 1.1 km due north
const EAST_OF_HERE: Coordinates = { latitude: 48.852968, longitude: 2.359902 };
const SOUTH_OF_HERE: Coordinates = { latitude: 48.842968, longitude: 2.349902 };
const WEST_OF_HERE: Coordinates = { latitude: 48.852968, longitude: 2.339902 };

const tracking: LocationState = { status: 'tracking', position: HERE, accuracyMeters: 5 };
const headingTracking: HeadingState = { status: 'tracking', source: 'true' };

/** Same value modulo 360, with a tolerance in degrees. */
const expectAngle = (actual: number | null, expected: number, tolerance = 1e-6) => {
  expect(actual).not.toBeNull();
  const difference = normalizeDegrees(actual! - expected);
  expect(Math.min(difference, 360 - difference)).toBeLessThan(tolerance);
};

describe('buildCompassView', () => {
  describe('with a GPS fix and a heading', () => {
    it('gives the needle the destination’s true bearing', () => {
      expectAngle(buildCompassView(tracking, headingTracking, NORTH_OF_HERE).needleBearing, 0);
      expectAngle(buildCompassView(tracking, headingTracking, EAST_OF_HERE).needleBearing, 90, 0.01);
      expectAngle(buildCompassView(tracking, headingTracking, SOUTH_OF_HERE).needleBearing, 180);
      expectAngle(buildCompassView(tracking, headingTracking, WEST_OF_HERE).needleBearing, 270, 0.01);
      expect(buildCompassView(tracking, headingTracking, NORTH_OF_HERE).notice).toBeNull();
    });

    it('reports the straight-line distance in metres', () => {
      expect(buildCompassView(tracking, headingTracking, NORTH_OF_HERE).distanceMeters).toBeCloseTo(
        1111.95,
        1,
      );
    });

    it('hides the needle and the distance when there is no destination (no venue)', () => {
      const view = buildCompassView(tracking, headingTracking, null);
      expect(view.distanceMeters).toBeNull();
      expect(view.needleBearing).toBeNull();
      expect(view.notice).toBeNull();
    });

    it('hides the needle without a notice when already at the destination (bearing undefined)', () => {
      const view = buildCompassView(tracking, headingTracking, HERE);
      expect(view.distanceMeters).toBe(0);
      expect(view.needleBearing).toBeNull();
      expect(view.notice).toBeNull();
    });
  });

  describe('without a usable heading', () => {
    it.each([
      [{ status: 'waiting' } as HeadingState, NOTICES.waitingForCompass],
      [{ status: 'noSignal' } as HeadingState, NOTICES.noCompassSignal],
      [{ status: 'unavailable' } as HeadingState, NOTICES.compassUnavailable],
      [{ status: 'needsPermission' } as HeadingState, NOTICES.tapToEnableCompass], // web
      [{ status: 'denied' } as HeadingState, NOTICES.compassDenied], // web
    ])('%p: hides the needle, keeps the distance', (heading, notice) => {
      const view = buildCompassView(tracking, heading, NORTH_OF_HERE);
      expect(view.needleBearing).toBeNull();
      expect(view.distanceMeters).not.toBeNull();
      expect(view.notice).toBe(notice);
    });
  });

  describe('without a GPS fix', () => {
    it.each([
      [{ status: 'requesting' } as LocationState, NOTICES.waitingForGps],
      [{ status: 'waiting' } as LocationState, NOTICES.waitingForGps],
      [{ status: 'denied' } as LocationState, NOTICES.locationDenied],
      [{ status: 'servicesOff' } as LocationState, NOTICES.servicesOff],
      [{ status: 'unavailable' } as LocationState, NOTICES.locationUnavailable],
    ])('%p: hides the needle and the distance', (location, notice) => {
      const view = buildCompassView(location, headingTracking, NORTH_OF_HERE);
      expect(view.needleBearing).toBeNull();
      expect(view.distanceMeters).toBeNull();
      expect(view.notice).toBe(notice);
    });

    it('reports the location problem before any compass problem', () => {
      const view = buildCompassView({ status: 'denied' }, { status: 'unavailable' }, NORTH_OF_HERE);
      expect(view.notice).toBe(NOTICES.locationDenied);
    });
  });
});

describe('dial and needle rotations (regression: needle about 90° off after the animation rework)', () => {
  const CARDINALS = [0, 90, 180, 270];

  it('turns the dial by −heading so that N stays on true north', () => {
    expect(dialRotationFor(null)).toBe(0);
    expectAngle(dialRotationFor(0), 0);
    expectAngle(dialRotationFor(90), 270); // facing east: N on the left edge
    expectAngle(dialRotationFor(180), 180); // facing south: N at the bottom
    expectAngle(dialRotationFor(270), 90); // facing west: N on the right edge
  });

  it.each(CARDINALS.flatMap((heading) => CARDINALS.map((bearing) => [heading, bearing])))(
    'heading %p°, destination at %p°: needle on screen = bearing − heading, heading applied once',
    (heading, bearing) => {
      const needle = needleRotationFor(bearing, heading)!;
      expectAngle(needle, bearing - heading);
      expectAngle(needle, needleRotationDegrees(bearing, heading));
      // Relative to the dial, the needle sits at the destination's true bearing.
      expectAngle(needle - dialRotationFor(heading), bearing);
      // Not bearing − 2·heading (heading applied twice) nor bearing alone (heading ignored).
      if (heading !== 0 && heading !== 180) expect(normalizeDegrees(needle - (bearing - 2 * heading))).not.toBeCloseTo(0, 3);
      if (heading !== 0) expect(normalizeDegrees(needle - bearing)).not.toBeCloseTo(0, 3);
    },
  );

  it('points at real directions: e.g. facing north, a destination due west is on the left', () => {
    const west = buildCompassView(tracking, headingTracking, WEST_OF_HERE).needleBearing!;
    expectAngle(needleRotationFor(west, 0), 270, 0.01); // left edge of the phone
    expectAngle(needleRotationFor(west, 270), 0, 0.01); // facing west: straight ahead
    expectAngle(needleRotationFor(west, 90), 180, 0.01); // facing east: behind
    const north = buildCompassView(tracking, headingTracking, NORTH_OF_HERE).needleBearing!;
    expectAngle(needleRotationFor(north, 90), 270); // facing east: left edge
  });

  it('matches bearing − heading for arbitrary values, across north', () => {
    const bearing = initialBearingDegrees(HERE, EAST_OF_HERE)!;
    for (const heading of [0, 1, 45, 135, 179.9, 180, 271, 359, 359.5]) {
      expectAngle(needleRotationFor(bearing, heading), bearing - heading, 1e-9);
    }
  });

  it('keeps the last needle angle when there is no heading', () => {
    expect(needleRotationFor(123, null)).toBeNull();
  });
});
