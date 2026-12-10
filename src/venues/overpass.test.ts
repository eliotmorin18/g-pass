import { type Coordinates, EARTH_RADIUS_METERS, distanceMeters } from '../geo/geo';
import dublin from './fixtures/dublin-temple-bar.json';
import paris from './fixtures/paris-notre-dame-4km.json';
import {
  boundingBox,
  endpointsFor,
  evidenceFor,
  fetchVenues,
  overpassQuery,
  parseOverpassResponse,
} from './overpass';

// Real responses recorded from ovp.dresel.systems on 2026-12-10:
// - paris: the app's own query, 4 km box around Notre-Dame (46 nodes);
// - dublin: Temple Bar, 600 m (2 nodes and 6 ways with `out center`).
const NOTRE_DAME: Coordinates = { latitude: 48.85296, longitude: 2.3499 };
const ALGIERS: Coordinates = { latitude: 36.76, longitude: 3.06 };
const NEW_YORK: Coordinates = { latitude: 40.7128, longitude: -74.006 };

// Real error bodies, both sent with HTTP 200.
const HTML_ERROR_PAGE = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN"
    "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en" lang="en">
<head><title>OSM3S Response</title></head>
<body>
<p><strong style="color:#FF0000">Error</strong>: runtime error: open64: 2 No such file or directory /opt/osm/db//osm3s_osm_base Unix_Socket::7 </p>
</body>
</html>`;
const TIMEOUT_REMARK = JSON.stringify({
  version: 0.6,
  generator: 'Overpass API 0.7.62.11 87bfad18',
  elements: [],
  remark: 'runtime error: Query timed out in "query" at line 5 after 30 seconds.',
});

const body = (elements: unknown[]) => JSON.stringify({ version: 0.6, elements });

describe('overpassQuery', () => {
  it('asks for pubs and bars in the box with at least one piece of evidence', () => {
    expect(overpassQuery({ south: 48.81699, west: 2.29523, north: 48.88893, east: 2.40457 }))
      .toBe(`[out:json][timeout:20][bbox:48.81699,2.29523,48.88893,2.40457];
