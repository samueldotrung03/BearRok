import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openAsRoadmap } from '../components/discover/CareerGuide.tsx';
import { clearDemoStorage } from '../state/store.ts';
import { StoreProvider } from '../state/StoreProvider.tsx';
import { clearUserKeys, MOVED_KEY, moveSharedValues, userKey } from './localKeys.ts';
import { loadSent, notifyEnabled, saveSent } from './notify/browser.ts';
import { GUIDES_KEY } from './roadmapx/journey.ts';
import { useLocal } from './useLocal.ts';

const account = vi.hoisted(() => ({ uid: null as string | null }));
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => (account.uid ? { status: 'signedIn', user: { uid: account.uid }, backend: 'checking' } : { status: 'signedOut', user: null }),
}));

let data: Map<string, string>;
const saved = (key: string) => (data.has(key) ? (JSON.parse(data.get(key)!) as unknown) : undefined);

/** React's own renderer over a page that shows nothing, so only these few members are ever asked for. */
function mount(key: string) {
  const root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { nodeType: 9, addEventListener() {}, defaultView: null } } as unknown as Element);
  const seen: { value: string[]; set: (next: string[] | ((now: string[]) => string[])) => void } = { value: [], set: () => {} };
  function Page() {
    [seen.value, seen.set] = useLocal<string[]>(key, []);
    return null;
  }
  const render = () => act(async () => root.render(createElement(StoreProvider, null, createElement(Page))));
  return {
    seen,
    as: (uid: string | null) => {
      account.uid = uid;
      return render();
    },
    set: (next: string[] | ((now: string[]) => string[])) => act(async () => seen.set(next)),
    leave: () => act(async () => root.unmount()),
  };
}

beforeEach(() => {
  data = new Map();
  account.uid = null;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {} });
  vi.stubGlobal('localStorage', {
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

const KEY = 'bearrok.calendar.personal';

describe('page state in a browser two students share', () => {
  it("does not show one student the other's values", async () => {
    const first = mount(KEY);
    await first.as('uid-a');
    await first.set(["A's reminder"]);
    await first.leave();

    const second = mount(KEY);
    await second.as('uid-b');
    expect(second.seen.value).toEqual([]);
    await second.set(["B's reminder"]);
    await second.leave();

    const back = mount(KEY);
    await back.as('uid-a');
    expect(back.seen.value).toEqual(["A's reminder"]);
  });

  it('reloads when the account changes under an open page, and saves nothing under the wrong one', async () => {
    const page = mount(KEY);
    await page.as('uid-a');
    await page.set(["A's reminder"]);
    await page.as('uid-b');
    expect(page.seen.value).toEqual([]);
    await page.set((now) => [...now, "B's reminder"]);
    await page.as('uid-a');
    expect(page.seen.value).toEqual(["A's reminder"]);
    expect(saved(userKey(KEY, 'uid-a'))).toEqual(["A's reminder"]);
    expect(saved(userKey(KEY, 'uid-b'))).toEqual(["B's reminder"]);
  });

  it('works signed out, under the key it always used', async () => {
    data.set(KEY, JSON.stringify(['a guest reminder']));
    const page = mount(KEY);
    await page.as(null);
    expect(page.seen.value).toEqual(['a guest reminder']);
    await page.set(['changed']);
    expect(saved(KEY)).toEqual(['changed']);

    // An account that signs in after the old values were handed out starts empty.
    data.set(MOVED_KEY, '1');
    await page.as('uid-a');
    expect(page.seen.value).toEqual([]);
    await page.as(null);
    expect(page.seen.value).toEqual(['changed']);
  });

  it('starts from the default when storage is blocked or holds something unreadable', async () => {
    data.set(KEY, '{not json');
    const page = mount(KEY);
    await page.as(null);
    expect(page.seen.value).toEqual([]);
    vi.stubGlobal('localStorage', undefined);
    await page.as('uid-a');
    await page.set(['still works']);
    expect(page.seen.value).toEqual(['still works']);
  });

  it('opens a career guide as a roadmap for the student who asked', () => {
    const guide = { steps: [], provider: 'grok', sample: false } as unknown as Parameters<typeof openAsRoadmap>[1];
    openAsRoadmap('Nurse', guide, 'uid-a');
    expect(saved(userKey(GUIDES_KEY, 'uid-a'))).toEqual({ Nurse: guide });
    expect(saved(userKey('bearrok.roadmap.career', 'uid-a'))).toBe('custom:Nurse');
    expect([...data.keys()].filter((key) => !key.endsWith('.uid-a'))).toEqual([]);
  });

  it('keeps the notification switch and what was announced per student', () => {
    data.set(userKey('bearrok.notify.enabled', 'uid-a'), 'true');
    saveSent(['deadline-x@due-today'], 'uid-a');
    expect([notifyEnabled('uid-a'), notifyEnabled('uid-b'), notifyEnabled(null)]).toEqual([true, false, false]);
    expect([loadSent('uid-a'), loadSent('uid-b'), loadSent(null)]).toEqual([['deadline-x@due-today'], [], []]);
  });
});

describe('values saved before they were kept per student', () => {
  const old = { [KEY]: '["old"]', 'bearrok.roadmap.notes': '{"s":"note"}', 'bearrok.applications.notes.opp-1': '"mine"', 'bearrok.discover.answers': '{}' };
  const elsewhere = { 'bearrok.dashboard.v3': '{}', 'bearrok.settings': '{}', 'bearrok.discover.asker': '"id"', 'bearrok.roadmap.written': '{}', 'other.site': '1' };

  it('are there when that student opens the page, and gone for the next one', async () => {
    data.set(KEY, JSON.stringify(['old']));
    const page = mount(KEY);
    await page.as('uid-a');
    expect(page.seen.value).toEqual(['old']);
    await page.as('uid-b');
    expect(page.seen.value).toEqual([]);
  });

  it('go to the first student who signs in, once', () => {
    data = new Map(Object.entries({ ...old, ...elsewhere }));
    moveSharedValues('uid-a');
    for (const [key, value] of Object.entries(old)) {
      expect(data.get(userKey(key, 'uid-a')), key).toBe(value);
      expect(data.has(key), key).toBe(false);
    }
    for (const [key, value] of Object.entries(elsewhere)) expect(data.get(key), key).toBe(value);

    // What a guest saves later stays the guest's, whoever signs in next.
    data.set(KEY, '["guest"]');
    moveSharedValues('uid-b');
    moveSharedValues('uid-a');
    expect(data.has(userKey(KEY, 'uid-b'))).toBe(false);
    expect(data.get(userKey(KEY, 'uid-a'))).toBe('["old"]');
    expect(data.get(KEY)).toBe('["guest"]');
  });

  it('are not moved again after the device is cleared', () => {
    moveSharedValues('uid-a');
    clearDemoStorage(localStorage);
    data.set(KEY, '["guest"]');
    moveSharedValues('uid-b');
    expect(data.has(userKey(KEY, 'uid-b'))).toBe(false);
  });

  it('are left alone when storage cannot be used', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => moveSharedValues('uid-a')).not.toThrow();
    expect(() => clearUserKeys('uid-a')).not.toThrow();
  });
});

it("removes one student's values and nobody else's", () => {
  const kept = [KEY, userKey(KEY, 'uid-b'), 'bearrok.settings', 'other.uid-a'];
  for (const key of [...kept, userKey(KEY, 'uid-a'), userKey('bearrok.roadmap.notes', 'uid-a')]) data.set(key, '1');
  clearUserKeys('uid-a');
  expect([...data.keys()]).toEqual(kept);
});
