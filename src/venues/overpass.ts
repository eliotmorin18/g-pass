import { target } from '../config/target';
import { type Coordinates, EARTH_RADIUS_METERS } from '../geo/geo';
import { positionFromReading } from '../sensors/readings';
import type { Venue } from './types';

/** Required by the ODbL wherever the venue data is shown. */
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

/**
 * Public Overpass instances, tried in order until one answers. No key, no account.
 * overpass-api.de is deliberately absent: its policy discourages use by apps.
 *
 * - dresel.systems (Europe extract, updated daily): free, up to 4 parallel queries per IP,
 *   asks for a User-Agent naming the app. Its data stops at Europe's borders, so it's only
 *   asked inside a box checked against it (it has Kaliningrad, Pskov, Istanbul, Reykjavik,
 *   Malta; not Algiers). Outside, it would wrongly answer "nothing here".
 * - Private.coffee (worldwide, minutely updates): "no rate limit … feel free to use our
 *   service in any project". Down (database error page) when this was written.
 */
const ENDPOINTS: { name: string; url: string; area: BoundingBox | null }[] = [
  {
    name: 'dresel.systems',
    url: 'https://ovp.dresel.systems/api/interpreter',
    area: { south: 37.5, west: -25, north: 71.5, east: 30 },
  },
  { name: 'private.coffee', url: 'https://overpass.private.coffee/api/interpreter', area: null },
];

/** Generic name for the User-Agent: identifies the app, nothing about the user. */
const USER_AGENT = 'PubCompass/1.0 (personal non-commercial app)';
/** The server gives up after this; the phone a little later. */
const SERVER_TIMEOUT_SECONDS = 20;
const CLIENT_TIMEOUT_MS = 25_000;

export interface BoundingBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** The smallest latitude/longitude box containing the circle of `radiusMeters` around `center`. */
export function boundingBox(center: Coordinates, radiusMeters: number): BoundingBox {
  const angle = radiusMeters / EARTH_RADIUS_METERS; // radians along the Earth's surface
  const latitude = (center.latitude * Math.PI) / 180;
  // Exact on the sphere: the circle's east and west extremes (not far from the poles).
  const lonDelta = Math.asin(Math.min(1, Math.sin(angle) / Math.cos(latitude)));
  const toDegrees = 180 / Math.PI;
  return {
    south: center.latitude - angle * toDegrees,
    west: center.longitude - lonDelta * toDegrees,
    north: center.latitude + angle * toDegrees,
    east: center.longitude + lonDelta * toDegrees,
  };
}

/**
 * Pubs and bars in the box with at least one piece of evidence. A bounding box is faster
 * on Overpass than an `around` circle (about 4–6 s against 7–8 s for central Paris).
 * The patterns come from target.ts and contain no quotes, so they can be inlined.
 */
export function overpassQuery(box: BoundingBox): string {
  const edges = [box.south, box.west, box.north, box.east].map((n) => n.toFixed(5)).join(',');
  const evidence = target.evidence.map(({ key, value }) => `  nwr.c[~"${key}"~"${value}",i];`);
  return [
    `[out:json][timeout:${SERVER_TIMEOUT_SECONDS}][bbox:${edges}];`,
    `nwr["amenity"~"^(${target.amenities.join('|')})$"]->.c;`,
    '(',
    ...evidence,
    ');',
    'out center tags;',
  ].join('\n');
}

const evidenceRules = target.evidence.map(({ key, value }) => ({
  key: new RegExp(key, 'i'),
  value: new RegExp(value, 'i'),
}));

/** The tags that qualify a venue, as "key=value". Empty for a generic bar. */
export function evidenceFor(tags: Record<string, unknown>): string[] {
  const evidence: string[] = [];
  for (const [key, value] of Object.entries(tags)) {
    if (
      typeof value === 'string' &&
      evidenceRules.some((rule) => rule.key.test(key) && rule.value.test(value))
    ) {
      evidence.push(`${key}=${value}`);
    }
  }
  return evidence;
}

/**
 * Turns an Overpass response body into venues. Throws if the response is unusable: not
 * JSON (servers send HTML error pages with HTTP 200), a "runtime error" remark (timeout
 * or out of memory: the results would be incomplete), or no element list. Elements are
 * checked again here and skipped if they don't qualify: wrong amenity, no evidence, no
 * name, missing or invalid coordinates. Duplicates are dropped.
 */
export function parseOverpassResponse(body: string): Venue[] {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error('response is not JSON (server error page?)');
  }
  if (!isRecord(data)) throw new Error('malformed response');
  if (typeof data.remark === 'string' && /error/i.test(data.remark)) {
    throw new Error(data.remark);
  }
  if (!Array.isArray(data.elements)) throw new Error('malformed response: no elements');

  const venues = new Map<string, Venue>();
  for (const element of data.elements) {
    const venue = venueFromElement(element);
    if (venue && !venues.has(venue.id)) venues.set(venue.id, venue);
  }
  return [...venues.values()];
}

function venueFromElement(element: unknown): Venue | null {
  if (!isRecord(element) || !isRecord(element.tags)) return null;
  const { type, id, tags } = element;
  if ((type !== 'node' && type !== 'way' && type !== 'relation') || !Number.isInteger(id)) {
    return null;
  }

  // Nodes carry their coordinates; ways and relations get a center from `out center`.
  const point = type === 'node' ? element : element.center;
  if (!isRecord(point) || typeof point.lat !== 'number' || typeof point.lon !== 'number') {
    return null;
  }
  const fix = positionFromReading({ latitude: point.lat, longitude: point.lon, accuracy: null });

  const name = typeof tags.name === 'string' ? tags.name.trim() : '';
  const evidence = evidenceFor(tags);
  const amenityOk = target.amenities.some((amenity) => amenity === tags.amenity);
  if (!fix || !name || !amenityOk || evidence.length === 0) return null;

  return { id: `${type}/${id}`, name, ...fix.position, evidence };
}

/** The instances that can answer for this position, in order of preference. */
export function endpointsFor(position: Coordinates): { name: string; url: string }[] {
  return ENDPOINTS.filter(({ area }) => area === null || contains(area, position));
}

/**
 * All matching venues in the box around `center` that contains its `radiusMeters` circle
 * (so possibly a few more, in the corners). Tries each instance once, in order, and throws
 * if none gives a usable answer: an error is never reported as "no venues".
 */
export async function fetchVenues(center: Coordinates, radiusMeters: number): Promise<Venue[]> {
  const query = overpassQuery(boundingBox(center, radiusMeters));
  const failures: string[] = [];
  for (const endpoint of endpointsFor(center)) {
    try {
      return parseOverpassResponse(await post(endpoint.url, query));
    } catch (error) {
      failures.push(`${endpoint.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(failures.join('; '));
}

async function post(url: string, query: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    // 429 (too many requests), 504 (server busy), etc.
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`no answer after ${CLIENT_TIMEOUT_MS / 1000} s`);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function contains(box: BoundingBox, { latitude, longitude }: Coordinates): boolean {
  return (
    latitude >= box.south && latitude <= box.north && longitude >= box.west && longitude <= box.east
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
