/**
 * Where Tab goes while the Ask BearRok panel is open. Focus wraps at the panel's ends and comes
 * back to it from the page. Returns null when the browser should handle the key: between two
 * controls in the panel, or while another window (such as an opportunity's details) is on top.
 */
export function tabTarget<T>({ items, active, shift, otherWindow }: { items: T[]; /** The focused control, when it is in the panel. */ active: T | null; shift: boolean; otherWindow: boolean }): T | null {
  if (otherWindow) return null;
  const first = items[0] ?? null;
  const last = items[items.length - 1] ?? null;
  if (active === null) return shift ? last : first;
  if (shift) return active === first ? last : null;
  return active === last ? first : null;
}
