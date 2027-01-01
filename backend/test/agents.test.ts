import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SimBrain } from '../src/agents/simBrain.ts';
import { allocateSlots, buildMemory, categoryWeights, rankFeed } from '../src/agents/scoring.ts';
import { AgentSystem } from '../src/agents/system.ts';
import { Fleet } from '../src/agents/fleet.ts';
import { withSignal } from '../src/agents/stop.ts';
import type { Category, Interaction, Opportunity } from '../src/agents/types.ts';
import { createApp } from '../src/app.ts';
import type { AuthUser } from '../src/auth.ts';
import { LocalStore } from '../src/store/local.ts';
import { connectGoogle, fakeGoogle } from './googleFake.ts';
import { TRACKER_HEADER, trackerRows } from '../src/sheets.ts';

const NOW = new Date('2026-11-18T20:00:00Z');
const even: Record<Category, number> = { internship: 1, event: 1, club: 1, program: 1 };
const system = (opts = {}) => new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, typingPauseMs: 300, ...opts });

function opp(id: string, over: Partial<Opportunity> = {}): Opportunity {
  return {
    id, type: 'internship', title: id, organizer: `Org ${id}`, sourceUrl: `https://example.org/${id}`, actionUrl: null, format: 'online',
    location: null, field: 'software', tags: [], eligibility: null, eligibleYears: null, deadline: null, startTime: null, image: null, evidence: [],
    origin: 'prepared', fitExplanation: '', unknowns: [], foundAt: NOW.toISOString(), lastCheckedAt: NOW.toISOString(), baseScore: 0.6,
    foundBy: 'm', alsoSeenAt: [], application: null, ...over,
  };
}
const act = (opportunityId: string, action: Interaction['action']): Interaction => ({ opportunityId, action, at: NOW.toISOString() });

test('slots: every category wanted gives one manager each', () => {
  assert.deepEqual(allocateSlots(['internship', 'event', 'club', 'program'], even, 4), { internship: 1, event: 1, club: 1, program: 1 });
});

test('slots: internships only puts every manager on internships', () => {
  assert.deepEqual(allocateSlots(['internship'], even, 4), { internship: 4, event: 0, club: 0, program: 0 });
});

test('slots: two categories split by engagement, and all slots are used', () => {
  const split = allocateSlots(['internship', 'club'], { ...even, internship: 3 }, 4);
  assert.deepEqual(split, { internship: 3, event: 0, club: 1, program: 0 });
});

test('slots: a category the student keeps disliking loses its manager', () => {
  const byId = new Map(['e1', 'e2', 'e3'].map((id) => [id, opp(id, { type: 'event' })]));
  const memory = buildMemory(['e1', 'e2', 'e3'].map((id) => act(id, 'dislike')), byId);
  const weights = categoryWeights(memory);
  assert.equal(weights.event, 0);
  assert.equal(allocateSlots(['internship', 'event'], weights, 4).event, 0);
});

test('ranking: a like lifts similar cards, a dislike removes the card and sinks similar ones', () => {
  const cards = [opp('a', { field: 'software', baseScore: 0.66 }), opp('b', { field: 'data', baseScore: 0.6 }), opp('c', { field: 'data', baseScore: 0.58 }), opp('d', { field: 'software', baseScore: 0.62 })];
  const byId = new Map(cards.map((c) => [c.id, c]));
  const order = (interactions: Interaction[]) => rankFeed(cards, buildMemory(interactions, byId), { now: NOW }).map((f) => f.opportunity.id);

  assert.deepEqual(order([]), ['a', 'd', 'b', 'c']);
  assert.deepEqual(order([act('b', 'like')]).slice(0, 2), ['b', 'c']);
  const afterDislike = order([act('a', 'dislike')]);
  assert.ok(!afterDislike.includes('a'));
  assert.equal(afterDislike.at(-1), 'd');
  // Liking again takes the like back.
  assert.deepEqual(order([act('b', 'like'), act('b', 'like')]), ['a', 'd', 'b', 'c']);
});

test('fleet: budget, dedupe and one retry', async () => {
  const fleet = new Fleet({ concurrency: 2, maxJobs: 3, onUpdate: () => {} });
  assert.equal(fleet.claim('x'), true);
  assert.equal(fleet.claim('x'), false);
  let tries = 0;
  const flaky = await fleet.run({ kind: 'scout', managerId: 'm', label: 'flaky' }, async () => {
    if (++tries === 1) throw new Error('boom');
    return { value: 'ok', summary: 'ok' };
  });
  assert.equal(flaky, 'ok');
  assert.equal(await fleet.run({ kind: 'scout', managerId: 'm', label: 'dead' }, async () => { throw new Error('down'); }), null);
  await fleet.run({ kind: 'scout', managerId: 'm', label: 'third' }, async () => ({ value: 1, summary: '' }));
  assert.equal(await fleet.run({ kind: 'scout', managerId: 'm', label: 'over budget' }, async () => ({ value: 1, summary: '' })), null);
  assert.deepEqual(fleet.jobs.map((j) => j.status), ['done', 'failed', 'done', 'skipped']);
  assert.equal(fleet.jobs[1]!.result, 'down');
});

test('fleet: a job that fails twice keeps the last error', async () => {
  const fleet = new Fleet({ concurrency: 1, maxJobs: 4, onUpdate: () => {} });
  let n = 0;
  const plain = await fleet.run({ kind: 'scout', managerId: 'm', label: 'two reasons' }, async () => {
    n++;
    throw new Error(n === 1 ? 'first' : 'second reason');
  });
  assert.equal(plain, null);
  assert.equal(fleet.jobs[0]!.attempts, 2);
  assert.equal(fleet.jobs[0]!.status, 'failed');
  assert.equal(fleet.jobs[0]!.result, 'second reason');

  // The run can stop in the same moment as the second throw. That error is still why the job failed.
  // Run stats list `kind: result` for failed jobs, and the Agents page shows `Failed. ${result}`.
  const controller = new AbortController();
  let m = 0;
  const stopped = await withSignal(controller.signal, () =>
    fleet.run({ kind: 'extract', managerId: 'm', label: 'dies while stopping' }, async () => {
      m++;
      if (m >= 2) controller.abort();
      throw new Error(m === 1 ? 'first' : 'last reason');
    }),
  );
  assert.equal(stopped, null);
  const job = fleet.jobs[1]!;
  assert.equal(job.attempts, 2);
  assert.equal(job.status, 'failed');
  assert.equal(job.result, 'last reason');

  // A stop on the first try never becomes a second failure, so the job stays stopped.
  const early = new AbortController();
  const once = await withSignal(early.signal, () =>
    fleet.run({ kind: 'scout', managerId: 'm', label: 'stopped on the first try' }, async () => {
      early.abort();
      throw new Error('only try');
    }),
  );
  assert.equal(once, null);
  assert.equal(fleet.jobs[2]!.status, 'skipped');
  assert.equal(fleet.jobs[2]!.result, 'Stopped');
});

test('run: master, four search managers, fleet, validators and presentation manager produce a checked feed', async () => {
  const s = system();
  await s.trigger('first');
  const run = s.currentRun()!;
  assert.equal(run.status, 'complete');
  assert.deepEqual(run.agents.map((a) => a.level), ['master', 'manager', 'manager', 'manager', 'manager', 'presentation']);
  assert.deepEqual(run.assignments.map((a) => a.category), ['internship', 'event', 'club', 'program']);
  assert.ok(run.jobs.some((j) => j.kind === 'scout') && run.jobs.some((j) => j.kind === 'extract') && run.jobs.some((j) => j.kind === 'application'));
  assert.ok(run.stats.rejected + (run.stats.belowThreshold ?? 0) > 0, 'validation turned something down');
  assert.ok((run.stats.belowThreshold ?? 0) > 0, 'something scored below the default minimum match');
  assert.equal(run.stats.threshold, 30);
  const feed = s.student().feed;
  assert.equal(feed.length, run.stats.kept);
  // Every card carries its match, at or above the default minimum.
  for (const f of feed) assert.ok(f.opportunity.match && f.opportunity.match.score >= 30, `${f.opportunity.title} has a match of at least 30%`);
  // Nothing closed or restricted to upper years reaches a freshman.
  for (const f of feed) {
    assert.ok(!f.opportunity.deadline || Date.parse(f.opportunity.deadline) > NOW.getTime());
    assert.ok(!f.opportunity.eligibleYears || f.opportunity.eligibleYears.includes('Freshman'));
    assert.ok(f.reason.length > 10);
  }
});

test('run: a student who wants only internships gets four internship managers with different lenses', async () => {
  // One run is what is being looked at here, so the agents are not asked to fill the feed.
  const s = system({ feedTarget: 0 });
  s.setProfile({ categories: ['internship'] });
  await new Promise((r) => setTimeout(r, 800));
  await s.idle();
  const run = s.currentRun()!;
  assert.equal(run.trigger, 'profile');
  assert.deepEqual(run.assignments.map((a) => a.category), ['internship', 'internship', 'internship', 'internship']);
  assert.equal(new Set(run.assignments.map((a) => a.lens)).size, 4);
  assert.ok(run.stats.merged > 0, 'overlapping managers were deduplicated');
  assert.ok(s.student().feed.every((f) => f.opportunity.type === 'internship'));
  const urls = s.student().feed.map((f) => f.opportunity.sourceUrl);
  assert.equal(new Set(urls).size, urls.length);
});

