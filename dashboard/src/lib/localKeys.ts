// Whose page state is whose. Pages keep small things of their own in localStorage (reminders, notes,
// answers, a chosen view), and two students can share one browser, so each account has its own keys.

/** A guest keeps the plain key; each signed-in account gets its own, as storageKey() in the store does. */
export const userKey = (key: string, uid: string | null): string => (uid ? `${key}.${uid}` : key);

/** Set once the values saved before keys had an account in them have been given to one. */
export const MOVED_KEY = 'bearrok.local.moved';

const PAGE_KEYS = ['bearrok.applications.', 'bearrok.calendar.', 'bearrok.discover.', 'bearrok.notify.', 'bearrok.roadmap.'];
/** Not a page's own state: the guest's id for the agents, and roadmaps kept by what was asked. */
const SHARED_KEYS = ['bearrok.discover.asker', 'bearrok.roadmap.written'];

const allKeys = () => Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter((key) => key !== null);

/**
 * Hands the values saved without an account to the first one that signs in. Nothing in them says
 * whose they are; the student using this browser when the change arrives is the likeliest owner.
 */
export function moveSharedValues(uid: string): void {
  try {
    if (localStorage.getItem(MOVED_KEY) !== null) return;
    for (const key of allKeys()) {
      if (SHARED_KEYS.includes(key) || !PAGE_KEYS.some((start) => key.startsWith(start))) continue;
      localStorage.setItem(userKey(key, uid), localStorage.getItem(key)!);
      localStorage.removeItem(key);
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
