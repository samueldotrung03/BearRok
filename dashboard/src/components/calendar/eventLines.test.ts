// Event names in the week and day views get as many lines as the event's height holds.
import { describe, expect, it } from 'vitest';
import { eventLines } from './TimeGrid.tsx';

describe('eventLines', () => {
  it('gives a half-hour event one line of title', () => {
    expect(eventLines(24)).toEqual({ kind: false, title: 1, time: false });
  });

  it('gives a one-hour event two lines of title instead of a cut-off name and its time', () => {
    expect(eventLines(48)).toEqual({ kind: false, title: 2, time: false });
  });

  it('adds the kind, then the time, once the title still has two lines', () => {
    expect(eventLines(60)).toEqual({ kind: true, title: 2, time: false });
    expect(eventLines(72)).toEqual({ kind: true, title: 2, time: true });
    expect(eventLines(96)).toEqual({ kind: true, title: 3, time: true });
  });

  it('never plans more 16px lines than the event holds', () => {
    for (let height = 24; height <= 480; height += 1) {
      const { kind, title, time } = eventLines(height);
      const lines = title + Number(kind) + Number(time);
      expect(lines * 16).toBeLessThanOrEqual(Math.max(16, height - 8));
    }
  });

  it('never gives less than one line', () => {
    expect(eventLines(10).title).toBe(1);
  });
});
