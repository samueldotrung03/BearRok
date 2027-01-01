// The shared opportunities table: one row per posting whichever student found it, with nothing
// about any one student in it, and filters that a feed for many students needs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import type { Opportunity, StudentMemory } from '../src/agents/types.ts';
import { openEmbedded } from '../src/opportunities/db.ts';
import { feedCatalog, mountOpportunities, OpportunityCatalog } from '../src/opportunities/index.ts';

const posting = (over: Partial<Opportunity> = {}): Opportunity => ({
  id: 'opp-1',
  origin: 'live',
  type: 'internship',
  title: 'Software Engineering Intern',
  organizer: 'Example Robotics',
  sourceUrl: 'https://www.example.com/jobs/swe-intern',
  actionUrl: null,
  format: 'in_person',
  location: 'Berkeley, CA',
  field: 'Software',
  tags: ['backend', 'robotics'],
  eligibility: null,
  eligibleYears: null,
  deadline: '2027-01-15',
  startTime: null,
  image: null,
  evidence: [],
  fitExplanation: 'Fits what this one student asked for',
  unknowns: [],
  foundAt: '2026-11-20T10:00:00.000Z',
  lastCheckedAt: '2026-11-20T10:00:00.000Z',
  baseScore: 0.9,
  foundBy: 'Internship manager',
  alsoSeenAt: [],
  application: null,
  ...over,
});

const NOW = new Date('2026-11-22T12:00:00.000Z');

let catalog: OpportunityCatalog;
before(async () => {
  catalog = await OpportunityCatalog.open(await openEmbedded(null));
});
after(() => catalog.close());

test('the same posting found for two students is one row, without either student in it', async () => {
  await catalog.upsert([posting()]);
  // The second student's copy carries tracking on the link and their own fit.
  await catalog.upsert([posting({ sourceUrl: 'https://example.com/jobs/swe-intern/?utm_source=x', fitExplanation: 'Another student', baseScore: 0.4 })]);
  const { total, opportunities } = await catalog.list();
  assert.equal(total, 1);
  const stored = opportunities[0]!;
  assert.equal(stored.title, 'Software Engineering Intern');
  for (const field of ['fitExplanation', 'baseScore', 'match', 'foundBy', 'unknowns']) assert.ok(!(field in stored), `${field} is one student's, not the posting's`);
  assert.equal((await catalog.byUrl('https://example.com/jobs/swe-intern?ref=feed'))?.id, 'opp-1');
});

test('a newer check replaces the row and an older copy does not', async () => {
  await catalog.upsert([posting({ deadline: '2027-02-01', lastCheckedAt: '2026-11-22T10:00:00.000Z' })]);
  assert.equal((await catalog.byUrl(posting().sourceUrl))?.deadline, '2027-02-01');
  await catalog.upsert([posting({ deadline: '2027-01-15', lastCheckedAt: '2026-11-21T10:00:00.000Z' })]);
  assert.equal((await catalog.byUrl(posting().sourceUrl))?.deadline, '2027-02-01');
});

test('filters by kind, words and deadline, soonest deadline first; samples only when asked for', async () => {
  await catalog.upsert([
    posting({ id: 'opp-2', type: 'hackathon', title: 'Winter Hackathon', organizer: 'Cal Hacks', sourceUrl: 'https://hack.example.org/winter', tags: ['ai'], deadline: '2026-12-10' }),
    posting({ id: 'opp-3', type: 'research', title: 'Summer Research Program', organizer: 'A Lab', sourceUrl: 'https://lab.example.edu/summer', tags: [], deadline: null }),
    posting({ id: 'opp-4', origin: 'prepared', title: 'Invented Sample Internship', sourceUrl: 'https://sample.example.com/a' }),
  ]);
  const titles = async (q: Parameters<OpportunityCatalog['list']>[0]) => (await catalog.list(q, NOW)).opportunities.map((o) => o.id);
  // No known deadline sorts last; the sample is left out.
  assert.deepEqual(await titles({}), ['opp-2', 'opp-1', 'opp-3']);
  assert.deepEqual(await titles({ type: 'hackathon' }), ['opp-2']);
  assert.deepEqual(await titles({ q: 'robotics' }), ['opp-1']);
  assert.deepEqual(await titles({ deadlineTo: '2026-12-31' }), ['opp-2']);
  assert.deepEqual(await titles({ deadlineFrom: '2027-01-01' }), ['opp-1']);
  assert.deepEqual(await titles({ origin: 'prepared' }), ['opp-4']);
  assert.equal((await catalog.list({ limit: 1 })).total, 3);
  assert.deepEqual(await catalog.counts(), { live: 3, prepared: 1, byType: { internship: 1, hackathon: 1, research: 1 } });
});

