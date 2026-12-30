// Read access to the shared opportunities table, under /api/opportunities.
import type { Hono } from 'hono';
import { isDay, type OpportunityCatalog, type OpportunityQuery } from './store.ts';

const whole = (value: string | undefined) => (value && /^\d+$/.test(value) ? Number(value) : undefined);

export function mountOpportunities(app: Hono, catalog: OpportunityCatalog) {
  // ?q=words &type=internship &origin=live|prepared|all &deadlineFrom=YYYY-MM-DD &deadlineTo= &limit= &offset=
  app.get('/api/opportunities', async (c) => {
    const p = c.req.query();
    for (const name of ['deadlineFrom', 'deadlineTo']) if (p[name] && !isDay(p[name])) return c.json({ error: `${name} must be a date, as YYYY-MM-DD` }, 400);
    if (`${p.q}${p.type}`.includes('\0')) return c.json({ error: 'the search has a character that cannot be looked for' }, 400);
    const offset = whole(p.offset);
    if (offset !== undefined && !Number.isSafeInteger(offset)) return c.json({ error: 'offset is too large' }, 400);
    const query: OpportunityQuery = {
      q: p.q,
      type: p.type,
      origin: p.origin === 'prepared' || p.origin === 'all' ? p.origin : 'live',
      deadlineFrom: p.deadlineFrom,
      deadlineTo: p.deadlineTo,
      limit: whole(p.limit),
      offset,
    };
    return c.json(await catalog.list(query));
  });

  app.get('/api/opportunities/counts', async (c) => c.json(await catalog.counts()));
}
