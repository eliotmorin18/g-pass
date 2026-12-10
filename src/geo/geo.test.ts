import {
  type Coordinates,
  EARTH_RADIUS_METERS,
  distanceMeters,
  initialBearingDegrees,
  metersToFeet,
  needleRotationDegrees,
  normalizeDegrees,
  signedAngleDifference,
  unwrapAngle,
} from './geo';

const at = (latitude: number, longitude: number): Coordinates => ({ latitude, longitude });

const ORIGIN = at(0, 0);
const ONE_DEGREE_OF_ARC_METERS = (EARTH_RADIUS_METERS * Math.PI) / 180; // ≈ 111.2 km

// Real-world reference values were computed on the WGS84 ellipsoid with GeographicLib
// (Karney's geodesic algorithm). The spherical model should stay within 0.5% / 0.2°.
const EIFFEL_TOWER = at(48.85837, 2.294481);
const NOTRE_DAME = at(48.852968, 2.349902);
const TRAFALGAR_SQUARE = at(51.50809, -0.12806);

const relativeError = (actual: number, expected: number) =>
  Math.abs(actual - expected) / expected;

describe('normalizeDegrees', () => {
  it.each([
    [0, 0],
    [90, 90],
    [359, 359],
    [360, 0],
    [370, 10],
    [720, 0],
    [-0.5, 359.5],
    [-90, 270],
    [-360, 0],
    [-370, 350],
  ])('%p° → %p°', (input, expected) => {
    expect(normalizeDegrees(input)).toBe(expected);
  });

  it('maps -0 to 0', () => {
    expect(normalizeDegrees(-0)).toBe(0);
  });

  it('never returns 360, even for tiny negative angles', () => {
    const result = normalizeDegrees(-1e-15);
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThan(360);
  });
});

describe('metersToFeet', () => {
  it('uses the international foot (exactly 0.3048 m)', () => {
    expect(metersToFeet(0)).toBe(0);
    expect(metersToFeet(0.3048)).toBe(1);
    expect(metersToFeet(1)).toBeCloseTo(3.2808399, 6);
  });

  it('converts one statute mile to 5,280 ft', () => {
    expect(metersToFeet(1609.344)).toBeCloseTo(5280, 6);
  });
});

describe('distanceMeters', () => {
  it('is zero for identical coordinates', () => {
    expect(distanceMeters(NOTRE_DAME, NOTRE_DAME)).toBe(0);
    expect(distanceMeters(ORIGIN, ORIGIN)).toBe(0);
  });

  it('is zero for the same place written with longitude 180 and -180', () => {
    expect(distanceMeters(at(10, 180), at(10, -180))).toBeCloseTo(0, 6);
  });

  it('measures one degree of arc along a meridian and along the equator', () => {
    expect(distanceMeters(ORIGIN, at(1, 0))).toBeCloseTo(ONE_DEGREE_OF_ARC_METERS, 6);
    expect(distanceMeters(ORIGIN, at(0, 1))).toBeCloseTo(ONE_DEGREE_OF_ARC_METERS, 6);
  });

  it('measures a quarter of the globe from the equator to the pole', () => {
    expect(distanceMeters(ORIGIN, at(90, 0))).toBeCloseTo(90 * ONE_DEGREE_OF_ARC_METERS, 3);
  });

  it('measures half the globe between antipodal points (no NaN from rounding)', () => {
    const halfGlobe = 180 * ONE_DEGREE_OF_ARC_METERS;
    expect(distanceMeters(ORIGIN, at(0, 180))).toBeCloseTo(halfGlobe, 3);
    expect(distanceMeters(at(45, 0), at(-45, 180))).toBeCloseTo(halfGlobe, 3);
    // Rounding pushes the haversine term just above 1 (1.0000000000000002) for this pair.
    expect(distanceMeters(at(-87.5, -179.5), at(87.5, 0.5))).toBeCloseTo(halfGlobe, 3);
  });

  it('takes the short way across the 180° meridian', () => {
    expect(distanceMeters(at(0, 179.5), at(0, -179.5))).toBeCloseTo(ONE_DEGREE_OF_ARC_METERS, 3);
  });

  it('is symmetric', () => {
    expect(distanceMeters(EIFFEL_TOWER, NOTRE_DAME)).toBeCloseTo(
      distanceMeters(NOTRE_DAME, EIFFEL_TOWER),
      9,
    );
  });

  it('matches the WGS84 reference within 0.5%: Eiffel Tower → Notre-Dame (4,111 m)', () => {
    expect(relativeError(distanceMeters(EIFFEL_TOWER, NOTRE_DAME), 4111.09)).toBeLessThan(0.005);
  });

  it('matches the WGS84 reference within 0.5%: Notre-Dame → Trafalgar Square (344.3 km)', () => {
    expect(relativeError(distanceMeters(NOTRE_DAME, TRAFALGAR_SQUARE), 344263.18)).toBeLessThan(
      0.005,
    );
  });
});

