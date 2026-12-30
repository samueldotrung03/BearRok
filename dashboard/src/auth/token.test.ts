import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthProvider.tsx';

const firebase = vi.hoisted(() => ({ auth: { currentUser: null as unknown }, change: (_user: unknown) => {} }));
vi.mock('./firebase.ts', () => ({ API_URL: 'http://backend.test', auth: firebase.auth }));
vi.mock('firebase/auth', async (original) => ({
  ...(await original<object>()),
  onAuthStateChanged: (_auth: unknown, change: (user: unknown) => void) => {
    firebase.change = change;
    return () => {};
  },
}));

// A page closed by a change of account sends its last edits after the next student is signed in.
it('keeps what a page still sends under the account it was opened for', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {} });
  vi.stubGlobal('localStorage', { length: 0 });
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
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});
