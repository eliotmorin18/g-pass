import { type Coordinates, distanceMeters } from '../geo/geo';
import type { Venue } from './types';
import {
  FETCH_RADIUS_METERS,
  type FetchVenues,
  MANUAL_REFRESH_INTERVAL_MS,
  RETRY_DELAYS_MS,
  SEARCH_RADIUS_METERS,
  VenueFinder,
  nearestVenue,
} from './venueFinder';

const HERE: Coordinates = { latitude: 48.85296, longitude: 2.3499 };
const METERS_PER_DEGREE = 111_195.08;

/** A point roughly `north` and `east` meters away (negative: south, west). */
const offset = (from: Coordinates, north: number, east = 0): Coordinates => {
  const latitude = from.latitude + north / METERS_PER_DEGREE;
  const metersPerLonDegree = METERS_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
  return { latitude, longitude: from.longitude + east / metersPerLonDegree };
};

const venue = (id: string, at: Coordinates): Venue => ({
  id,
  name: id,
  ...at,
  evidence: ['brewery=Guinness'],
});

/** Lets pending promise callbacks run. */
const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

/** A fake Overpass: each request waits until the test answers it. */
function fakeServer() {
  const requests: {
    center: Coordinates;
    radius: number;
    answer: (venues: Venue[]) => Promise<void>;
    fail: () => Promise<void>;
  }[] = [];
  const fetchVenues: FetchVenues = (center, radius) =>
    new Promise((resolve, reject) => {
      requests.push({
        center,
        radius,
        answer: async (venues) => {
          resolve(venues);
          await settle();
        },
        fail: async () => {
          reject(new Error('Network request failed'));
          await settle();
        },
      });
    });
  return { fetchVenues, requests };
}

function setUp() {
  const server = fakeServer();
  const onChange = jest.fn();
  const finder = new VenueFinder(server.fetchVenues, onChange);
  return { ...server, onChange, finder };
}

afterEach(() => jest.useRealTimers());

describe('nearestVenue', () => {
  const a = venue('a', offset(HERE, 800));
  const b = venue('b', offset(HERE, -300, 200));
  const far = venue('far', offset(HERE, 3500));

  it('picks the closest venue', () => {
    expect(nearestVenue(HERE, [a, b, far], 3000)).toBe(b);
    expect(nearestVenue(HERE, [far, a], 3000)).toBe(a);
  });

  it('ignores venues beyond the maximum distance', () => {
    expect(nearestVenue(HERE, [far], 3000)).toBeNull();
    const edge = venue('edge', offset(HERE, 0, 2999));
    expect(nearestVenue(HERE, [edge], distanceMeters(HERE, edge))).toBe(edge);
  });

  it('returns null without venues', () => {
    expect(nearestVenue(HERE, [], 3000)).toBeNull();
  });
});