describe('initialBearingDegrees', () => {
  describe('undefined bearing', () => {
    it('returns null for identical coordinates', () => {
      expect(initialBearingDegrees(ORIGIN, ORIGIN)).toBeNull();
      expect(initialBearingDegrees(NOTRE_DAME, NOTRE_DAME)).toBeNull();
    });

    it('returns null for the same place written with longitude 180 and -180', () => {
      expect(initialBearingDegrees(at(10, 180), at(10, -180))).toBeNull();
    });

    it('returns null when the points are less than a millimetre apart', () => {
      // 1e-9° of longitude in Paris ≈ 0.07 mm.
      const nudged = at(NOTRE_DAME.latitude, NOTRE_DAME.longitude + 1e-9);
      expect(initialBearingDegrees(NOTRE_DAME, nudged)).toBeNull();
    });

    it('still returns a bearing for points a few centimetres apart', () => {
      // 1e-6° of latitude ≈ 11 cm.
      const justNorth = at(NOTRE_DAME.latitude + 1e-6, NOTRE_DAME.longitude);
      expect(initialBearingDegrees(NOTRE_DAME, justNorth)).toBeCloseTo(0, 9);
    });
  });

  it.each([
    ['north', at(1, 0), 0],
    ['east', at(0, 1), 90],
    ['south', at(-1, 0), 180],
    ['west', at(0, -1), 270],
  ])('points %s from the origin', (_direction, target, expected) => {
    expect(initialBearingDegrees(ORIGIN, target)).toBeCloseTo(expected, 9);
  });

  it('gives cardinal directions in Paris', () => {
    const { latitude, longitude } = NOTRE_DAME;
    expect(initialBearingDegrees(NOTRE_DAME, at(latitude + 0.01, longitude))).toBeCloseTo(0, 9);
    expect(initialBearingDegrees(NOTRE_DAME, at(latitude - 0.01, longitude))).toBeCloseTo(180, 9);
    // Along a parallel the great circle starts a hair north of east/west (≈ 0.004° here).
    expect(initialBearingDegrees(NOTRE_DAME, at(latitude, longitude + 0.01))).toBeCloseTo(90, 2);
    expect(initialBearingDegrees(NOTRE_DAME, at(latitude, longitude - 0.01))).toBeCloseTo(270, 2);
  });

  it('matches the analytical case (0°, 0°) → (45°N, 90°E) = 45°', () => {
    expect(initialBearingDegrees(ORIGIN, at(45, 90))).toBeCloseTo(45, 9);
  });

  it('follows the great circle, not the parallel: (45°N, 0°) → (45°N, 90°E) = atan(√2) ≈ 54.74°', () => {
    const expected = (Math.atan(Math.SQRT2) * 180) / Math.PI;
    expect(initialBearingDegrees(at(45, 0), at(45, 90))).toBeCloseTo(expected, 9);
  });

  it('heads east across the 180° meridian instead of west around the world', () => {
    expect(initialBearingDegrees(at(0, 179.5), at(0, -179.5))).toBeCloseTo(90, 9);
    expect(initialBearingDegrees(at(0, -179.5), at(0, 179.5))).toBeCloseTo(270, 9);
  });

  it('matches the WGS84 reference within 0.2°: Eiffel Tower → Notre-Dame (98.38°)', () => {
    const bearing = initialBearingDegrees(EIFFEL_TOWER, NOTRE_DAME)!;
    expect(Math.abs(bearing - 98.382)).toBeLessThan(0.2);
  });

  it('matches the WGS84 reference within 0.2°: Notre-Dame → Trafalgar Square (330.01°)', () => {
    const bearing = initialBearingDegrees(NOTRE_DAME, TRAFALGAR_SQUARE)!;
    expect(Math.abs(bearing - 330.012)).toBeLessThan(0.2);
  });
});

