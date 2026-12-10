import { type Coordinates, distanceMeters } from '../geo/geo';
import type { Venue } from './types';

/** Only venues within this straight-line distance count. */
export const SEARCH_RADIUS_METERS = 3_000;
/** Fetch again once this far from where the cached list was fetched. */
export const REFRESH_DISTANCE_METERS = 500;
/**
 * Each fetch covers this radius around the position it was made from. While the user is
 * within FETCH − SEARCH = 1 km of that point, their whole 3 km circle is inside the cached
 * area, so the nearest venue picked from the cache is the true nearest. The refresh starts
 * at 500 m, leaving another 500 m for it to arrive (or be retried).
 */
export const FETCH_RADIUS_METERS = 4_000;
const COVERED_DISTANCE_METERS = FETCH_RADIUS_METERS - SEARCH_RADIUS_METERS;
/** Wait before each retry of a failed fetch; the last delay repeats. */
export const RETRY_DELAYS_MS = [15_000, 30_000, 60_000, 120_000, 300_000];
/** Minimum time between two manual refreshes: repeated taps do nothing. */
export const MANUAL_REFRESH_INTERVAL_MS = 10_000;

export type VenueSearch =
  /** No answer yet for this area. */
  | { status: 'searching' }
  | { status: 'found'; venue: Venue }
  /** The search succeeded: nothing within the search radius. */
  | { status: 'notFound' }
  /** The search failed (network, timeout, server error) and nothing cached covers this area. */
  | { status: 'offline' };

export type FetchVenues = (center: Coordinates, radiusMeters: number) => Promise<Venue[]>;

/** The closest venue within `maxDistanceMeters` of `position`, or null. */
export function nearestVenue(
  position: Coordinates,
  venues: readonly Venue[],
  maxDistanceMeters: number,
): Venue | null {
  let nearest: Venue | null = null;
  let nearestDistance = maxDistanceMeters;
  for (const venue of venues) {
    const distance = distanceMeters(position, venue);
    if (distance <= nearestDistance) {
      nearest = venue;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/**
 * Keeps one cached venue list and decides when to fetch a new one: at the first GPS fix,
 * then only after moving REFRESH_DISTANCE_METERS from the last fetch point. Never more
 * than one request at a time. After a failure it waits RETRY_DELAYS_MS before trying again,
 * whatever the GPS does. The nearest venue is recomputed from the cache at every position.
 * The cache lives in memory only.
 */
export class VenueFinder {
  private cache: { center: Coordinates; venues: Venue[] } | null = null;
  private position: Coordinates | null = null;
  private fetching = false;
  private failures = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private lastManualRefresh = -Infinity;
  private disposed = false;

  /** `onChange` is called whenever `searchAt` may have changed (a fetch ended, a refresh). */
  constructor(
    private readonly fetchVenues: FetchVenues,
    private readonly onChange: () => void,
  ) {}

  /** Call with every GPS fix. Starts a fetch only when needed. */
  update(position: Coordinates): void {
    this.position = position;
    this.fetchIfNeeded();
  }

  /** The search result at `position`, from the cache only (no network). */
  searchAt(position: Coordinates | null): VenueSearch {
    if (
      position &&
      this.cache &&
      distanceMeters(this.cache.center, position) <= COVERED_DISTANCE_METERS
    ) {
      const venue = nearestVenue(position, this.cache.venues, SEARCH_RADIUS_METERS);
      return venue ? { status: 'found', venue } : { status: 'notFound' };
    }
    return { status: this.failures > 0 ? 'offline' : 'searching' };
  }

  /**
   * Manual refresh: forget the cached venues and search again from the latest position,
   * right away ("searching" until the answer). Ignored while a request is out or within
   * MANUAL_REFRESH_INTERVAL_MS of the last manual refresh. Returns whether it was accepted.
   */
  refresh(): boolean {
    const now = Date.now();
    if (this.disposed || this.fetching || now - this.lastManualRefresh < MANUAL_REFRESH_INTERVAL_MS) {
      return false;
    }
    this.lastManualRefresh = now;
    this.cache = null;
    this.failures = 0;
    this.cancelRetry();
    this.onChange();
    this.fetchIfNeeded();
    return true;
  }

  /** Back in the foreground: a failed search waiting for its retry tries again now. */
  retryNow(): void {
    if (this.retryTimer === null) return;
    this.cancelRetry();
    this.fetchIfNeeded();
  }

  /** Stops retries and ignores any answer still on its way. */
  dispose(): void {
    this.disposed = true;
    this.cancelRetry();
  }

  private cancelRetry(): void {
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private fetchIfNeeded(): void {
    const position = this.position;
    if (this.disposed || this.fetching || this.retryTimer !== null || position === null) return;
    if (this.cache && distanceMeters(this.cache.center, position) <= REFRESH_DISTANCE_METERS) {
      return;
    }

    this.fetching = true;
    this.fetchVenues(position, FETCH_RADIUS_METERS)
      .then(
        (venues) => {
          this.cache = { center: position, venues };
          this.failures = 0;
        },
        () => {
          const delay = RETRY_DELAYS_MS[Math.min(this.failures, RETRY_DELAYS_MS.length - 1)];
          this.failures += 1;
          if (this.disposed) return;
          this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            this.fetchIfNeeded();
          }, delay);
        },
      )
      .finally(() => {
        this.fetching = false;
        if (this.disposed) return;
        this.onChange();
        // The user may have moved far enough during the fetch to need another one.
        this.fetchIfNeeded();
      });
  }
}
