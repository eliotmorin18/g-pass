import type { Coordinates } from '../geo/geo';
import type { Venue } from './types';

// Development stand-ins. GPS and compass replace these in milestone 3, venue search in milestone 4.

/** Notre-Dame, Paris. */
export const MOCK_POSITION: Coordinates = { latitude: 48.852968, longitude: 2.349902 };

/** Phone top pointing due north. */
export const MOCK_HEADING_DEGREES = 0;

/** About 1.2 km (≈ 3,984 ft) from MOCK_POSITION, bearing ≈ 29°. */
export const MOCK_VENUE: Venue = {
  id: 'mock-1',
  name: 'The Mock Irish Pub',
  latitude: 48.8625,
  longitude: 2.358,
};
