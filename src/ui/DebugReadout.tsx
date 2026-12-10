import type { HeadingFeed } from '../sensors/headingFeed';
import type { HeadingState, LocationState } from '../sensors/types';

export interface DebugReadoutProps {
  location: LocationState;
  heading: HeadingState;
  needleBearing: number | null;
  headingFeed: HeadingFeed;
}

/**
 * TEMPORARY (web milestone W1): raw sensor values for on-phone validation. Native shows
 * nothing (it logs to the Metro terminal instead); see DebugReadout.web.tsx.
 */
export function DebugReadout(_: DebugReadoutProps) {
  return null;
}
