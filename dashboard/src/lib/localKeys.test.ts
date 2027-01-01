import { act, createElement, isValidElement, type FunctionComponent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PortalWorkspace } from '../components/applications/portal/PortalWorkspace.tsx';
import { usePortalLoad, type PortalLoad } from '../components/applications/portal/usePortalLoad.ts';
import { openAsRoadmap } from '../components/discover/CareerGuide.tsx';
import { suggest } from '../data/searchSuggestions.ts';
import { initialState } from '../data/sample.ts';
import { Search } from '../pages/Search.tsx';
import { useAiRoadmap } from '../state/aiRoadmap.ts';
import { clearDemoStorage } from '../state/store.ts';
import { StoreProvider } from '../state/StoreProvider.tsx';
import { clearUserKeys, MOVED_KEY, moveSharedValues, userKey } from './localKeys.ts';
import { loadSent, notifyEnabled, saveSent } from './notify/browser.ts';
import { clearPending, keepPending, readPending } from './portal/pending.ts';
import type { PortalTab } from './portal/types.ts';
import { requestKey, roadmapRequest } from './roadmapx/ai.ts';
import { GUIDES_KEY } from './roadmapx/journey.ts';
import { useLocal } from './useLocal.ts';

const account = vi.hoisted(() => ({ uid: null as string | null }));
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => (account.uid ? { status: 'signedIn', user: { uid: account.uid }, backend: 'checking', getToken: async () => null } : { status: 'signedOut', user: null, getToken: async () => null }),
}));
const page = vi.hoisted(() => ({ request: async (_path: string, _init?: RequestInit) => new Response('{}'), shown: null as unknown, write: (_patch: Partial<PortalTab>) => {} }));
vi.mock('../state/live.tsx', async (original) => ({ ...(await original<object>()), useLive: () => ({ request: page.request }) }));
// A page hands over what it would show instead of drawing it.
vi.mock('../components/Page.tsx', async (original) => ({
  ...(await original<object>()),
  Page: ({ children }: { children: unknown }) => {
    page.shown = children;
    return null;
  },
}));
vi.mock('../components/applications/portal/PortalHeader.tsx', () => ({ PortalHeader: () => null }));
vi.mock('../components/applications/portal/TabList.tsx', () => ({ TabList: () => null }));
vi.mock('../components/applications/portal/TabEditor.tsx', () => ({
  TabEditor: ({ onChange }: { onChange: typeof page.write }) => {
    page.write = onChange;
    return null;
  },
}));
vi.mock('../data/searchSuggestions.ts', async (original) => ({ ...(await original<object>()), suggest: vi.fn(() => []) }));

let data: Map<string, string>;
/** Runs before every change to storage, so a test can make one fail or let another tab in. */
let beforeWrite = () => {};
/** How many characters storage holds, keys and values together. */
let limit = Infinity;
const size = () => [...data].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
const saved = (key: string) => (data.has(key) ? (JSON.parse(data.get(key)!) as unknown) : undefined);

/** React's own renderer over pages that show nothing or empty boxes, so only these few members are ever asked for. */
const box = () => ({ nodeType: 1, setAttribute() {}, appendChild() {}, removeChild() {} });
function open(component: FunctionComponent) {
  const root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, appendChild() {}, removeChild() {}, ownerDocument: { nodeType: 9, addEventListener() {}, defaultView: null, createElement: box } } as unknown as Element);
  return {
    as: (uid: string | null) => {
      account.uid = uid;
      return act(async () => root.render(createElement(StoreProvider, null, createElement(component))));
    },
    leave: () => act(async () => root.unmount()),
  };
}

function mount(key: string) {
  const seen: { value: string[]; set: (next: string[] | ((now: string[]) => string[])) => void } = { value: [], set: () => {} };
  function Page() {
    [seen.value, seen.set] = useLocal<string[]>(key, []);
    return null;
  }
  return { ...open(Page), seen, set: (next: string[] | ((now: string[]) => string[])) => act(async () => seen.set(next)) };
}

