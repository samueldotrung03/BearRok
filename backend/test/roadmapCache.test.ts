// "Rewrite" on the Roadmap page asks for a new answer to a question already answered.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SimBrain } from '../src/agents/simBrain.ts';
import { AgentSystem } from '../src/agents/system.ts';
import { createApp } from '../src/app.ts';
import { cached, RoadmapRequest, type Roadmap } from '../src/roadmap.ts';
import { LocalStore } from '../src/store/local.ts';

const written = (summary: string): Roadmap => ({ summary, fit: { score: 50, met: [], missing: [] }, phases: [{ title: 'Now', window: '', more: [], steps: [] }], howPeopleGotIn: [], process: [], relatedPaths: [] });

/** A writer that numbers its answers, and fails while `down` is set. */
function numbered() {
  const state = { calls: 0, down: false };
  const writer = cached(async () => {
    state.calls++;
    if (state.down) throw new Error('Grok 500');
    return { data: written(`answer ${state.calls}`), citations: [] };
  });
  const ask = async (fresh?: boolean, goal = 'Nursing') => (await writer(RoadmapRequest.parse({ kind: 'career', goal, profile: {}, ...(fresh ? { fresh } : {}) }))).data.summary;
  return { state, ask };
}

test('a rewrite is written again, and its answer is the one kept', async () => {
  const { state, ask } = numbered();
  assert.equal(await ask(), 'answer 1');
  assert.equal(await ask(), 'answer 1');
  assert.equal(await ask(true), 'answer 2');
  assert.equal(await ask(), 'answer 2', 'the same question now gets the new answer');
  assert.equal(await ask(true), 'answer 3', 'each rewrite is a new one');
  assert.equal(await ask(false, 'Design'), 'answer 4');
  assert.equal(await ask(), 'answer 3', 'a rewrite touches only its own question');
  assert.equal(state.calls, 4);
});

test('a rewrite that fails is not remembered', async () => {
  const { state, ask } = numbered();
  await ask();
  state.down = true;
  await assert.rejects(() => ask(true), /Grok 500/);
  state.down = false;
  assert.equal(await ask(), 'answer 3');
});

test('an older answer that fails late does not take a rewrite with it', async () => {
  const pending: { resolve: (summary: string) => void; reject: (error: Error) => void }[] = [];
  const writer = cached(() => new Promise((resolve, reject) => pending.push({ resolve: (summary) => resolve({ data: written(summary), citations: [] }), reject })));
  const asked = (fresh: boolean) => writer(RoadmapRequest.parse({ kind: 'career', goal: 'Nursing', profile: {}, fresh }));
  const first = asked(false);
  const second = asked(true);
  pending[1]!.resolve('new');
  assert.equal((await second).data.summary, 'new');
  pending[0]!.reject(new Error('Grok 500'));
  await assert.rejects(() => first);
  const again = asked(false);
  assert.equal(pending.length, 2, 'the writer is not asked a third time');
  assert.equal((await again).data.summary, 'new');
});

test('API: the page can ask for a roadmap to be written again', async () => {
  let calls = 0;
  const roadmap = cached(async () => ({ data: written(`answer ${++calls}`), citations: [] }));
  const { app } = createApp(new LocalStore(null), {}, { demo: new AgentSystem(new SimBrain({ speed: 0 })), roadmap, grok: { connected: true, mode: 'cli', detail: '' } });
  const post = async (extra: object) => {
    const res = await app.request('/api/students/demo/roadmap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'career', goal: 'Nursing', profile: {}, ...extra }) });
    return ((await res.json()) as { roadmap: Roadmap }).roadmap.summary;
  };
  assert.equal(await post({}), 'answer 1');
  assert.equal(await post({ fresh: true }), 'answer 2');
  assert.equal(await post({}), 'answer 2');
});
