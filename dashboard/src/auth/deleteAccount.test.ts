import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

const student = { uid: 'uid-a', getIdToken: async () => 'token' };
vi.mock('./firebase.ts', () => ({ API_URL: 'http://backend.test', auth: { currentUser: student } }));
vi.mock('firebase/auth', async (original) => ({ ...(await original<object>()), deleteUser: async () => {}, onAuthStateChanged: () => () => {} }));

afterEach(() => vi.unstubAllGlobals());

it('deleting an account removes everything this browser kept for it, and only that', async () => {
  const { AuthProvider, useAuth } = await import('./AuthProvider.tsx');
  const data = new Map(
    ['bearrok.dashboard.v3.uid-a', 'bearrok.onboarded.uid-a', 'bearrok.calendar.personal.uid-a', 'bearrok.roadmap.notes.uid-a', 'bearrok.search.recent.uid-a', 'bearrok.calendar.personal.uid-b', 'bearrok.settings'].map((key) => [key, '1']),
  );
  vi.stubGlobal('fetch', async () => new Response('{}'));
  vi.stubGlobal('localStorage', { length: data.size, key: (i: number) => [...data.keys()][i] ?? null, getItem: (key: string) => data.get(key) ?? null, setItem() {}, removeItem: (key: string) => void data.delete(key) });

  let remove = async () => {};
  function Page() {
    remove = useAuth().deleteAccount;
    return null;
  }
  renderToString(createElement(AuthProvider, null, createElement(Page)));
  await remove();
  expect([...data.keys()].sort()).toEqual(['bearrok.calendar.personal.uid-b', 'bearrok.settings']);
});
