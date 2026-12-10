import { headingFromOrientation, headingFromReading, positionFromReading } from './readings';

describe('headingFromReading', () => {
  it('prefers true heading', () => {
    expect(headingFromReading({ trueHeading: 12.5, magHeading: 10 })).toEqual({
      degrees: 12.5,
      source: 'true',
    });
  });

  it('accepts a true heading of exactly 0° (due north is not "missing")', () => {
    expect(headingFromReading({ trueHeading: 0, magHeading: 358 })).toEqual({
      degrees: 0,
      source: 'true',
    });
  });

  it('falls back to magnetic heading when true heading is -1 (unavailable)', () => {
    expect(headingFromReading({ trueHeading: -1, magHeading: 10.5 })).toEqual({
      degrees: 10.5,
      source: 'magnetic',
    });
  });

  it('falls back to magnetic heading when true heading is not a number', () => {
    expect(headingFromReading({ trueHeading: NaN, magHeading: 200 })?.source).toBe('magnetic');
    expect(headingFromReading({ trueHeading: Infinity, magHeading: 200 })?.source).toBe(
      'magnetic',
    );
  });

  it('normalizes values outside [0, 360)', () => {
    expect(headingFromReading({ trueHeading: 360, magHeading: 0 })?.degrees).toBe(0);
    expect(headingFromReading({ trueHeading: -1, magHeading: 360 })?.degrees).toBe(0);
    // Android with a westerly declination: (1 + -2.5) % 360 = -1.5
    expect(headingFromReading({ trueHeading: -1.5, magHeading: 1 })).toEqual({
      degrees: 358.5,
      source: 'true',
    });
  });

  it('returns null when neither heading is usable', () => {
    expect(headingFromReading({ trueHeading: -1, magHeading: NaN })).toBeNull();
    expect(headingFromReading({ trueHeading: NaN, magHeading: Infinity })).toBeNull();
  });
});

describe('positionFromReading', () => {
  const paris = { latitude: 48.852968, longitude: 2.349902, accuracy: 12 };

  it('accepts a valid fix', () => {
    expect(positionFromReading(paris)).toEqual({
      position: { latitude: 48.852968, longitude: 2.349902 },
      accuracyMeters: 12,
    });
  });

  it('accepts a fix without accuracy information', () => {
    expect(positionFromReading({ ...paris, accuracy: null })?.accuracyMeters).toBeNull();
  });

  it('accepts the extreme valid coordinates', () => {
    expect(positionFromReading({ latitude: 90, longitude: 180, accuracy: 5 })).not.toBeNull();
    expect(positionFromReading({ latitude: -90, longitude: -180, accuracy: 5 })).not.toBeNull();
  });

  it.each([
    ['latitude NaN', { ...paris, latitude: NaN }],
    ['longitude Infinity', { ...paris, longitude: Infinity }],
    ['latitude above 90', { ...paris, latitude: 90.0001 }],
    ['longitude below -180', { ...paris, longitude: -180.0001 }],
    ['(0°, 0°) placeholder', { latitude: 0, longitude: 0, accuracy: 10 }],
    ['negative accuracy (iOS invalid fix)', { ...paris, accuracy: -1 }],
    ['NaN accuracy', { ...paris, accuracy: NaN }],
  ])('rejects %s', (_case, reading) => {
    expect(positionFromReading(reading)).toBeNull();
  });
});

describe('headingFromOrientation (web)', () => {
  const ios = (webkitCompassHeading: number | null | undefined) => ({
    webkitCompassHeading,
    alpha: 123, // iOS alpha is relative to an arbitrary start: never used
    absolute: false,
  });
  const absoluteAlpha = (alpha: number | null) => ({ alpha, absolute: true });

  it('uses webkitCompassHeading on iOS, in portrait', () => {
    expect(headingFromOrientation(ios(0), 0)).toBe(0);
    expect(headingFromOrientation(ios(90), 0)).toBe(90);
    expect(headingFromOrientation(ios(359.5), 0)).toBe(359.5);
  });

  it('uses 360 − alpha from absolute events elsewhere', () => {
    expect(headingFromOrientation(absoluteAlpha(90), 0)).toBe(270); // alpha is counter-clockwise
    expect(headingFromOrientation(absoluteAlpha(270), 0)).toBe(90);
    expect(headingFromOrientation(absoluteAlpha(0), 0)).toBe(0); // 360 → 0
  });

  it.each([
    ['a negative compass heading (none yet)', ios(-1)],
    ['no compass heading and a relative alpha', ios(undefined)],
    ['a null compass heading', ios(null)],
    ['a non-finite compass heading', ios(NaN)],
    ['an absolute event without alpha', absoluteAlpha(null)],
    ['an absolute alpha that is not finite', absoluteAlpha(Infinity)],
  ])('returns null for %s', (_, event) => {
    expect(headingFromOrientation(event, 0)).toBeNull();
  });

  describe('screen rotation offset (the page follows the phone into landscape)', () => {
    // The user faces north each time; the phone is turned on the table under them.
    it.each([
      ['portrait', 0, 0],
      ['turned clockwise (window.orientation −90): top edge points east', -90, 90],
      ['turned counter-clockwise (window.orientation 90): top edge points west', 90, 270],
      ['upside down (window.orientation 180): top edge points south', 180, 180],
    ])('%s → the top of the screen faces north', (_, screenAngle, deviceHeading) => {
      expect(headingFromOrientation(ios(deviceHeading), screenAngle)).toBe(0);
    });

    it('adds the screen angle for every heading, wrapping into 0–360', () => {
      for (const angle of [0, 90, -90, 180, 270]) {
        for (let device = 0; device < 360; device += 7.5) {
          const expected = (((device + angle) % 360) + 360) % 360;
          expect(headingFromOrientation(ios(device), angle)).toBeCloseTo(expected, 9);
          expect(headingFromOrientation(absoluteAlpha(360 - device), angle)).toBeCloseTo(
            expected % 360,
            9,
          );
        }
      }
    });

    it('ignores a missing screen angle (treated as portrait)', () => {
      expect(headingFromOrientation(ios(42), NaN)).toBe(42);
    });
  });

  it('stays in 0–360 when crossing north, in portrait and in landscape', () => {
    for (const angle of [0, -90, 90]) {
      for (const device of [355, 358, 359.9, 0, 0.1, 2, 5]) {
        const heading = headingFromOrientation(ios(device), angle)!;
        expect(heading).toBeGreaterThanOrEqual(0);
        expect(heading).toBeLessThan(360);
      }
    }
  });
});