beforeEach(() => {
  data = new Map();
  beforeWrite = () => {};
  limit = Infinity;
  account.uid = null;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {} });
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }));
  vi.stubGlobal('localStorage', {
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      beforeWrite();
      if (size() - (data.has(key) ? key.length + data.get(key)!.length : 0) + key.length + value.length > limit) throw new Error('QuotaExceededError');
      data.set(key, value);
    },
    removeItem: (key: string) => {
      beforeWrite();
      data.delete(key);
    },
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

describe('answers not yet saved to the account', () => {
  const tab = (body: string): PortalTab => ({ id: 't1', kind: 'note', title: 'Note', prompt: '', wordLimit: null, body, files: [], source: 'student', done: false, updatedAt: '' });

  it('are read, cleared and deleted for the student who wrote them', () => {
    keepPending('opp-1', [tab("A's essay")], 'uid-a');
    expect([readPending('opp-1', 'uid-b'), readPending('opp-1', null)]).toEqual([null, null]);
    keepPending('opp-1', [tab("B's essay")], 'uid-b');
    clearPending('opp-1', [tab("A's essay")], 'uid-b');
    clearPending('opp-1', [tab("B's essay")], 'uid-b');
    expect([readPending('opp-1', 'uid-b'), readPending('opp-1', 'uid-a')?.[0]?.body]).toEqual([null, "A's essay"]);
    clearUserKeys('uid-a');
    expect(data.size).toBe(0);
  });

  it('are put back for that student only, also when the account changes under an open application', async () => {
    page.request = async () => new Response(JSON.stringify({ application: { title: 'Lab' }, portal: { tabs: [tab(`${account.uid} from the account`)], drafted: null } }));
    const seen: [string | null, PortalLoad][] = [];
    const Shown: FunctionComponent<{ load: PortalLoad }> = ({ load }) => {
      seen.push([account.uid, load]);
      return null;
    };
    const portal = open(() => createElement(Shown, { load: usePortalLoad('opp-1').load }));
    const last = () => {
      const load = seen.at(-1)![1];
      return load.state === 'ready' ? [load.portal.tabs[0]!.body, load.restored] : load.state;
    };
    keepPending('opp-1', [tab("A's essay")], 'uid-a');
    await portal.as('uid-a');
    expect(last()).toEqual(["A's essay", true]);
    await portal.as('uid-b');
    expect(last()).toEqual(['uid-b from the account', false]);
    // Not even for one frame: the workspace sends what it is given to the account at once.
    expect(JSON.stringify(seen.filter(([uid]) => uid === 'uid-b'))).not.toContain("A's essay");
    await portal.leave();
  });

  it('are never sent to the account of the next student', async () => {
    vi.stubGlobal('window', { HTMLIFrameElement: class {}, addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal('document', { addEventListener() {}, removeEventListener() {} });
    const sent: [string | null, string][] = [];
    let reachable = false;
    page.request = async (_path, init) => {
      if (init?.method === 'PUT') sent.push([account.uid, String(init.body)]);
      if (init?.method === 'PUT' && !reachable) return new Response('{}', { status: 503 });
      return new Response(JSON.stringify({ application: { title: 'Lab', status: 'applying' }, portal: { tabs: [tab(`${account.uid} from the account`)], drafted: null } }));
    };
    const visit = async (uid: string) => {
      const portal = open(() => {
        const { load } = usePortalLoad('opp-1');
        return load.state === 'ready' ? createElement(PortalWorkspace, { id: 'opp-1', ...load }) : null;
      });
      await portal.as(uid);
      return portal;
    };
    const first = await visit('uid-a');
    await act(async () => page.write({ body: "A's essay" }));
    await first.leave();
    reachable = true;
    sent.length = 0;
    await (await visit('uid-b')).leave();
    expect(sent).toEqual([]);
    expect(readPending('opp-1', 'uid-a')?.[0]?.body).toBe("A's essay");
    await (await visit('uid-a')).leave();
    expect(sent).toEqual([['uid-a', expect.stringContaining("A's essay")]]);
    expect(readPending('opp-1', 'uid-a')).toBeNull();
  });

  it('from before the change go to the only student this browser has known, or stay for a guest', () => {
    const plain = 'bearrok.portal.pending.opp-1';
    const before = JSON.stringify([tab('no name on it')]);
    const readers = (accounts: string[]) => {
      data = new Map([[plain, before], ...accounts.map((uid): [string, string] => [`bearrok.onboarded.${uid}`, '1'])]);
      moveSharedValues('uid-a');
      moveSharedValues('uid-b');
      return ['uid-a', 'uid-b', null].filter((uid) => readPending('opp-1', uid) !== null);
    };
    expect(readers(['uid-a'])).toEqual(['uid-a']);
    expect(readers(['uid-a', 'uid-b'])).toEqual([null]);
    expect(readers(['uid-b'])).toEqual([null]);
    expect(readers([])).toEqual([null]);
  });
});

describe('a written roadmap', () => {
  const WRITTEN = 'bearrok.roadmap.written';
  // Two new accounts with no profile ask for exactly the same thing.
  const request = roadmapRequest(initialState, 'Nursing', null, []);
  const answer = (summary: string) => ({ roadmap: { summary, phases: [{ steps: [{}] }] }, citations: [], writer: 'cli' });
  let asked: string[];
  /** Set to make the writer take its time. */
  let ready: Promise<void> | undefined;
  /** Every summary shown so far, with the student it was shown to. */
  let shown: [string | null, string | undefined][];
  const visit = () =>
    open(() => {
      const { answer: now } = useAiRoadmap(request);
      return createElement(() => {
        shown.push([account.uid, now?.roadmap.summary]);
        return null;
      });
    });
  const last = () => shown.at(-1)![1];

  beforeEach(() => {
    asked = [];
    ready = undefined;
    shown = [];
    vi.stubGlobal('fetch', async (url: string) => {
      if (!url.endsWith('/roadmap')) return new Response('{}', { status: 503 });
      const uid = String(account.uid);
      asked.push(uid);
      await ready;
      return new Response(JSON.stringify(answer(`for ${uid}`)));
    });
  });

  it('is shown to the student it was written for, and kept and deleted with their account', async () => {
    const page = visit();
    await page.as('uid-a');
    expect(last()).toBe('for uid-a');
    await page.as('uid-b');
    expect(last()).toBe('for uid-b');
    expect(shown).not.toContainEqual(['uid-b', 'for uid-a']);
    await page.as('uid-a');
    expect([last(), asked]).toEqual(['for uid-a', ['uid-a', 'uid-b']]);
    await page.leave();
    clearUserKeys('uid-a');
    expect([...data.keys()].filter((key) => key.startsWith(WRITTEN))).toEqual([userKey(WRITTEN, 'uid-b')]);
  });

  it('is not shared while it is still being written', async () => {
    let finish = () => {};
    ready = new Promise((resolve) => (finish = resolve));
    const page = visit();
    await page.as('uid-a');
    await page.as('uid-b');
    expect(asked).toEqual(['uid-a', 'uid-b']);
    await act(async () => finish());
    expect(last()).toBe('for uid-b');
    expect(shown).not.toContainEqual(['uid-b', 'for uid-a']);
    const kept = (uid: string) => Object.values(saved(userKey(WRITTEN, uid)) as object).map((one: ReturnType<typeof answer>) => one.roadmap.summary);
    expect([kept('uid-a'), kept('uid-b')]).toEqual([['for uid-a'], ['for uid-b']]);
    await page.leave();
  });

  it('from before the change is used by the only student this browser has known, and by nobody else', async () => {
    const before = JSON.stringify({ [requestKey(request)]: answer('from before') });
    const seenBy = async (known: string[], uid: string) => {
      data = new Map([[WRITTEN, before], ...known.map((one): [string, string] => [`bearrok.onboarded.${one}`, '1'])]);
      const page = visit();
      await page.as(uid);
      await page.leave();
      return last();
    };
    expect(await seenBy(['uid-a'], 'uid-a')).toBe('from before');
    expect(asked).toEqual([]);
    expect(await seenBy(['uid-a', 'uid-b'], 'uid-a')).toBe('for uid-a');
    expect(await seenBy(['uid-a'], 'uid-b')).toBe('for uid-b');
    expect(data.get(WRITTEN)).toBe(before);
  });
});

it("does not show one student the other's last search", { timeout: 120_000 }, async () => {
  const find = (node: ReactNode, type: string): Record<string, (event: object) => void> | null => {
    if (Array.isArray(node)) return node.reduce((found, child) => found ?? find(child, type), null);
    if (!isValidElement<{ children?: ReactNode }>(node)) return null;
    return node.type === type ? (node.props as never) : find(node.props.children, type);
  };
  const query = () => vi.mocked(suggest).mock.lastCall![0];
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ results: [], contextParts: [], ai: false })));
  const visit = async (uid: string | null) => {
    const search = open(Search);
    await search.as(uid);
    return search;
  };
  const first = await visit('uid-a');
  await act(async () => find(page.shown as ReactNode, 'input')!.onChange!({ target: { value: "A's search" } }));
  await act(async () => find(page.shown as ReactNode, 'form')!.onSubmit!({ preventDefault() {} }));
  await first.leave();
  const back = await visit('uid-a');
  expect(query()).toBe("A's search");
  await back.as('uid-b');
  expect(query()).toBe('');
  await back.leave();

  const again = await visit('uid-a');
  await act(async () => find(page.shown as ReactNode, 'input')!.onChange!({ target: { value: "A's search" } }));
  await act(async () => find(page.shown as ReactNode, 'form')!.onSubmit!({ preventDefault() {} }));
  await again.leave();
  const next = await visit('uid-b');
  expect(query()).toBe('');
  await next.leave();
});

