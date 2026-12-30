import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applicationInfo, initialState, opportunities } from '../data/sample.ts';
import { explain, rankFeedDetailed } from '../state/ranking.ts';
import type { AppState } from '../state/store.ts';
import type { Opportunity } from '../types.ts';
import { googleCalendarUrl, icsFile, remindersFor } from './applications.ts';
import { readinessOf } from './apps/readiness.ts';
import { calendarItems, dayKey } from './calendar.ts';
import { dueNotifications, nextUpcoming } from './notify/plan.ts';
import { buildOpportunityRoadmap } from './roadmap.ts';
import { coachLine } from './roadmapMatch.ts';
import { careerJourney } from './roadmapx/journey.ts';
import { daysUntil, deadlineAt, dueLabel, shortDate } from './time.ts';
import { calendarDaysUntil, candidateActions, closingThisWeek } from './today/today.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const base = opportunities.find((o) => o.id === 'opp-northwind-swe')!;
const due = (deadline: string | null): Opportunity => ({ ...base, deadline });
const blank: AppState = { ...initialState, saved: [], liked: [], opened: [], dismissed: [], applications: {}, doneSteps: [], extraSteps: [], goalId: 'path-swe' };
const applying: AppState = { ...blank, applications: { [base.id]: { status: 'applying', drafts: {}, materialsDone: [] } } };
/** A local time on a January 2027 day, in whichever zone the test runs. */
const jan = (day: number, hour = 9, minute = 0) => new Date(2027, 0, day, hour, minute).getTime();

const startZone = process.env.TZ;
afterEach(() => {
  if (startZone === undefined) delete process.env.TZ;
  else process.env.TZ = startZone;
});

// West of UTC a bare date read as UTC falls on the day before; east of it the day is right but
// closes hours early. Both have to hold.
describe.each(['America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Auckland'])('a deadline given only as a date, in %s', (zone) => {
  beforeEach(() => {
    process.env.TZ = zone;
  });
  const DATE = '2027-01-25';

  it('runs in the zone it names', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
  });

  it('is the end of that local day', () => {
    expect(deadlineAt(DATE).getTime()).toBe(new Date(2027, 0, 25, 23, 59, 59).getTime());
  });

  it('is shown on its own day everywhere', () => {
    expect(shortDate(DATE)).toBe('Jan 25');
    expect(dayKey(DATE)).toBe(DATE);
    expect(new URL(googleCalendarUrl(due(DATE))!).searchParams.get('dates')).toBe('20270125/20270126');
    expect(icsFile(due(DATE))).toContain('DTSTART;VALUE=DATE:20270125');
    const item = calendarItems({ ...blank, saved: [base.id] }, jan(20), [due(DATE)]).find((i) => i.kind === 'deadline')!;
    expect(item.day).toBe(DATE);
    const map = JSON.stringify(careerJourney(blank, jan(20), [], 'path-swe', opportunities.map((o) => ({ ...o, deadline: DATE }))));
    expect(map).toContain('It closes January 25.');
    expect(map).not.toContain('It closes January 24.');
  });

  it('keeps the posting in the feed until that day ends', () => {
    const shown = (now: number) => rankFeedDetailed([due(DATE)], blank, now).length;
    expect(shown(jan(24, 16, 30))).toBe(1);
    expect(shown(jan(25, 23, 30))).toBe(1);
    expect(shown(jan(26, 0, 1))).toBe(0);
  });

  it('is closing soon in the feed from seven days before that day ends', () => {
    const soon = (now: number) => rankFeedDetailed([due(DATE)], blank, now)[0]!.signals.includes('closing');
    expect(soon(jan(18, 23))).toBe(false);
    expect(soon(jan(19, 1))).toBe(true);
  });

  it('counts the day before, the day itself and the day after', () => {
    for (const [now, days, label, today] of [
      [jan(24, 8), 1, 'Due tomorrow', 1],
      [jan(24, 23, 30), 1, 'Due tomorrow', 1],
      [jan(25, 0, 30), 0, 'Due today', 0],
      [jan(25, 23, 30), 0, 'Due today', 0],
      [jan(26, 0, 1), -1, 'Closed', -1],
      [jan(28, 9), -3, 'Closed', -3],
    ] as const) {
      expect(daysUntil(DATE, now)).toBe(days);
      expect(dueLabel(DATE, now)).toBe(label);
      expect(calendarDaysUntil(DATE, now)).toBe(today);
      expect(readinessOf(due(DATE), applying.applications[base.id]!, undefined, now).daysLeft).toBe(days);
    }
    expect(closingThisWeek(blank, [due(DATE)], jan(25, 20)).map((c) => c.daysLeft)).toEqual([0]);
  });

  it('is announced on the day, and is not offered once it is over', () => {
    const items = calendarItems(applying, jan(25, 9), [due(DATE)]).filter((i) => i.kind === 'deadline');
    expect(dueNotifications(items, jan(25, 20), []).map((n) => n.key)).toEqual([`deadline-${base.id}@due-today`]);
    expect(nextUpcoming(items, jan(25, 20))?.body).toContain('today');
    expect(nextUpcoming(items, jan(26, 9))).toBeNull();
  });

  it('sets reminders on the right days', () => {
    const days = remindersFor('to_apply', DATE, jan(1)).map((r) => dayKey(r.at));
    expect(days).toEqual(['2027-01-18', '2027-01-23', '2027-01-25']);
  });
});