test('feed target: the agents search again on their own until the feed holds twelve', async () => {
  // Eight worker jobs a run is too few to find twelve postings in one search.
  const s = system({ maxJobs: 8, maxFillRuns: 20 });
  assert.equal(s.student().feedTarget, 12);
  await s.trigger('first');
  await s.idle();
  assert.ok(s.student().runCount > 1, 'one small run was not enough, so more followed');
  assert.equal(s.currentRun()!.trigger, 'fill');
  assert.ok(s.student().feed.length >= 12, `feed holds ${s.student().feed.length}`);
  // Once the feed is full the agents stop.
  const runs = s.student().runCount;
  await new Promise((r) => setTimeout(r, 50));
  await s.idle();
  assert.equal(s.student().runCount, runs);
});

test('feed target: the agents stop after the allowed searches in a row when the field is too thin', async () => {
  const s = system({ maxJobs: 8, feedTarget: 500, maxFillRuns: 2 });
  await s.trigger('first');
  await s.idle();
  // The first run, then two more to fill, then they wait for the student.
  assert.equal(s.student().runCount, 3);
  assert.ok(s.currentRun()!.log.some((l) => l.text.includes('The agents will look again on the next run')));
});

test('feed target: a dislike that leaves the feed short starts a new search', async () => {
  const s = system({ feedTarget: 0 });
  await s.trigger('first');
  await s.idle();
  const feed = s.student().feed;
  // Ask for exactly what the feed holds now, so one dislike leaves it one short.
  const short = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: feed.length, maxFillRuns: 1 });
  await short.trigger('first');
  await short.idle();
  const before = short.student().runCount;
  const full = short.student().feed;
  assert.equal(full.length, feed.length);
  assert.equal(before, 1, 'a full feed needs no second search');
  short.interact(full[0]!.opportunity.id, 'dislike');
  await short.idle();
  assert.equal(short.student().runCount, before + 1);
  assert.equal(short.currentRun()!.trigger, 'fill');
});

test('automation: enough reactions start a run on their own, and the next run brings new postings', async () => {
  const s = system({ feedbackThreshold: 3 });
  await s.trigger('first');
  const first = s.student().feed;
  const data = first.filter((f) => f.opportunity.field === 'data').slice(0, 3);
  for (const f of data) s.interact(f.opportunity.id, 'like');
  await s.idle();
  const run = s.currentRun()!;
  assert.equal(run.number, 2);
  assert.equal(run.trigger, 'feedback');
  assert.ok(run.stats.added > 0);
  const after = s.student();
  assert.equal(after.feed[0]!.opportunity.field, 'data');
  assert.equal(after.feedbackSinceRun, 0);
  assert.ok(after.memory.likes.some((l) => l.feature === 'data'));
});

test('API: state, reactions, profile and manual runs', async () => {
  const s = system();
  const { app } = createApp(new LocalStore(null), {}, { demo: s });
  const json = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: (await res.json()) as any };
  };
  assert.equal((await json('POST', '/api/students/demo/runs')).status, 202);
  await s.idle();
  const state = await json('GET', '/api/students/demo/state');
  assert.equal(state.body.run.status, 'complete');
  const id = state.body.student.feed[0].opportunity.id;
  const liked = await json('POST', '/api/students/demo/interactions', { opportunityId: id, action: 'like' });
  assert.equal(liked.body.student.feed.find((f: any) => f.opportunity.id === id).reaction, 'like');
  assert.equal((await json('POST', '/api/students/demo/interactions', { opportunityId: 'nope', action: 'like' })).status, 404);
  assert.equal((await json('POST', '/api/students/demo/interactions', { opportunityId: id, action: 'shrug' })).status, 400);
  assert.equal((await json('PUT', '/api/students/demo/profile', { year: 'Wizard' })).status, 400);
  const page = await app.request('/');
  assert.equal(page.status, 200);
});

test('sign-in with Google or email: each signed-in student gets their own agents, separate from the demo', async () => {
  const demo = system();
  const users: Record<string, AuthUser> = {
    'token-ana': { uid: 'u1', name: 'Ana Lima', email: null, picture: null, provider: 'google', emailVerified: true },
    // Ben signed up with email and password, so Firebase has no display name for him.
    'token-ben': { uid: 'u2', name: null, email: 'ben@example.org', picture: null, provider: 'password', emailVerified: false },
  };
  const made: AgentSystem[] = [];
  const { app } = createApp(new LocalStore(null), {}, {
    demo,
    webConfig: { apiKey: 'k', projectId: 'p', authDomain: 'p.firebaseapp.com' },
    verify: async (token) => users[token] ?? Promise.reject(new Error('bad token')),
    forUser: (user) => {
      const s = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW }, { name: user.name?.split(' ')[0] ?? user.email!.split('@')[0]! });
      made.push(s);
      return s;
    },
  });
  const call = async (method: string, path: string, token?: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: (await res.json()) as any };
  };

  assert.deepEqual((await call('GET', '/api/auth/config')).body, { enabled: true, providers: ['google', 'x', 'password'], firebase: { apiKey: 'k', projectId: 'p', authDomain: 'p.firebaseapp.com' } });
  assert.equal((await call('GET', '/api/students/me/state')).status, 401);
  assert.equal((await call('GET', '/api/students/me/state', 'forged')).status, 401);
  assert.equal((await call('GET', '/api/students/someone-else/state', 'token-ana')).status, 404);
  assert.equal((await call('GET', '/api/auth/me', 'token-ana')).body.user.uid, 'u1');

  const ana = await call('GET', '/api/students/me/state', 'token-ana');
  assert.equal(ana.body.student.profile.name, 'Ana');
  // The token in the query string works too (the live stream needs it).
  assert.equal((await app.request('/api/students/me/state?token=token-ben')).status, 200);
  assert.equal(made.length, 2);

  // Ana's run and profile do not touch Ben or the demo student.
  await call('PUT', '/api/students/me/profile', 'token-ana', { categories: ['internship'] });
  await new Promise((r) => setTimeout(r, 800));
  await made[0]!.idle();
  assert.ok((await call('GET', '/api/students/me/state', 'token-ana')).body.student.feed.length > 0);
  const ben = await call('GET', '/api/students/me/state', 'token-ben');
  assert.equal(ben.body.student.profile.name, 'ben');
  assert.equal((await call('GET', '/api/auth/me', 'token-ben')).body.user.provider, 'password');
  assert.equal(ben.body.student.feed.length, 0);
  assert.equal(ben.body.student.profile.categories.length, 4);
  assert.equal((await call('GET', '/api/students/demo/state')).body.student.runCount, 0);
});

test('sign-in off: the demo student still works and /me says why it does not', async () => {
  const { app } = createApp(new LocalStore(null), {}, { demo: system() });
  assert.deepEqual(await (await app.request('/api/auth/config')).json(), { enabled: false });
  assert.equal((await app.request('/api/students/me/state')).status, 503);
  assert.equal((await app.request('/api/students/demo/state')).status, 200);
});

test('applications: to_apply sets reminders and a calendar link on its own; applied clears them', async () => {
  const s = system();
  await s.trigger('first');
  const withDeadline = s.student().feed.find((f) => f.opportunity.deadline && Date.parse(f.opportunity.deadline) - NOW.getTime() > 8 * 86_400_000)!.opportunity;

  const interested = s.setApplication(withDeadline.id, { status: 'interested' })!;
  assert.deepEqual(interested.reminders, []);
  assert.equal(interested.calendar.state, 'none');

  const toApply = s.setApplication(withDeadline.id, { status: 'to_apply' })!;
  assert.deepEqual(toApply.reminders.map((r) => r.label), ['Due in one week', 'Due in two days', 'Due today']);
  assert.equal(toApply.reminders.at(-1)!.at, withDeadline.deadline);
  assert.equal(toApply.calendar.state, 'link');
  assert.match(toApply.calendar.addUrl!, /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);

  const applied = s.setApplication(withDeadline.id, { status: 'applied' })!;
  assert.deepEqual(applied.reminders, []);
  assert.equal(applied.calendar.addUrl, null);
  assert.equal(s.student().memory.counts.apply, 1);
  assert.equal(s.setApplication('nope', { status: 'to_apply' }), null);
});

test('applications: no deadline means no invented reminder, until the student supplies one', async () => {
  const s = system();
  await s.trigger('first');
  const open = s.student().feed.find((f) => !f.opportunity.deadline)!.opportunity;
  const app = s.setApplication(open.id, { status: 'applying' })!;
  assert.deepEqual(app.reminders, []);
  assert.equal(app.needsDeadline, true);
  assert.equal(app.calendar.state, 'none');
  const fixed = s.setApplication(open.id, { deadline: '2026-12-20' })!;
  assert.equal(fixed.needsDeadline, false);
  assert.equal(fixed.reminders.length, 3);
  // A day stays a day, with its reminders on days: as a time it would be the evening before in California.
  assert.equal(fixed.deadline, '2026-12-20');
  assert.deepEqual(fixed.reminders.map((r) => r.at), ['2026-12-13', '2026-12-18', '2026-12-20']);
  assert.equal(new URL(fixed.calendar.addUrl!).searchParams.get('dates'), '20261220/20261221');
  const timed = s.setApplication(open.id, { deadline: '2026-12-20T23:59:00-08:00' })!;
  assert.equal(timed.deadline, '2026-12-21T07:59:00.000Z');
  assert.deepEqual(timed.reminders.map((r) => r.at), ['2026-12-14T07:59:00.000Z', '2026-12-19T07:59:00.000Z', '2026-12-21T07:59:00.000Z']);
  // JavaScript reads a day that does not exist as a later one, which is what is stored.
  assert.equal(s.setApplication(open.id, { deadline: '2027-02-30' })!.deadline, '2027-03-02T00:00:00.000Z');
});

