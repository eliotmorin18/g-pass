import { useCallback, useEffect, useReducer, useState } from 'react';
import { AppState } from 'react-native';

import type { Coordinates } from '../geo/geo';
import { fetchVenues } from './overpass';
import { type FetchVenues, VenueFinder, type VenueSearch } from './venueFinder';

/**
 * The nearest matching venue around the GPS position, recomputed from the cache at every
 * fix. Network requests only happen when VenueFinder decides the cache no longer covers
 * the area, on a manual `refresh` (returns false when ignored), or when the app comes back
 * to the foreground after a failed search. Heading updates never reach this hook.
 */
export function useNearestVenue(
  position: Coordinates | null,
): [VenueSearch, refresh: () => boolean] {
  const [, changed] = useReducer((n: number) => n + 1, 0);
  const [finder] = useState(() => new VenueFinder(fetchWithLog, changed));

  useEffect(() => () => finder.dispose(), [finder]);

  useEffect(() => {
    if (position) finder.update(position);
  }, [finder, position]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') finder.retryNow();
    });
    return () => subscription.remove();
  }, [finder]);

  const refresh = useCallback(() => finder.refresh(), [finder]);
  return [finder.searchAt(position), refresh];
}

/** In dev, the Metro terminal shows each search and why it failed. */
const fetchWithLog: FetchVenues = async (center, radiusMeters) => {
  const started = Date.now();
  try {
    const venues = await fetchVenues(center, radiusMeters);
    if (__DEV__) {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`[compass] venue search: ${venues.length} matches in ${seconds} s`);
    }
    return venues;
  } catch (error) {
    if (__DEV__) console.warn('[compass] venue search failed:', String(error));
    throw error;
  }
};
