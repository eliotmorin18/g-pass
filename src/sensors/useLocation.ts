import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { positionFromReading } from './readings';
import type { LocationState } from './types';

/** Minimum movement before the OS sends a new position. */
const DISTANCE_INTERVAL_METERS = 2;

/**
 * Asks for foreground location permission, then follows the phone's GPS position.
 * Invalid fixes are ignored. If access was denied or Location Services were off, it tries
 * again when the app returns to the foreground (e.g. after a trip to Settings).
 */
export function useLocation(): LocationState {
  const [state, setState] = useState<LocationState>({ status: 'requesting' });
  const [attempt, setAttempt] = useState(0);

  const statusRef = useRef(state.status);
  useEffect(() => {
    statusRef.current = state.status;
  }, [state.status]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      const blocked = ['denied', 'servicesOff', 'unavailable'].includes(statusRef.current);
      if (appState === 'active' && blocked) {
        setAttempt((n) => n + 1);
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let watch: Location.LocationSubscription | null = null;

    async function start() {
      setState({ status: 'requesting' });

      const servicesOn = await Location.hasServicesEnabledAsync();
      if (cancelled) return;
      if (!servicesOn) {
        setState({ status: 'servicesOff' });
        return;
      }

      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (!granted) {
        setState({ status: 'denied' });
        return;
      }

      setState({ status: 'waiting' });
      const subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Highest, distanceInterval: DISTANCE_INTERVAL_METERS },
        ({ coords }) => {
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

      // The screen may have gone away while the subscription was starting.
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
  }, [attempt]);

  return state;
}
