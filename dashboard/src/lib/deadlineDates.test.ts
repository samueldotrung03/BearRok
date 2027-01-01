import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applicationInfo, initialState, opportunities } from '../data/sample.ts';
import type { TrackedApplication } from '../state/live.tsx';
import { explain, rankFeedDetailed } from '../state/ranking.ts';
import type { AppState } from '../state/store.ts';
import type { Opportunity } from '../types.ts';
import { googleCalendarUrl, icsFile, remindersFor } from './applications.ts';
import { sortItems } from './apps/board.ts';
import { readinessOf } from './apps/readiness.ts';
import { respond } from './assistant.ts';
import { buildBrief } from './cal/brief.ts';
import { findConflicts, mergeItems } from './cal/items.ts';
import { targetsFrom } from './cal/planner.ts';
import { calendarItems, dayKey } from './calendar.ts';
import { emptyFilters, matches } from './filters.ts';
import { menuBarData } from './menuBar.ts';
import { dueNotifications, nextUpcoming } from './notify/plan.ts';
import { daysLeftLabel, longDate } from './portal/dates.ts';
import { deadlineLabel, sortApplications, type ListApplication } from './portal/list.ts';
import { posterFromFacts } from './poster.ts';
import { buildOpportunityRoadmap, planFor } from './roadmap.ts';
import { coachLine } from './roadmapMatch.ts';
import { buildCoachContext, dueShort, dueWords } from './roadmapx/context.ts';
import { roadmapAsText } from './roadmapx/exportText.ts';
import { activeApplications, careerJourney, destinations } from './roadmapx/journey.ts';
import { groupByWeek } from './roadmapx/timeline.ts';
import { shortDate as searchDate } from './search.ts';
import { spotlight } from './spotlight.ts';
import { daysUntil, deadlineAt, dueLabel, shortDate } from './time.ts';
import { calendarDaysUntil, candidateActions, closingThisWeek } from './today/today.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const base = opportunities.find((o) => o.id === 'opp-northwind-swe')!;
const due = (deadline: string | null): Opportunity => ({ ...base, deadline });
const blank: AppState = { ...initialState, saved: [], liked: [], opened: [], dismissed: [], applications: {}, doneSteps: [], extraSteps: [], goalId: 'path-swe' };
const applying: AppState = { ...blank, applications: { [base.id]: { status: 'applying', drafts: {}, materialsDone: [] } } };
/** The menu bar's line for one posting, which is the same saved or applying, or undefined when it lists none. */
const menuLine = (deadline: string, now: number) => {
  const menu = { signedIn: true, searching: false, ranked: [], postings: [due(deadline)], now };
  const application = { opportunityId: base.id, status: 'applying', deadline } as TrackedApplication;
  const saved = menuBarData({ ...menu, applications: {}, saved: [base.id] }).deadlines[0]?.label;
  expect(menuBarData({ ...menu, applications: { [base.id]: application }, saved: [] }).deadlines[0]?.label).toBe(saved);
  return saved;
};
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

