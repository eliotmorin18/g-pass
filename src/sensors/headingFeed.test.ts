import { HeadingFeed } from './headingFeed';

describe('HeadingFeed', () => {
  it('starts without a heading', () => {
    expect(new HeadingFeed().current).toBeNull();
  });

  it('keeps the latest heading and passes every reading to subscribers', () => {
    const feed = new HeadingFeed();
    const a: (number | null)[] = [];
    const b: (number | null)[] = [];
    feed.subscribe((heading) => a.push(heading));
    feed.subscribe((heading) => b.push(heading));

    feed.push(10);
    feed.push(20);
    feed.push(null);

    expect(a).toEqual([10, 20, null]);
    expect(b).toEqual([10, 20, null]);
    expect(feed.current).toBeNull();
  });

  it('stops calling a subscriber after it unsubscribes', () => {
    const feed = new HeadingFeed();
    const seen: (number | null)[] = [];
    const unsubscribe = feed.subscribe((heading) => seen.push(heading));
    feed.push(1);
    unsubscribe();
    feed.push(2);
    expect(seen).toEqual([1]);
    expect(feed.current).toBe(2);
  });
});
