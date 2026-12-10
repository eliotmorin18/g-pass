import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

import { unwrapAngle } from '../geo/geo';
import type { HeadingFeed } from '../sensors/headingFeed';

/**
 * Critically damped spring (ω0 = √stiffness = 10 rad/s, damping = 2·ω0): no overshoot, 2/ω0 =
 * 0.2 s behind a steady turn, within 2° about 0.8 s after a sudden 180° flick. It is also the
 * noise filter: a second-order low-pass that blurs the 1–2° steps a still phone reports.
 * Raise the stiffness for a snappier needle, lower it for a calmer one, and keep
 * damping = 2·√stiffness so the native drivers stay on their critically damped branch.
 */
const SPRING = { stiffness: 100, damping: 20, mass: 1 } as const;

/** Spinning (searching): one slow clockwise turn per period, in small target steps. */
export const SPIN_PERIOD_MS = 8_000;
const SPIN_TICK_MS = 50;
const SPIN_STEP_DEGREES = (360 * SPIN_TICK_MS) / SPIN_PERIOD_MS;

/**
 * A rotation that follows a stream of target angles smoothly, entirely on the UI thread.
 *
 * `value` (what is drawn) is driven by a native spring that *tracks* `target`. Setting
 * `target` retargets the running spring natively, keeping its current position and velocity
 * (RCTSpringAnimation / SpringAnimation.kt `resetConfig`). So a reading causes no
 * stop/restart, no native → JS round trip and no React render. The motion is time-based: it
 * doesn't depend on the frame rate or on how often readings arrive, and it always comes to
 * rest exactly on the last target, even when readings stop.
 *
 * Targets are unwrapped (359° → 1° becomes 359° → 361°) so the spring takes the short way round.
 *
 * Lifetime: create one per mounted view (see useSmoothRotation). React Native detaches an
 * Animated value once no view uses it, which also stops its spring for good, so an instance
 * must never outlive the view it drives.
 */
export class SmoothRotation {
  /** Bind to `transform: [{ rotate }]` of an Animated.View. */
  readonly rotate: Animated.AnimatedInterpolation<string>;

  private readonly value: Animated.Value;
  private readonly target: Animated.Value;
  private unwrappedTarget: number;
  private follower: Animated.CompositeAnimation | null = null;

  constructor(initialDegrees: number) {
    this.unwrappedTarget = initialDegrees;
    this.value = new Animated.Value(initialDegrees);
    this.target = new Animated.Value(initialDegrees);
    this.rotate = this.value.interpolate<string>({
      inputRange: [0, 360],
      outputRange: ['0deg', '360deg'],
    });
  }

  /** The current target, unwrapped (may be outside 0–360°). */
  get targetDegrees(): number {
    return this.unwrappedTarget;
  }

  /** Starts the native spring that makes `value` follow `target`. */
  start(): void {
    if (this.follower) return;
    this.follower = Animated.spring(this.value, {
      ...SPRING,
      toValue: this.target,
      restDisplacementThreshold: 0.01,
      restSpeedThreshold: 0.01,
      useNativeDriver: true,
    });
    this.follower.start();
  }

  /** New target angle in degrees (any range). Cheap enough to call on every sensor reading. */
  setTarget(degrees: number): void {
    const next = unwrapAngle(this.unwrappedTarget, degrees);
    if (next === this.unwrappedTarget) return;
    this.unwrappedTarget = next;
    this.target.setValue(next);
  }

  stop(): void {
    this.follower?.stop();
    this.follower = null;
  }
}

/**
 * One spinning step: the target moves 2.25° clockwise every 50 ms, and the spring (whose
 * 0.1 s time constant spans two steps) blends the steps into a steady turn.
 */
export function spinStep(rotation: SmoothRotation): void {
  rotation.setTarget(rotation.targetDegrees + SPIN_STEP_DEGREES);
}

/**
 * The smoothed rotation of one view, following the heading feed without re-rendering:
 * every reading goes straight to the native animation as `targetFor(heading)`. A null
 * result keeps the current target. The animation is created with the view, already at the
 * current target, and stopped with it. Bind the result to `transform: [{ rotate }]`.
 *
 * `spinning` ignores the feed and turns slowly instead. When it ends, the same spring
 * carries on from wherever the spin got to and swings, the short way, onto
 * `targetFor(heading)`: no jump, no restart, and no offset left from the spin.
 */
export function useSmoothRotation(
  feed: HeadingFeed,
  targetFor: (heading: number | null) => number | null,
  spinning = false,
): Animated.AnimatedInterpolation<string> {
  const [rotation] = useState(
    () => new SmoothRotation(targetFor(feed.current) ?? 0),
  );

  useEffect(() => {
    rotation.start();
    return () => rotation.stop();
  }, [rotation]);

  // Follow the feed. Also re-aims when `targetFor` changes (the needle's bearing moved).
  useEffect(() => {
    if (spinning) {
      const timer = setInterval(() => spinStep(rotation), SPIN_TICK_MS);
      return () => clearInterval(timer);
    }
    const aim = (heading: number | null) => {
      const target = targetFor(heading);
      if (target !== null) rotation.setTarget(target);
    };
    aim(feed.current);
    return feed.subscribe(aim);
  }, [feed, rotation, spinning, targetFor]);

  return rotation.rotate;
}