test('applications API: with Google connected on the server the deadline goes on the calendar, and comes off when applied', async () => {
  const s = system();
  await s.trigger('first');
  const calls: string[] = [];
  const { app } = createApp(new LocalStore(null), {}, {
    demo: s,
    google: fakeGoogle().google,
    calendar: {
      create: async (token, event) => { calls.push(`create ${token} ${event.title}`); return { eventId: 'evt-1', htmlLink: 'https://calendar.google.com/event?eid=1' }; },
      remove: async (token, id) => { calls.push(`remove ${token} ${id}`); },
    },
  });
  const o = s.student().feed.find((f) => f.opportunity.deadline)!.opportunity;
  const put = async (body: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(`/api/students/demo/applications/${o.id}`, { method: 'PUT', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as any };
  };

  // Not connected: reminders and the link only. A token sent in a header is not used.
  const link = await put({ status: 'to_apply' }, { 'x-google-access-token': 'from-the-page' });
  assert.equal(link.body.application.calendar.state, 'link');
  assert.equal(calls.length, 0, 'a token sent by a page is never used');

  connectGoogle(s);
  const synced = await put({ status: 'applying', drafts: { 'Why do you want to join?': 'Because.' } });
  assert.equal(synced.body.application.calendar.state, 'synced');
  assert.equal(synced.body.application.calendar.eventId, 'evt-1');
  assert.equal(synced.body.application.drafts['Why do you want to join?'], 'Because.');
  assert.match(calls[0]!, /^create tok Due: /, 'the access token the backend made from the stored grant');

  const done = await put({ status: 'applied' });
  assert.equal(done.body.application.calendar.state, 'none');
  assert.equal(calls.at(-1), 'remove tok evt-1');

  assert.equal((await put({ status: 'maybe' })).status, 400);
  const list = (await (await app.request('/api/students/demo/applications')).json()) as any;
  assert.equal(list.applications.length, 1);
  assert.equal(list.applications[0].status, 'applied');
});

test('calendar: an all-day event on the deadline with three pop-up reminders', async () => {
  const { eventBody, createDeadlineEvent, addToCalendarUrl } = await import('../src/calendar.ts');
  const event = { title: 'Due: Data Analyst Intern (Harbor Data Co)', deadline: '2026-12-05T23:59:00.000Z', description: 'Apply: https://example.org/x' };
  const body = eventBody(event);
  assert.deepEqual(body.start, { date: '2026-12-05' });
  assert.deepEqual(body.end, { date: '2026-12-06' });
  assert.deepEqual(body.reminders.overrides.map((o) => o.minutes), [10080, 2880, 0]);
  assert.match(addToCalendarUrl(event), /dates=20261205%2F20261206/);
  let seen: Request | null = null;
  const fake = (async (url: any, init: any) => { seen = new Request(url, init); return Response.json({ id: 'abc', htmlLink: 'https://calendar.google.com/e' }); }) as typeof fetch;
  assert.deepEqual(await createDeadlineEvent('tok', event, fake), { eventId: 'abc', htmlLink: 'https://calendar.google.com/e' });
  assert.equal(seen!.headers.get('authorization'), 'Bearer tok');
  assert.equal(new URL(seen!.url).pathname, '/calendar/v3/calendars/primary/events');
});

test('desktop sign-in handoff: only the app holding the verifier can collect the result, and only once', async () => {
  const { createHash } = await import('node:crypto');
  const { app } = createApp(new LocalStore(null), {}, { demo: system() });
  const verifier = 'a-long-random-secret-only-the-desktop-app-knows';
  const session = createHash('sha256').update(verifier).digest('hex');
  const post = async (path: string, body: unknown) => {
    const res = await app.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as any };
  };

  assert.equal((await app.request('/auth/desktop?session=' + session)).status, 200);
  // Nothing yet: the app keeps waiting.
  assert.equal((await post(`/api/auth/desktop/${session}/claim`, { verifier })).status, 202);
  assert.equal((await post('/api/auth/desktop/not-a-session', { provider: 'google', idToken: 't' })).status, 400);
  assert.equal((await post(`/api/auth/desktop/${session}`, { provider: 'google' })).status, 400);

  assert.equal((await post(`/api/auth/desktop/${session}`, { provider: 'google', idToken: 'google-id-token', accessToken: 'google-access' })).status, 200);
  // A second result cannot replace the first.
  assert.equal((await post(`/api/auth/desktop/${session}`, { provider: 'google', idToken: 'attacker' })).status, 409);
  // Knowing the session id is not enough.
  assert.equal((await post(`/api/auth/desktop/${session}/claim`, { verifier: 'guess' })).status, 403);

  const claimed = await post(`/api/auth/desktop/${session}/claim`, { verifier });
  assert.deepEqual(claimed.body.credential, { provider: 'google', idToken: 'google-id-token', accessToken: 'google-access', secret: null });
  // Collected once, then gone.
  assert.equal((await post(`/api/auth/desktop/${session}/claim`, { verifier })).status, 202);
});

test('settings: connection status, and exporting applications to a Google Sheet', async () => {
  const s = system();
  await s.trigger('first');
  const o = s.student().feed.find((f) => f.opportunity.deadline)!.opportunity;
  s.setApplication(o.id, { status: 'to_apply' });
  let sent: { token: string; rows: number } | null = null;
  const { app } = createApp(new LocalStore(null), {}, {
    demo: s,
    grok: { connected: true, mode: 'cli', detail: 'subscription' },
    google: fakeGoogle().google,
    sheets: async (token, applications) => { sent = { token, rows: applications.length }; return { spreadsheetId: 'sheet-1', url: 'https://docs.google.com/spreadsheets/d/sheet-1' }; },
  });
  assert.deepEqual(await (await app.request('/api/connections')).json(), { grok: { connected: true, mode: 'cli', detail: 'subscription' }, signIn: false });

  const refused = await app.request('/api/students/demo/applications/export', { method: 'POST', headers: { 'x-google-access-token': 'g-token' } });
  assert.equal(refused.status, 400, 'not connected: a token in a header does not count');
  assert.equal(((await refused.json()) as any).reason, 'not_connected');
  connectGoogle(s);
  const res = await app.request('/api/students/demo/applications/export', { method: 'POST' });
  assert.deepEqual(await res.json(), { spreadsheetId: 'sheet-1', url: 'https://docs.google.com/spreadsheets/d/sheet-1' });
  assert.deepEqual(sent, { token: 'tok', rows: 1 });

  const { sheetRows } = await import('../src/sheets.ts');
  const rows = sheetRows(s.listApplications());
  assert.equal(rows[0]![0], 'Opportunity');
  assert.deepEqual(rows[1]!.slice(0, 4), [o.title, o.organizer, 'To apply', o.deadline!.slice(0, 10)]);
});

test('preferences: reminder timing, a floor on how often agents run, and deleting your data', async () => {
  const made: AgentSystem[] = [];
  const { app } = createApp(new LocalStore(null), {}, {
    demo: system(),
    webConfig: { apiKey: 'k', projectId: 'p' },
    verify: async (token) => (token === 'ok' ? { uid: 'u1', name: 'Ana', email: null, picture: null, provider: 'google', emailVerified: true } : Promise.reject(new Error('bad'))),
    forUser: () => { const s = system(); made.push(s); return s; },
  });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ok' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: (await res.json()) as any };
  };
  assert.deepEqual((await call('GET', '/api/students/me/preferences')).body, { reminderDays: [7, 2, 0], scheduleSeconds: 0, matchThreshold: 30 });

  const s = made[0]!;
  await s.trigger('first');
  const o = s.student().feed.find((f) => f.opportunity.deadline && Date.parse(f.opportunity.deadline) - NOW.getTime() > 8 * 86_400_000)!.opportunity;
  s.setApplication(o.id, { status: 'to_apply' });

  // Reminders already set are redone with the new timing; an empty list turns them off.
  const changed = await call('PUT', '/api/students/me/preferences', { reminderDays: [3, 1], scheduleSeconds: 30 });
  assert.deepEqual(changed.body, { reminderDays: [3, 1], scheduleSeconds: 300, matchThreshold: 30 });
  assert.deepEqual(s.getApplication(o.id)!.reminders.map((r) => r.label), ['Due in 3 days', 'Due tomorrow']);
  await call('PUT', '/api/students/me/preferences', { reminderDays: [], scheduleSeconds: 0 });
  assert.deepEqual(s.getApplication(o.id)!.reminders, []);

  assert.equal((await call('DELETE', '/api/students/demo')).status, 400);
  assert.equal((await call('DELETE', '/api/students/me')).status, 200);
  // A fresh, empty student afterwards.
  assert.equal((await call('GET', '/api/students/me/state')).body.student.feed.length, 0);
  assert.equal(made.length, 2);
});

