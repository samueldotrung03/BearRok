// A deadline that names only a day is open until that day ends in Berkeley, wherever the server
// runs. Every test sets the time itself, and repeats in four server time zones.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hardCheck } from '../src/agents/match.ts';
import { buildMemory, rankFeed } from '../src/agents/scoring.ts';
import { SimBrain } from '../src/agents/simBrain.ts';
import { AgentSystem, remindersFor, storedDeadline, type StudentState } from '../src/agents/system.ts';
import type { Opportunity } from '../src/agents/types.ts';
import { addToCalendarUrl, eventBody } from '../src/calendar.ts';
import { ownMatches, SearchRequest } from '../src/search.ts';
import type { Candidate as EventCandidate } from '../src/types.ts';
import { checkDates } from '../src/validate.ts';

const ZONES = ['America/Los_Angeles', 'UTC', 'Asia/Ho_Chi_Minh', 'Pacific/Kiritimati'];

/** The same checks with the server in each time zone. */
async function wherever(check: (zone: string) => void | Promise<void>) {
  const before = process.env.TZ;
  try {
    for (const zone of ZONES) {
      process.env.TZ = zone;
      await check(zone);
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}

// The first minutes and last minutes of a day in Berkeley, and the first of the next one: an
// ordinary day, and the two days of 2027 on which the clocks change.
const DAYS = [
  { day: '2027-01-15', first: '2027-01-15T00:30:00-08:00', last: '2027-01-15T23:30:00-08:00', end: '2027-01-15T23:59:59-08:00', next: '2027-01-16T00:30:00-08:00', after: '2027-01-16' },
  { day: '2027-03-14', first: '2027-03-14T00:30:00-08:00', last: '2027-03-14T23:30:00-07:00', end: '2027-03-14T23:59:59-07:00', next: '2027-03-15T00:30:00-07:00', after: '2027-03-15' },
  { day: '2027-11-07', first: '2027-11-07T00:30:00-07:00', last: '2027-11-07T23:30:00-08:00', end: '2027-11-07T23:59:59-08:00', next: '2027-11-08T00:30:00-08:00', after: '2027-11-08' },
];

const posting = (deadline: string | null, id = 'a') =>
  ({ id, title: `Intern ${id}`, organizer: 'Cal', type: 'internship', deadline, tags: [], field: null, location: null, eligibility: null, fitExplanation: '', sourceUrl: `https://example.org/${id}`, actionUrl: null, baseScore: 0.5, evidence: [] }) as unknown as Opportunity;
const expired = (deadline: string, now: string) => hardCheck({ sourceUrl: 'https://example.org/job', deadline }, { keep: true, reason: 'Open' }, new Date(now));
const found = (deadline: string, time: 'open' | 'week', now: string) =>
  ownMatches({ feed: [{ opportunity: posting(deadline) }], savedItems: [], applications: [] } as unknown as StudentState, SearchRequest.parse({ query: 'intern', time }), Date.parse(now)).length === 1;

/** Sample agents whose postings all have this deadline, or get it from another listing. */
class Dated extends SimBrain {
  private deadline: string;
  private listed: boolean;
  constructor(deadline: string, now: () => Date, listed = false) {
    super({ speed: 0, now });
    this.deadline = deadline;
    this.listed = listed;
  }
  override async extract(...args: Parameters<SimBrain['extract']>) {
    const c = await super.extract(...args);
    return c ? { ...c, deadline: this.listed ? null : this.deadline } : null;
  }
  override async findDeadline() {
    return this.listed ? { deadline: this.deadline, url: 'https://listings.example/post', quote: 'Apply by the date shown' } : null;
  }
}
const systemAt = (deadline: string, now: string, opts: { listed?: boolean; feedTarget?: number } = {}) => {
  const at = () => new Date(now);
  return new AgentSystem(new Dated(deadline, at, opts.listed), { now: at, feedTarget: opts.feedTarget ?? 0, maxFillRuns: 1 });
};

test('deadline: a posting that names only a day passes the hard check until that day is over', () =>
  wherever((zone) => {
    for (const { day, first, last, end, next } of DAYS) {
      for (const now of [first, last, end]) assert.equal(expired(day, now), null, `${zone}: ${now}`);
      assert.equal(expired(day, next), `Expired: the deadline passed on ${day}`, `${zone}: ${next}`);
    }
  }));

test('deadline: a time closes at its own moment, and is reported on its day in Berkeley', () =>
  wherever((zone) => {
    for (const { day, last, end, next } of DAYS) {
      assert.equal(expired(end, last), null, zone);
      assert.equal(expired(end, end), null, zone);
      assert.equal(expired(end, next), `Expired: the deadline passed on ${day}`, zone);
      assert.equal(expired(new Date(end).toISOString(), next), `Expired: the deadline passed on ${day}`, zone);
    }
    // No time zone given: the clock in Berkeley, not the server's.
    assert.equal(expired('2027-01-15T17:00:00', '2027-01-15T16:59:00-08:00'), null, zone);
    assert.equal(expired('2027-01-15T17:00:00', '2027-01-15T17:01:00-08:00'), 'Expired: the deadline passed on 2027-01-15', zone);
  }));

test('deadline: search shows a posting as open until its deadline, and no longer', () =>
  wherever((zone) => {
    for (const { day, first, last, next } of DAYS) {
      for (const now of [first, last]) assert.ok(found(day, 'open', now) && found(day, 'week', now), `${zone}: ${now}`);
      assert.equal(found(day, 'open', next), false, `${zone}: ${next}`);
    }
    assert.deepEqual(['2027-01-22', '2027-01-23'].map((d) => found(d, 'week', '2027-01-15T12:00:00-08:00')), [true, false], zone);
    assert.equal(found('2027-01-15T09:00:00-08:00', 'open', '2027-01-15T12:00:00-08:00'), false, `${zone}: closed this morning`);
  }));

test('deadline: the reminder on the day stays until the day is over', () =>
  wherever((zone) => {
    for (const { day, first, last, next } of DAYS) {
      for (const now of [first, last]) assert.deepEqual(remindersFor(day, new Date(now)), [{ at: day, label: 'Due today' }], `${zone}: ${now}`);
      assert.deepEqual(remindersFor(day, new Date(next)), [], `${zone}: ${next}`);
    }
  }));

test('deadline: a time given with no time zone is stored, and reminded of, on the clock in Berkeley', () =>
  wherever((zone) => {
    assert.equal(storedDeadline('2027-03-14T17:00:00'), '2027-03-15T00:00:00.000Z', zone);
    assert.deepEqual(remindersFor('2027-01-15T17:00', new Date('2027-01-15T16:00:00-08:00')).map((r) => r.at), ['2027-01-16T01:00:00.000Z'], zone);
  }));

test('deadline: the ranking lift for closing soon lasts as long as the posting is open', () =>
  wherever((zone) => {
    const score = (deadline: string | null, now: string) => rankFeed([posting(deadline)], buildMemory([], new Map()), { now: new Date(now) })[0]!.score;
    for (const { day, last, next } of DAYS) {
      assert.ok(score(day, last) > score(null, last), `${zone}: ${last}`);
      assert.equal(score(day, next), score(null, next), `${zone}: ${next}`);
    }
  }));

test('deadline: an event\'s registration is open on its last day, and closed the day after', () =>
  wherever((zone) => {
    const event = (registrationDeadline: string) => ({ type: 'event', startTime: '2027-12-01', endTime: null, registrationDeadline, registrationOpen: null }) as unknown as EventCandidate;
    for (const { day, last, next } of DAYS) {
      assert.equal(checkDates(event(day), null, new Date(last)).keep, true, `${zone}: ${last}`);
      assert.equal(checkDates(event(day), null, new Date(next)).reason, 'registration deadline has passed', `${zone}: ${next}`);
      assert.equal(checkDates(event(last), null, new Date(next)).reason, 'registration deadline has passed', `${zone}: ${next}`);
    }
  }));

test('deadline: on its last evening a posting is still kept, counted as open and found on other listings', async () => {
  await wherever(async (zone) => {
    const { day, last, next } = DAYS[0]!;
    const open = systemAt(day, last, { feedTarget: 1 });
    await open.trigger('first');
    assert.ok(open.student().feed.length > 0, zone);
    assert.equal(open.student().runCount, 1, `${zone}: the feed has open cards, so no second search`);

    const enough = systemAt(day, last);
    enough.setAgentSettings({ models: {}, minimums: { any: 1 } as any, kinds: [] });
    await enough.trigger('first');
    assert.equal(enough.student().runCount, 1, `${zone}: the minimum is met, so no second search`);

    const listed = systemAt(day, last, { listed: true });
    await listed.trigger('first');
    assert.ok(listed.student().feed.every((f) => f.opportunity.deadline === day && f.opportunity.deadlineSource === 'listing'), zone);

    const late = systemAt(day, next);
    await late.trigger('first');
    assert.equal(late.student().feed.length, 0, zone);
  });
});

test('deadline: applications and the sheet put a day after the times on it, and no deadline last', () =>
  wherever((zone) => {
    const s = systemAt('2027-01-15', '2027-01-10T12:00:00-08:00');
    const add = (title: string, deadline: string | null) => s.createApplication({ title, organizer: '', deadline, actionUrl: null });
    add('none', null);
    add('day', '2027-01-15');
    add('evening', '2027-01-16T05:00:00.000Z');
    add('morning', '2027-01-15T17:00:00.000Z');
    add('next', '2027-01-16');
    const order = ['morning', 'evening', 'day', 'next', 'none'];
    assert.deepEqual(s.listApplications().map((a) => a.title), order, zone);
    assert.deepEqual(s.trackerItems().map((i) => i.application!.title), order, zone);
  }));

test('deadline: a day goes on Google Calendar as a whole day, ending the day after', () =>
  wherever((zone) => {
    for (const { day, after } of [...DAYS, { day: '2027-12-31', after: '2028-01-01' }]) {
      const event = { title: 'Due: Intern', deadline: day, description: '' };
      assert.deepEqual([eventBody(event).start, eventBody(event).end], [{ date: day }, { date: after }], zone);
      const dates = new URL(addToCalendarUrl(event)).searchParams.get('dates');
      assert.equal(dates, `${day}/${after}`.replaceAll('-', ''), zone);
    }
    // Stored before days were kept: it stays the whole day it was written for.
    assert.deepEqual(eventBody({ title: '', deadline: '2027-01-15T00:00:00.000Z', description: '' }).start, { date: '2027-01-15' }, zone);
  }));

test('deadline: a time goes on Google Calendar as a whole day too, on its day in Berkeley', () =>
  wherever((zone) => {
    const on = (deadline: string) => {
      const event = { title: 'Due: Intern', deadline, description: '' };
      const { start, end } = eventBody(event);
      return [start, end, new URL(addToCalendarUrl(event)).searchParams.get('dates')];
    };
    const whole = (day: string, after: string) => [{ date: day }, { date: after }, `${day}/${after}`.replaceAll('-', '')];
    assert.deepEqual(on('2027-01-15T23:59:00-08:00'), whole('2027-01-15', '2027-01-16'), zone);
    assert.deepEqual(on('2027-01-16T00:30:00-08:00'), whole('2027-01-16', '2027-01-17'), zone);
    for (const { day, first, last, end, after } of DAYS) {
      for (const at of [first, last, end]) {
        assert.deepEqual(on(at), whole(day, after), `${zone}: ${at}`);
        assert.deepEqual(on(new Date(at).toISOString()), whole(day, after), `${zone}: ${at}, stored in UTC`);
      }
    }
    // Written with another offset: still the day it is in Berkeley at that moment.
    assert.deepEqual(on('2027-01-15T23:59:00+07:00'), whole('2027-01-15', '2027-01-16'), zone);
    assert.deepEqual(on('2027-01-16T00:30:00+07:00'), whole('2027-01-15', '2027-01-16'), zone);
  }));

test('deadline: one that cannot be read is no deadline: nothing throws, and no reminder or event is made', async () => {
  const now = '2027-01-10T12:00:00-08:00';
  for (const unreadable of ['rolling', '2027-13-45', '   ']) {
    assert.equal(expired(unreadable, now), null, unreadable);
    assert.equal(found(unreadable, 'open', now), false, unreadable);
    assert.deepEqual(remindersFor(unreadable, new Date(now)), [], unreadable);
    const s = systemAt(unreadable, now);
    await s.trigger('first');
    const app = s.setApplication(s.student().feed[0]!.opportunity.id, { status: 'to_apply' })!;
    assert.deepEqual([app.reminders, app.calendar.state, app.calendar.addUrl], [[], 'none', null], unreadable);
  }
});
