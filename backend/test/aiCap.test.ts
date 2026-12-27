// The daily cap on automatic AI use, and what a usage limit does to a search.
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { z } from 'zod';
import { AiCounter, aiCounter, configureAiCounter, countAi } from '../src/ai/counter.ts';
import { currentOrigin, withOrigin, type AiOrigin } from '../src/ai/origin.ts';
import type { ImageFinder, ImageSubject } from '../src/agents/images.ts';
import { SimBrain } from '../src/agents/simBrain.ts';
import { AgentSystem, type SystemOptions } from '../src/agents/system.ts';
import type { Assignment, Lead, Opportunity } from '../src/agents/types.ts';
import { createApp } from '../src/app.ts';
import { claudeCliJson } from '../src/claudeCli.ts';
import { codexCliJson } from '../src/codexCli.ts';
import { DAILY_CAP_MESSAGE, isProviderLimit, RunLimitError } from '../src/quota.ts';
import { LocalStore } from '../src/store/local.ts';

const NOW = new Date('2026-11-19T22:30:00Z');

const MODEL_CALLS = ['master', 'planJobs', 'scout', 'extract', 'illustrate', 'designPoster', 'drawIcon', 'findDeadline', 'readApplication', 'draftApplication', 'draftEvent', 'sortEvents', 'validate', 'present'];

interface Call {
  name: string;
  origin: AiOrigin | undefined;
  run: number;
}

/** A fresh counter and a simulated brain whose calls are counted, and refused at the cap, like real ones. */
function counted() {
  configureAiCounter(new AiCounter(null));
  const calls: Call[] = [];
  const brain = new SimBrain({ speed: 0, now: () => NOW });
  let system: AgentSystem | null = null;
  const methods = brain as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
  for (const name of MODEL_CALLS) {
    const real = methods[name]!.bind(brain);
    // async, as grokJson is: a refusal is a rejected promise.
    methods[name] = async (...args: unknown[]) => {
      countAi(name);
      calls.push({ name, origin: currentOrigin(), run: system?.student().runCount ?? 0 });
      return real(...args);
    };
  }
  const make = (opts: Partial<SystemOptions> = {}) => (system = new AgentSystem(brain, { now: () => NOW, feedTarget: 0, typingPauseMs: 0, ...opts }));
  return { calls, make };
}

/** Today's automatic calls have used up the cap. */
function atCap() {
  aiCounter().setCap(1);
  aiCounter().record('automatic', 'earlier');
}

const isCapError = (e: unknown) => e instanceof RunLimitError && e.reason === 'daily cap' && e.message === DAILY_CAP_MESSAGE;

function apiOf(system: AgentSystem) {
  const { app } = createApp(new LocalStore(null), {}, { demo: system });
  return async (method: string, path: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as any };
  };
}

const newApplication = (s: AgentSystem) => s.createApplication({ title: 'Robotics club', organizer: 'Cal Robotics', deadline: null, actionUrl: 'calrobotics.example.org/join' })!.application.opportunityId;

const finder = {
  find: async (o: ImageSubject, illustrate?: () => Promise<string | null>) => {
    // As the real finder does: a drawing that cannot be made leaves the card to the free pictures.
    await illustrate?.().catch(() => null);
    return { url: `https://pictures.example.org/${encodeURIComponent(o.title)}.jpg`, kind: 'event' as const, credit: null, creditUrl: null };
  },
  download: async () => null,
} as unknown as ImageFinder;

test('ai cap: an automatic run stops once at the cap with one plain reason', async () => {
  const { calls, make } = counted();
  aiCounter().setCap(3);
  const s = make({ feedTarget: 1000, maxFillRuns: 1 });
  await s.trigger('auto');
  await s.idle();
  const run = s.currentRun()!;
  assert.equal(run.status, 'failed');
  assert.equal(run.error, DAILY_CAP_MESSAGE);
  assert.equal(s.searchHistory().runs.length, 1, 'no fill run follows');
  assert.equal(run.log.filter((l) => l.text.startsWith('Run failed')).length, 1);
  assert.equal(calls.length, 3);
  assert.equal(aiCounter().today().automatic, 3);
  assert.deepEqual(run.jobs.filter((j) => j.attempts > 1), []);
});

