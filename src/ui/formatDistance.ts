import { metersToFeet } from '../geo/geo';

/**
 * Whole feet with comma thousands separators, e.g. "3,984 ft". Always feet, whatever
 * the distance. Built by hand rather than with toLocaleString so the output doesn't
 * depend on the phone's locale or the JS engine's Intl support.
 */
export function formatDistanceFeet(meters: number): string {
  const feet = Math.round(metersToFeet(meters));
  return `${String(feet).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} ft`;
}