test('profile page answers: ticked fields steer the search and restrictions become rules', async () => {
  const s = system({ feedTarget: 0 });
  const { app } = createApp(new LocalStore(null), {}, { demo: s });
  const res = await app.request('/api/students/demo/profile', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      preferences: {
        fields: ['Biotech / pharma', 'Design / UX'],
        topField: 'Biotech / pharma',
        answers: { minPay: '20', blank: '   ' },
        lists: { skipIndustries: ['gambling', ' tobacco ', '  '], empty: ['', ' '] },
        checks: { remote: true, paidOnly: true, unticked: false },
        notes: [{ title: 'What I want', body: 'A lab where I do real bench work.' }, { title: '', body: '   ' }],
      },
    }),
  });
  const saved = ((await res.json()) as any).student.profile.preferences;
  // Blank answers and unticked boxes are dropped.
  assert.deepEqual(saved, { fields: ['Biotech / pharma', 'Design / UX'], topField: 'Biotech / pharma', answers: { minPay: '20' }, lists: { skipIndustries: ['gambling', 'tobacco'] }, checks: { remote: true, paidOnly: true }, notes: [{ title: 'What I want', body: 'A lab where I do real bench work.' }], experience: { linkedin: '', links: [], entries: [] } });

  await new Promise((r) => setTimeout(r, 800));
  await s.idle();
  const run = s.currentRun()!;
  // The top field leads, ahead of what the demo profile said at sign-up.
  assert.deepEqual(run.brief!.interests.slice(0, 2), ['bio', 'design']);
  assert.ok(run.brief!.hardCriteria.includes('remote only'));
  assert.ok(run.brief!.hardCriteria.includes('paid, at least $20 an hour'));
  assert.ok(run.brief!.avoid.includes('gambling, tobacco'));
  // The note is the first preference and travels in the brief word for word.
  assert.ok(run.brief!.preferences[0]!.includes('real bench work'));
  assert.deepEqual(run.brief!.notes, ['What I want: A lab where I do real bench work.']);
  // The rule is enforced: an in-person posting scores under the default minimum, so none reaches the feed.
  const feed = s.student().feed;
  assert.ok(feed.length > 0);
  assert.ok(feed.every((f) => f.opportunity.format === 'online'));
  assert.ok(run.validations.some((v) => v.reason?.includes('remote only')));
});

test('custom notes come first: they outrank ticked fields and reaction history, and what they rule out never shows', async () => {
  const { noteSignals } = await import('../src/agents/scoring.ts');
  // Words after "no", "don't show", "already applied to" are ruled out, up to a "but".
  const signals = noteSignals([{ title: 'Summer plan', body: "I want security work and hackathons. No finance, but data is fine. I already applied to Harbor Data Co, don't show it again." }]);
  assert.ok(signals.want.includes('security') && signals.want.includes('hackathon') && signals.want.includes('data'));
  assert.deepEqual(signals.avoid, ['finance']);
  // A company name is ruled out as a name, so "Harbor Data Co" does not rule out data work.
  assert.deepEqual(signals.avoidNames, ['harbor data co']);
  assert.ok(!signals.want.includes('finance'));

  const s = system({ feedbackThreshold: 99 });
  await s.trigger('first');
  const before = s.student().feed;
  // History pushes hard the other way: like every software card.
  for (const f of before.filter((x) => x.opportunity.field === 'software').slice(0, 4)) s.interact(f.opportunity.id, 'like');

  // Ticked field says design; the note says security and hackathons, and rules out Harbor Data Co.
  s.setProfile({ preferences: { fields: ['Design / UX'], topField: 'Design / UX', answers: {}, lists: {}, checks: {}, experience: { linkedin: '', links: [], entries: [] }, notes: [{ title: 'Summer plan', body: "I want security work and hackathons. I already applied to Harbor Data Co, don't show it again." }] } });
  await new Promise((r) => setTimeout(r, 800));
  await s.idle();
  const run = s.currentRun()!;
  // The master leads with the note, ahead of the ticked field and the sign-up interests.
  assert.equal(run.brief!.interests[0], 'security');
  assert.ok(run.brief!.interests.indexOf('security') < run.brief!.interests.indexOf('design'));
  assert.ok(run.brief!.preferences[0]!.startsWith('from their note "Summer plan"'));
  assert.ok(run.brief!.avoid.includes('harbor data co'));

  const feed = s.student().feed;
  // What the note rules out is gone, including results found before the note existed.
  assert.ok(before.some((f) => f.opportunity.organizer === 'Harbor Data Co'));
  assert.ok(!feed.some((f) => f.opportunity.organizer === 'Harbor Data Co'));
  // What the note asks for is at the top, above the liked software cards.
  const top = feed.slice(0, 3);
  assert.ok(top.every((f) => f.fromNotes), `top three should come from the notes: ${top.map((f) => f.opportunity.title).join(' | ')}`);
  assert.ok(top.every((f) => f.reason.startsWith('Your notes ask for this')));
  const firstLiked = feed.findIndex((f) => f.reaction === 'like');
  const lastNoted = feed.map((f) => f.fromNotes).lastIndexOf(true);
  assert.ok(firstLiked === -1 || feed.filter((f) => f.fromNotes).length <= firstLiked || lastNoted < feed.length, 'liked cards do not outrank noted ones');
  assert.ok(feed.findIndex((f) => f.fromNotes) < (firstLiked === -1 ? Infinity : firstLiked));
});

test('experience: a résumé is read for the agents, entries are optional throughout, and both shape the search', async () => {
  const made: AgentSystem[] = [];
  const { app } = createApp(new LocalStore(null), {}, {
    demo: system(),
    webConfig: { apiKey: 'k', projectId: 'p' },
    verify: async (token) => (token === 'ok' ? { uid: 'u1', name: 'Ana', email: null, picture: null, provider: 'google', emailVerified: true } : Promise.reject(new Error('bad'))),
    forUser: () => { const s = system(); made.push(s); return s; },
  });
  const auth = { authorization: 'Bearer ok' };
  const upload = (path: string, body: BodyInit, type: string, name = 'My%20R%C3%A9sum%C3%A9.txt', headers: Record<string, string> = auth) =>
    app.request(path, { method: 'PUT', headers: { ...headers, 'content-type': type, 'x-file-name': name }, body });

  // The demo student is shared, so nothing personal can be uploaded to it.
  assert.equal((await upload('/api/students/demo/resume', 'x', 'text/plain', 'r.txt', {})).status, 403);
  assert.equal((await upload('/api/students/me/resume', 'x', 'text/plain', 'r.txt', {})).status, 401);
  assert.equal((await upload('/api/students/me/resume', 'x', 'application/zip')).status, 415);
  assert.equal((await upload('/api/students/me/resume', '', 'text/plain')).status, 400);

  const res = await upload('/api/students/me/resume', 'Ana Lima\nCybersecurity club captain. Built a network scanner in Python.', 'text/plain');
  const info = ((await res.json()) as any).resume;
  assert.deepEqual({ name: info.name, type: info.type, readable: info.readable }, { name: 'My Résumé.txt', type: 'text/plain', readable: true });
  const s = made[0]!;
  // The page is told about the file, never sent the file or its text.
  assert.deepEqual(Object.keys(s.student().resume!).sort(), ['name', 'readable', 'size', 'type', 'uploadedAt']);
  const back = await app.request('/api/students/me/resume', { headers: auth });
  assert.match(await back.text(), /network scanner/);

  // Entries: every part is optional, an empty entry is dropped, odd dates are blanked.
  const put = await app.request('/api/students/me/profile', {
    method: 'PUT',
    headers: { ...auth, 'content-type': 'application/json' },
    body: JSON.stringify({ preferences: { fields: [], experience: { linkedin: ' linkedin.com/in/ana ', links: ['github.com/ana', ''], entries: [{ role: 'Research assistant', organization: 'Saffron Bio', start: '2026-06', end: 'soon', skills: ['Lab work', ' '] }, { organization: 'Robotics team' }, {}] } } }),
  });
  const exp = ((await put.json()) as any).student.profile.preferences.experience;
  assert.equal(exp.linkedin, 'linkedin.com/in/ana');
  assert.deepEqual(exp.links, ['github.com/ana']);
  assert.equal(exp.entries.length, 2);
  assert.deepEqual(exp.entries[0], { kind: '', role: 'Research assistant', organization: 'Saffron Bio', location: '', start: '2026-06', end: '', current: false, summary: '', skills: ['Lab work'], link: '' });

  await new Promise((r) => setTimeout(r, 900));
  await s.idle();
  const brief = s.currentRun()!.brief!;
  // Background adds areas (security from the résumé, bio and hardware from the entries) behind what was asked for.
  assert.ok(brief.interests.includes('security') && brief.interests.includes('bio'));
  assert.ok(brief.interests.indexOf('software') < brief.interests.indexOf('security'), 'stated interests stay ahead of background');
  assert.ok(brief.preferences.includes('builds on their experience: Research assistant at Saffron Bio'));
  assert.ok(brief.preferences.includes('matches the skills on their résumé'));

  assert.equal((await app.request('/api/students/me/resume', { method: 'DELETE', headers: auth })).status, 200);
  assert.equal(s.student().resume, null);
});

test('experience: text is read out of a PDF résumé', async () => {
  const { readResume } = await import('../src/resume.ts');
  const objs: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const stream = 'BT /F1 12 Tf 20 100 Td (Maya Tran Python SQL intern) Tj ET';
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  assert.equal(await readResume(new TextEncoder().encode(pdf), 'application/pdf'), 'Maya Tran Python SQL intern');
  // A file that is not really a PDF gives no text, and does not throw.
  assert.equal(await readResume(new TextEncoder().encode('not a pdf'), 'application/pdf'), null);
});

