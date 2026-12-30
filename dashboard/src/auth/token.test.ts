import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthProvider.tsx';

const firebase = vi.hoisted(() => ({ auth: { currentUser: null as unknown }, change: (_user: unknown) => {}, refuse: false, settled: async () => {} }));
vi.mock('./firebase.ts', () => ({ API_URL: 'http://backend.test', auth: firebase.auth }));
vi.mock('firebase/auth', async (original) => ({
  ...(await original<object>()),
  // As in Firebase, everyone hears that the student is signed out before the deletion settles.
  deleteUser: async () => {
    if (firebase.refuse) throw new Error('auth/requires-recent-login');
    firebase.auth.currentUser = null;
    firebase.change(null);
    await firebase.settled();
  },
  onAuthStateChanged: (_auth: unknown, change: (user: unknown) => void) => {
    firebase.change = change;
    return () => {};
  },
}));

// A page closed by a change of account sends its last edits after the next student is signed in.
it('keeps what a page still sends under the account it was opened for', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {} });
  vi.stubGlobal('localStorage', { length: 0, removeItem() {} });
  vi.stubGlobal('fetch', async () => new Response('{}'));
  const root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { nodeType: 9, addEventListener() {}, defaultView: null } } as unknown as Element);
  let auth!: ReturnType<typeof useAuth>;
  const Page = () => {
    auth = useAuth();
    return null;
  };
  await act(async () => root.render(createElement(AuthProvider, null, createElement(Page))));
  const signIn = (uid: string | null) =>
    act(async () => {
      firebase.auth.currentUser = uid && { uid, getIdToken: async () => `token of ${uid}` };
      firebase.change(firebase.auth.currentUser);
    });
  const guest = auth;
  await signIn('uid-a');
  const first = auth;
  await signIn('uid-b');
  expect([await guest.getToken(), await first.getToken(), await auth.getToken()]).toEqual([null, 'token of uid-a', 'token of uid-b']);
  // Signing in again as the same student is not announced, and the older sign-in may have ended.
  firebase.auth.currentUser = { uid: 'uid-b', getIdToken: async () => 'newer token of uid-b' };
  expect(await auth.getToken()).toBe('newer token of uid-b');

  // Not once the account is deleted, nor while it is being deleted; one Firebase refuses to delete keeps its token.
  const leftover = auth;
  firebase.refuse = true;
  await expect(auth.deleteAccount()).rejects.toThrow('auth/requires-recent-login');
  await signIn('uid-c');
  expect(await leftover.getToken()).toBe('token of uid-b');
  await signIn('uid-b');
  const during: (string | null)[] = [];
  firebase.refuse = false;
  firebase.settled = async () => void during.push(await leftover.getToken());
  await act(() => auth.deleteAccount());
  expect([...during, await leftover.getToken()]).toEqual([null, null]);
  await signIn('uid-c');
  expect([await leftover.getToken(), await first.getToken(), await auth.getToken()]).toEqual([null, 'token of uid-a', 'token of uid-c']);
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});
