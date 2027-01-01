// Edits not yet saved to the account, kept on this computer until they are. Typing and then
// reloading, closing the window, or leaving while the account cannot be reached would otherwise
// lose them; the portal and the View all page put them back over what the account has. Each student's
// are kept apart: two can share a browser, and the same posting has the same id for both.
import { userKey } from '../localKeys.ts';
import type { PortalTab } from './types.ts';

const key = (id: string, uid: string | null) => userKey(`bearrok.portal.pending.${id}`, uid);

export function keepPending(id: string, tabs: PortalTab[], uid: string | null): void {
  try {
    localStorage.setItem(key(id, uid), JSON.stringify(tabs));
  } catch {
    // Full or blocked: the account save still runs.
  }
}

export function readPending(id: string, uid: string | null): PortalTab[] | null {
  try {
    const raw = localStorage.getItem(key(id, uid));
    const tabs = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(tabs) ? (tabs as PortalTab[]) : null;
  } catch {
    return null;
  }
}

/** Cleared once the account has exactly what is kept here (a newer edit keeps it). */
export function clearPending(id: string, saved: PortalTab[], uid: string | null): void {
  try {
    if (localStorage.getItem(key(id, uid)) === JSON.stringify(saved)) localStorage.removeItem(key(id, uid));
  } catch {
    // Nothing to clear.
  }
}

export function dropPending(id: string, uid: string | null): void {
  try {
    localStorage.removeItem(key(id, uid));
  } catch {
    // Nothing to drop.
  }
}