test('the host slices scout leads to scoutMaxLeads so extra pairs are not extracted', async () => {
  const urls = ['a', 'b', 'c', 'd'].map((id) => `https://example.org/${id}`);
  class Flood extends SimBrain {
    override async planJobs(assignment: Parameters<SimBrain['planJobs']>[0]) {
      if (assignment.category !== 'internship') return [];
      return [{ label: 'flood', query: 'flood', lensValue: 'flood' }];
    }
    override async scout() {
      return urls.map((url, i) => ({ title: `Lead ${i + 1}`, url }));
    }
    override async extract(lead: { title: string; url: string }) {
      return {
        type: 'internship' as const,
        title: lead.title,
        organizer: 'Org',
        sourceUrl: lead.url,
        actionUrl: null,
        format: 'online' as const,
        location: null,
        field: 'software',
        tags: [],
        eligibility: null,
        eligibleYears: ['Freshman' as const],
        deadline: '2026-12-31',
        deadlineSource: 'official' as const,
        startTime: null,
        image: null,
        evidence: [{ field: 'deadline', quote: 'Deadline December 31, 2026', url: lead.url }],
      };
    }
  }
  const runWith = async (scoutMaxLeads: number) => {
    const s = new AgentSystem(
      new Flood({ speed: 0, now: () => NOW }),
      { now: () => NOW, feedTarget: 0, slots: 1, maxJobs: 20, scoutMaxLeads },
      { categories: ['internship'] },
    );
    await s.trigger('first');
    await s.idle();
    const run = s.currentRun()!;
    return {
      scout: run.jobs.find((j) => j.kind === 'scout')?.result,
      extracts: run.jobs.filter((j) => j.kind === 'extract' && j.status === 'done').length,
    };
  };
  const cli = await runWith(2);
  assert.equal(cli.scout, '2 leads');
  assert.equal(cli.extracts, 2);
  const api = await runWith(4);
  assert.equal(api.scout, '4 leads');
  assert.equal(api.extracts, 4);
});

test('a small run budget still reads postings: searching cannot use the whole budget', async () => {
  const s = system({ maxJobs: 8 });
  await s.trigger('first');
  const run = s.currentRun()!;
  const done = (kind: string) => run.jobs.filter((j) => j.kind === kind && j.status === 'done').length;
  assert.equal(done('scout'), 4, 'one scout per manager');
  assert.ok(done('extract') >= 4, 'at least one posting read per manager');
  assert.ok(run.stats.candidates > 0 && s.student().feed.length > 0);
});

test('validation: every posting is reviewed by both agents, and kept when it passes the hard checks and meets the minimum match', async () => {
  // Room to read every lead, so the closed and the upper-years postings below are both found.
  const s = system({ maxJobs: 40 });
  await s.trigger('first');
  const run = s.currentRun()!;
  // Nothing the workers brought back skips review.
  assert.equal(run.validations.length, run.stats.candidates);
  assert.ok(run.validations.length > 10);
  for (const v of run.validations) {
    assert.deepEqual(v.reviews.map((r) => r.focus), ['criteria', 'status']);
    assert.ok(v.reviews.every((r) => r.status !== 'checking' && r.reason), `both reviews finished for ${v.title}`);
    assert.equal(v.status, v.reviews.every((r) => r.status === 'kept') ? 'kept' : 'rejected');
  }
  // The two agents catch different things: a closed posting passes the criteria review and fails the status review...
  const closed = run.validations.find((v) => v.title === 'STEM Leadership Scholarship')!;
  assert.deepEqual(closed.reviews.map((r) => r.status), ['kept', 'rejected']);
  assert.match(closed.reason!, /^Status reviewer: Closed/);
  // ...and one for upper years only is open, but scores below the minimum match.
  const upperYears = run.validations.find((v) => v.title === 'Backend Engineering Intern')!;
  assert.deepEqual(upperYears.reviews.map((r) => r.status), ['rejected', 'kept']);
  assert.equal(upperYears.belowThreshold, true);
  assert.ok(upperYears.match!.score < 30);
  assert.match(upperYears.reason!, /^Below your minimum match: \d+% \(minimum 30%\)/);
  assert.equal(upperYears.match!.factors.find((f) => f.factor === 'year')?.score, 0);
  // The feed holds exactly the postings both kept.
  assert.deepEqual(s.student().feed.map((f) => f.opportunity.id).sort(), run.validations.filter((v) => v.status === 'kept').map((v) => v.id).sort());
});

test('validation: a review that cannot be done counts against the posting, and it is reviewed again next run', async () => {
  class Flaky extends SimBrain {
    fail = true;
    override async validate(...args: Parameters<SimBrain['validate']>) {
      if (this.fail && args[3] === 'status' && args[0].title === 'Software Engineering Intern') throw new Error('page timed out');
      return super.validate(...args);
    }
  }
  const brain = new Flaky({ speed: 0, now: () => NOW });
  const s = new AgentSystem(brain, { now: () => NOW });
  await s.trigger('first');
  const first = s.currentRun()!.validations.find((v) => v.title === 'Software Engineering Intern')!;
  assert.equal(first.status, 'rejected');
  assert.match(first.reason!, /Status reviewer: Could not be reviewed: page timed out/);
  assert.ok(!s.student().feed.some((f) => f.opportunity.title === 'Software Engineering Intern'));
  // Not written off for good: once the review works, it gets in.
  brain.fail = false;
  await s.trigger('manual');
  assert.ok(s.student().feed.some((f) => f.opportunity.title === 'Software Engineering Intern'));
});

test('validation: the word placeholder is not a decision, so the posting is reviewed again', async () => {
  class Placeholder extends SimBrain {
    bad = true;
    override async validate(...args: Parameters<SimBrain['validate']>) {
      if (this.bad && args[3] === 'status' && args[0].title === 'Software Engineering Intern') {
        return { keep: false, reason: 'placeholder', fit: 0, record: args[0] };
      }
      return super.validate(...args);
    }
  }
  const brain = new Placeholder({ speed: 0, now: () => NOW });
  const s = new AgentSystem(brain, { now: () => NOW, feedTarget: 0 });
  await s.trigger('first');
  const first = s.currentRun()!.validations.find((v) => v.title === 'Software Engineering Intern')!;
  assert.match(first.reason!, /Status reviewer: Could not be reviewed: the reviewer gave no answer/);
  assert.ok(!s.memorySnapshot().learned.rejected.some((r) => r.url.includes('software-engineering-intern')));
  assert.ok(s.currentRun()!.log.some((l) => l.text.startsWith('Funnel:')));
  brain.bad = false;
  await s.trigger('manual');
  assert.ok(s.student().feed.some((f) => f.opportunity.title === 'Software Engineering Intern'));
});

test('API: a roadmap is written by the model from the request, and refused honestly without one', async () => {
  const { cached, fullEnough, roadmapPrompt, RoadmapRequest } = await import('../src/roadmap.ts');
  const body = {
    kind: 'job',
    goal: 'Backend Intern at Cinder',
    profile: { major: 'Computer Science', year: 'Sophomore', skills: ['Python'], notes: ['No unpaid roles'], experience: [{ role: 'Tutor', organization: 'SRJC' }] },
    posting: { title: 'Backend Intern', organizer: 'Cinder', type: 'internship', tags: ['Go'], materials: ['Resume'], prompts: ['Why us?'], status: 'applied' },
    knownPaths: [{ outcome: 'Backend intern', timeline: ['Built an API'] }],
  };
  const prompt = roadmapPrompt(RoadmapRequest.parse(body));
  // Each form ends with the shape it needs, and a thin answer is recognised so it can be asked for again.
  assert.match(prompt, /No step may have kind "apply"/);
  const career = RoadmapRequest.parse({ kind: 'career', goal: 'Software engineering', profile: {} });
  assert.match(roadmapPrompt(career), /at least thirty steps/);
  const step = (kind: string) => ({ title: 't', detail: 'd', kind, source: 'people', hours: 1, skills: [], strength: '', why: [], resources: [] });
  const sized = (phases: number, each: number, kind = 'learn') => ({ summary: 's', fit: { matched: [], missing: [] }, howPeopleGotIn: [], process: [], relatedPaths: [], phases: Array.from({ length: phases }, (_, i) => ({ title: `p${i}`, window: '', steps: Array.from({ length: each }, () => step(kind)) })) }) as never;
  assert.equal(fullEnough(career, sized(3, 4)), false);
  assert.equal(fullEnough(career, sized(6, 5)), true);
  // Once the student has picked, the roadmap is built from the picks: each with things to do, each category with more to add.
  const chosen = RoadmapRequest.parse({ kind: 'career', goal: 'Finance', profile: {}, chosen: [{ category: 'People and communities', title: 'Join the student investment club' }] });
  const built = roadmapPrompt(chosen);
  assert.match(built, /People and communities: Join the student investment club/);
  assert.match(built, /Add no step they did not choose/);
  const plan = (actions: string[], more: unknown[]) => ({ ...(sized(1, 1) as object), phases: [{ title: 'People and communities', window: '', more, steps: [{ ...step('join'), actions }] }] }) as never;
  assert.equal(fullEnough(chosen, plan([], [])), false);
  assert.equal(fullEnough(chosen, plan(['Go to a meeting', 'Pitch a stock'], [{ title: 'Case competition', why: 'w' }])), true);
  assert.equal(fullEnough(RoadmapRequest.parse(body), sized(3, 2, 'apply')), false);
  assert.equal(fullEnough(RoadmapRequest.parse(body), sized(3, 2)), true);
  // Notes lead the prompt, and the application's status reaches the writer.
  assert.ok(prompt.indexOf('No unpaid roles') < prompt.indexOf('Skills'));
  assert.match(prompt, /Application status: applied/);
  assert.match(prompt, /Tutor at SRJC/);
  assert.match(prompt, /Résumé: none uploaded/);
  assert.match(roadmapPrompt(RoadmapRequest.parse({ ...body, resume: 'Built a ledger service' })), /Résumé text:\nBuilt a ledger service/);

  let calls = 0;
  const roadmap = { summary: 's', fit: { score: 50, met: ['Python'], missing: ['Go'] }, phases: [{ title: 'While you wait', window: 'Now', more: [], steps: [] }], howPeopleGotIn: [], process: [], relatedPaths: [] };
  const writer = cached(async () => (calls++, { data: roadmap, citations: ['https://example.com/a'] }));
  const post = (app: ReturnType<typeof createApp>['app'], payload: unknown) => app.request('/api/students/demo/roadmap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });

  const live = createApp(new LocalStore(null), {}, { demo: system(), roadmap: writer, grok: { connected: true, mode: 'cli', detail: '' } }).app;
  const res = await post(live, body);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { roadmap, citations: ['https://example.com/a'], writer: 'cli' });
  await post(live, body);
  assert.equal(calls, 1, 'the same request is answered from the cache');
  assert.equal((await post(live, { kind: 'job' })).status, 400);

  const none = createApp(new LocalStore(null), {}, { demo: system() }).app;
  assert.equal((await post(none, body)).status, 503);
});

