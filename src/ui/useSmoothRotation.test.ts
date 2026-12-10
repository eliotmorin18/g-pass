import { normalizeDegrees } from '../geo/geo';
import { HeadingFeed } from '../sensors/headingFeed';
import { dialRotationFor, needleRotationFor } from './compassView';
import { SmoothRotation } from './useSmoothRotation';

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
