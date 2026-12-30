import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { suggest } from '../data/searchSuggestions.ts';

const account = vi.hoisted(() => ({ uid: null as string | null }));
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => (account.uid ? { status: 'signedIn', user: { uid: account.uid } } : { status: 'guest', user: null }) }));
vi.mock('../data/searchSuggestions.ts', async (original) => ({ ...(await original<object>()), suggest: vi.fn(() => []) }));

afterEach(() => vi.unstubAllGlobals());

// Importing a page pulls in the app shell. Under the suite's two workers the first import takes longer than Vitest's five-second default.
it("suggests each student's own recent searches", { timeout: 120_000 }, async () => {
  const { Search } = await import('./Search.tsx');
  const { LiveProvider } = await import('../state/live.tsx');
  const { StoreProvider } = await import('../state/StoreProvider.tsx');
  const own = (q: string) => [{ q, kind: 'all' }];
  const data = new Map([
    ['bearrok.search.recent', JSON.stringify(own('guest search'))],
    ['bearrok.search.recent.uid-a', JSON.stringify(own('a search'))],
  ]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null });
  const recentFor = (uid: string | null) => {
    account.uid = uid;
    renderToString(createElement(MemoryRouter, null, createElement(StoreProvider, null, createElement(LiveProvider, null, createElement(Search)))));
    return vi.mocked(suggest).mock.lastCall![1];
  };
  expect(recentFor('uid-a')).toEqual(own('a search'));
  expect(recentFor('uid-b')).toEqual([]);
  expect(recentFor(null)).toEqual(own('guest search'));
});
