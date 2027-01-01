// A piece of page state that survives a reload, kept in its own localStorage key for each account.
// Pages use this for state that belongs to one page only (notes, a chosen view), so the shared
// store stays small.
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider.tsx';
import { userKey } from './localKeys.ts';

/** The signed-in account's id, or null for a guest. */
export function useUserId(): string | null {
  const auth = useAuth();
  return auth.status === 'signedIn' && auth.user ? auth.user.uid : null;
}

function read<T>(key: string, initial: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? initial : (JSON.parse(raw) as T);
  } catch {
    return initial;
  }
}

export function useLocal<T>(name: string, initial: T): [T, (next: T | ((current: T) => T)) => void] {
  const key = userKey(name, useUserId());
  const [stored, setStored] = useState(() => ({ key, value: read(key, initial) }));
  // The key travels with its value, so a value is never saved under another account's key.
  let current = stored;
  if (stored.key !== key) {
    current = { key, value: read(key, initial) };
    setStored(current);
  }
  useEffect(() => {
    try {
      localStorage.setItem(stored.key, JSON.stringify(stored.value));
    } catch {
      // Storage can be full or blocked; the page still works for this session.
    }
  }, [stored]);
  const set = useCallback(
    (next: T | ((current: T) => T)) => setStored((now) => ({ key: now.key, value: typeof next === 'function' ? (next as (current: T) => T)(now.value) : next })),
    [],
  );
  return [current.value, set];
}