test('the link, the apply link and the description are stored, and the description is searchable', async () => {
  await catalog.upsert([posting({ id: 'opp-8', sourceUrl: 'https://Fellow.example.org/apply?utm_source=x', actionUrl: 'https://forms.example.org/f1', title: 'Policy Fellowship', organizer: 'A Foundation', tags: [], field: null, location: null, deadline: null, description: 'Fellows write briefings on semiconductor supply chains.' })]);
  const stored = (await catalog.list({ q: 'semiconductor' })).opportunities;
  assert.deepEqual(stored.map((o) => [o.id, o.sourceUrl, o.actionUrl, o.description]), [['opp-8', 'https://Fellow.example.org/apply?utm_source=x', 'https://forms.example.org/f1', 'Fellows write briefings on semiconductor supply chains.']]);
});

test('a deadline that is not a date, and a posting with no usable link, do not break a write', async () => {
  const wrote = await catalog.upsert([
    posting({ id: 'opp-5', sourceUrl: 'https://rolling.example.com/apply', deadline: 'rolling' }),
    posting({ id: 'opp-6', sourceUrl: 'not a link' }),
  ]);
  assert.equal(wrote, 1);
  assert.equal((await catalog.byUrl('https://rolling.example.com/apply'))?.deadline, 'rolling');
});

test('a day that is not in the calendar, or a character the table cannot hold, does not keep other postings out', async () => {
  const own = await OpportunityCatalog.open(await openEmbedded(null));
  const at = (name: string) => `https://batch.example.com/${name}`;
  const wrote = await own.upsert([
    posting({ id: 'a', sourceUrl: at('a') }),
    posting({ id: 'b', sourceUrl: at('b'), deadline: '2027-02-30' }),
    posting({ id: 'c', sourceUrl: at('c'), title: 'Data\u0000 Intern', tags: ['go\u0000'], description: 'Pipelines\u0000 and tables.' }),
    posting({ id: 'd', sourceUrl: at('d'), deadline: '2028-02-29' }),
  ]);
  assert.equal(wrote, 4);
  assert.equal((await own.byUrl(at('b')))?.deadline, '2027-02-30', 'the record keeps what the page said');
  const c = await own.byUrl(at('c'));
  assert.deepEqual([c?.title, c?.tags, c?.description], ['Data Intern', ['go'], 'Pipelines and tables.']);
  assert.deepEqual((await own.list({ deadlineFrom: '2027-02-01' }, NOW)).opportunities.map((o) => o.id), ['d']);
  await own.close();
});

test('a posting the table refuses is left out and named, and the ones after it are stored', async () => {
  const own = await OpportunityCatalog.open(await openEmbedded(null));
  // Half of an emoji, as when a page's text is cut in the middle of one.
  const batch = [posting({ id: 'bad', sourceUrl: 'https://batch.example.com/bad', description: 'Join us \ud83d' }), posting({ id: 'good', sourceUrl: 'https://batch.example.com/good' })];
  await assert.rejects(own.upsert(batch), /batch\.example\.com\/bad/);
  assert.equal((await own.byUrl('https://batch.example.com/good'))?.id, 'good');
  assert.equal(await own.byUrl('https://batch.example.com/bad'), null);
  await own.close();
});

