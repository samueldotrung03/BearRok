import { expect, it } from 'vitest';
import { opportunities } from '../data/sample.ts';

// Importing a page pulls in the app shell. Under the suite's two workers the first import takes longer than Vitest's five-second default.
it('sorts the feed by the soonest deadline, the newest card, or as ranked', { timeout: 120_000 }, async () => {
  const { sortCards } = await import('./Feed.tsx');
  const card = (id: string, deadline: string | null, foundAt: string) => ({ ...opportunities[0]!, id, deadline, foundAt });
  const cards = [card('none', null, '2027-01-02T00:00:00Z'), card('late', '2027-03-01', '2027-01-03T00:00:00Z'), card('soon', '2027-02-01', '2027-01-01T00:00:00Z')];
  const order = (sort: 'best' | 'deadline' | 'newest') => sortCards([...cards], sort).map((o) => o.id);
  expect(order('deadline')).toEqual(['soon', 'late', 'none']);
  expect(order('newest')).toEqual(['late', 'none', 'soon']);
  expect(order('best')).toEqual(['none', 'late', 'soon']);
});
