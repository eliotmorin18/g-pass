import { normalizeDegrees } from '../geo/geo';
import { HeadingFeed } from '../sensors/headingFeed';
import { headingFromOrientation } from '../sensors/readings';
import { dialRotationFor, needleRotationFor } from './compassView';
import { SPIN_PERIOD_MS, SmoothRotation, spinStep } from './useSmoothRotation';

// The native spring itself can't run in Jest; these tests cover the targets it is given.

/** Wires a rotation to the feed the same way useSmoothRotation does for a view. */
function follow(feed: HeadingFeed, targetFor: (heading: number | null) => number | null) {
  const rotation = new SmoothRotation(targetFor(feed.current) ?? 0);
  feed.subscribe((heading) => {
    const target = targetFor(heading);
    if (target !== null) rotation.setTarget(target);
  });
  return rotation;
}

describe('SmoothRotation targets', () => {
  it('starts at the initial angle', () => {
    expect(new SmoothRotation(42).targetDegrees).toBe(42);
  });

  it('takes the short way across north instead of spinning round', () => {
    const rotation = new SmoothRotation(350);
    rotation.setTarget(10);
    expect(rotation.targetDegrees).toBe(370);
    rotation.setTarget(355);
    expect(rotation.targetDegrees).toBe(355);
    rotation.setTarget(-5); // same as 355
    expect(rotation.targetDegrees).toBe(355);
  });
});

describe('dial and needle driven by the heading feed', () => {
  const BEARING = 250; // e.g. the Eiffel Tower seen from central Paris

  it('aims the dial at −heading and the needle at bearing − heading, for every reading', () => {
    const feed = new HeadingFeed();
    feed.push(0);
    const dial = follow(feed, dialRotationFor);
    const needle = follow(feed, (heading) => needleRotationFor(BEARING, heading));

    // A full turn through north, both ways.
    const headings = [0, 30, 90, 179, 181, 270, 350, 359, 1, 10, 350, 270, 90, 0];
    for (const heading of headings) {
      feed.push(heading);
      expect(normalizeDegrees(dial.targetDegrees)).toBeCloseTo(normalizeDegrees(-heading), 9);
      expect(normalizeDegrees(needle.targetDegrees)).toBeCloseTo(
        normalizeDegrees(BEARING - heading),
        9,
      );
    }
  });

  it('keeps the needle at a constant offset from the dial (no 360° slip between them)', () => {
    const feed = new HeadingFeed();
    feed.push(5);
    const dial = follow(feed, dialRotationFor);
    const needle = follow(feed, (heading) => needleRotationFor(BEARING, heading));
    const offset = needle.targetDegrees - dial.targetDegrees;
    expect(normalizeDegrees(offset)).toBeCloseTo(BEARING, 9);

    for (let i = 0; i < 400; i++) {
      // Wanders back and forth across north in steps of up to ±40°.
      feed.push(normalizeDegrees(5 + 170 * Math.sin(i / 7) + 40 * Math.sin(i * 1.3)));
      // Both springs get identical steps, so their difference never changes: the needle
      // stays locked to the dial during the animation, not only at rest.
      expect(needle.targetDegrees - dial.targetDegrees).toBeCloseTo(offset, 9);
    }
  });

  it('starts a newly shown needle at its current angle, not at north', () => {
    const feed = new HeadingFeed();
    feed.push(90);
    const needle = follow(feed, (heading) => needleRotationFor(BEARING, heading));
    expect(needle.targetDegrees).toBeCloseTo(160, 9);
  });

  it('settles the dial north-up when the heading is lost, and keeps the needle angle', () => {
    const feed = new HeadingFeed();
    feed.push(90);
    const dial = follow(feed, dialRotationFor);
    const needle = follow(feed, (heading) => needleRotationFor(BEARING, heading));
    feed.push(null);
    expect(normalizeDegrees(dial.targetDegrees)).toBe(0);
    expect(needle.targetDegrees).toBeCloseTo(160, 9);
  });
});

