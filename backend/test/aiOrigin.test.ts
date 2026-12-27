// Every model call is counted, and tagged with who started the work: the app on its own or the owner.
// The agents here are the simulated ones, wrapped so each of their calls reports like a real one.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { z } from 'zod';
import { AiCounter, aiCounter, configureAiCounter, countAi } from '../src/ai/counter.ts';
import { currentOrigin, withOrigin, type AiOrigin } from '../src/ai/origin.ts';
import type { AgentsOptions } from '../src/agents/api.ts';
import type { ImageFinder, ImageSubject } from '../src/agents/images.ts';
import { SimBrain } from '../src/agents/simBrain.ts';
import { AgentSystem, type SystemOptions } from '../src/agents/system.ts';
import type { Opportunity } from '../src/agents/types.ts';
import { createApp } from '../src/app.ts';
import { config } from '../src/config.ts';
import { grokJson } from '../src/grok.ts';
import { LocalStore } from '../src/store/local.ts';

const NOW = new Date('2026-11-19T12:00:00Z');

/** The simulated agents' methods that would each be a model call with a live brain. */
const MODEL_CALLS = ['master', 'planJobs', 'scout', 'extract', 'illustrate', 'designPoster', 'drawIcon', 'findDeadline', 'readApplication', 'draftApplication', 'draftEvent', 'validate', 'present'];

interface Call {
  name: string;
  origin: AiOrigin | undefined;
  /** The number of the run it was part of; 0 before any run. */
  run: number;
}

/** A fresh counter and a simulated brain whose calls are counted and written down. */
function counted() {
  configureAiCounter(new AiCounter(null));
  const calls: Call[] = [];
  const brain = new SimBrain({ speed: 0, now: () => NOW });
  let system: AgentSystem | null = null;
  const methods = brain as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const name of MODEL_CALLS) {
    const real = methods[name]!.bind(brain);
    methods[name] = (...args: unknown[]) => {
      calls.push({ name, origin: currentOrigin(), run: system?.student().runCount ?? 0 });
      countAi(name);
      return real(...args);
    };
  }
  const make = (opts: Partial<SystemOptions> = {}) => (system = new AgentSystem(brain, { now: () => NOW, feedTarget: 0, typingPauseMs: 0, ...opts }));
  return { calls, make };
}

/** A search, then one top-up search, because the feed can never hold this many. */
const ONE_FILL = { feedTarget: 1000, maxFillRuns: 1 };

const originsOf = (calls: Call[], run?: number) => [...new Set(calls.filter((c) => run === undefined || c.run === run).map((c) => c.origin))];

async function until(done: () => boolean, ms = 4000) {
  const end = Date.now() + ms;
  while (!done()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 10));
  }
}

function apiOf(system: AgentSystem, extra: Partial<AgentsOptions> = {}) {
  const { app } = createApp(new LocalStore(null), {}, { demo: system, ...extra });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(`/api/students/demo${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    assert.ok(res.ok, `${method} ${path} answered ${res.status}`);
    return (await res.json()) as any;
  };
  return { app, call };
}

/** The page open on the live stream, closed when the test ends whether or not it passed. */
async function openPage(t: TestContext, system: AgentSystem) {
  const res = await apiOf(system).app.request('/api/students/demo/stream');
  const reader = res.body!.getReader();
  const drain = (async () => {
    while (!(await reader.read()).done);
  })();
  t.after(async () => {
    await reader.cancel();
    await drain;
  });
}

const finder = {
  find: async (o: ImageSubject, illustrate?: () => Promise<string | null>) => {
    await illustrate?.();
    return { url: `https://pictures.example.org/${encodeURIComponent(o.title)}.jpg`, kind: 'event' as const, credit: null, creditUrl: null };
  },
  download: async () => null,
} as unknown as ImageFinder;

/** A memory with cards that have no picture yet, as saved before pictures existed. */
async function unpictured() {
  const { make } = counted();
  const old = make();
  await old.trigger('first');
  const memory = JSON.parse(JSON.stringify(old.memorySnapshot()));
  for (const o of memory.learned.opportunities as Opportunity[]) {
    delete o.imageKind;
    delete o.poster;
    delete o.posterTriedAt;
    o.image = null;
  }
  return memory;
}

