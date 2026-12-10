import type { Venue } from './types';

/**
 * TEST DESTINATION: the needle points here until real venue search (milestone 4).
 *
 * To test against a landmark you can see:
 *   1. In Apple Maps, long-press the landmark to drop a pin, then swipe up on the pin card
 *      to read its coordinates (or in Google Maps, long-press: they appear in the search bar).
 *   2. Paste them below as decimal degrees: latitude first, positive north;
 *      longitude second, positive east (west of Greenwich is negative).
 *   3. Save. Expo Go reloads instantly.
 *
 * Pick something at least 300 m away: GPS is typically off by 5–20 m, which at 300 m
 * shifts the direction by only 1–4°.
 */
export const MOCK_DESTINATION: Venue = {
  id: 'mock-destination',
  name: 'Eiffel Tower',
  latitude: 48.85837,
  longitude: 2.294481,
};