test('ai cap: at the cap an automatic trigger starts no run and records none', async (t) => {
  const { calls, make } = counted();
  atCap();
  const lines = t.mock.method(console, 'log', () => {});
  const s = make();
  await s.trigger('auto');
  await s.idle();
  assert.equal(lines.mock.callCount(), 1);
  assert.equal(s.student().runCount, 0);
  assert.equal(s.currentRun(), null);
  assert.equal(s.searchHistory().runs.length, 0);
  assert.deepEqual(calls, []);
});

test('ai cap: a missed Automode time is not marked done while the cap is reached', async (t) => {
  const { make } = counted();
  const s = make();
  s.setAgentSettings({ models: {}, minimums: {}, kinds: [], auto: { on: true, times: ['09:00', '13:00'], timeZone: 'America/Los_Angeles', since: null } });
  (s as any).agentSettings.auto.since = '2026-11-19T15:00:00Z';
  t.after(s.subscribe(() => {}));
  t.after(() => s.dispose());
  atCap();
  assert.equal(s.checkAuto(), false);
  assert.equal(s.autoStatus().waiting, 2);
  assert.deepEqual(s.memorySnapshot().learned.autoDone ?? [], []);
  aiCounter().setCap(5000);
  assert.equal(s.checkAuto(), true);
  await s.idle();
  assert.equal(s.memorySnapshot().learned.autoDone!.length, 1);
});

test('ai cap: work started by hand still runs at the cap', async () => {
  const { calls, make } = counted();
  atCap();
  const s = make({ feedTarget: 1000, maxFillRuns: 1 });
  await s.trigger('manual');
  await s.idle();
  assert.equal(s.student().runCount, 2, 'and so does its top-up search');
  assert.equal(s.currentRun()!.status, 'complete');
  assert.ok(calls.length > 0);
  assert.equal(aiCounter().today().automatic, 1);
  assert.ok(await withOrigin('by-hand', () => s.draftPortal(newApplication(s))));
});

test('ai cap: picture work and the automatic question finder refused at the cap do not end a search the owner started', async () => {
  const first = counted();
  const old = first.make();
  await old.trigger('manual');
  const memory = JSON.parse(JSON.stringify(old.memorySnapshot()));
  for (const o of memory.learned.opportunities as Opportunity[]) {
    delete o.imageKind;
    delete o.poster;
    delete o.posterTriedAt;
    o.image = null;
  }

  const { calls, make } = counted();
  const s = make({ images: finder });
  s.restore(memory);
  const id = newApplication(s);
  atCap();
  const run = s.trigger('manual');
  const pictures = withOrigin('automatic', () => s.fillPictures());
  await assert.rejects(withOrigin('automatic', () => s.draftPortal(id)), isCapError);
  await pictures;
  await run;
  await s.idle();
  assert.equal(s.currentRun()!.status, 'complete');
  assert.equal(s.currentRun()!.error, null);
  assert.ok(calls.every((c) => c.origin === 'by-hand'));
  assert.equal(aiCounter().today().automatic, 1);
  // Nothing is written down as looked for, so the app asks again another day.
  assert.equal(s.getPortal(id)!.portal.drafted, null);
});

test('ai cap: a search pressed while an automatic run waits in the queue runs next, by hand', async () => {
  const { calls, make } = counted();
  const s = make();
  const first = s.trigger('auto');
  void s.trigger('profile');
  void s.trigger('manual');
  // A search the owner pressed is never replaced.
  void s.trigger('schedule');
  await first;
  await s.idle();
  assert.deepEqual(s.searchHistory().runs.map((r) => r.trigger), ['auto', 'manual']);
  assert.deepEqual([...new Set(calls.filter((c) => c.run === 2).map((c) => c.origin))], ['by-hand']);
});

