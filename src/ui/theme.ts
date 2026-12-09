export const colors = {
  background: '#101010',
  /** Off-white: dial ring, main ticks, cardinal letters, primary text. */
  marking: '#E8E5DC',
  /** Dark grey: minor ticks and the needle's tail. */
  secondary: '#55534E',
  /** Grey for small labels: dimmer than `marking`, but still readable as text. */
  muted: '#8C8A83',
  needle: '#DB3B32',
} as const;

/** Space Mono (SIL OFL), bundled in assets/fonts and loaded in App.tsx. */
export const fonts = {
  mono: 'SpaceMono',
  /** Only for the N/E/S/W letters. */
  monoBold: 'SpaceMono-Bold',
} as const;
