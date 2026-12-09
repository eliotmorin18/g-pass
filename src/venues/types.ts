import type { Coordinates } from '../geo/geo';

/**
 * A place the compass can point to. Structurally a `Coordinates`, so it can be passed
 * straight to the geo functions. Matching evidence is added in milestone 4.
 */
export interface Venue extends Coordinates {
  id: string;
  name: string;
}