test('deadlines: a posting with none on its own pages gets one from another listing, with its source, and never a passed date', async () => {
  const FUTURE = new Date(NOW.getTime() + 20 * 86_400_000).toISOString();
  const PAST = new Date(NOW.getTime() - 20 * 86_400_000).toISOString();
  class NoDates extends SimBrain {
    asked: string[] = [];
    // No organizer page states a deadline.
    override async extract(...args: Parameters<SimBrain['extract']>) {
      const c = await super.extract(...args);
      return c ? { ...c, deadline: null } : null;
    }
    // Other listings give a usable date for some, last cycle's for others, and nothing for the rest.
    override async findDeadline(c: Parameters<SimBrain['findDeadline']>[0]) {
      this.asked.push(c.title);
      const n = this.asked.length % 3;
      if (n === 0) return null;
      return { deadline: n === 1 ? FUTURE : PAST, url: 'https://listings.example/post', quote: 'Apply by the date shown' };
    }
  }
  const brain = new NoDates({ speed: 0, now: () => NOW });
  const s = new AgentSystem(brain, { now: () => NOW, feedTarget: 0 });
  await s.trigger('first');
  const feed = s.student().feed.map((f) => f.opportunity);
  assert.ok(feed.length >= 3);
  // Every kept posting without a deadline was looked up.
  assert.equal(brain.asked.length, s.currentRun()!.stats.kept);
  const dated = feed.filter((o) => o.deadline);
  assert.ok(dated.length > 0 && dated.length < feed.length);
  for (const o of dated) {
    assert.equal(o.deadline, FUTURE);
    assert.equal(o.deadlineSource, 'listing');
    assert.deepEqual(o.evidence.filter((e) => e.field === 'deadline'), [{ field: 'deadline', quote: 'Apply by the date shown', url: 'https://listings.example/post' }]);
    assert.ok(!o.unknowns.some((u) => u.field === 'deadline'));
  }
  // A passed date or no date at all leaves the deadline marked unknown, not guessed.
  for (const o of feed.filter((x) => !x.deadline)) assert.ok(o.unknowns.some((u) => u.field === 'deadline'));
  assert.ok(s.currentRun()!.jobs.some((j) => j.kind === 'deadline'));
});

test('deadlines: another listing\'s day is the same day in every time zone, and its time is kept', async () => {
  for (const [given, stored] of [['2027-01-15', '2027-01-15'], ['2027-01-15 ', '2027-01-15'], ['2027-01-15T17:00:00-08:00', '2027-01-16T01:00:00.000Z']] as const) {
    class Listed extends SimBrain {
      override async extract(...args: Parameters<SimBrain['extract']>) {
        const c = await super.extract(...args);
        return c ? { ...c, deadline: null } : null;
      }
      override async findDeadline() {
        return { deadline: given, url: 'https://listings.example/post', quote: 'Apply by January 15' };
      }
    }
    const s = new AgentSystem(new Listed({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
    await s.trigger('first');
    const o = s.student().feed[0]!.opportunity;
    assert.equal(o.deadline, stored);
    s.setApplication(o.id, { status: 'to_apply' });
    const shown = (zone: string) => {
      const [, row] = trackerRows(s.trackerItems(), NOW, zone);
      return [row![TRACKER_HEADER.indexOf('Deadline')], row![TRACKER_HEADER.indexOf('Next reminder')]!.slice(0, 10)];
    };
    const days = Object.fromEntries(['America/Los_Angeles', 'UTC', 'Asia/Ho_Chi_Minh'].map((zone) => [zone, shown(zone)]));
    const same = ['2027-01-15', '2027-01-08'];
    const next = ['2027-01-16', '2027-01-09'];
    assert.deepEqual(days, stored.length === 10 ? { 'America/Los_Angeles': same, UTC: same, 'Asia/Ho_Chi_Minh': same } : { 'America/Los_Angeles': same, UTC: next, 'Asia/Ho_Chi_Minh': next });
  }
});

test('deadlines: a deadline read from the organizer is marked official and is not looked up again', async () => {
  class Counting extends SimBrain {
    asked = 0;
    override async findDeadline() {
      this.asked++;
      return null;
    }
  }
  const brain = new Counting({ speed: 0, now: () => NOW });
  const s = new AgentSystem(brain, { now: () => NOW, feedTarget: 0 });
  await s.trigger('first');
  const feed = s.student().feed.map((f) => f.opportunity);
  const dated = feed.filter((o) => o.deadline);
  assert.ok(dated.length > 0);
  assert.ok(dated.every((o) => o.deadlineSource === 'official'));
  // Only the postings without a deadline were sent to a deadline finder.
  assert.equal(brain.asked, s.currentRun()!.jobs.filter((j) => j.kind === 'deadline').length);
  assert.ok(brain.asked < s.currentRun()!.stats.kept);
});

// ---- the student's memory --------------------------------------------------------------------

/** A backend over one data file, with two accounts that can sign in. Opening it again is a restart. */
function backendOn(file: string | null, brains: SimBrain[] = [], opts: { maxJobs?: number } = {}) {
  const users: Record<string, AuthUser> = {
    'token-ana': { uid: 'u1', name: 'Ana Lima', email: null, picture: null, provider: 'google', emailVerified: true },
    'token-ben': { uid: 'u2', name: 'Ben Ode', email: null, picture: null, provider: 'google', emailVerified: true },
  };
  const made = new Map<string, AgentSystem>();
  const store = new LocalStore(file);
  const { app } = createApp(store, {}, {
    demo: new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 }),
    webConfig: { apiKey: 'k', projectId: 'p', authDomain: 'p.firebaseapp.com' },
    verify: async (token) => users[token] ?? Promise.reject(new Error('bad token')),
    saveDelayMs: 5,
    forUser: (user) => {
      const s = new AgentSystem(brains.shift() ?? new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0, typingPauseMs: 30, ...opts }, { name: user.name!.split(' ')[0]! });
      made.set(user.uid, s);
      return s;
    },
  });
  const call = async (method: string, path: string, token?: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: (await res.json()) as any };
  };
  const settle = async (uid: string) => {
    await made.get(uid)?.idle();
    await new Promise((r) => setTimeout(r, 40));
  };
  return { call, made, store, settle };
}

const tmpFile = async () => {
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  return join(mkdtempSync(join(tmpdir(), 'bearok-memory-')), 'store.json');
};

test('memory: the profile, reactions, results and searches are stored under the account and come back after a restart', async () => {
  const file = await tmpFile();
  const first = backendOn(file);
  await first.call('PUT', '/api/students/me/profile', 'token-ana', { categories: ['internship', 'event'], preferences: { notes: [{ title: 'Wanted', body: 'Paid work with data' }] } });
  await first.call('POST', '/api/students/me/runs', 'token-ana');
  await new Promise((r) => setTimeout(r, 900));
  await first.settle('u1');
  const before = (await first.call('GET', '/api/students/me/state', 'token-ana')).body.student;
  assert.ok(before.feed.length >= 3);
  const [liked, saved, disliked] = before.feed.map((f: any) => f.opportunity.id);
  await first.call('POST', '/api/students/me/interactions', 'token-ana', { opportunityId: liked, action: 'like' });
  await first.call('POST', '/api/students/me/interactions', 'token-ana', { opportunityId: saved, action: 'save' });
  await first.call('POST', '/api/students/me/interactions', 'token-ana', { opportunityId: disliked, action: 'dislike' });
  await first.call('PUT', `/api/students/me/applications/${saved}`, 'token-ana', { status: 'to_apply' });
  await first.settle('u1');
  const mid = (await first.call('GET', '/api/students/me/state', 'token-ana')).body.student;

  // The backend stops and starts again: a new process reading the same data.
  const second = backendOn(file);
  const after = (await second.call('GET', '/api/students/me/state', 'token-ana')).body.student;
  assert.deepEqual(after.profile, mid.profile);
  assert.equal(after.profile.preferences.notes[0].body, 'Paid work with data');
  assert.deepEqual(after.feed.map((f: any) => f.opportunity.id), mid.feed.map((f: any) => f.opportunity.id));
  assert.ok(!after.feed.some((f: any) => f.opportunity.id === disliked), 'the dislike is remembered');
  assert.deepEqual(after.memory.counts, mid.memory.counts);
  assert.equal(after.runCount, mid.runCount);
  assert.deepEqual(after.applications.map((a: any) => [a.opportunityId, a.status]), [[saved, 'to_apply']]);

  // Both sections are there, and they are different things.
  const memory = (await second.call('GET', '/api/students/me/memory', 'token-ana')).body;
  assert.equal(memory.stored, true);
  assert.equal(memory.profile.profile.name, 'Ana');
  assert.deepEqual(memory.learned.interactions.map((i: any) => i.action), ['like', 'save', 'dislike']);
  assert.ok(memory.learned.counts.searches > 0 && memory.learned.searches.every((s: any) => s.query && s.at && Array.isArray(s.leads)));
  assert.equal(memory.learned.counts.found, memory.learned.found.length);
  assert.ok(memory.learned.runs.length >= 1 && memory.learned.runs.every((r: any) => r.status === 'complete'));

  // It belongs to Ana's account alone.
  const ben = (await second.call('GET', '/api/students/me/memory', 'token-ben')).body;
  assert.equal(ben.profile.profile.name, 'Ben');
  assert.equal(ben.learned.counts.found, 0);
  assert.equal(ben.learned.counts.searches, 0);
});