test('ai origin: a search the owner starts is by hand, and so are its top-up runs', async () => {
  const { calls, make } = counted();
  const s = make(ONE_FILL);
  await s.trigger('manual');
  await s.idle();
  assert.equal(s.student().runCount, 2);
  assert.equal(s.currentRun()!.trigger, 'fill');
  assert.ok(calls.some((c) => c.run === 2), 'the top-up run made calls');
  assert.deepEqual(originsOf(calls), ['by-hand']);
  assert.equal(aiCounter().today().automatic, 0);
  assert.ok(aiCounter().today().byHand > 0);
});

test('ai origin: an Automode run and its top-up runs are automatic', async () => {
  const { calls, make } = counted();
  const s = make(ONE_FILL);
  // A timer set up inside a request would carry its "by hand"; the run must not.
  await withOrigin('by-hand', () => s.trigger('auto'));
  await s.idle();
  assert.equal(s.student().runCount, 2);
  assert.ok(calls.some((c) => c.run === 2));
  assert.deepEqual(originsOf(calls), ['automatic']);
  assert.equal(aiCounter().today().byHand, 0);
  assert.ok(aiCounter().today().automatic > 0);
});

test('ai origin: a first search asked for with Search or a kind button is by hand', async () => {
  for (const body of [{}, { type: 'internship' }]) {
    const { calls, make } = counted();
    const s = make();
    await apiOf(s).call('POST', '/runs', body);
    await s.idle();
    assert.equal(s.currentRun()!.trigger, 'first');
    assert.deepEqual(originsOf(calls), ['by-hand']);
    assert.equal(aiCounter().today().automatic, 0);
  }
});

// The calendar chat route says nothing about origin itself, so only the tag every request gets covers it.
test('ai origin: a request that names no origin counts as by hand', async () => {
  const { make } = counted();
  await apiOf(make()).call('POST', '/calendar/ask', { text: 'Career fair Friday at 2pm' });
  assert.deepEqual(aiCounter().today().byPurpose, { draftEvent: 1 });
  assert.deepEqual([aiCounter().today().byHand, aiCounter().today().automatic], [1, 0]);
});

test('ai origin: a profile save made inside a request still starts an automatic run', async () => {
  const { calls, make } = counted();
  const s = make();
  await apiOf(s).call('PUT', '/profile', { preferences: { fields: ['coding'] } });
  await until(() => s.student().runCount === 1);
  await s.idle();
  assert.equal(s.currentRun()!.trigger, 'profile');
  assert.deepEqual(originsOf(calls), ['automatic']);
  assert.ok(aiCounter().today().automatic > 0);
  assert.equal(aiCounter().today().byHand, 0);
});

test('ai origin: top-ups the app starts on its own are automatic, even inside a request', async () => {
  const { calls, make } = counted();
  const s = make(ONE_FILL);
  await withOrigin('by-hand', async () => s.fillIfShort());
  await s.idle();
  assert.ok(calls.length > 0);
  assert.deepEqual(originsOf(calls), ['automatic']);
});

test('ai origin: the search started by opening the page is automatic', async (t) => {
  const { calls, make } = counted();
  const s = make();
  await openPage(t, s);
  await until(() => s.student().runCount === 1);
  await s.idle();
  assert.equal(s.currentRun()!.trigger, 'first');
  assert.deepEqual(originsOf(calls), ['automatic']);
  assert.equal(aiCounter().today().byHand, 0);
});

test('ai origin: opening an empty application counts the question finder as automatic, Find again as by hand', async () => {
  const { make } = counted();
  const s = make();
  const { call } = apiOf(s);
  const made = await call('POST', '/applications', { title: 'Robotics club', organizer: 'Cal Robotics', actionUrl: 'calrobotics.example.org/join' });
  const path = `/applications/${made.application.opportunityId}/portal/draft`;
  await call('POST', path, { auto: true });
  assert.deepEqual(aiCounter().today().byPurpose, { draftApplication: 1 });
  assert.deepEqual([aiCounter().today().automatic, aiCounter().today().byHand], [1, 0]);
  await call('POST', path);
  assert.deepEqual([aiCounter().today().automatic, aiCounter().today().byHand], [1, 1]);
});