describe.each(['America/Los_Angeles', 'UTC', 'Asia/Ho_Chi_Minh'])('one deadline on every screen, in %s', (zone) => {
  beforeEach(() => {
    process.env.TZ = zone;
  });
  const DATE = '2027-01-25';

  it('has the same day', () => {
    for (const deadline of [DATE, new Date(2027, 0, 25, 23, 59).toISOString(), new Date(2027, 0, 25, 0, 30).toISOString()]) {
      expect(shortDate(deadline)).toBe('Jan 25');
      expect(posterFromFacts(due(deadline)).stats[0]).toEqual({ value: 'Jan 25', label: 'Deadline' });
      expect(longDate(deadline)).toBe('January 25, 2027');
      expect(deadlineLabel(deadline, jan(24, 17))).toMatch(/^Jan 25 /);
      expect(searchDate(deadline, new Date(2027, 0, 24))).toBe('Jan 25');
    }
  });

  it('counts the same days', () => {
    for (const [now, feed, application, menu] of [
      [jan(24, 17), 'Due tomorrow', '1 day left', 'tomorrow'],
      [jan(25, 17), 'Due today', 'Due today', 'today'],
      [jan(25, 23, 30), 'Due today', 'Due today', 'today'],
    ] as const) {
      expect(dueLabel(DATE, now)).toBe(feed);
      expect(daysLeftLabel(DATE, now)).toBe(application);
      expect(deadlineLabel(DATE, now)).toBe(`Jan 25 · ${application.replace('Due', 'due')}`);
      expect(menuLine(DATE, now)).toBe(`${base.title} · ${menu}`);
    }
  });

  it('is the day of an event whose roadmap was started, from its start alone', () => {
    const event: Opportunity = { ...due(null), type: 'event', startTime: DATE };
    const roadmap = (now: number) => {
      vi.useFakeTimers({ toFake: ['Date'], now });
      const ctx = buildCoachContext({ ...blank, extraSteps: [event.id] }, 6, now, [event]);
      vi.useRealTimers();
      return { ctx, go: ctx.steps.find((s) => s.id.endsWith(':attend'))! };
    };
    for (const [now, short, words] of [
      [jan(24, 17), 'Due tomorrow', 'due tomorrow'],
      [jan(25, 9), 'Due today', 'due today'],
      [jan(26, 9), 'Overdue by 1 day', 'overdue by 1 day'],
    ] as const) {
      const { ctx, go } = roadmap(now);
      expect(dueShort(go.due!, now)).toBe(short);
      expect(dueWords(go.due!, now)).toBe(words);
      expect(roadmapAsText(ctx)).toContain(`${go.title} (by Jan 25,`);
    }
    expect(dueShort(DATE, jan(1))).toBe('Due Jan 25');
    const evening = { ...roadmap(jan(24)).go, id: 'evening', due: new Date(2027, 0, 24, 20).toISOString() };
    expect(groupByWeek([roadmap(jan(24)).go, evening], jan(24))[0]!.steps.map((s) => s.id)[0]).toBe('evening');
  });

  it('sorts after everything the day before and passes the same filter as its label', () => {
    const date = { ...due(DATE), id: 'date' };
    const evening = { ...due(new Date(2027, 0, 24, 20).toISOString()), id: 'evening' };
    const morning = { ...due(new Date(2027, 0, 25, 9).toISOString()), id: 'morning' };
    const text = { ...due('Rolling'), id: 'text' };
    const none = { ...due(null), id: 'none' };
    const list = [none, text, date, morning, evening];
    const soonest = ['evening', 'morning', 'date'];
    const rows = list.map((o) => ({ ...o, opportunityId: o.id, progress: { done: 0, total: 0 } })) as unknown as ListApplication[];
    expect(sortApplications(rows, 'soonest').map((a) => a.opportunityId).slice(0, 3)).toEqual(soonest);
    expect(sortItems(list.map((opportunity) => ({ opportunity, score: 0 })), 'deadline').map((i) => i.opportunity.id).slice(0, 3)).toEqual(soonest);
    const applications = Object.fromEntries(list.map((o) => [o.id, { status: 'applying' as const, drafts: {}, materialsDone: [] }]));
    const byId = new Map(list.map((o) => [o.id, o]));
    expect(activeApplications({ ...blank, applications }, byId).map((d) => d.opportunity.id).slice(0, 3)).toEqual(soonest);
    expect(destinations({ ...blank, applications }, list, byId).map((d) => d.opportunity.id).slice(0, 3)).toEqual(soonest);
    const named = list.map((o) => ({ ...o, title: o.id }));
    expect(respond('show my deadlines', { ...blank, saved: [] }, jan(20), named).points).toEqual(soonest.map((id) => expect.stringContaining(`· ${id}`)));

    const week = (now: number) => matches(date, { ...emptyFilters, deadline: 'week' }, { saved: [], liked: [], roadmap: new Set(), now });
    expect([dueLabel(DATE, jan(17, 17)), week(jan(17, 17))]).toEqual(['8 days left', false]);
    expect([dueLabel(DATE, jan(18, 0, 30)), week(jan(18, 0, 30))]).toEqual(['7 days left', true]);
  });

  it('is over everywhere the day after', () => {
    expect(dueLabel(DATE, jan(26, 9))).toBe('Closed');
    expect(daysLeftLabel(DATE, jan(26, 9))).toBe('Closed 1 day ago');
    expect(daysLeftLabel(DATE, jan(28, 9))).toBe('Closed 3 days ago');
    expect(deadlineLabel(DATE, jan(26, 9))).toBe('Jan 25 · closed');
    expect(menuLine(DATE, jan(26, 9))).toBeUndefined();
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

  it('is closed from that moment on every screen, not due today and not a day ago', () => {
    const noon = new Date(2027, 0, 25, 12).toISOString();
    const labels = (now: number) => [dueLabel(noon, now), daysLeftLabel(noon, now), deadlineLabel(noon, now), menuLine(noon, now)];
    expect(labels(jan(25, 11))).toEqual(['Due today', 'Due today', 'Jan 25 · due today', `${base.title} · today`]);
    expect(labels(jan(25, 17))).toEqual(['Closed', 'Closed today', 'Jan 25 · closed', undefined]);
    expect(labels(jan(26, 9))).toEqual(['Closed', 'Closed 1 day ago', 'Jan 25 · closed', undefined]);
  });

  it('is not what a step is measured by: one for an event under way is due today, not closed', () => {
    const event = opportunities.find((o) => o.type === 'event' && o.startTime)!;
    const evening = new Date(event.startTime!).setHours(23, 59, 59, 999);
    const started = { ...blank, extraSteps: [event.id] };
    const plan = planFor(started);
    const go = plan.steps.find((s) => s.due === event.startTime)!;
    expect(spotlight(go.title, started, evening).flatMap((g) => g.items).find((i) => i.id === `step-${go.id}`)!.subtitle).toBe('Due today');
    const last = { ...started, doneSteps: plan.steps.filter((s) => s !== go).map((s) => s.id) };
    expect(respond('how is my roadmap?', last, evening).text).toContain(`Next: ${go.title}, due today.`);
    expect(coachLine({ ...plan, next: go }, evening)).toContain('It is due today.');
  });

  it('is past, not something to do today, on the calendar page once it has closed', () => {
    const closing = (id: string, hour: number): Opportunity => ({ ...due(new Date(2027, 0, 25, hour).toISOString()), id, title: id });
    const found = [closing('morning', 9), closing('evening', 20), closing('night', 23)];
    const state = { ...blank, applications: Object.fromEntries(found.map((o) => [o.id, { status: 'to_apply' as const, drafts: {}, materialsDone: [] }])) };
    const page = (now: number, list = found) => {
      const items = mergeItems(calendarItems(state, now, list), []).filter((item) => item.kind === 'deadline');
      const conflicts = findConflicts(items, now);
      const brief = buildBrief({ today: '2027-01-25', now, name: 'Maya', items, conflicts, plan: null });
      const work = targetsFrom(items, { stepKinds: new Map(), progress: new Map() }, now);
      return { headline: brief.headline, lines: brief.lines.map((l) => l.text), clash: conflicts[0]?.items.map((i) => i.title), work: work.map((t) => t.title) };
    };
    expect(page(jan(25, 8))).toMatchObject({ headline: 'Maya, today has 3 things you have to do.', clash: ['morning', 'evening', 'night'], work: ['morning', 'evening', 'night'] });
    const later = page(jan(25, 17));
    expect(later).toMatchObject({ headline: 'Maya, today has 2 things you have to do.', clash: ['evening', 'night'], work: ['evening', 'night'] });
    expect(later.lines[0]).toBe('Today you have to: "evening" and "night".');
    expect(later.lines).toContainEqual(expect.stringMatching(/^"morning" is past its date/));
    const next = page(jan(25, 17), [found[0]!, { ...found[1]!, deadline: '2027-01-28' }]);
    expect(next.headline).toMatch(/^Nothing is due today, Maya\. "evening" closes .*in 3 days/);
    // The clash of a day gone by stays on that day.
    expect(page(jan(26, 9)).clash).toEqual(['morning', 'evening', 'night']);
  });

  it('is not the next deadline the assistant names once it has closed', () => {
    const noon = due(new Date(2027, 0, 25, 12).toISOString());
    const later = { ...base, id: 'opp-later', title: 'Later posting', deadline: new Date(2027, 0, 28, 12).toISOString() };
    const state = { ...applying, saved: [later.id] };
    const ask = (question: string, now: number) => respond(question, state, now, [noon, later]);
    expect(ask('show my deadlines', jan(25, 11)).text).toBe(`Your next deadline is ${noon.title}, due today.`);
    const after = ask('show my deadlines', jan(25, 17));
    expect(after.text).toBe('Your next deadline is Later posting, 3 days left.');
    expect(after.points!.join()).not.toContain(noon.title);

    const toDo = (now: number) => Number(ask('what should I do this week?', now).text.match(/you have (\d+) thing/)![1]);
    expect(toDo(jan(25, 11)) - toDo(jan(25, 17))).toBe(1);
    const mine = (now: number) => ask('what should I do this week?', now).points!.filter((p) => p.endsWith(`Deadline: ${noon.title}`));
    expect(mine(jan(25, 11))).toEqual([`Jan 25 · Deadline: ${noon.title}`]);
    expect(mine(jan(25, 17))).toEqual([`Overdue · Jan 25 · Deadline: ${noon.title}`]);
    expect(mine(jan(26, 9))).toEqual([`Overdue · Jan 25 · Deadline: ${noon.title}`]);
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
      expect(menuLine(on, at(before))).toBe(`${base.title} · tomorrow`);
      expect(menuLine(after, at(on))).toBe(`${base.title} · tomorrow`);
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

describe('the day of a deadline', () => {
  /** The two that are safe without lib/time.ts. */
  const allowed: Record<string, string[]> = {
    'lib/menuBar.ts': ['new Date(deadline)'], // a number deadlineAt() gave
    'lib/portal/list.ts': ['Date.parse(deadline)'], // only whether it is a date at all
  };

  it('is worked out in one place', () => {
    const src = join(process.cwd(), 'src');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$|liquid-glass|^lib.time\.ts$/.test(f));
    const name = String.raw`(?:\w+[!?]?\.)*(?:deadline|startTime|due)\b!?`;
    const read = new RegExp(String.raw`(?:new Date|Date\.parse)\(${name}\)|(?:deadline|startTime|due)\b[!?]*\.slice\(0, ?10\)|\bdeadline\b[^;\n]{0,8}\.localeCompare\(`, 'g');
    const found = files.flatMap((f): [string, string[]][] => {
      const hits = readFileSync(join(src, f), 'utf8').match(read);
      return hits ? [[f.replaceAll('\\', '/'), [...hits].sort()]] : [];
    });
    expect(Object.fromEntries(found)).toEqual(allowed);
  });
});