describe('values saved before they were kept per student', () => {
  const old = { [KEY]: '["old"]', 'bearrok.roadmap.notes': '{"s":"note"}', 'bearrok.applications.notes.opp-1': '"mine"', 'bearrok.discover.answers': '{}', 'bearrok.search.recent': '[]', 'bearrok.portal.pending.opp-1': '[]', 'bearrok.roadmap.written': '{}' };
  const elsewhere = { 'bearrok.dashboard.v3': '{}', 'bearrok.settings': '{}', 'bearrok.discover.asker': '"id"', 'other.site': '1' };

  it('are there when that student opens the page, and gone for the next one', async () => {
    data.set('bearrok.onboarded.uid-a', '1');
    data.set(KEY, JSON.stringify(['old']));
    const page = mount(KEY);
    await page.as('uid-a');
    expect(page.seen.value).toEqual(['old']);
    await page.as('uid-b');
    expect(page.seen.value).toEqual([]);
  });

  it.each(['bearrok.dashboard.v3.uid-a', 'bearrok.onboarded.uid-a'])('go to the only student this browser has known, once, by %s', (known) => {
    data = new Map(Object.entries({ ...old, ...elsewhere, [known]: '1' }));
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

  it('stay where they are, in nobody\'s account, when another student used this browser', async () => {
    const before = { ...old, ...elsewhere, 'bearrok.dashboard.v3.uid-a': '{}', 'bearrok.onboarded.uid-a': '1' };
    data = new Map(Object.entries(before));
    // What the Calendar page shows, and sends to the signed-in student's Google Calendar, is this value.
    const page = mount(KEY);
    await page.as('uid-b');
    expect(page.seen.value).toEqual([]);
    for (const [key, value] of Object.entries(before)) expect(data.get(key), key).toBe(value);

    // The first student's account does not take them either, not even once the other one is deleted.
    await page.as('uid-a');
    expect(page.seen.value).toEqual([]);
    clearUserKeys('uid-b');
    localStorage.removeItem('bearrok.onboarded.uid-b');
    moveSharedValues('uid-a');
    for (const [key, value] of Object.entries(old)) expect(data.get(key), key).toBe(value);
  });

  it('stay where they are when two students used this browser, whoever signs in first', () => {
    data = new Map(Object.entries({ ...old, 'bearrok.dashboard.v3.uid-a': '{}', 'bearrok.dashboard.v3.uid-b': '{}' }));
    moveSharedValues('uid-a');
    moveSharedValues('uid-b');
    for (const [key, value] of Object.entries(old)) expect(data.get(key), key).toBe(value);
    expect(data.has(userKey(KEY, 'uid-a')) || data.has(userKey(KEY, 'uid-b'))).toBe(false);
  });

  it('stay where they are when no student has signed in on this browser before', () => {
    data = new Map(Object.entries({ ...old, ...elsewhere }));
    moveSharedValues('uid-a');
    data.set('bearrok.dashboard.v3.uid-a', '{}');
    moveSharedValues('uid-a');
    for (const [key, value] of Object.entries(old)) expect(data.get(key), key).toBe(value);
    expect([...data.keys()].filter((key) => key.endsWith('.uid-a'))).toEqual(['bearrok.dashboard.v3.uid-a']);
  });

  describe('when the move is cut short', () => {
    const before = { ...old, ...elsewhere, 'bearrok.onboarded.uid-a': '1' };
    const moved = { ...Object.fromEntries(Object.entries(old).map(([key, value]) => [userKey(key, 'uid-a'), value])), ...elsewhere, 'bearrok.onboarded.uid-a': '1', [MOVED_KEY]: '1' };
    /** Starts from the old values and runs `then` just before the given change to storage. */
    const interruptAt = (change: number, then: () => void) => {
      data = new Map(Object.entries(before));
      let n = 0;
      beforeWrite = () => {
        if (++n === change) then();
      };
      moveSharedValues('uid-a');
      beforeWrite = () => {};
    };
    const full = () => {
      throw new Error('QuotaExceededError');
    };
    // The mark, a removal and a copy for each value, and the mark again.
    const changes = Array.from({ length: 2 + 2 * Object.keys(old).length }, (_, i) => i + 1);

    it('loses nothing and is finished at the next sign-in', () => {
      for (const change of changes) {
        interruptAt(change, full);
        for (const [key, value] of Object.entries(old)) expect([data.get(key), data.get(userKey(key, 'uid-a'))], `${key}, change ${change}`).toContain(value);
        moveSharedValues('uid-a');
        expect(Object.fromEntries(data), `change ${change}`).toEqual(moved);
      }
    });

    it('is never hidden behind an empty page when storage is full', async () => {
      const value = JSON.stringify(['x'.repeat(500)]);
      for (let room = 0; room <= 700; room += 10) {
        data = new Map(Object.entries({ ...before, [KEY]: value }));
        limit = size() + room;
        const calendar = mount(KEY);
        await calendar.as('uid-a');
        await calendar.leave();
        expect([data.get(userKey(KEY, 'uid-a')) ?? data.get(KEY), room], 'after the visit').toEqual([value, room]);
      }
    });

    it('is not taken over by another student who signs in before it is finished', () => {
      const others = { 'bearrok.onboarded.uid-b': '1', [userKey(KEY, 'uid-b')]: '["B"]' };
      // Without even the first mark nothing has been given to anyone, and now two students are known.
      for (const change of changes) {
        interruptAt(change, full);
        moveSharedValues('uid-b');
        expect([...data.keys()].filter((key) => key.includes('uid-b')), `change ${change}`).toEqual([]);
        for (const [key, value] of Object.entries(others)) data.set(key, value);
        moveSharedValues('uid-a');
        expect(Object.fromEntries(data), `change ${change}`).toEqual({ ...(change === 1 ? before : moved), ...others, [MOVED_KEY]: '1' });
      }
    });

    it('comes out the same when another tab moves them at the same time', () => {
      for (const change of changes) {
        interruptAt(change, () => moveSharedValues('uid-a'));
        expect(Object.fromEntries(data), `before change ${change}`).toEqual(moved);
      }
    });

    it('puts nothing back when another tab clears the device at the same time', () => {
      interruptAt(2, () => data.clear());
      expect([...data.values()]).not.toContain(null);
    });

    it('does not replace what the student has saved since', () => {
      interruptAt(2, full);
      data.set(userKey(KEY, 'uid-a'), '["newer"]');
      moveSharedValues('uid-a');
      expect(data.get(userKey(KEY, 'uid-a'))).toBe('["newer"]');
      expect(data.get(KEY)).toBe('["old"]');
    });
  });

  it('are not moved again after the device is cleared', () => {
    data.set('bearrok.onboarded.uid-a', '1');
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
