/** Background music, as the sound button sees it. */
export interface Music {
  /** Sound on (the default). The music plays once started, while the app is in the foreground. */
  on: boolean;
  /** Mutes or unmutes. Call it from a tap: unmuting may start playback. */
  toggle: () => void;
}

/**
 * Native: no background music for now (the web version has it, see useMusic.web.ts), so
 * no sound button. `null` means no music.
 */
export function useMusic(): Music | null {
  return null;
}