nwr["amenity"~"^(pub|bar)$"]->.c;
(
  nwr.c[~"^(brewery|brand|operator)$"~"guinness",i];
  nwr.c[~"^drink:(beer:)?guinness$"~"^(yes|served|draught|draft)$",i];
  nwr.c[~"^theme$"~"irish",i];
  nwr.c[~"^cuisine$"~"irish",i];
  nwr.c[~"^pub$"~"irish",i];
  nwr.c[~"^name$"~"irish|guinness",i];
);
out center tags;`);
  });
});

describe('boundingBox', () => {
  /** The point `meters` away from `from` in direction `bearing` (spherical). */
  const pointAt = (from: Coordinates, bearing: number, meters: number): Coordinates => {
    const rad = Math.PI / 180;
    const angle = meters / EARTH_RADIUS_METERS;
    const lat1 = from.latitude * rad;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(angle) + Math.cos(lat1) * Math.sin(angle) * Math.cos(bearing * rad),
    );
    const lon2 =
      from.longitude * rad +
      Math.atan2(
        Math.sin(bearing * rad) * Math.sin(angle) * Math.cos(lat1),
        Math.cos(angle) - Math.sin(lat1) * Math.sin(lat2),
      );
    return { latitude: lat2 / rad, longitude: lon2 / rad };
  };

  it.each([NOTRE_DAME, { latitude: 64.15, longitude: -21.94 }, { latitude: -33.87, longitude: 151.21 }])(
    'contains the whole circle and touches it on all four sides (%p)',
    (center) => {
      const box = boundingBox(center, 4000);
      let [south, west, north, east] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let bearing = 0; bearing < 360; bearing += 0.5) {
        const p = pointAt(center, bearing, 4000);
        expect(distanceMeters(center, p)).toBeCloseTo(4000, 3);
        south = Math.min(south, p.latitude);
        north = Math.max(north, p.latitude);
        west = Math.min(west, p.longitude);
        east = Math.max(east, p.longitude);
      }
      const tolerance = 1e-9; // degrees
      expect(box.south).toBeLessThanOrEqual(south + tolerance);
      expect(box.north).toBeGreaterThanOrEqual(north - tolerance);
      expect(box.west).toBeLessThanOrEqual(west + tolerance);
      expect(box.east).toBeGreaterThanOrEqual(east - tolerance);
      // …and isn't bigger than needed (within 0.5 m).
      expect(north - box.north).toBeGreaterThan(-0.5 / 111_195);
      expect(east - box.east).toBeGreaterThan(-0.5 / 70_000);
    },
  );
});

describe('evidenceFor', () => {
  it.each([
    [{ brewery: 'Guinness;Kilkenny' }, ['brewery=Guinness;Kilkenny']],
    [{ brewery: 'stella artois;guinness' }, ['brewery=stella artois;guinness']],
    [{ brand: 'Guinness' }, ['brand=Guinness']],
    [{ operator: 'Guinness Storehouse' }, ['operator=Guinness Storehouse']],
    [{ 'drink:guinness': 'yes' }, ['drink:guinness=yes']],
    [{ 'drink:beer:guinness': 'served' }, ['drink:beer:guinness=served']],
    [{ theme: 'Irish' }, ['theme=Irish']],
    [{ cuisine: 'irish;burger' }, ['cuisine=irish;burger']],
    [{ pub: 'irish' }, ['pub=irish']],
    [{ name: 'Galway Irish Pub' }, ['name=Galway Irish Pub']],
    [{ name: 'GUINNESS TAVERN' }, ['name=GUINNESS TAVERN']],
    [
      { name: 'Mc Brides', brewery: 'guinness;carlsberg', theme: 'irish' },
      ['brewery=guinness;carlsberg', 'theme=irish'],
    ],
  ])('accepts %p', (tags, expected) => {
    expect(evidenceFor(tags)).toEqual(expected);
  });

  it.each([
    [{ name: 'Le Comptoir', amenity: 'bar' }], // a generic bar
    [{ name: "O'Sullivans Bastille" }], // never inferred from "O'…"
    [{ name: 'Celtic Clover', cuisine: 'pub' }],
    [{ brewery: 'yes' }],
    [{ brewery: 'Heineken;Kronenbourg' }],
    [{ 'drink:guinness': 'no' }],
    [{ 'name:en': 'The Irish Pub' }], // only the main name counts
    [{ description: 'Irish pub with Guinness on tap' }],
  ])('rejects %p', (tags) => {
    expect(evidenceFor(tags)).toEqual([]);
  });
});

describe('parseOverpassResponse', () => {
  it('reads a real Paris response: 46 venues, each with a name, evidence and coordinates', () => {
    const venues = parseOverpassResponse(JSON.stringify(paris));
    expect(venues).toHaveLength(46);
    expect(new Set(venues.map((v) => v.id)).size).toBe(46);
    for (const venue of venues) {
      expect(venue.name.length).toBeGreaterThan(0);
      expect(venue.evidence.length).toBeGreaterThan(0);
      expect(distanceMeters(NOTRE_DAME, venue)).toBeLessThan(4000 * Math.SQRT2);
    }
    expect(venues).toContainEqual({
      id: 'node/2549246541',
      name: 'Galway Irish Pub',
      latitude: expect.any(Number),
      longitude: expect.any(Number),
      evidence: ['brewery=Guinness', 'name=Galway Irish Pub'],
    });
  });

  it('places ways at their center (real Dublin response)', () => {
    const venues = parseOverpassResponse(JSON.stringify(dublin));
    expect(venues).toHaveLength(8);
    expect(venues.find((v) => v.id === 'way/228284414')).toEqual({
      id: 'way/228284414',
      name: "Mulligan's",
      latitude: 53.3469597,
      longitude: -6.2555287,
      evidence: ['brewery=various;guinness'],
    });
    // brewery=yes isn't evidence, cuisine=irish is.
    expect(venues.find((v) => v.name === 'Lundy Foot’s')?.evidence).toEqual([
      'cuisine=irish;burger',
    ]);
  });

  it('returns an empty list for a successful search with no match', () => {
    expect(parseOverpassResponse(body([]))).toEqual([]);
  });

  it.each([
    ['an HTML error page', HTML_ERROR_PAGE, /not JSON/],
    ['a timeout remark', TIMEOUT_REMARK, /timed out/],
    ['no element list', JSON.stringify({ version: 0.6 }), /malformed/],
    ['elements that are not a list', JSON.stringify({ elements: {} }), /malformed/],
    ['null', 'null', /malformed/],
    ['a list', '[]', /malformed/],
    ['an empty body', '', /not JSON/],
  ])('throws on %s (an error is never "no venues")', (_, text, message) => {
    expect(() => parseOverpassResponse(text)).toThrow(message);
  });

  it('skips elements that do not qualify or are malformed, and drops duplicates', () => {
    const pub = (extra: object) => ({
      type: 'node',
      id: 1,
      lat: 48.85,
      lon: 2.35,
      tags: { amenity: 'pub', name: 'The Irish Pub' },
      ...extra,
    });
    const venues = parseOverpassResponse(
      body([
        pub({}), // kept: node/1
        pub({}), // duplicate
        pub({ type: 'way', lat: undefined, lon: undefined, center: { lat: 48.86, lon: 2.36 } }), // kept: way/1
        pub({ type: 'relation', id: 2, center: { lat: 48.87, lon: 2.37 } }), // kept: relation/2
        pub({ type: 'way', id: 3, lat: undefined, lon: undefined }), // way without center
        pub({ id: 4, tags: { amenity: 'pub', name: '  Galway  ', brewery: 'Guinness' } }), // kept, trimmed
        pub({ id: 5, tags: { amenity: 'bar', name: 'Le Comptoir' } }), // generic bar
        pub({ id: 6, tags: { amenity: 'restaurant', name: 'Irish Kitchen' } }), // not a pub or bar
        pub({ id: 7, tags: { amenity: 'pub', brewery: 'Guinness' } }), // no name
        pub({ id: 8, tags: { amenity: 'pub', name: '   ', brewery: 'Guinness' } }), // blank name
        pub({ id: 9, lat: 200 }), // out of range
        pub({ id: 10, lat: '48.85' }), // not a number
        pub({ id: 11, lon: null }),
        pub({ id: 12, lat: 0, lon: 0 }), // "null island" placeholder
        pub({ id: 13, tags: undefined }),
        pub({ id: 14, tags: { amenity: 'pub', name: 42, brewery: 'Guinness' } }),
        pub({ id: 1.5 }),
        pub({ type: 'area', id: 15 }),
        null,
        42,
        'node',
      ]),
    );
    expect(venues.map((v) => v.id)).toEqual(['node/1', 'way/1', 'relation/2', 'node/4']);
    expect(venues[1]).toMatchObject({ latitude: 48.86, longitude: 2.36 });
    expect(venues[3].name).toBe('Galway');
  });
});

describe('endpointsFor', () => {
  it('asks the Europe-only instance first in Europe, and only the worldwide one elsewhere', () => {
    const names = (p: Coordinates) => endpointsFor(p).map((e) => e.name);
    expect(names(NOTRE_DAME)).toEqual(['dresel.systems', 'private.coffee']);
    expect(names({ latitude: 53.345, longitude: -6.26 })).toEqual([
      'dresel.systems',
      'private.coffee',
    ]); // Dublin
    expect(names(ALGIERS)).toEqual(['private.coffee']);
    expect(names(NEW_YORK)).toEqual(['private.coffee']);
  });
});

describe('fetchVenues', () => {
  const originalFetch = globalThis.fetch;
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.useRealTimers();
  });

  const reply = (status: number, text: string) =>
    Promise.resolve({ ok: status >= 200 && status < 300, status, text: async () => text });
  const urls = () => fetchMock.mock.calls.map(([url]) => url as string);

  it('POSTs the query for the box around the position and returns the venues', async () => {
    fetchMock.mockReturnValueOnce(reply(200, JSON.stringify(paris)));

    const venues = await fetchVenues(NOTRE_DAME, 4000);

    expect(venues).toHaveLength(46);
    expect(urls()).toEqual(['https://ovp.dresel.systems/api/interpreter']);
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(init.headers['User-Agent']).toMatch(/^PubCompass\//);
    expect(init.body).toBe(
      `data=${encodeURIComponent(overpassQuery(boundingBox(NOTRE_DAME, 4000)))}`,
    );
  });

  it('returns an empty list when the search succeeds with no match', async () => {
    fetchMock.mockReturnValueOnce(reply(200, body([])));
    await expect(fetchVenues(NOTRE_DAME, 4000)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['rate limited (429)', () => reply(429, 'Too Many Requests')],
    ['server busy (504)', () => reply(504, 'Gateway Timeout')],
    ['an HTML error page', () => reply(200, HTML_ERROR_PAGE)],
    ['a timeout remark', () => reply(200, TIMEOUT_REMARK)],
    ['no network', () => Promise.reject(new TypeError('Network request failed'))],
  ])('falls back to the next instance when the first one fails: %s', async (_, failure) => {
    fetchMock.mockImplementationOnce(failure).mockReturnValueOnce(reply(200, JSON.stringify(paris)));

    await expect(fetchVenues(NOTRE_DAME, 4000)).resolves.toHaveLength(46);
    expect(urls()).toEqual([
      'https://ovp.dresel.systems/api/interpreter',
      'https://overpass.private.coffee/api/interpreter',
    ]);
  });

  it('throws, naming each failure, when every instance fails (never "no venues")', async () => {
    fetchMock
      .mockReturnValueOnce(reply(429, ''))
      .mockReturnValueOnce(reply(200, HTML_ERROR_PAGE));

    await expect(fetchVenues(NOTRE_DAME, 4000)).rejects.toThrow(
      'dresel.systems: HTTP 429; private.coffee: response is not JSON (server error page?)',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('uses only the worldwide instance outside Europe', async () => {
    fetchMock.mockReturnValueOnce(reply(200, body([])));
    await fetchVenues(NEW_YORK, 4000);
    expect(urls()).toEqual(['https://overpass.private.coffee/api/interpreter']);
  });

  it('gives up on an instance after 25 s without an answer', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise((_, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );

    const result = expect(fetchVenues(NOTRE_DAME, 4000)).rejects.toThrow(
      'dresel.systems: no answer after 25 s; private.coffee: no answer after 25 s',
    );
    await jest.advanceTimersByTimeAsync(24_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(25_000);
    await result;
  });
});
