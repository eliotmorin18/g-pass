import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { positionFromReading } from './readings';
import type { LocationState } from './types';
import type * as Native from './useLocation';

/** Same as the native hook: a cached fix handed over at (re)start may be hours old. */
const MAX_FIX_AGE_MS = 2 * 60_000;

/**
 * Web version of useLocation (same contract), on the browser's Geolocation API directly:
 * expo-location's web watch doesn't ask for high accuracy and drops errors. Needs HTTPS.
 *
 * The browser asks for permission itself when the watch starts. Like the native hook, the
 * watch only runs while the page is visible: it stops in the background and restarts on
 * return or on `refresh`, keeping the last position until a new fix replaces it.
 */
export function useLocation(): [LocationState, refresh: () => void] {
  const [state, setState] = useState<LocationState>({ status: 'requesting' });
  const [attempt, setAttempt] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'background') setForeground(false);
      if (appState === 'active') setForeground(true);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!foreground) return;
    const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
    if (!geolocation) {
      setState({ status: 'unavailable' });
      return;
    }

    // Waiting for a fix (and maybe for the browser's permission prompt).
    setState((current) => (current.status === 'tracking' ? current : { status: 'waiting' }));

    const watchId = geolocation.watchPosition(
      ({ coords, timestamp }) => {
        if (Date.now() - timestamp > MAX_FIX_AGE_MS) return;
        const fix = positionFromReading(coords);
        if (fix) setState({ status: 'tracking', ...fix });
      },
      (error) => {
        if (__DEV__) console.warn('[compass] location error:', error.code, error.message);
        // Refused, or Location Services off. Other errors (no fix yet, timeout) are
        // transient: keep the last good position, if any.
        if (error.code === error.PERMISSION_DENIED) setState({ status: 'denied' });
      },
      { enableHighAccuracy: true, maximumAge: 0 },
    );
    return () => geolocation.clearWatch(watchId);
  }, [attempt, foreground]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  return [state, refresh];
}

useLocation satisfies typeof Native.useLocation;
