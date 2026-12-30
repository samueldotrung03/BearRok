// Whose page state is whose. Pages keep small things of their own in localStorage (reminders, notes,
// answers, a chosen view), and two students can share one browser, so each account has its own keys.

/** A guest keeps the plain key; each signed-in account gets its own, as storageKey() in the store does. */
export const userKey = (key: string, uid: string | null): string => (uid ? `${key}.${uid}` : key);

/** What became of the values saved before keys had an account in them: the account they are moving to, then '1' for good. */
export const MOVED_KEY = 'bearrok.local.moved';

const PAGE_KEYS = ['bearrok.applications.', 'bearrok.calendar.', 'bearrok.discover.', 'bearrok.notify.', 'bearrok.portal.', 'bearrok.roadmap.', 'bearrok.search.'];
/** Not a page's own state: the guest's id for the agents, and roadmaps kept by what was asked. */
const SHARED_KEYS = ['bearrok.discover.asker', 'bearrok.roadmap.written'];
/** Kept for each account since before the change: its saved state and that it finished sign-up. */
const ACCOUNT_KEYS = ['bearrok.dashboard.v3.', 'bearrok.onboarded.'];

const allKeys = () => Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter((key) => key !== null);

/** The accounts that have signed in on this browser. */
const knownAccounts = () => new Set(allKeys().flatMap((key) => ACCOUNT_KEYS.filter((start) => key.startsWith(start)).map((start) => key.slice(start.length))));

/**
 * Moves the values saved without an account to the one that signs in, but only when it is the only
 * account this browser has known. Nothing in the values says whose they are, so after another
 * account, or none, they stay where they are. That is settled at the first sign-in; a later one
 * only finishes a move that was cut short.
 */
export function moveSharedValues(uid: string): void {
  try {
    const moving = localStorage.getItem(MOVED_KEY);
    if (moving !== null && moving !== uid) return;
    const accounts = knownAccounts();
    if (moving === null && (accounts.size !== 1 || !accounts.has(uid))) {
      localStorage.setItem(MOVED_KEY, '1');
      return;
    }
    localStorage.setItem(MOVED_KEY, uid);
    for (const key of allKeys()) {
      if (SHARED_KEYS.includes(key) || !PAGE_KEYS.some((start) => key.startsWith(start))) continue;
      if ([...accounts].some((account) => key.endsWith(`.${account}`))) continue;
      const value = localStorage.getItem(key);
      if (value === null) continue; // gone since, in another tab
      const own = userKey(key, uid);
      const there = localStorage.getItem(own);
      // Something else there was saved after the move was cut short; then both are kept.
      if (there !== null && there !== value) continue;
      // Removed first, so a full storage has room for the copy, and put back if there still is none.
      localStorage.removeItem(key);
      try {
        localStorage.setItem(own, value);
      } catch (error) {
        localStorage.setItem(key, value);
        throw error;
      }
    }
    localStorage.setItem(MOVED_KEY, '1');
  } catch {
    // Storage can be full or blocked; what is not moved yet is tried again next time.
  }
}

/** Removes everything kept on this device for one account. */
export function clearUserKeys(uid: string): void {
  try {
    for (const key of allKeys()) if (key.startsWith('bearrok.') && key.endsWith(`.${uid}`)) localStorage.removeItem(key);
  } catch {
    // Storage is blocked, so nothing was kept either.
  }
}
