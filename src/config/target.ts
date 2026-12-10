/**
 * Everything specific to what the compass is looking for. Today: Guinness.
 * Nothing outside this file should mention Guinness.
 */
export const target = {
  appTitle: 'Guinness Compass',
  label: 'Nearest Guinness',

  /** OpenStreetMap `amenity` values a venue must have. */
  amenities: ['pub', 'bar'],

  /**
   * A venue qualifies only with at least one piece of evidence: a tag whose key matches
   * `key` and whose value matches `value` (both case-insensitive regular expressions,
   * used by the Overpass query and again on the device). Never a generic bar, and never
   * a guess from names starting "O'…".
   */
  evidence: [
    // Explicit Guinness references, e.g. brewery=Guinness;Kilkenny.
    { key: '^(brewery|brand|operator)$', value: 'guinness' },
    { key: '^drink:(beer:)?guinness$', value: '^(yes|served|draught|draft)$' },
    // Irish pub tags.
    { key: '^theme$', value: 'irish' },
    { key: '^cuisine$', value: 'irish' },
    { key: '^pub$', value: 'irish' },
    // Names containing "Irish" or "Guinness".
    { key: '^name$', value: 'irish|guinness' },
  ],

  /** Shown in place of the venue name when there is no venue to point to. */
  messages: {
    searching: 'Searching for Guinness…',
    notFound: 'No Guinness found nearby',
    offline: 'Network unavailable',
  },
} as const;
