import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { initialState, opportunities } from '../data/sample.ts';
import { userKey } from '../lib/localKeys.ts';
import { ENABLED_KEY, loadSent } from '../lib/notify/browser.ts';
import { DeadlineNotifier } from './DeadlineNotifier.tsx';

const now = vi.hoisted(() => ({ uid: null as string | null, state: null as unknown, list: [] as unknown[] }));
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => (now.uid ? { status: 'signedIn', user: { uid: now.uid } } : { status: 'signedOut', user: null }) }));
vi.mock('../state/live.tsx', () => ({ useLive: () => ({ opportunities: now.list, savedCards: now.list }) }));
vi.mock('../state/StoreProvider.tsx', () => ({ useStore: () => ({ state: now.state }) }));
vi.mock('react-router', () => ({ useNavigate: () => navigate }));
const navigate = () => {};

let shown: string[];
let listeners: Map<string, (event: unknown) => void>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 25, 9) });
  const tonight = { ...opportunities[0]!, id: 'tonight', deadline: new Date(2027, 0, 25, 20).toISOString(), startTime: null };
  now.list = [tonight];
  now.state = { ...initialState, saved: [], applications: { [tonight.id]: { status: 'to_apply', drafts: {}, materialsDone: [] } }, extraSteps: [], doneSteps: [] };
  shown = [];
  listeners = new Map();
  const data = new Map<string, string>();
  class Notification {
    static permission = 'granted';
    constructor(title: string) {
      shown.push(title);
    }
  }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('Notification', Notification);
  vi.stubGlobal('window', {
    HTMLIFrameElement: class {},
    Notification,
    setInterval: () => 0,
    clearInterval() {},
    addEventListener: (name: string, run: (event: unknown) => void) => void listeners.set(name, run),
    removeEventListener: (name: string) => void listeners.delete(name),
  });
  vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("follows the signed-in student's own switch and list of what was announced", async () => {
  const root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { nodeType: 9, addEventListener() {}, defaultView: null } } as unknown as Element);
  const as = (uid: string | null) => {
    now.uid = uid;
    return act(async () => root.render(createElement(DeadlineNotifier)));
  };
  localStorage.setItem(userKey(ENABLED_KEY, 'uid-a'), 'true');

  // Another student's switch is on; this one never turned it on.
  await as('uid-b');
  expect(shown).toEqual([]);
  await as('uid-a');
  expect(shown).toHaveLength(1);
  expect(loadSent('uid-a')).toEqual(['deadline-tonight@due-today']);
  expect(loadSent('uid-b')).toEqual([]);

  // The switch is turned on in another window: only the signed-in student's own one counts.
  await as('uid-b');
  localStorage.setItem(userKey(ENABLED_KEY, 'uid-b'), 'true');
  listeners.get('storage')!({ key: userKey(ENABLED_KEY, 'uid-a') });
  expect(shown).toHaveLength(1);
  listeners.get('storage')!({ key: userKey(ENABLED_KEY, 'uid-b') });
  expect(shown).toHaveLength(2);

  // What the first student was already told is not told again.
  await as('uid-a');
  expect(shown).toHaveLength(2);
});