describe('a deadline with a time of day', () => {
  it.each(['America/Los_Angeles', 'Asia/Tokyo'])('stays at the moment it names, in %s', (zone) => {
    process.env.TZ = zone;
    for (const iso of ['2027-01-25T20:00:00.000Z', '2027-01-25T12:00:00-08:00', '2027-01-25T12:00:00']) {
      expect(deadlineAt(iso).getTime()).toBe(new Date(iso).getTime());
      expect(rankFeedDetailed([due(iso)], blank, new Date(iso).getTime() - 1)).toHaveLength(1);
      expect(rankFeedDetailed([due(iso)], blank, new Date(iso).getTime() + 1)).toHaveLength(0);
    }
  });

  it('says today until it closes and closed after that', () => {
    const tonight = new Date(2027, 0, 25, 23, 59).toISOString();
    const noon = new Date(2027, 0, 25, 12).toISOString();
    expect(dueLabel(tonight, jan(25, 8))).toBe('Due today');
    expect(dueLabel(tonight, jan(24, 8))).toBe('Due tomorrow');
    expect(dueLabel(tonight, jan(26, 9))).toBe('Closed');
    expect(dueLabel(noon, jan(25, 11))).toBe('Due today');
    expect(dueLabel(noon, jan(25, 17))).toBe('Closed');
    expect(dueLabel(noon, jan(24, 17))).toBe('Due tomorrow');
    expect(dueLabel(noon, jan(20, 17))).toBe('5 days left');
    expect(dueLabel(noon, jan(1))).toBe('Due Jan 25');
  });

  it('does not advise sending an application that has closed', () => {
    const noon = new Date(2027, 0, 25, 12).toISOString();
    const nextAt = (now: number) => readinessOf(due(noon), applying.applications[base.id]!, undefined, now).next.kind;
    expect(nextAt(jan(25, 11))).toBe('submit');
    expect(nextAt(jan(25, 17))).toBe('closed');
  });

  it('leaves the Today page once it has closed, even on the same day', () => {
    const noon = due(new Date(2027, 0, 25, 12).toISOString());
    const saved = { ...blank, saved: [base.id] };
    const listed = (now: number) => [closingThisWeek(saved, [noon], now).length, candidateActions(saved, [noon], now).filter((a) => a.source === 'deadline').length];
    expect(listed(jan(25, 11))).toEqual([1, 1]);
    expect(listed(jan(25, 17))).toEqual([0, 0]);
  });

  it('gives the closing reason by the calendar', () => {
    const tonight = due(new Date(2027, 0, 25, 23, 59).toISOString());
    const reason = (now: number) => {
      const ranked = rankFeedDetailed([tonight], blank, now)[0]!;
      return explain(ranked, blank, [tonight], now).find((r) => r.kind === 'closing')!.text;
    };
    expect(reason(jan(25, 8))).toBe('It closes today');
    expect(reason(jan(24, 8))).toBe('It closes tomorrow');
    expect(reason(jan(22, 8))).toBe('It closes in 3 days');
  });
});

