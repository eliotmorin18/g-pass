import type { Coordinates } from '../geo/geo';

/**
 * A place the compass can point to. Structurally a `Coordinates`, so it can be passed
 * straight to the geo functions.
 */
export interface Venue extends Coordinates {
  /** OpenStreetMap element, e.g. "node/123" or "way/456". */
  id: string;
  name: string;
  /** The tags that qualified it, e.g. ["brewery=Guinness;Kilkenny"]. Never empty. */
  evidence: string[];
}
