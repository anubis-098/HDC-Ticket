import { describe, expect, it } from 'vitest';
import { IncomingMessageTracker } from './incoming-messages';

const message = (id: string, second: number) => ({
  id,
  createdAt: new Date(100000 + second * 1000).toISOString(),
});
describe('incoming chat notifications', () => {
  it('stays quiet on first load, repeated polling, reads, and loading older history', () => {
    const tracker = new IncomingMessageTracker();
    expect(tracker.update([message('old', 10)])).toBe(false);
    expect(tracker.update([message('old', 10)])).toBe(false);
    expect(tracker.update([message('older', 5), message('old', 10)])).toBe(
      false,
    );
    expect(tracker.update([])).toBe(false);
    expect(tracker.update([message('old', 10)])).toBe(false);
  });
  it('notifies once for incoming batches including messages sharing a timestamp', () => {
    const tracker = new IncomingMessageTracker();
    expect(tracker.update([])).toBe(false);
    expect(tracker.update([message('a', 10), message('b', 10)])).toBe(true);
    expect(tracker.update([message('a', 10), message('b', 10)])).toBe(false);
    expect(
      tracker.update([message('a', 10), message('b', 10), message('c', 10)]),
    ).toBe(true);
    expect(tracker.update([message('c', 10)])).toBe(false);
  });
});