test('a link too long for the table, or a posting with no id, does not keep the ones after it out', async () => {
  const own = await OpportunityCatalog.open(await openEmbedded(null));
  const at = (name: string) => `https://batch.example.com/${name}`;
  // Postgres packs a repeated link small enough to fit, so this one never repeats.
  let mixed = '';
  for (let i = 0; mixed.length < 4000; i++) mixed += createHash('sha256').update(String(i)).digest('hex');
  const batch = [posting({ id: 'long', sourceUrl: at(mixed) }), posting({ id: 'a', sourceUrl: at('a') }), posting({ id: null as never, sourceUrl: at('no-id') }), posting({ id: 'b', sourceUrl: at('b') })];
  await assert.rejects(own.upsert(batch), (e: Error) => e.message.includes(mixed) && e.message.includes('/no-id'));
  assert.deepEqual([(await own.byUrl(at('a')))?.id, (await own.byUrl(at('b')))?.id], ['a', 'b']);
  assert.equal((await own.list()).total, 2);
  await own.close();
});

test('the backfill counts what it stored for a student with a posting the table refuses', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bearrok-backfill-'));
  const student = (...names: string[]) => ({ learned: { opportunities: names.map((name) => posting({ id: name, sourceUrl: `https://batch.example.com/${name}`, description: name === 'bad' ? 'Join us \ud83d' : 'Join us' })) } });
  const file = join(dir, 'store.json');
  writeFileSync(file, JSON.stringify({ students: { s1: student('a', 'bad', 'b'), s2: student('c') } }));
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/opportunities-backfill.ts', import.meta.url))], {
    env: { ...process.env, DATABASE_URL: '', LOCAL_DATA_FILE: file, OPPORTUNITIES_DB_DIR: join(dir, 'db') },
    encoding: 'utf8',
  });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /wrote 3 postings from 2 students/);
  assert.match(run.stdout, /now holds 3 real postings/);
  assert.match(run.stderr, /batch\.example\.com\/bad/);
});

test('a database that cannot be reached is asked once, not once for every posting', async () => {
  let asked = 0;
  const down = await OpportunityCatalog.open({
    query: async (text) => {
      if (!text.startsWith('insert')) return { rows: [] };
      asked++;
      throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    },
    close: async () => {},
    where: 'nowhere',
  });
  await assert.rejects(down.upsert([posting(), posting({ sourceUrl: 'https://example.com/other' })]), /ECONNREFUSED/);
  assert.equal(asked, 1);
});

test('postings that have closed come after the ones still open', async () => {
  const own = await OpportunityCatalog.open(await openEmbedded(null));
  const due = (id: string, deadline: string | null) => posting({ id, sourceUrl: `https://order.example.com/${id}`, deadline });
  await own.upsert([due('closed', '2026-11-20'), due('today', '2026-11-22'), due('later', '2026-12-10'), due('unknown', null)]);
  const ids = async (now: Date, query = {}) => (await own.list(query, now)).opportunities.map((o) => o.id);
  assert.deepEqual(await ids(NOW), ['today', 'later', 'unknown', 'closed']);
  // 11 p.m. on the 22nd in Berkeley is already the 23rd in UTC.
  assert.deepEqual(await ids(new Date('2026-11-23T07:00:00.000Z')), ['today', 'later', 'unknown', 'closed']);
  assert.deepEqual(await ids(new Date('2026-11-24T07:00:00.000Z')), ['later', 'unknown', 'closed', 'today']);
  assert.deepEqual(await ids(NOW, { deadlineTo: '2026-12-31', limit: 2, offset: 1 }), ['later', 'closed']);
  await own.close();
});