test('memory: later searches are told what was already searched, and do not check a rejected posting again', async () => {
  const told: string[][] = [];
  class Listening extends SimBrain {
    override async planJobs(...args: Parameters<SimBrain['planJobs']>) {
      told.push([...(args[2] ?? [])]);
      return super.planJobs(...args);
    }
  }
  const file = await tmpFile();
  // Room to read every lead, so the second run meets the postings the first one turned down.
  const first = backendOn(file, [new Listening({ speed: 0, now: () => NOW })], { maxJobs: 40 });
  await first.call('POST', '/api/students/me/runs', 'token-ana');
  await new Promise((r) => setTimeout(r, 50));
  await first.settle('u1');
  assert.ok(told.length > 0 && told.every((t) => t.length === 0), 'nothing had been searched before the first run');
  const ran = (await first.call('GET', '/api/students/me/memory', 'token-ana')).body.learned;
  const rejectedBefore = ran.counts.rejected;
  assert.ok(rejectedBefore > 0);

  // After a restart the next run starts from the remembered searches.
  told.length = 0;
  const second = backendOn(file, [new Listening({ speed: 0, now: () => NOW })], { maxJobs: 40 });
  await second.call('POST', '/api/students/me/runs', 'token-ana');
  await new Promise((r) => setTimeout(r, 50));
  await second.settle('u1');
  const queries = new Set(ran.searches.map((s: any) => s.query));
  assert.ok(told.some((t) => t.length > 0));
  assert.ok(told.flat().every((q) => queries.has(q)));
  const run = (await second.call('GET', '/api/students/me/state', 'token-ana')).body.run;
  assert.equal(run.trigger, 'manual', 'a remembered student is not treated as new');
  assert.ok(run.log.some((l: any) => l.text.includes('turned down in an earlier run')));
});

test('memory: the student\'s own section wins over what the app learned', async () => {
  const file = await tmpFile();
  const first = backendOn(file);
  await first.call('POST', '/api/students/me/runs', 'token-ana');
  await new Promise((r) => setTimeout(r, 50));
  await first.settle('u1');
  const feed = (await first.call('GET', '/api/students/me/state', 'token-ana')).body.student.feed;
  // The history says they like this organizer; then a note rules it out.
  const target = feed[0].opportunity;
  await first.call('POST', '/api/students/me/interactions', 'token-ana', { opportunityId: target.id, action: 'like' });
  await first.call('PUT', '/api/students/me/profile', 'token-ana', { preferences: { notes: [{ title: 'Skip', body: `Do not show ${target.organizer}` }] } });
  await new Promise((r) => setTimeout(r, 120));
  await first.settle('u1');
  const second = backendOn(file);
  const after = (await second.call('GET', '/api/students/me/state', 'token-ana')).body.student;
  assert.equal(after.memory.counts.like, 1);
  assert.ok(!after.feed.some((f: any) => f.opportunity.organizer === target.organizer));
});

test('memory: deleting the account removes what was stored', async () => {
  const file = await tmpFile();
  const first = backendOn(file);
  await first.call('POST', '/api/students/me/runs', 'token-ana');
  await new Promise((r) => setTimeout(r, 50));
  await first.settle('u1');
  assert.ok(await first.store.loadStudent('u1'));
  assert.equal((await first.call('DELETE', '/api/students/me', 'token-ana')).status, 200);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(await first.store.loadStudent('u1'), null);
  const second = backendOn(file);
  assert.equal((await second.call('GET', '/api/students/me/state', 'token-ana')).body.student.runCount, 0);
});

test('memory: postings are kept and stored as soon as they pass review, so a run that stops part way loses none of them', async () => {
  // The run breaks at its last step, after every posting was reviewed.
  class BreaksLate extends SimBrain {
    override async present(): Promise<Map<string, string>> {
      throw new Error('stopped');
    }
  }
  const s = new AgentSystem(new BreaksLate({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  let saves = 0;
  s.onChange(() => saves++);
  await s.trigger('first');
  const run = s.currentRun()!;
  assert.equal(run.status, 'failed');
  const kept = run.validations.filter((v) => v.status === 'kept').map((v) => v.id).sort();
  assert.ok(kept.length > 0);
  assert.deepEqual(s.student().feed.map((f) => f.opportunity.id).sort(), kept);
  assert.ok(saves > kept.length, 'the memory was saved as each posting was kept');

  // What was stored comes back in a new backend, and the next search builds on it.
  const next = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  next.restore(JSON.parse(JSON.stringify(s.memorySnapshot())));
  assert.deepEqual(next.student().feed.map((f) => f.opportunity.id).sort(), kept);
  await next.trigger('manual');
  const after = next.student().feed.map((f) => f.opportunity.id);
  assert.ok(kept.every((id) => after.includes(id)), 'nothing found earlier was dropped');
  assert.ok(after.length > kept.length, 'the new search added to what was there');
});


const until = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 5));
  }
};

