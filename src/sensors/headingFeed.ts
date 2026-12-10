/**
 * Latest device heading (degrees clockwise from north, or null when there is none) plus
 * subscribers. Readings arrive up to ~60 times a second and must not re-render the
 * screen, so they reach the animated views through this feed instead of React state.
 */
export class HeadingFeed {
  private latest: number | null = null;
  private readonly listeners = new Set<(heading: number | null) => void>();

  get current(): number | null {
    return this.latest;
  }

  push(heading: number | null): void {
    this.latest = heading;
    for (const listener of this.listeners) listener(heading);
  }

  /** Returns the unsubscribe function. */
  subscribe(listener: (heading: number | null) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
