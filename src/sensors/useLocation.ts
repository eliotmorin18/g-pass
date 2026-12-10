import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { positionFromReading } from './readings';
import type { LocationState } from './types';

/** Minimum movement before the OS sends a new position. */
const DISTANCE_INTERVAL_METERS = 2;
/** On (re)start, the OS may first hand over a cached fix, possibly hours old: skip it. */
const MAX_FIX_AGE_MS = 2 * 60_000;

/**
 * Asks for foreground location permission when it hasn't been decided yet, then follows
 * the phone's GPS position, only while the app is in the foreground: the watch stops in
 * the background and restarts on return (which also picks up a permission granted in
 * Settings meanwhile). `refresh` restarts it too. While restarting, the last position
 * stays on screen until the new fix replaces it. Invalid or stale fixes are ignored.
 */
export function useLocation(): [LocationState, refresh: () => void] {
  const [state, setState] = useState<LocationState>({ status: 'requesting' });
  const [attempt, setAttempt] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      // 'inactive' (iOS: permission dialog, Control Center, app switcher) keeps the watch.
      if (appState === 'background') setForeground(false);
      if (appState === 'active') setForeground(true);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!foreground) return;
    let cancelled = false;
    let watch: Location.LocationSubscription | null = null;
    const keepTracking = (next: LocationState) => (current: LocationState) =>
      current.status === 'tracking' ? current : next;

    async function start() {
      setState(keepTracking({ status: 'requesting' }));

      const servicesOn = await Location.hasServicesEnabledAsync();
      if (cancelled) return;
      if (!servicesOn) {
        setState({ status: 'servicesOff' });
        return;
      }

      // Only ask while undecided: never re-prompt after a refusal, which is final on iOS.
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted && permission.status === Location.PermissionStatus.UNDETERMINED) {
        if (cancelled) return;
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (cancelled) return;
      if (!permission.granted) {
        setState({ status: 'denied' });
        return;
      }

      setState(keepTracking({ status: 'waiting' }));
      const subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Highest, distanceInterval: DISTANCE_INTERVAL_METERS },
        ({ coords, timestamp }) => {
          if (Date.now() - timestamp > MAX_FIX_AGE_MS) return;
          const fix = positionFromReading(coords);
          if (fix) {
            setState({ status: 'tracking', ...fix });
          }
        },
        (reason) => {
          // Usually transient (e.g. no fix indoors). Keep the last good position, if any.
          if (__DEV__) console.warn('[compass] location error:', reason);
        },
      );

      // The screen may have gone away (or the app to the background) while starting.
      if (cancelled) {
        subscription.remove();
      } else {
        watch = subscription;
      }
    }

    start().catch((error) => {
      if (__DEV__) console.warn('[compass] could not start location updates:', error);
      if (!cancelled) setState({ status: 'unavailable' });
    });

    return () => {
      cancelled = true;
      watch?.remove();
    };
  }, [attempt, foreground]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  return [state, refresh];
}