test('ai cap: a search pressed while an automatic run is heading for the cap still runs', async () => {
  const { make } = counted();
  aiCounter().setCap(3);
  const s = make();
  const first = s.trigger('auto');
  void s.searchFor('internship');
  await first;
  await s.idle();
  // The search pressed before any run had finished, so it was asked for as another first search.
  assert.deepEqual(s.searchHistory().runs.map((r) => r.status), ['failed', 'complete']);
  assert.equal(s.currentRun()!.assignments.every((a) => a.kind === 'internship'), true, 'on the kind asked for');
});

test('ai cap: Find again sharing an automatic call that is refused runs its own', async () => {
  const { calls, make } = counted();
  const s = make();
  const id = newApplication(s);
  atCap();
  const own = withOrigin('automatic', () => s.draftPortal(id));
  const pressed = withOrigin('by-hand', () => s.draftPortal(id));
  const pressedAgain = withOrigin('by-hand', () => s.draftPortal(id));
  await assert.rejects(own, isCapError);
  assert.ok((await pressed)!.drafted);
  assert.ok((await pressedAgain)!.drafted);
  assert.deepEqual(calls.map((c) => [c.name, c.origin]), [['draftApplication', 'by-hand']]);
});

test('ai cap: the app asking on its own at the cap gets the plain reason', async () => {
  const { make } = counted();
  const s = make();
  const call = apiOf(s);
  const path = `/api/students/demo/applications/${newApplication(s)}/portal/draft`;
  atCap();
  assert.deepEqual(await call('POST', path, { auto: true }), { status: 429, body: { error: DAILY_CAP_MESSAGE } });
  assert.equal((await call('POST', path)).status, 200);
});

test('ai cap: calendar sorting the app sends on its own is automatic', async () => {
  const { make } = counted();
  const call = apiOf(make());
  const events = [{ id: 'a', title: 'Career fair' }];
  const path = '/api/students/demo/calendar/sort';
  assert.equal((await call('POST', path, { events, auto: true })).status, 200);
  assert.deepEqual([aiCounter().today().automatic, aiCounter().today().byHand], [1, 0]);
  assert.equal((await call('POST', path, { events })).status, 200);
  assert.deepEqual([aiCounter().today().automatic, aiCounter().today().byHand], [1, 1]);
  aiCounter().setCap(1);
  assert.equal((await call('POST', path, { events, auto: true })).status, 429);
});

/** The fixture's error text, without the first line, which says where it came from. */
const limitText = (name: 'claude' | 'codex') => readFileSync(new URL(`./fixtures/limits/${name}.txt`, import.meta.url), 'utf8').split('\n').slice(1).join('\n').trim();

