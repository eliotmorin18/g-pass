import { useEffect, useRef, useState } from 'react';

import { headingFromOrientation } from './readings';
import type { HeadingState } from './types';
import type * as Native from './useHeading';

/** After this long without a valid reading, report `noSignal`. */
const NO_SIGNAL_TIMEOUT_MS = 5000;

const WAITING: HeadingState = { status: 'waiting' };

/** iOS Safari's non-standard additions. */
type CompassEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};
type PermissionApi = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Raw values for the temporary `?debug` readout (W1 validation only). */
export const compassDebug = {
  raw: null as number | null,
  accuracy: null as number | null,
  screenAngle: 0,
  events: 0,
};

/**
 * Web version of useHeading (same contract): device orientation events. Needs HTTPS.
 *
 * iOS Safari gives `webkitCompassHeading`, relative to magnetic north (source
 * 'magnetic'), and sends nothing until the user allows it, which can only be asked from a
 * tap: until then the state is `needsPermission` and any tap on the page asks. The screen
 * rotation is added, so the heading is that of the top of the screen (see
 * headingFromOrientation). Each reading goes straight to `onHeading`, outside React.
 */
export function useHeading(enabled: boolean, onHeading: Native.OnHeading): HeadingState {
  const [state, setState] = useState<HeadingState>(WAITING);
  const onHeadingRef = useRef(onHeading);
  useEffect(() => {
    onHeadingRef.current = onHeading;
  });

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setState({ status: 'unavailable' });
      return;
    }

    let cancelled = false;
    let current: HeadingState = WAITING;
    const update = (next: HeadingState) => {
      if (cancelled || next.status === current.status) return;
      current = next;
      setState(next);
    };

    let noSignalTimer: ReturnType<typeof setTimeout> | undefined;
    const waitForReadings = () => {
      update(WAITING);
      clearTimeout(noSignalTimer);
      noSignalTimer = setTimeout(() => {
        if (current.status === 'waiting') update({ status: 'noSignal' });
      }, NO_SIGNAL_TIMEOUT_MS);
    };

    // iOS: ask on the first tap anywhere (a touchend or click counts as a user gesture).
    const permission = DeviceOrientationEvent as unknown as PermissionApi;
    let asking = false;
    const onTap = () => {
      if (asking || !permission.requestPermission) return;
      asking = true;
      permission.requestPermission().then(
        (answer) => {
          asking = false;
          if (answer === 'granted') {
            stopAskingOnTap();
            if (current.status !== 'tracking') waitForReadings();
          } else {
            update({ status: 'denied' });
          }
        },
        (error) => {
          // Not accepted as a user gesture: the next tap tries again.
          asking = false;
          if (__DEV__) console.warn('[compass] compass permission request failed:', error);
        },
      );
    };
    const stopAskingOnTap = () => {
      window.removeEventListener('touchend', onTap, true);
      window.removeEventListener('click', onTap, true);
    };

    const onOrientation = (event: Event) => {
      const compass = event as CompassEvent;
      const screenAngle = screenAngleDegrees();
      const degrees = headingFromOrientation(compass, screenAngle);
      compassDebug.events += 1;
      compassDebug.raw = compass.webkitCompassHeading ?? null;
      compassDebug.accuracy = compass.webkitCompassAccuracy ?? null;
      compassDebug.screenAngle = screenAngle;
      if (degrees === null) return;

      onHeadingRef.current({ degrees, source: 'magnetic' });
      if (current.status !== 'tracking') {
        stopAskingOnTap();
        update({ status: 'tracking', source: 'magnetic' });
      }
    };
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('deviceorientationabsolute', onOrientation);

    if (typeof permission.requestPermission === 'function') {
      update({ status: 'needsPermission' });
      window.addEventListener('touchend', onTap, true);
      window.addEventListener('click', onTap, true);
    } else {
      waitForReadings();
    }

    return () => {
      cancelled = true;
      clearTimeout(noSignalTimer);
      stopAskingOnTap();
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('deviceorientationabsolute', onOrientation);
    };
  }, [enabled]);

  return enabled ? state : WAITING;
}

useHeading satisfies typeof Native.useHeading;

/**
 * How far the page is rotated from portrait: iOS's `window.orientation` first (its
 * `screen.orientation.angle` has had the opposite sign), then the standard API.
 */
function screenAngleDegrees(): number {
  const legacy = (window as { orientation?: unknown }).orientation;
  if (typeof legacy === 'number') return legacy;
  return typeof screen !== 'undefined' && screen.orientation ? screen.orientation.angle : 0;
}