test('restore: a restart brings back the latest run, and one still running is marked stopped', async () => {
  const s = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  await s.trigger('first');
  const finished = s.currentRun()!;
  assert.equal(finished.status, 'complete');
  const saved = JSON.parse(JSON.stringify(s.memorySnapshot()));
  assert.equal(saved.learned.lastRun.status, 'complete');
  assert.equal(saved.learned.lastRun.number, finished.number);

  const restarted = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  assert.equal(restarted.currentRun(), null);
  restarted.restore(saved);
  const back = restarted.currentRun()!;
  assert.equal(back.number, finished.number);
  assert.equal(back.status, 'complete');
  assert.equal(back.stats.kept, finished.stats.kept);
  assert.ok(back.log.length > 0);
  assert.ok(back.agents.length > 0);

  // A save from before the full snapshot was stored still has the outline.
  delete saved.learned.lastRun;
  const fromOutline = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  fromOutline.restore(saved);
  assert.equal(fromOutline.currentRun()!.number, finished.number);
  assert.equal(fromOutline.currentRun()!.status, 'complete');
  assert.equal(fromOutline.currentRun()!.stats.kept, finished.stats.kept);

  // A run saved while it was still going must not come back as running.
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  class Holds extends SimBrain {
    override async master(input: Parameters<SimBrain['master']>[0]) {
      await gate;
      return super.master(input);
    }
  }
  const live = new AgentSystem(new Holds({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  const done = live.trigger('first');
  try {
    await until(() => live.currentRun()?.agents.some((agent) => agent.status === 'running') === true);
    const mid = JSON.parse(JSON.stringify(live.memorySnapshot()));
    assert.equal(mid.learned.lastRun.status, 'running');
    const next = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
    next.restore(mid);
    const stopped = next.currentRun()!;
    assert.equal(stopped.status, 'stopped');
    assert.match(stopped.error ?? '', /backend stopped while this search was still running/);
    assert.equal(stopped.finishedAt, NOW.toISOString());
    assert.ok(stopped.agents.every((agent) => agent.status !== 'running'));
    assert.ok(stopped.jobs.every((job) => job.status !== 'running' && job.status !== 'queued'));
    assert.ok(stopped.validations.every((validation) => validation.status !== 'checking'));
    assert.equal(next.searchHistory().runs.find((run) => run.number === stopped.number)?.status, 'stopped');
  } finally {
    release();
    await done;
  }
});

test('storing: postings reach the feed and the stored memory while other workers are still searching', async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  // One search manager's scouts are slow; the others finish.
  class SlowManager extends SimBrain {
    override async scout(...args: Parameters<SimBrain['scout']>) {
      if (args[1].managerId === 'manager-4') await gate;
      return super.scout(...args);
    }
  }
  const s = new AgentSystem(new SlowManager({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  const saved: number[] = [];
  s.onChange(() => saved.push(s.memorySnapshot().learned.opportunities.length));
  const done = s.trigger('first');
  await until(() => s.student().feed.length > 0);
  assert.equal(s.currentRun()!.status, 'running', 'the run is still going');
  assert.ok(s.currentRun()!.jobs.some((j) => j.kind === 'scout' && j.status === 'running'), 'a scout is still searching');
  assert.ok(s.memorySnapshot().learned.opportunities.length > 0, 'already in the memory that is saved');
  assert.ok(saved.some((n) => n > 0), 'and a save was asked for');
  release();
  await done;
  assert.equal(s.currentRun()!.status, 'complete');
  assert.ok(s.student().feed.length > saved.find((n) => n > 0)!);
});

test('storing: a posting read but not yet reviewed is stored as pending, and reviewed first by the next run', async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let stuck = '';
  // Reviews of one posting never finish: the backend stops while they run.
  class Stops extends SimBrain {
    override async validate(...args: Parameters<SimBrain['validate']>) {
      if (!stuck) stuck = args[0].title;
      if (args[0].title === stuck) await gate;
      return super.validate(...args);
    }
  }
  const s = new AgentSystem(new Stops({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  void s.trigger('first');
  await until(() => s.currentRun()!.validations.filter((v) => v.status !== 'checking').length >= 3);
  const memory = JSON.parse(JSON.stringify(s.memorySnapshot()));
  assert.ok(memory.learned.pending.some((p: any) => p.candidate.title === stuck), 'stored before any review came back');
  assert.ok(!memory.learned.pending.some((p: any) => memory.learned.opportunities.some((o: Opportunity) => o.title === p.candidate.title)), 'kept ones leave pending');

  // A new backend starts from that memory: the unreviewed posting is reviewed, not lost.
  const next = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  next.restore(memory);
  await next.trigger('manual');
  const run = next.currentRun()!;
  assert.ok(run.log.some((l) => l.text.includes('were not reviewed before it stopped')));
  const v = run.validations.find((x) => x.title === stuck)!;
  assert.ok(v && v.status !== 'checking');
  assert.equal(next.memorySnapshot().learned.pending?.length ?? 0, 0, 'nothing is left pending after a full run');
  release();
});

test('saved: what the student saved and liked travels with their state, and saved cards stay when the feed stops showing their kind', async () => {
  const s = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  await s.trigger('first');
  const feed = s.student().feed.map((f) => f.opportunity);
  const internship = feed.find((o) => o.type === 'internship')!;
  const other = feed.find((o) => o.type !== 'internship')!;
  s.interact(internship.id, 'save');
  s.interact(other.id, 'save');
  s.interact(other.id, 'like');
  // Saving twice takes it back.
  s.interact(other.id, 'save');
  let state = s.student();
  assert.deepEqual(state.saved, [internship.id]);
  assert.deepEqual(state.liked, [other.id]);
  assert.deepEqual(state.savedItems.map((e) => e.opportunity.id), [internship.id]);

  // The student stops asking for internships: gone from the feed, still on the Saved page.
  s.setProfile({ categories: ['event'] });
  state = s.student();
  assert.ok(!state.feed.some((e) => e.opportunity.id === internship.id));
  assert.deepEqual(state.savedItems.map((e) => e.opportunity.id), [internship.id]);

  // And it comes back with the memory on another device.
  const other2 = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  other2.restore(JSON.parse(JSON.stringify(s.memorySnapshot())));
  assert.deepEqual(other2.student().saved, [internship.id]);
  assert.deepEqual(other2.student().savedItems.map((e) => e.opportunity.id), [internship.id]);
});

test('search for more: asking for one kind puts every search manager on it, and adds it to what the student looks for', async () => {
  const s = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 }, { categories: ['internship'] });
  await s.trigger('first');
  assert.ok(!s.student().feed.some((f) => f.opportunity.type === 'research'));

  const { app } = createApp(new LocalStore(null), {}, { demo: s });
  const res = await app.request('/api/students/demo/runs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'research' }) });
  assert.equal(res.status, 202);
  await s.idle();
  const run = s.currentRun()!;
  assert.equal(run.trigger, 'manual');
  assert.deepEqual(run.assignments.map((a) => a.category), ['program', 'program', 'program', 'program']);
  assert.ok(run.assignments.every((a) => a.focus.includes('research positions')));
  assert.ok(run.log.some((l) => l.text.includes('asked for more research positions')));
  assert.ok(s.student().profile.categories.includes('program'), 'research is now something they look for');
  assert.ok(s.student().feed.some((f) => f.opportunity.type === 'research'), 'and research reaches the feed');

  // The next ordinary run is split as usual again.
  await s.trigger('manual');
  assert.ok(new Set(s.currentRun()!.assignments.map((a) => a.category)).size > 1);
  // An unknown kind is an ordinary search.
  await app.request('/api/students/demo/runs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'nonsense' }) });
  await s.idle();
  assert.ok(!s.currentRun()!.log.some((l) => l.text.includes('asked for more')));
});

test('stop: a search stopped part way keeps what it checked, leaves the rest pending, and nothing starts on its own', async () => {
  const { currentSignal, StoppedError } = await import('../src/agents/stop.ts');
  let called = 0;
  // One manager's scouts run until the search is stopped, like a slow page; the rest finish.
  class Slow extends SimBrain {
    override async scout(...args: Parameters<SimBrain['scout']>) {
      if (args[1].managerId === 'manager-4') {
        await new Promise((_, reject) => {
          const signal = currentSignal()!;
          if (signal.aborted) return reject(new StoppedError());
          signal.addEventListener('abort', () => reject(new StoppedError()), { once: true });
        });
      }
      return super.scout(...args);
    }
    override async present(...args: Parameters<SimBrain['present']>) {
      called++;
      return super.present(...args);
    }
  }
  // A feed target that is never met, so an unstopped run would be followed by another.
  const s = new AgentSystem(new Slow({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 500, maxFillRuns: 3 });
  const { app } = createApp(new LocalStore(null), {}, { demo: s });
  const stop = async () => ((await (await app.request('/api/students/demo/runs/stop', { method: 'POST' })).json()) as any).stopped;

  assert.equal(await stop(), false, 'nothing to stop');
  void s.trigger('first');
  await until(() => s.student().feed.length > 0);
  const keptBefore = s.student().feed.map((f) => f.opportunity.id);
  assert.equal(await stop(), true);
  await s.idle();

  const run = s.currentRun()!;
  assert.equal(run.status, 'stopped');
  assert.ok(run.log.some((l) => l.text.startsWith('Stopped by you.')));
  assert.equal(called, 0, 'the steps after the stop did not run');
  assert.equal(s.student().runCount, 1, 'no search followed on its own');
  assert.ok(keptBefore.every((id) => s.student().feed.some((f) => f.opportunity.id === id)), 'what was checked stays');
  assert.ok(run.jobs.filter((j) => j.kind === 'scout' && j.label.includes(run.assignments[3]!.focus[0]!) ).every((j) => j.status !== 'running'));
  assert.ok(!run.agents.some((a) => a.status === 'running'));
  // A second stop has nothing to stop.
  assert.equal(await stop(), false);
});

test('stop: postings cut off mid-review are reviewed first by the next search', async () => {
  const { currentSignal, StoppedError } = await import('../src/agents/stop.ts');
  let hold = true;
  class SlowReview extends SimBrain {
    override async validate(...args: Parameters<SimBrain['validate']>) {
      if (hold && args[3] === 'status') {
        await new Promise((_, reject) => {
          const signal = currentSignal()!;
          if (signal.aborted) return reject(new StoppedError());
          signal.addEventListener('abort', () => reject(new StoppedError()), { once: true });
        });
      }
      return super.validate(...args);
    }
  }
  const s = new AgentSystem(new SlowReview({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  void s.trigger('first');
  await until(() => s.currentRun()!.validations.length >= 3);
  s.stop();
  await s.idle();
  const pending = s.memorySnapshot().learned.pending ?? [];
  assert.ok(pending.length >= 3, 'the postings under review were kept');
  assert.ok(s.currentRun()!.validations.every((v) => v.status === 'checking'), 'none was rejected because of the stop');
  assert.equal(s.memorySnapshot().learned.rejected.length, 0);

  hold = false;
  await s.trigger('manual');
  assert.ok(s.currentRun()!.log.some((l) => l.text.includes('were not reviewed before it stopped')));
  assert.equal(s.currentRun()!.status, 'complete');
  assert.equal(s.memorySnapshot().learned.pending?.length ?? 0, 0);
});

test('disliked cards are listed with the state, most recent first, and a second dislike puts a card back in the feed', async () => {
  const { AgentSystem } = await import('../src/agents/system.ts');
  const { SimBrain } = await import('../src/agents/simBrain.ts');
  let t = Date.parse('2026-11-26T10:00:00Z');
  const s = new AgentSystem(new SimBrain({ speed: 0, now: () => new Date(t) }), { now: () => new Date(t), feedTarget: 0 });
  await s.trigger('first');
  const [a, b] = s.student().feed.map((f) => f.opportunity.id);
  assert.ok(a && b);
  s.interact(a, 'dislike');
  t += 1000;
  s.interact(b, 'dislike');
  let st = s.student();
  assert.deepEqual(st.dislikedItems.map((e) => e.opportunity.id), [b, a], 'most recent first');
  assert.ok(st.dislikedItems.every((e) => e.reaction === 'dislike'));
  assert.ok(!st.feed.some((f) => f.opportunity.id === a || f.opportunity.id === b), 'still out of the feed');
  // Taking the dislike back.
  s.interact(a, 'dislike');
  st = s.student();
  assert.deepEqual(st.dislikedItems.map((e) => e.opportunity.id), [b]);
  assert.ok(st.feed.some((f) => f.opportunity.id === a), 'back in the feed');
});