/** A folder removed when the test ends. */
function scratchDir(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'bearrok-limit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A stand-in for a command-line app, run by Node. */
function standIn(t: TestContext, envName: 'CLAUDE_CLI_BIN' | 'CODEX_CLI_BIN', script: string) {
  const bin = join(scratchDir(t), 'cli.mjs');
  writeFileSync(bin, `#!/usr/bin/env node\n${script}\n`);
  chmodSync(bin, 0o755);
  const before = process.env[envName];
  process.env[envName] = bin;
  t.after(() => {
    if (before === undefined) delete process.env[envName];
    else process.env[envName] = before;
  });
}

const ask = { name: 't', system: 's', user: 'u', schema: z.object({ ok: z.boolean() }) };
const isProviderError = (start: string) => (e: unknown) => e instanceof RunLimitError && e.reason === 'provider limit' && e.message.startsWith(start) && e.message.length <= 200;

test('ai cap: the Claude app saying its usage limit is reached is a limit error', async (t) => {
  const answer = JSON.stringify({ type: 'result', subtype: 'success', is_error: true, result: limitText('claude') });
  standIn(t, 'CLAUDE_CLI_BIN', `process.stdout.write(${JSON.stringify(answer)}); process.exit(1);`);
  await assert.rejects(claudeCliJson(ask), isProviderError("claude CLI: You've hit your session limit"));
  standIn(t, 'CLAUDE_CLI_BIN', `process.stderr.write(${JSON.stringify(limitText('claude'))}); process.exit(1);`);
  await assert.rejects(claudeCliJson(ask), isProviderError('claude exited 1: '));
});

test('ai cap: the ChatGPT app saying its usage limit is reached is a limit error, asked once', async (t) => {
  const counts = join(scratchDir(t), 'calls');
  // Codex repeats its settings and the prompt on stderr before the error.
  const stderr = `${'the prompt, repeated '.repeat(40)}\n${limitText('codex')}`;
  standIn(t, 'CODEX_CLI_BIN', `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(counts)}, 'x');\nprocess.stderr.write(${JSON.stringify(stderr)});\nprocess.exit(1);`);
  await assert.rejects(codexCliJson(ask), isProviderError("ERROR: You've hit your usage limit."));
  assert.equal(readFileSync(counts, 'utf8'), 'x');
});

/** The first page read is told the account's limit is reached. */
class LimitedBrain extends SimBrain {
  override async extract(_lead: Lead, _a: Assignment): Promise<never> {
    throw new RunLimitError('provider limit', limitText('claude'));
  }
}

test('ai cap: a Claude or ChatGPT usage-limit message ends the run and chains no top-up', async () => {
  assert.equal(isProviderLimit(readFileSync(new URL('./fixtures/limits/claude.txt', import.meta.url), 'utf8')), true);
  assert.equal(isProviderLimit(readFileSync(new URL('./fixtures/limits/codex.txt', import.meta.url), 'utf8')), true);
  configureAiCounter(new AiCounter(null));
  const s = new AgentSystem(new LimitedBrain({ speed: 0, now: () => NOW }), { now: () => NOW, typingPauseMs: 0, feedTarget: 1000, maxFillRuns: 1, concurrency: 1 });
  await s.trigger('manual');
  await s.idle();
  const run = s.currentRun()!;
  assert.equal(run.status, 'failed');
  assert.equal(run.error, limitText('claude'));
  assert.equal(s.searchHistory().runs.length, 1);
  assert.deepEqual(run.jobs.filter((j) => j.status === 'failed').map((j) => j.attempts), [1]);
});

test('ai cap: isProviderLimit ignores an ordinary failure', () => {
  for (const text of ['claude exited 1: bad JSON', 'run budget reached', 'manager budget reached', 'codex timed out after 240s', 'Grok 429: rate limit, slow down']) {
    assert.equal(isProviderLimit(text), false, text);
  }
});

test('ai cap: usage routes return today and accept a new cap', async () => {
  const { make } = counted();
  const call = apiOf(make());
  aiCounter().record('automatic', 'scout');
  aiCounter().record('by-hand', 'master');
  const day = aiCounter().today().day;
  assert.deepEqual(await call('GET', '/api/ai/usage'), { status: 200, body: { day, automatic: 1, byHand: 1, byPurpose: { scout: 1, master: 1 }, cap: 150, capReached: false } });
  const put = await call('PUT', '/api/ai/usage', { cap: 1 });
  assert.deepEqual([put.status, put.body.cap, put.body.capReached], [200, 1, true]);
  for (const cap of [0, 5001, 1.5, '3', undefined]) {
    assert.deepEqual(await call('PUT', '/api/ai/usage', { cap }), { status: 400, body: { error: 'The daily limit must be a whole number from 1 to 5000.' } });
  }
  assert.equal(aiCounter().cap(), 1);
});
