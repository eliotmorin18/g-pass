import { formatDistanceFeet } from './formatDistance';

describe('formatDistanceFeet', () => {
  it.each([
    [0, '0 ft'],
    [0.3048, '1 ft'],
    [0.1, '0 ft'], // 0.33 ft rounds down
    [0.2, '1 ft'], // 0.66 ft rounds up
    [304.8, '1,000 ft'],
    [1214.2, '3,984 ft'],
    [1609.344, '5,280 ft'], // one mile, still in feet
    [50_000, '164,042 ft'], // largest search radius
    [1_000_000, '3,280,840 ft'],
  ])('%p m → %p', (meters, expected) => {
    expect(formatDistanceFeet(meters)).toBe(expected);
  });
});
