// A new account searches for the student who made it, not for the demo student it was built from.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SimBrain } from '../src/agents/simBrain.ts';
import * as systems from '../src/agents/system.ts';
import { createApp } from '../src/app.ts';
import { LocalStore } from '../src/store/local.ts';

const NOW = new Date('2026-11-18T20:00:00Z');
const { AgentSystem } = systems;
const sim = () => new SimBrain({ speed: 0, now: () => NOW });
const newAccount = (name: string) => new AgentSystem(sim(), { now: () => NOW, feedTarget: 0 }, systems.blankProfile?.(name) ?? { name });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const JOURNALIST = { major: 'Journalism', interests: ['Writing and journalism'], skills: [], careerInterests: ['Journalism and media'] };

test('a new account carries nothing about the demo student', () => {
  const { profile } = newAccount('Ana').student();
  assert.deepEqual({ name: profile.name, major: profile.major, interests: profile.interests, skills: profile.skills }, { name: 'Ana', major: '', interests: [], skills: [] });
});

test('opening the app during sign-up starts no search; finishing sign-up does', async (t) => {
  const s = newAccount('Ana');
  const { app } = createApp(new LocalStore(null), {}, {
    demo: new AgentSystem(sim(), { now: () => NOW, feedTarget: 0 }),
    webConfig: { apiKey: 'k', projectId: 'p' },
    verify: async () => ({ uid: 'u1', name: 'Ana', email: null, picture: null, provider: 'google', emailVerified: true }),
    forUser: () => s,
  });
  const headers = { 'content-type': 'application/json', authorization: 'Bearer ok' };
  const reader = (await app.request('/api/students/me/stream', { headers })).body!.getReader();
  t.after(() => reader.cancel());
  void (async () => { while (!(await reader.read()).done); })().catch(() => {});
  await wait(1200);
  await s.idle();
  assert.equal(s.student().runCount, 0, 'nothing is known about the student yet');

  await app.request('/api/students/me/profile', { method: 'PUT', headers, body: JSON.stringify(JOURNALIST) });
  await wait(900);
  await s.idle();
  assert.equal(s.student().runCount, 1);
});

test('sample postings leave the feed once a real model is connected', async () => {
  const s = new AgentSystem(sim(), { now: () => NOW, feedTarget: 0 });
  await s.trigger('first');
  assert.ok(s.student().feed.length > 0);
  const saved = s.student().feed[0]!.opportunity.id;
  s.interact(saved, 'save');
  const live = Object.assign(sim(), { mode: 'live' as const });
  s.useEngine(live as never, {});
  assert.deepEqual(s.student().feed.map((f) => f.opportunity.title), []);
  assert.deepEqual(s.student().savedItems.map((f) => f.opportunity.id), [saved], 'what the student saved stays saved');
  s.useEngine(sim(), {});
  assert.ok(s.student().feed.length > 0, 'and they come back without one');
});

test('a journalism student is not shown sample software and data postings', async () => {
  for (const profile of [JOURNALIST, { ...JOURNALIST, interests: [], careerInterests: [] }]) {
    const s = new AgentSystem(sim(), { now: () => NOW, feedTarget: 0 }, { ...(systems.blankProfile?.('Ana') ?? {}), ...profile });
    await s.trigger('first');
    const titles = s.student().feed.map((f) => f.opportunity.title);
    assert.deepEqual(titles.filter((t) => t !== 'Data Journalism Intern'), []);
  }
});

test('a computer science major with no interests picked still gets software postings', async () => {
  const s = new AgentSystem(sim(), { now: () => NOW, feedTarget: 0 }, { ...(systems.blankProfile?.('Ben') ?? {}), major: 'Computer Science' });
  await s.trigger('first');
  assert.ok(s.student().feed.some((f) => f.opportunity.field === 'software'));
});