describe('signedAngleDifference', () => {
  it.each([
    [350, 10, 20],
    [10, 350, -20],
    [359, 0, 1],
    [0, 359, -1],
    [359.5, 0.5, 1],
    [0, 90, 90],
    [90, 0, -90],
    [45, 45, 0],
    [0, 360, 0],
    [720, 10, 10],
    [-10, 10, 20],
  ])('%p° → %p° is %p°', (from, to, expected) => {
    expect(signedAngleDifference(from, to)).toBeCloseTo(expected, 9);
  });

  it('returns +180 for opposite angles, from either side', () => {
    expect(signedAngleDifference(0, 180)).toBe(180);
    expect(signedAngleDifference(180, 0)).toBe(180);
    expect(signedAngleDifference(90, 270)).toBe(180);
    expect(signedAngleDifference(270, 90)).toBe(180);
  });

  it('always stays within (-180, 180] and lands on the target angle', () => {
    for (let from = -360; from <= 720; from += 15) {
      for (let to = -360; to <= 720; to += 15) {
        const difference = signedAngleDifference(from, to);
        expect(difference).toBeGreaterThan(-180);
        expect(difference).toBeLessThanOrEqual(180);
        expect(normalizeDegrees(from + difference)).toBe(normalizeDegrees(to));
      }
    }
  });
});

describe('needleRotationDegrees', () => {
  it.each([
    { bearing: 0, heading: 0, expected: 0, case: 'facing the target: needle points up' },
    { bearing: 90, heading: 0, expected: 90, case: 'facing north, target east: needle points right' },
    { bearing: 0, heading: 90, expected: 270, case: 'facing east, target north: needle points left' },
    { bearing: 180, heading: 0, expected: 180, case: 'target behind: needle points down' },
    { bearing: 10, heading: 350, expected: 20, case: 'heading 350°, target 10°' },
    { bearing: 350, heading: 10, expected: 340, case: 'heading 10°, target 350°' },
    { bearing: 0.5, heading: 359.5, expected: 1, case: 'target and heading on either side of north' },
    { bearing: 0, heading: 360, expected: 0, case: 'heading reported as 360° equals 0°' },
  ])('$case', ({ bearing, heading, expected }) => {
    expect(needleRotationDegrees(bearing, heading)).toBeCloseTo(expected, 9);
  });

  it('moves in small steps when the needle angle wraps between 0° and 359°', () => {
    // Target due north while the phone turns clockwise through north.
    const headings = [358, 359, 0, 1, 2];
    const needle = headings.map((heading) => needleRotationDegrees(0, heading));
    expect(needle).toEqual([2, 1, 0, 359, 358]);

    // The raw angle jumps from 0° to 359°, but the shortest step is always -1°,
    // so an animation driven by signedAngleDifference never spins all the way round.
    for (let i = 1; i < needle.length; i++) {
      expect(signedAngleDifference(needle[i - 1], needle[i])).toBe(-1);
    }
  });
});

describe('unwrapAngle', () => {
  it.each([
    [359, 1, 361],
    [361, 359, 359],
    [0, 359, -1],
    [-1, 1, 1],
    [720, 10, 730],
    [-5, 355, -5],
    [10, 10, 10],
    [0, 180, 180],
  ])('previous %p°, next %p° → %p°', (previous, next, expected) => {
    expect(unwrapAngle(previous, next)).toBeCloseTo(expected, 9);
  });

  it('keeps rising while the heading turns clockwise through north', () => {
    const headings = [350, 355, 0, 5, 10, 355 /* back again */, 350];
    const unwrapped: number[] = [];
    headings.reduce((previous, heading) => {
      const next = unwrapAngle(previous, heading);
      unwrapped.push(next);
      return next;
    }, headings[0]);
    expect(unwrapped).toEqual([350, 355, 360, 365, 370, 355, 350]);
  });

  it('keeps the dial (−heading) continuous across north too', () => {
    const dial = [358, 359, 0, 1, 2].map((heading) => -heading);
    const unwrapped: number[] = [];
    dial.reduce((previous, angle) => {
      const next = unwrapAngle(previous, angle);
      unwrapped.push(next);
      return next;
    }, dial[0]);
    expect(unwrapped).toEqual([-358, -359, -360, -361, -362]);
  });

  it('always lands on the same direction as `next`, at most 180° from `previous`', () => {
    for (let previous = -1080; previous <= 1080; previous += 45) {
      for (let next = -360; next <= 720; next += 15) {
        const result = unwrapAngle(previous, next);
        expect(normalizeDegrees(result)).toBe(normalizeDegrees(next));
        expect(Math.abs(result - previous)).toBeLessThanOrEqual(180);
      }
    }
  });
});