describe('days on which the clocks change', () => {
  beforeEach(() => {
    process.env.TZ = 'America/Los_Angeles';
  });

  it.each([
    ['the clocks go forward', '2027-03-13', '2027-03-14', '2027-03-15'],
    ['the clocks go back', '2027-11-06', '2027-11-07', '2027-11-08'],
  ])('counts one day at a time when %s', (_, before, on, after) => {
    const morning = (day: string) => new Date(`${day}T00:30:00`).getTime();
    const night = (day: string) => new Date(`${day}T23:30:00`).getTime();
    for (const at of [morning, night]) {
      expect(daysUntil(on, at(before))).toBe(1);
      expect(daysUntil(on, at(on))).toBe(0);
      expect(daysUntil(after, at(on))).toBe(1);
      expect(daysUntil(after, at(before))).toBe(2);
      expect(dueLabel(on, at(after))).toBe('Closed');
    }
    expect(dayKey(on)).toBe(on);
  });

  it('keeps reminders and steps on their calendar day when the clocks change in between', () => {
    expect(remindersFor('to_apply', '2027-11-10', jan(1)).map((r) => dayKey(r.at))).toEqual(['2027-11-03', '2027-11-08', '2027-11-10']);
    const steps = buildOpportunityRoadmap(due('2027-11-10'), applicationInfo[base.id], [], jan(1));
    expect(dayKey(steps.find((s) => s.id.endsWith(':read'))!.due!)).toBe('2027-10-27');
    expect(dayKey(steps.find((s) => s.id.endsWith(':submit'))!.due!)).toBe('2027-11-09');
  });
});

describe('deadlines that are not dates', () => {
  it('leaves "rolling" and a missing deadline as they were', () => {
    expect(deadlineAt('rolling').getTime()).toBeNaN();
    expect(deadlineAt('').getTime()).toBeNaN();
    expect(daysUntil('rolling')).toBeNaN();
    expect(rankFeedDetailed([due('rolling')], blank)).toHaveLength(0);
    expect(rankFeedDetailed([due(null), due('')], blank)).toHaveLength(2);
    expect(remindersFor('to_apply', null)).toEqual([]);
    expect(remindersFor('to_apply', '')).toEqual([]);
    expect(googleCalendarUrl(due(''))).toBeNull();
    expect(readinessOf(due(''), applying.applications[base.id]!, undefined).daysLeft).toBeNull();
    expect(buildOpportunityRoadmap({ ...due(null), startTime: null }, undefined, []).every((s) => s.due === null)).toBe(true);
  });
});

describe('steps of a posting that has closed', () => {
  const closed = due(new Date(2027, 0, 1, 12).toISOString());
  const dueDays = (now: number) => buildOpportunityRoadmap(closed, applicationInfo[base.id], [], now).map((s) => dayKey(s.due!));

  it('are overdue, and do not move with the day they are looked at', () => {
    const feb1 = new Date(2027, 1, 1, 9).getTime();
    expect(dueDays(feb1).at(-1)).toBe('2026-12-31');
    expect(dueDays(feb1 + DAY)).toEqual(dueDays(feb1));
    const read = buildOpportunityRoadmap(closed, undefined, [], feb1)[0]!;
    expect(calendarDaysUntil(read.due!, feb1)).toBe(-45);
  });

  it('are still moved up to today while the posting is open, and stay due today all day', () => {
    const now = new Date(2026, 11, 30, 9).getTime();
    const steps = buildOpportunityRoadmap(closed, undefined, [], now);
    expect(dayKey(steps[0]!.due!)).toBe('2026-12-30');
    expect(dueLabel(steps[0]!.due!, now + 8 * HOUR)).toBe('Due today');
    expect(dayKey(steps.at(-1)!.due!)).toBe('2026-12-31');
  });

  it('never put a step after the deadline on its last day', () => {
    const morning = new Date(2027, 0, 1, 9).getTime();
    for (const step of buildOpportunityRoadmap(closed, undefined, [], morning)) {
      expect(new Date(step.due!).getTime()).toBeLessThanOrEqual(new Date(closed.deadline!).getTime());
      expect(dueLabel(step.due!, morning)).toBe('Due today');
    }
  });

  it('are called overdue by the coach', () => {
    const next = { id: 's', kind: 'apply' as const, title: 'Submit', detail: '', opportunityId: null, due: new Date(2026, 11, 31, 12).toISOString() };
    const line = (now: number) => coachLine({ roadmap: { goalId: 'path-swe', goal: 'x', phases: [] } as never, planned: [], extras: [], steps: [next], doneCount: 0, percent: 0, next }, now);
    expect(line(new Date(2027, 1, 1, 9).getTime())).toContain('It is overdue.');
    expect(line(new Date(2026, 11, 31, 9).getTime())).toContain('It is due today.');
  });
});
