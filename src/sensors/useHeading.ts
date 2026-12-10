import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';

import { headingFromReading } from './readings';
import type { HeadingSource, HeadingState } from './types';

/** After this long without a valid reading, report `noSignal`. */
const NO_SIGNAL_TIMEOUT_MS = 5000;

const WAITING: HeadingState = { status: 'waiting' };

/** A valid reading: the heading used and where it comes from. */
export type OnHeading = (heading: { degrees: number; source: HeadingSource }) => void;

/**
 * Follows the device heading (direction of the top edge of the phone, clockwise from north).
 * Uses true heading when available, otherwise magnetic heading (see headingFromReading).
 *
 * Each valid reading goes straight to `onHeading`, outside React: readings arrive
 * up to ~60 times a second and must not re-render the screen. The returned state only
 * changes when the status or the heading source changes.
 *
 * Only starts when `enabled`: expo-location needs location permission for heading updates
 * (iOS refuses to start without it, and true north needs a position anyway).
 */
export function useHeading(
  enabled: boolean,
  onHeading: OnHeading,
): HeadingState {
  const [state, setState] = useState<HeadingState>(WAITING);

  // Read the latest callback and state from the sensor callback without resubscribing.
  const onHeadingRef = useRef(onHeading);
  const stateRef = useRef(state);
  useEffect(() => {
    onHeadingRef.current = onHeading;
  });

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let watch: Location.LocationSubscription | null = null;

    const update = (next: HeadingState) => {
      if (cancelled) return;
      stateRef.current = next;
      setState(next);
    };
    update(WAITING);

    const noSignalTimer = setTimeout(() => {
      if (stateRef.current.status === 'waiting') update({ status: 'noSignal' });
    }, NO_SIGNAL_TIMEOUT_MS);

    Location.watchHeadingAsync(
      (reading) => {
        const heading = headingFromReading(reading);
        if (!heading) return; // invalid reading: keep the previous one

        onHeadingRef.current(heading);

        const current = stateRef.current;
        if (current.status !== 'tracking' || current.source !== heading.source) {
          if (__DEV__) console.log(`[compass] heading source: ${heading.source} north`);
          update({ status: 'tracking', source: heading.source });
        }
      },
      (reason) => {
        if (__DEV__) console.warn('[compass] heading error:', reason);
        update({ status: 'unavailable' });
      },
    )
      .then((subscription) => {
        if (cancelled) {
          subscription.remove();
        } else {
          watch = subscription;
        }
      })
      .catch((error) => {
        if (__DEV__) console.warn('[compass] could not start heading updates:', error);
        update({ status: 'unavailable' });
      });

    return () => {
      cancelled = true;
      clearTimeout(noSignalTimer);
      watch?.remove();
    };
  }, [enabled]);

  return enabled ? state : WAITING;
}
