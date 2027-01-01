const DAY = 86_400_000;

/**
 * When a deadline passes. A posting that names only a day (YYYY-MM-DD) is open until that day ends
 * where the student is; `new Date()` would read it as midnight UTC, the evening before in the US.
 */
export function deadlineAt(deadline: string): Date {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(deadline) ? `${deadline}T23:59:59` : deadline);
}

/** Soonest deadline first. No deadline, or one that is not a date, comes last. */
export function compareDeadlines(a: string | null, b: string | null): number {
  const at = (deadline: string | null) => (deadline && deadlineAt(deadline).getTime()) || Infinity;
  return at(a) === at(b) ? 0 : at(a) - at(b);
}

/** The same time of day, a number of calendar days earlier, whatever the clocks do in between. */
export function daysBefore(date: Date, days: number): Date {
  const earlier = new Date(date);
  earlier.setDate(earlier.getDate() - days);
  return earlier;
}

/** Whole calendar days from today to the day of `iso`, in local time. 0 is today. */
export function calendarDaysUntil(iso: string, now = Date.now()): number {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  // Rounded, so a daylight-saving change in between does not shift the count.
  return Math.round((start(deadlineAt(iso)) - start(new Date(now))) / DAY);
}

/** Calendar days until a deadline: 0 on its day while it is still open, negative once it has passed. */
export function daysUntil(iso: string, now = Date.now()): number {
  const days = calendarDaysUntil(iso, now);
  return now > deadlineAt(iso).getTime() ? Math.min(-1, days) : days;
}

/** The browser's time zone, for the backend to write days as they fall for the student. */
export const timeZoneQuery = () => `timeZone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`;

export function relativeTime(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export function shortDate(iso: string): string {
  return deadlineAt(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function dueLabel(iso: string, now = Date.now()): string {
  const days = daysUntil(iso, now);
  if (days < 0) return 'Closed';
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days <= 14) return `${days} days left`;
  return `Due ${shortDate(iso)}`;
}

export function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