test('saving a student memory puts its postings in the table, and a failing table does not fail the save', async () => {
  const saved: string[] = [];
  const memory = { loadStudent: async () => null, deleteStudent: async () => {}, saveStudent: async (id: string) => void saved.push(id) };
  const student = { learned: { opportunities: [posting({ id: 'opp-7', sourceUrl: 'https://club.example.org/join', type: 'club', title: 'Robotics Club' })] } } as unknown as StudentMemory;
  await feedCatalog(memory, catalog).saveStudent('s1', student);
  for (let i = 0; i < 50 && !(await catalog.byUrl('https://club.example.org/join')); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal((await catalog.byUrl('https://club.example.org/join'))?.title, 'Robotics Club');

  const reports: string[] = [];
  const broken = { upsert: async () => Promise.reject(new Error('database is down')) } as unknown as OpportunityCatalog;
  const feeding = feedCatalog(memory, broken, (m) => reports.push(m));
  await feeding.saveStudent('s2', student);
  await feeding.saveStudent('s2', student);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(saved, ['s1', 's2', 's2']);
  assert.equal(reports.length, 1, 'reported once, not on every save');
});

test('a different problem with the table is reported even when one was reported before', async () => {
  const memory = { loadStudent: async () => null, deleteStudent: async () => {}, saveStudent: async () => {} };
  const student = { learned: { opportunities: [posting()] } } as unknown as StudentMemory;
  const problems = ['the table refused a posting', 'the table refused a posting', 'database is down', 'database is down'];
  const failing = { upsert: async () => Promise.reject(new Error(problems.shift())) } as unknown as OpportunityCatalog;
  const reports: string[] = [];
  const feeding = feedCatalog(memory, failing, (m) => reports.push(m));
  for (let i = 0; i < 4; i++) await feeding.saveStudent('s1', student);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(reports.map((m) => m.split(': ')[1]), ['the table refused a posting', 'database is down']);
});

test('two students who each hold a refused posting are each reported once, however often they save', async () => {
  const own = await OpportunityCatalog.open(await openEmbedded(null));
  const memory = { loadStudent: async () => null, deleteStudent: async () => {}, saveStudent: async () => {} };
  const student = (name: string) => ({ learned: { opportunities: [posting({ sourceUrl: `https://batch.example.com/${name}`, description: 'Join us \ud83d' })] } }) as unknown as StudentMemory;
  const reports: string[] = [];
  const feeding = feedCatalog(memory, own, (m) => reports.push(m));
  for (let i = 0; i < 3; i++) for (const name of ['s1', 's2']) await feeding.saveStudent(name, student(name));
  // A save with nothing refused comes after them, and the next refusal is news again.
  await feeding.saveStudent('s3', { learned: { opportunities: [posting()] } } as unknown as StudentMemory);
  await feeding.saveStudent('s1', student('s1'));
  for (let i = 0; i < 200 && reports.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(reports.map((m) => m.match(/batch\.example\.com\/(s\d)/)?.[1]), ['s1', 's2', 's1']);
  await own.close();
});

test('GET /api/opportunities answers with the filters applied', async () => {
  const app = new Hono();
  mountOpportunities(app, catalog);
  const res = await app.request('/api/opportunities?type=hackathon&deadlineTo=2026-12-31&limit=5');
  assert.equal(res.status, 200);
  const body = (await res.json()) as { total: number; opportunities: { id: string }[] };
  assert.deepEqual([body.total, body.opportunities.map((o) => o.id)], [1, ['opp-2']]);
  const counts = (await (await app.request('/api/opportunities/counts')).json()) as { live: number };
  assert.equal(counts.live, 6);
});

test('GET /api/opportunities says when a filter cannot be used', async () => {
  const app = new Hono();
  mountOpportunities(app, catalog);
  const status = async (query: string) => (await app.request(`/api/opportunities?${query}`)).status;
  for (const query of ['deadlineFrom=2027-02-30', 'deadlineTo=2027-13-01', 'deadlineFrom=0000-01-01', 'deadlineFrom=soon', 'offset=99999999999999999999999', 'q=%00', 'type=%00'])
    assert.equal(await status(query), 400, query);
  for (const query of ['', 'deadlineFrom=', 'deadlineFrom=2028-02-29', 'offset=1000000', 'limit=99999999999999999999999', 'q=robotics'])
    assert.equal(await status(query), 200, query);
});