describe('spinning while searching, then pointing', () => {
  const BEARING = 250;
  /** Same angle modulo 360. */
  const expectSameAngle = (actual: number, expected: number) => {
    const difference = normalizeDegrees(actual - expected);
    expect(Math.min(difference, 360 - difference)).toBeLessThan(1e-9);
  };

  it('turns clockwise, one turn per period, in small even steps that never wrap back', () => {
    const rotation = new SmoothRotation(350);
    const steps = SPIN_PERIOD_MS / 50;
    let previous = rotation.targetDegrees;
    for (let i = 0; i < steps; i++) {
      spinStep(rotation);
      expect(rotation.targetDegrees - previous).toBeCloseTo(2.25, 9);
      previous = rotation.targetDegrees;
    }
    expect(rotation.targetDegrees).toBeCloseTo(350 + 360, 9);
  });

  it('swings onto bearing − heading the short way, with no offset left from the spin', () => {
    const feed = new HeadingFeed();
    feed.push(20);
    const dial = follow(feed, dialRotationFor);

    // Searching: the needle spins for a while and stops at an arbitrary angle.
    const needle = new SmoothRotation(0);
    for (let i = 0; i < 1234; i++) spinStep(needle);
    const spunTo = needle.targetDegrees;

    // Found: from now on it follows the feed exactly like a needle that never spun.
    const targetFor = (heading: number | null) => needleRotationFor(BEARING, heading);
    const aim = (heading: number | null) => {
      const target = targetFor(heading);
      if (target !== null) needle.setTarget(target);
    };
    aim(feed.current);
    feed.subscribe(aim);
    expect(Math.abs(needle.targetDegrees - spunTo)).toBeLessThanOrEqual(180);

    for (const heading of [20, 90, 181, 359, 2, 270, 0]) {
      feed.push(heading);
      expectSameAngle(needle.targetDegrees, BEARING - heading);
      // Relative to the dial, the needle sits at the venue's true bearing.
      expectSameAngle(needle.targetDegrees - dial.targetDegrees, BEARING);
    }
  });

  it('spins again from wherever it points (e.g. after a manual refresh)', () => {
    const needle = new SmoothRotation(0);
    needle.setTarget(needleRotationFor(BEARING, 40)!); // pointing at 210°
    const pointing = needle.targetDegrees;
    spinStep(needle);
    expect(needle.targetDegrees - pointing).toBeCloseTo(2.25, 9);
    expectSameAngle(needle.targetDegrees, 212.25);
  });
});

describe('web compass readings across north (iOS Safari)', () => {
  const BEARING = 250;

  it.each([
    ['portrait', 0],
    ['landscape, turned clockwise', -90],
    ['landscape, turned counter-clockwise', 90],
  ])('%s: small steps, no 360° spin, needle locked to the dial', (_, screenAngle) => {
    const feed = new HeadingFeed();
    const push = (compass: number) =>
      feed.push(
        headingFromOrientation(
          { webkitCompassHeading: compass, alpha: null, absolute: false },
          screenAngle,
        ),
      );

    // The top of the screen sweeps back and forth across north, in 0.5° steps.
    const sweep: number[] = [];
    for (let i = 0; i <= 80; i++) sweep.push(normalizeDegrees(-20 + i * 0.5 - screenAngle));
    for (let i = 80; i >= 0; i--) sweep.push(normalizeDegrees(-20 + i * 0.5 - screenAngle));

    push(sweep[0]);
    const dial = follow(feed, dialRotationFor);
    const needle = follow(feed, (heading) => needleRotationFor(BEARING, heading));
    const offset = needle.targetDegrees - dial.targetDegrees;
    const start = dial.targetDegrees;

    let previousDial = dial.targetDegrees;
    for (const compass of sweep) {
      push(compass);
      expect(Math.abs(dial.targetDegrees - previousDial)).toBeLessThanOrEqual(0.5 + 1e-9);
      expect(needle.targetDegrees - dial.targetDegrees).toBeCloseTo(offset, 9);
      previousDial = dial.targetDegrees;
    }
    // Back where it started, with no turn accumulated on the way.
    expect(dial.targetDegrees).toBeCloseTo(start, 9);
  });
});
