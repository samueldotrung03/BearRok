// HTTP API the dashboard calls. See backend/README.md for the contract.
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { mountActivity } from './activity/api.ts';
import { aiCounter } from './ai/counter.ts';
import { withOrigin } from './ai/origin.ts';
import { FileRunHistory } from './activity/history.ts';
import { ActivityHub } from './activity/hub.ts';
import { passPicture } from './picture.ts';
import { HttpError, mountAgents, type AgentsOptions } from './agents/api.ts';
import { mountCareers } from './careers/api.ts';
import type { CareerGuides } from './careers/guide.ts';
import { config, liveAvailable, provider } from './config.ts';
import { mountDesktopAuth } from './desktopAuth.ts';
import { transport } from './harness.ts';
import { mountHarnesses, type Checker } from './harnessApi.ts';
import { Engine, UserError, type Deps, type Mode } from './pipeline.ts';
import { isDailyCap } from './quota.ts';
import type { Store } from './store/index.ts';

/**
 * activityFile: where run reports are kept; without one they last as long as the process.
 * checkHarness: proves a command-line app answers before Settings marks it connected.
 * A checker function is accepted on its own, which is how the harness tests call this.
 */
export function createApp(
  store: Store,
  deps: Partial<Deps> = {},
  agents?: AgentsOptions,
  careers?: CareerGuides,
  extras: { activityFile?: string; checkHarness?: Checker } | Checker = {},
) {
  const extra = typeof extras === 'function' ? { checkHarness: extras } : extras;
  const engine = new Engine(store, deps);
  const app = new Hono();
  app.use('/api/*', cors());
  // A request is the student asking. Work the app starts on its own says so where it starts it.
  app.use('/api/*', (_c, next) => withOrigin('by-hand', next));

  // A card's picture, passed on so the dashboard may read its pixels (picture.ts).
  app.get('/api/picture', (c) => passPicture(c.req.query('url')));

  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      store: store.kind,
      live: (deps.liveAvailable ?? liveAvailable)(),
      model: config.xaiModel,
      provider: provider(),
      transport: transport(),
    }),
  );

  app.post('/api/searches', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const mode: Mode = ['prepared', 'live'].includes(body.mode) ? body.mode : 'auto';
    const search = await engine.start(String(body.request ?? ''), mode);
    return c.json({ search, opportunities: [] }, 201);
  });

  app.post('/api/searches/:id/follow-up', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const search = await engine.answer(c.req.param('id'), String(body.answer ?? ''));
    return c.json({ search, opportunities: [] });
  });

  app.get('/api/searches/:id', async (c) => {
    const search = await store.getSearch(c.req.param('id'));
    if (!search) throw new UserError('search not found', 404);
    const done = search.status === 'complete' || search.status === 'empty';
    return c.json({ search, opportunities: done ? await store.getOpportunities(search.id) : [] });
  });

  app.get('/api/searches', async (c) => c.json({ searches: await store.listSearches(20) }));

  // Today's model calls, and the daily cap on the ones the app makes on its own.
  const usage = () => ({ ...aiCounter().today(), cap: aiCounter().cap(), capReached: aiCounter().capReached() });
  app.get('/api/ai/usage', (c) => c.json(usage()));
  app.put('/api/ai/usage', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    try {
      aiCounter().setCap(body?.cap);
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      throw new UserError('The daily limit must be a whole number from 1 to 5000.', 400);
    }
    return c.json(usage());
  });

  // Each student's memory is kept in the same store, under their account.
  if (agents) {
    // The Agents page's live view watches every student's agents from the moment they are made.
    const hub = new ActivityHub(extra.activityFile ? { history: new FileRunHistory(extra.activityFile) } : {});
    const { systemOf } = mountAgents(app, {
      memory: store,
      ...agents,
      onSystem: (key, system) => {
        hub.attach(key, system);
        agents.onSystem?.(key, system);
      },
    });
    mountActivity(app, hub, systemOf);
  }
  if (careers) mountCareers(app, careers);
  mountDesktopAuth(app);
  mountHarnesses(app, extra.checkHarness);

  app.onError((err, c) => {
    if (err instanceof UserError) return c.json({ error: err.message }, err.status as 400);
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
    // Only the cap's own sentence is passed on: other limit errors quote a command-line app.
    if (isDailyCap(err)) return c.json({ error: err.message }, 429);
    console.error(err);
    return c.json({ error: 'internal error' }, 500);
  });

  return { app, engine };
}
