import { headingFromReading, positionFromReading } from './readings';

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