test('ai origin: a run queued behind another keeps the origin it was asked with', async () => {
  const { calls, make } = counted();
  const s = make();
  const first = s.trigger('auto');
  void s.trigger('manual');
  await first;
  await s.idle();
  assert.equal(s.student().runCount, 2);
  assert.deepEqual(originsOf(calls, 1), ['automatic']);
  assert.deepEqual(originsOf(calls, 2), ['by-hand']);

  const third = s.trigger('manual');
  await withOrigin('by-hand', async () => void s.trigger('schedule'));
  await third;
  await s.idle();
  assert.equal(s.student().runCount, 4);
  assert.deepEqual(originsOf(calls, 3), ['by-hand']);
  assert.deepEqual(originsOf(calls, 4), ['automatic']);
});

test('ai origin: an untagged call fails in tests', async () => {
  configureAiCounter(new AiCounter(null));
  await assert.rejects(() => grokJson({ name: 't', system: 's', user: 'u', schema: z.object({ ok: z.boolean() }) }), /AI call without an origin: t/);
  assert.deepEqual([aiCounter().today().automatic, aiCounter().today().byHand], [0, 0]);
});

test('ai origin: an untagged call outside tests counts as automatic', (t) => {
  configureAiCounter(new AiCounter(null));
  const marker = process.env.NODE_TEST_CONTEXT;
  t.after(() => {
    process.env.NODE_TEST_CONTEXT = marker;
  });
  delete process.env.NODE_TEST_CONTEXT;
  countAi('scout');
  assert.deepEqual([aiCounter().today().automatic, aiCounter().today().byHand], [1, 0]);
});

test('ai origin: picture work inside a search the owner started is by hand', async () => {
  const { calls, make } = counted();
  const s = make({ images: finder });
  await s.trigger('manual');
  await s.idle();
  const pictures = calls.filter((c) => c.name === 'illustrate' || c.name === 'designPoster');
  assert.ok(pictures.some((c) => c.name === 'illustrate') && pictures.some((c) => c.name === 'designPoster'));
  assert.deepEqual(originsOf(pictures), ['by-hand']);
  assert.equal(aiCounter().today().automatic, 0);
});

test('ai origin: picture and poster work started on load during a request is automatic', async () => {
  const memory = await unpictured();
  const store = new LocalStore(null);
  await store.saveStudent('guest:demo', memory);
  const { calls, make } = counted();
  const s = make({ images: finder });
  await withOrigin('by-hand', async () => void createApp(store, {}, { demo: s, memory: store }));
  await until(() => s.student().feed.length > 0 && s.student().feed.every((f) => f.opportunity.poster !== undefined || f.opportunity.posterTriedAt));
  assert.ok(calls.some((c) => c.name === 'illustrate') && calls.some((c) => c.name === 'designPoster'));
  assert.deepEqual(originsOf(calls), ['automatic']);
  assert.equal(aiCounter().today().byHand, 0);
});

test('ai origin: picture work started by opening the page is automatic', async (t) => {
  const memory = await unpictured();
  const { calls, make } = counted();
  const s = make({ images: finder });
  s.restore(memory);
  await openPage(t, s);
  await until(() => s.student().feed.every((f) => f.opportunity.posterTriedAt));
  assert.ok(calls.some((c) => c.name === 'illustrate') && calls.some((c) => c.name === 'designPoster'));
  assert.deepEqual(originsOf(calls), ['automatic']);
  assert.equal(aiCounter().today().byHand, 0);
});

test('ai origin: the usage file sits beside the local store', () => {
  assert.equal(config.aiUsageFile, process.env.AI_USAGE_FILE ?? join(dirname(config.localDataFile), 'ai-usage.json'));
});