describe('VenueFinder', () => {
  it('searches 4 km around the first fix, once, and shows "searching" until the answer', async () => {
    const { finder, requests, onChange } = setUp();
    expect(finder.searchAt(null)).toEqual({ status: 'searching' });

    finder.update(HERE);
    expect(requests).toHaveLength(1);
    expect(requests[0].center).toEqual(HERE);
    expect(requests[0].radius).toBe(FETCH_RADIUS_METERS);
    expect(FETCH_RADIUS_METERS).toBe(4000);
    expect(SEARCH_RADIUS_METERS).toBe(3000);

    // GPS keeps coming while the request is out: no duplicate request.
    finder.update(offset(HERE, 50));
    finder.update(offset(HERE, 300));
    expect(requests).toHaveLength(1);
    expect(finder.searchAt(HERE)).toEqual({ status: 'searching' });

    const pub = venue('pub', offset(HERE, 800));
    await requests[0].answer([pub, venue('farther', offset(HERE, -1500))]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(finder.searchAt(HERE)).toEqual({ status: 'found', venue: pub });
  });

  it('switches to whichever cached venue becomes closest as the user moves, without requests', async () => {
    const { finder, requests } = setUp();
    const north = venue('north', offset(HERE, 600));
    const south = venue('south', offset(HERE, -700));
    finder.update(HERE);
    await requests[0].answer([north, south]);

    // North is closer until 50 m south of the start (650 m from both), then south is.
    expect(finder.searchAt(HERE)).toEqual({ status: 'found', venue: north });
    for (const [step, expected] of [
      [-20, north],
      [-45, north],
      [-55, south],
      [-200, south],
      [-450, south],
    ] as const) {
      const position = offset(HERE, step);
      finder.update(position);
      expect(finder.searchAt(position)).toEqual({ status: 'found', venue: expected });
    }
    expect(requests).toHaveLength(1);
  });

  it('only counts venues within 3 km, even when more are cached', async () => {
    const { finder, requests } = setUp();
    const pub = venue('pub', offset(HERE, 3200));
    finder.update(HERE);
    await requests[0].answer([pub]);

    expect(finder.searchAt(HERE)).toEqual({ status: 'notFound' });
    const closer = offset(HERE, 300); // now 2.9 km away
    finder.update(closer);
    expect(finder.searchAt(closer)).toEqual({ status: 'found', venue: pub });
    expect(requests).toHaveLength(1);
  });

  it('reports "notFound" after a successful search with no match: not an error', async () => {
    const { finder, requests } = setUp();
    finder.update(HERE);
    await requests[0].answer([]);
    expect(finder.searchAt(HERE)).toEqual({ status: 'notFound' });
  });

  it('refreshes once after moving more than 500 m, showing cached results meanwhile', async () => {
    const { finder, requests } = setUp();
    const old = venue('old', offset(HERE, 900));
    finder.update(HERE);
    await requests[0].answer([old]);

    finder.update(offset(HERE, 499));
    expect(requests).toHaveLength(1);

    const moved = offset(HERE, 520);
    finder.update(moved);
    expect(requests).toHaveLength(2);
    expect(requests[1].center).toEqual(moved);
    // The cache still covers the 3 km around this position: no "searching" flash.
    expect(finder.searchAt(moved)).toEqual({ status: 'found', venue: old });

    finder.update(offset(HERE, 600));
    expect(requests).toHaveLength(2);

    const newer = venue('newer', offset(moved, 100));
    await requests[1].answer([newer]);
    expect(finder.searchAt(moved)).toEqual({ status: 'found', venue: newer });
  });

  it('shows "searching" past 1 km from the last fetch while the refresh is still out', async () => {
    const { finder, requests } = setUp();
    finder.update(HERE);
    await requests[0].answer([venue('old', offset(HERE, 1500))]);

    finder.update(offset(HERE, 600)); // starts the refresh
    const far = offset(HERE, 1100); // cache no longer covers the whole 3 km circle
    finder.update(far);
    expect(requests).toHaveLength(2);
    expect(finder.searchAt(far)).toEqual({ status: 'searching' });
  });

  it('fetches again right away if the user moved 500 m while the request was out', async () => {
    const { finder, requests } = setUp();
    finder.update(HERE);
    finder.update(offset(HERE, 800));
    expect(requests).toHaveLength(1);

    await requests[0].answer([]);
    expect(requests).toHaveLength(2);
    expect(requests[1].center).toEqual(offset(HERE, 800));
  });

  it('reports "offline" after a failure and backs off: 15 s, 30 s… whatever the GPS does', async () => {
    jest.useFakeTimers();
    const { finder, requests, onChange } = setUp();
    finder.update(HERE);
    await requests[0].fail();
    expect(finder.searchAt(HERE)).toEqual({ status: 'offline' });
    expect(onChange).toHaveBeenCalledTimes(1);

    // GPS updates during the wait never trigger a request.
    finder.update(offset(HERE, 10));
    finder.update(offset(HERE, 900));
    jest.advanceTimersByTime(RETRY_DELAYS_MS[0] - 1);
    expect(requests).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(requests).toHaveLength(2);
    expect(requests[1].center).toEqual(offset(HERE, 900)); // the latest position
    expect(finder.searchAt(offset(HERE, 900))).toEqual({ status: 'offline' }); // no flicker

    await requests[1].fail();
    jest.advanceTimersByTime(RETRY_DELAYS_MS[1] - 1);
    expect(requests).toHaveLength(2);
    jest.advanceTimersByTime(1);
    expect(requests).toHaveLength(3);

    const pub = venue('pub', offset(HERE, 1000));
    await requests[2].answer([pub]);
    expect(finder.searchAt(offset(HERE, 900))).toEqual({ status: 'found', venue: pub });
  });

  it('caps the wait between retries at 5 minutes', async () => {
    jest.useFakeTimers();
    const { finder, requests } = setUp();
    finder.update(HERE);
    expect(RETRY_DELAYS_MS.at(-1)).toBe(300_000);
    for (let failure = 0; failure < RETRY_DELAYS_MS.length + 2; failure++) {
      await requests[failure].fail();
      const delay = RETRY_DELAYS_MS[Math.min(failure, RETRY_DELAYS_MS.length - 1)];
      jest.advanceTimersByTime(delay - 1);
      expect(requests).toHaveLength(failure + 1);
      jest.advanceTimersByTime(1);
      expect(requests).toHaveLength(failure + 2);
    }
  });

  it('keeps using the cache when a refresh fails, as long as it covers the area', async () => {
    jest.useFakeTimers();
    const { finder, requests } = setUp();
    const pub = venue('pub', offset(HERE, 1200));
    finder.update(HERE);
    await requests[0].answer([pub]);

    finder.update(offset(HERE, 600));
    await requests[1].fail();
    expect(finder.searchAt(offset(HERE, 600))).toEqual({ status: 'found', venue: pub });
    expect(finder.searchAt(offset(HERE, 990))).toEqual({ status: 'found', venue: pub });
    // Beyond 1 km the cache can miss a closer venue: say so instead of guessing.
    expect(finder.searchAt(offset(HERE, 1050))).toEqual({ status: 'offline' });
  });

  it('after dispose, ignores late answers and stops retrying', async () => {
    jest.useFakeTimers();
    const { finder, requests, onChange } = setUp();
    finder.update(HERE);
    await requests[0].fail();
    finder.dispose();
    jest.advanceTimersByTime(10 * 60_000);
    expect(requests).toHaveLength(1);

    const second = setUp();
    second.finder.update(HERE);
    second.finder.dispose();
    await second.requests[0].answer([venue('pub', HERE)]);
    expect(second.onChange).not.toHaveBeenCalled();
    second.finder.update(offset(HERE, 2000));
    expect(second.requests).toHaveLength(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  describe('manual refresh', () => {
    it('forgets the cache and searches again right away, even without moving', async () => {
      const { finder, requests, onChange } = setUp();
      finder.update(HERE);
      await requests[0].answer([venue('old', offset(HERE, 900))]);
      const nearby = offset(HERE, 100);
      finder.update(nearby);
      expect(requests).toHaveLength(1);
      onChange.mockClear();

      expect(finder.refresh()).toBe(true);
      expect(onChange).toHaveBeenCalledTimes(1); // shows "searching" (the needle spins)
      expect(requests).toHaveLength(2);
      expect(requests[1].center).toEqual(nearby);
      expect(finder.searchAt(nearby)).toEqual({ status: 'searching' });

      const fresh = venue('fresh', offset(HERE, 300));
      await requests[1].answer([fresh]);
      expect(finder.searchAt(nearby)).toEqual({ status: 'found', venue: fresh });
    });

    it('ignores taps while a search is out, and repeated taps within 10 s', async () => {
      jest.useFakeTimers();
      const { finder, requests } = setUp();
      finder.update(HERE);
      expect(finder.refresh()).toBe(false); // the first search is still out
      await requests[0].answer([]);

      expect(finder.refresh()).toBe(true);
      expect(finder.refresh()).toBe(false); // already searching: no duplicate request
      await requests[1].answer([]);
      jest.advanceTimersByTime(MANUAL_REFRESH_INTERVAL_MS - 1);
      expect(finder.refresh()).toBe(false); // too soon after the last refresh
      expect(requests).toHaveLength(2);

      jest.advanceTimersByTime(1);
      expect(finder.refresh()).toBe(true);
      expect(requests).toHaveLength(3);
    });

    it('retries now after a failure, without waiting for the backoff', async () => {
      jest.useFakeTimers();
      const { finder, requests } = setUp();
      finder.update(HERE);
      await requests[0].fail();
      expect(finder.searchAt(HERE)).toEqual({ status: 'offline' });

      expect(finder.refresh()).toBe(true);
      expect(requests).toHaveLength(2);
      expect(finder.searchAt(HERE)).toEqual({ status: 'searching' });
      const pub = venue('pub', offset(HERE, 500));
      await requests[1].answer([pub]);
      expect(finder.searchAt(HERE)).toEqual({ status: 'found', venue: pub });

      // The cancelled backoff timer doesn't fire a stray request later.
      jest.advanceTimersByTime(RETRY_DELAYS_MS[0]);
      expect(requests).toHaveLength(2);
    });

    it('without a position yet, searches at the first fix', () => {
      const { finder, requests } = setUp();
      expect(finder.refresh()).toBe(true);
      expect(requests).toHaveLength(0);
      finder.update(HERE);
      expect(requests).toHaveLength(1);
    });
  });

  describe('back in the foreground (retryNow)', () => {
    it('retries a failed search right away', async () => {
      jest.useFakeTimers();
      const { finder, requests } = setUp();
      finder.update(HERE);
      await requests[0].fail();
      finder.retryNow();
      expect(requests).toHaveLength(2);
      jest.advanceTimersByTime(RETRY_DELAYS_MS[0]);
      expect(requests).toHaveLength(2);
    });

    it('does nothing when no retry is waiting', async () => {
      const { finder, requests } = setUp();
      finder.update(HERE);
      finder.retryNow(); // the first search is still out: no duplicate
      expect(requests).toHaveLength(1);
      await requests[0].answer([]);
      finder.retryNow(); // the cache is good: no request
      expect(requests).toHaveLength(1);
    });
  });

  it('on a long walk, always shows the true nearest venue within 3 km, fetching ~once per 500 m', async () => {
    // Deterministic pseudo-random numbers.
    let seed = 42;
    const random = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
      return seed / 2 ** 31;
    };

    const world = Array.from({ length: 150 }, (_, i) =>
      venue(`v${i}`, offset(HERE, (random() - 0.5) * 30_000, (random() - 0.5) * 30_000)),
    );
    // The server returns exactly what the fetch radius promises (the real box returns more).
    const fetchVenues: FetchVenues = async (center, radius) =>
      world.filter((v) => distanceMeters(center, v) <= radius);
    const requests = jest.fn(fetchVenues);
    const finder = new VenueFinder(requests, () => {});

    let position = HERE;
    let direction = 0;
    let walked = 0;
    for (let step = 0; step < 600; step++) {
      direction += (random() - 0.5) * 1.2;
      const meters = 20 + random() * 60;
      position = offset(position, meters * Math.cos(direction), meters * Math.sin(direction));
      walked += meters;
      finder.update(position);
      await settle();

      const truth = nearestVenue(position, world, SEARCH_RADIUS_METERS);
      expect(finder.searchAt(position)).toEqual(
        truth ? { status: 'found', venue: truth } : { status: 'notFound' },
      );
    }
    expect(walked).toBeGreaterThan(20_000);
    expect(requests.mock.calls.length).toBeLessThanOrEqual(walked / 500 + 1);
  });
});
