// When a deadline closes and which day it is on. The same rule as the dashboard's lib/time.ts: one
// that names only a day (YYYY-MM-DD) is open until that day ends, and a time closes at its own moment.
import { localDay, zonedInstant } from './agents/autoMode.ts';

/** Whose day it is. The dashboard uses the student's own time zone; the server is not told it, so it uses Berkeley's. */
export const DEADLINE_ZONE = 'America/Los_Angeles';

const NO_ZONE = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/;
const MIDNIGHT_UTC = /T00:00(:00(\.0+)?)?Z$/;

/** Whether a deadline names only a day, and one that exists. */
export function isDay(deadline: string): boolean {
  const at = new Date(deadline);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === deadline;
}

/** The last moment of a deadline. An invalid date when it cannot be read. */
export function deadlineAt(deadline: string): Date {
  if (isDay(deadline)) return new Date(zonedInstant(deadline, '23:59', DEADLINE_ZONE).getTime() + 59_000);
  const at = new Date(deadline);
  const [, day, time] = NO_ZONE.exec(deadline) ?? [];
  // A time with no time zone would be read on the server's own clock.
  return day && time && !Number.isNaN(at.getTime()) ? zonedInstant(day, time, DEADLINE_ZONE) : at;
}

/**
 * The day a deadline is on, YYYY-MM-DD. Midnight UTC is how a day used to be stored, so it keeps the day
 * it was written for. A real time at that moment (4 PM in Berkeley) looks the same.
 */
export function deadlineDay(deadline: string): string {
  return isDay(deadline) || MIDNIGHT_UTC.test(deadline) ? deadline.slice(0, 10) : localDay(deadlineAt(deadline), DEADLINE_ZONE);
}

/** Soonest deadline first. No deadline, or one that cannot be read, comes last. */
export function compareDeadlines(a: string | null | undefined, b: string | null | undefined): number {
  const at = (deadline: string | null | undefined) => (deadline && deadlineAt(deadline).getTime()) || Infinity;
  return at(a) === at(b) ? 0 : at(a) - at(b);
}
