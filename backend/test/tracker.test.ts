// The saved tracker: its rows, the app's endpoints, and writing it to a Google Sheet (faked).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SimBrain } from '../src/agents/simBrain.ts';
import { AgentSystem } from '../src/agents/system.ts';
import { createApp } from '../src/app.ts';
import { TRACKER_HEADER, trackerRows, writeTracker, type TrackerSheets } from '../src/sheets.ts';
import { LocalStore } from '../src/store/local.ts';
import { connectGoogle, fakeGoogle as fakeGoogleApi } from './googleFake.ts';

const NOW = new Date('2026-11-19T12:00:00Z');

async function student() {
  const s = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  await s.trigger('first');
  return s;
}

test('tracker: every saved posting is a row with its status, deadline, details and links; soonest first', async () => {
  const s = await student();
  const feed = s.student().feed.map((f) => f.opportunity);
  const dated = feed.filter((o) => o.deadline).sort((a, b) => Date.parse(b.deadline!) - Date.parse(a.deadline!));
  const [later, sooner] = dated;
  const undated = feed.find((o) => !o.deadline);
  for (const o of [later!, sooner!, ...(undated ? [undated] : [])]) s.interact(o.id, 'save');
  s.setApplication(later!.id, { status: 'applying' });

  const [header, ...rows] = trackerRows(s.trackerItems(), NOW);
  assert.deepEqual(header, TRACKER_HEADER);
  assert.equal(rows.length, undated ? 3 : 2);
  const col = (name: string) => TRACKER_HEADER.indexOf(name);
  assert.deepEqual(rows.map((r) => r[0]), [sooner!.title, later!.title, ...(undated ? [undated.title] : [])], 'soonest deadline first, none last');
  const row = rows[1]!;
  assert.equal(row[col('Status')], 'Applying');
  assert.equal(row[col('Deadline')], later!.deadline!.slice(0, 10));
  assert.equal(row[col('Organizer')], later!.organizer);
  assert.equal(row[col('Official page')], later!.sourceUrl);
  assert.ok(row[col('Apply link')]!.startsWith('http'));
  assert.equal(row[col('Calendar')], 'Added once Google Calendar is connected');
  assert.equal(row[col('Saved on')], NOW.toISOString().slice(0, 10));
  assert.equal(rows[0]![col('Status')], 'Interested', 'a save with no application is shown as Interested');
  if (undated) assert.equal(rows[2]![col('Deadline')], 'Not stated');
});

test('tracker: with the student\'s time zone, days are the ones the app shows; without one, nothing changes', async () => {
  const s = await student();
  const o = s.student().feed[0]!.opportunity;
  const row = (deadline: string, now: string, zone?: string | null) => {
    const [, cells] = trackerRows([{ opportunity: { ...o, deadline, startTime: deadline }, application: null, savedAt: now }], new Date(now), zone);
    assert.equal(cells!.length, TRACKER_HEADER.length);
    assert.ok(cells!.every((cell) => typeof cell === 'string'));
    return ['Deadline', 'Days left', 'Starts', 'Saved on'].map((name) => cells![TRACKER_HEADER.indexOf(name)]);
  };
  // Each at 5 PM on December 30 where the student is.
  for (const [zone, offset] of [['America/Los_Angeles', '-08:00'], ['Asia/Ho_Chi_Minh', '+07:00']] as const) {
    const at = (time: string) => new Date(`${time}${offset}`).toISOString();
    const now = at('2026-12-30T17:00:00');
    assert.deepEqual(row('2026-12-30', now, zone), ['2026-12-30', '0', '2026-12-30', '2026-12-30'], `${zone}: a day, today`);
    assert.deepEqual(row(at('2026-12-30T23:59:00'), now, zone), ['2026-12-30', '0', '2026-12-30', '2026-12-30'], `${zone}: tonight`);
    assert.deepEqual(row(at('2026-12-30T09:00:00'), now, zone), ['2026-12-30', 'Passed', '2026-12-30', '2026-12-30'], `${zone}: this morning`);
    assert.deepEqual(row('2026-12-29', now, zone).slice(0, 2), ['2026-12-29', 'Passed'], `${zone}: a day, yesterday`);
    assert.deepEqual(row(at('2027-01-06T09:00:00'), now, zone).slice(0, 2), ['2027-01-06', '7'], `${zone}: next week`);
  }
  const evening = '2026-12-31T01:00:00.000Z';
  for (const missing of [undefined, null]) {
    assert.deepEqual(row('2026-12-30', evening, missing), ['2026-12-30', 'Passed', '2026-12-30', '2026-12-31']);
    assert.deepEqual(row('2026-12-31T07:59:00.000Z', evening, missing), ['2026-12-31', '1', '2026-12-31', '2026-12-31']);
  }
});

test('tracker: a linked sheet is updated in place, and replaced only if it was deleted', async () => {
  const calls: string[] = [];
  let gone = false;
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push(`${init?.method} ${u.replace('https://sheets.googleapis.com/v4/spreadsheets', '')}`);
    if (u.endsWith(':clear')) return new Response('{}', { status: gone ? 404 : 200 });
    if (init?.method === 'PUT') return new Response('{}', { status: 200 });
    return new Response(JSON.stringify({ spreadsheetId: 'new-sheet', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/new-sheet' }), { status: 200 });
  }) as typeof fetch;
  const rows = [TRACKER_HEADER, ['A']];
  const both = { saved: rows, applications: [TRACKER_HEADER, ['B']] };
  const bothTabs = [
    'POST /mine/values/Saved!A1%3AZ:clear',
    'PUT /mine/values/Saved!A1?valueInputOption=RAW',
    'POST /mine/values/Applications!A1%3AZ:clear',
    'PUT /mine/values/Applications!A1?valueInputOption=RAW',
  ];

  assert.deepEqual(await writeTracker('tok', null, both, NOW, fake), { spreadsheetId: 'new-sheet', url: 'https://docs.google.com/spreadsheets/d/new-sheet', title: 'BearRok applications (2026-11-19)', tab: 'Applications' });
  assert.deepEqual(calls, ['POST ']);

  calls.length = 0;
  assert.equal((await writeTracker('tok', { spreadsheetId: 'mine' }, both, NOW, fake)).spreadsheetId, 'mine');
  assert.deepEqual(calls, bothTabs, 'a sheet linked before keeps its file: both tabs are cleared and rewritten, no new file');

  calls.length = 0;
  assert.equal((await writeTracker('tok', { spreadsheetId: 'mine', tab: 'Applications' }, both, NOW, fake)).tab, 'Applications');
  assert.deepEqual(calls, bothTabs);

  calls.length = 0;
  gone = true;
  assert.equal((await writeTracker('tok', { spreadsheetId: 'mine' }, both, NOW, fake)).spreadsheetId, 'new-sheet');
  assert.equal(calls.at(-1), 'POST ');

  // A sheet the connected Google account cannot open (made under another account) is replaced too.
  const forbidden = (async (url: string | URL | Request, init?: RequestInit) =>
    String(url).endsWith(':clear') ? new Response('{}', { status: 403 }) : fake(url, init)) as typeof fetch;
  assert.equal((await writeTracker('tok', { spreadsheetId: 'someone-elses' }, both, NOW, forbidden)).spreadsheetId, 'new-sheet');
});

test('tracker: the app reads the rows, links a sheet on first sync, and keeps writing to it', async () => {
  const s = await student();
  const o = s.student().feed[0]!.opportunity;
  s.interact(o.id, 'save');
  const written: { linked: unknown; rows: TrackerSheets }[] = [];
  const { app } = createApp(new LocalStore(null), {}, {
    demo: s,
    google: fakeGoogleApi().google,
    tracker: async (_token, linked, rows) => {
      written.push({ linked, rows });
      return { spreadsheetId: 'sheet-1', url: 'https://docs.google.com/spreadsheets/d/sheet-1', title: 'BearRok applications', tab: 'Applications' };
    },
  });
  const get = await (await app.request('/api/students/demo/sheet')).json() as any;
  assert.deepEqual(get.header, TRACKER_HEADER);
  assert.equal(get.rows[0][0], o.title);
  assert.deepEqual(get.ids, [o.id]);
  assert.equal(get.linked, null);

  // Late evening on January 24 in California is already January 25 in UTC.
  s.setApplication(o.id, { status: 'to_apply', deadline: '2099-01-25T07:00:00.000Z' });
  const deadlineIn = async (query: string) => ((await (await app.request(`/api/students/demo/sheet${query}`)).json()) as any).rows[0][TRACKER_HEADER.indexOf('Deadline')];
  assert.equal(await deadlineIn('?tab=applications&timeZone=America%2FLos_Angeles'), '2099-01-24');
  for (const query of ['', '?timeZone=', '?timeZone=Not%2FAZone']) assert.equal(await deadlineIn(query), '2099-01-25', query);

  assert.equal((await app.request('/api/students/demo/sheet/sync', { method: 'POST', headers: { 'x-google-access-token': 'tok' } })).status, 400, 'needs Google connected on the server');
  connectGoogle(s);
  const sync = async () => (await (await app.request('/api/students/demo/sheet/sync', { method: 'POST' })).json()) as any;
  assert.equal((await sync()).linked.spreadsheetId, 'sheet-1');
  await sync();
  assert.equal(written[0]!.linked, null);
  assert.deepEqual(written[1]!.linked, { spreadsheetId: 'sheet-1', url: 'https://docs.google.com/spreadsheets/d/sheet-1', title: 'BearRok applications', tab: 'Applications', syncedAt: (written[1]!.linked as any).syncedAt });
  await app.request('/api/students/demo/sheet/sync?timeZone=America%2FLos_Angeles', { method: 'POST' });
  assert.deepEqual(written.map((w) => w.rows.applications[1]![TRACKER_HEADER.indexOf('Deadline')]), ['2099-01-25', '2099-01-25', '2099-01-24']);
  assert.equal(s.student().sheet?.spreadsheetId, 'sheet-1');
  // The link is part of what the student set, so it is kept with their account.
  assert.equal(s.memorySnapshot().profile.sheet?.spreadsheetId, 'sheet-1');

  assert.equal(((await (await app.request('/api/students/demo/sheet', { method: 'DELETE' })).json()) as any).linked, null);
  assert.equal(s.student().sheet, null);
});

test('tracker: sync writes both tabs; a legacy Saved or Applications link gains the other; Interested is only on Saved', async () => {
  const s = await student();
  const [interested, moving] = s.student().feed.map((f) => f.opportunity);
  s.interact(interested!.id, 'save');
  s.interact(moving!.id, 'save');
  s.setApplication(moving!.id, { status: 'to_apply' });
  connectGoogle(s);
  const id = 'legacySheetId00000000000001';
  const link = (tab: 'Saved' | 'Applications') => s.setSheet({ spreadsheetId: id, url: `https://docs.google.com/spreadsheets/d/${id}`, title: 'Old tracker', tab, syncedAt: '' });
  link('Saved');

  let tabs = ['Saved'];
  const values = new Map<string, string[][]>();
  let created: string[] = [];
  const tabOf = (path: string) => decodeURIComponent(path.split('/values/')[1]!.split('?')[0]!.split(':')[0]!).split('!')[0]!;
  const { app } = createApp(new LocalStore(null), {}, {
    demo: s,
    google: fakeGoogleApi(async (url, init) => {
      const path = url.replace('https://sheets.googleapis.com/v4/spreadsheets', '');
      if (path.endsWith(':batchUpdate')) {
        tabs = [...tabs, JSON.parse(String(init!.body)).requests[0].addSheet.properties.title as string];
        return Response.json({});
      }
      if (path.includes(':clear')) return new Response('{}', { status: tabs.includes(tabOf(path)) ? 200 : 400 });
      if (init?.method === 'PUT') {
        values.set(tabOf(path), JSON.parse(String(init.body)).values as string[][]);
        return Response.json({});
      }
      if (path === '' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { sheets: { properties: { title: string } }[] };
        created = body.sheets.map((sheet) => sheet.properties.title);
        return Response.json({ spreadsheetId: 'made-both', properties: { title: 'BearRok applications (2026-11-19)' } });
      }
      return new Response('{}', { status: 500 });
    }).google,
  });
  const sync = async () => (await (await app.request('/api/students/demo/sheet/sync', { method: 'POST' })).json()) as { linked: { spreadsheetId: string; tab: string } };
  const col = TRACKER_HEADER.indexOf('Status');
  const titles = (tab: string) => (values.get(tab) ?? []).slice(1).map((row) => row[0]);

  const savedOnly = await (await app.request('/api/students/demo/sheet?tab=saved')).json() as { rows: string[][] };
  const applicationsOnly = await (await app.request('/api/students/demo/sheet?tab=applications')).json() as { rows: string[][] };
  assert.equal(savedOnly.rows.find((row) => row[0] === interested!.title)?.[col], 'Interested');
  assert.equal(savedOnly.rows.find((row) => row[0] === moving!.title)?.[col], 'To apply');
  assert.equal(applicationsOnly.rows.some((row) => row[0] === interested!.title), false, 'Interested stays off the Applications tab');
  assert.equal(applicationsOnly.rows.find((row) => row[0] === moving!.title)?.[col], 'To apply');

  const first = await sync();
  assert.equal(first.linked.spreadsheetId, id, 'a sheet stored as Saved keeps that file');
  assert.equal(first.linked.tab, 'Saved');
  assert.deepEqual(tabs, ['Saved', 'Applications'], 'the Applications tab is added');
  assert.deepEqual(titles('Saved').sort(), [interested!.title, moving!.title].sort());
  assert.deepEqual(titles('Applications'), [moving!.title]);
  assert.equal(values.get('Saved')!.find((row) => row[0] === interested!.title)![col], 'Interested');
  assert.equal(values.get('Applications')!.some((row) => row[0] === interested!.title), false);
  assert.equal(values.get('Saved')!.find((row) => row[0] === moving!.title)![col], 'To apply');
  assert.equal(values.get('Applications')!.find((row) => row[0] === moving!.title)![col], 'To apply');

  tabs = ['Applications'];
  values.clear();
  link('Applications');
  const second = await sync();
  assert.equal(second.linked.spreadsheetId, id, 'a sheet stored as Applications keeps that file');
  assert.equal(second.linked.tab, 'Applications');
  assert.deepEqual(tabs, ['Applications', 'Saved'], 'the Saved tab is added');
  assert.deepEqual(titles('Applications'), [moving!.title]);
  assert.ok(titles('Saved').includes(interested!.title));

  const made = await (await app.request('/api/students/demo/sheet/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ create: true }) })).json() as { linked: { spreadsheetId: string } };
  assert.equal(made.linked.spreadsheetId, 'made-both');
  assert.deepEqual(created, ['Saved', 'Applications'], 'a new sheet is created with both tabs');
});

test('status: saving does not make an application; unsaving an Interested one that never got further stops tracking it', async () => {
  const s = await student();
  const [a, b] = s.student().feed.map((f) => f.opportunity);
  s.interact(a!.id, 'save');
  assert.equal(s.getApplication(a!.id), null, 'a save is not an application');
  s.setApplication(a!.id, { status: 'interested' });
  s.interact(a!.id, 'save');
  assert.equal(s.getApplication(a!.id), null, 'unsaved while still only Interested');
  // One the student moved on keeps its status when unsaved.
  s.interact(b!.id, 'save');
  s.setApplication(b!.id, { status: 'applying' });
  s.interact(b!.id, 'save');
  assert.equal(s.getApplication(b!.id)?.status, 'applying');
});

test('calendar: with Google Calendar connected, every To apply and Applying deadline gets one event, kept in step', async () => {
  const s = await student();
  const dated = s.student().feed.map((f) => f.opportunity).filter((o) => o.deadline);
  const [a, b, c] = dated;
  s.setApplication(a!.id, { status: 'applying' });
  s.setApplication(b!.id, { status: 'to_apply' });
  s.setApplication(c!.id, { status: 'interested' });
  const events = new Map<string, string>();
  let n = 0;
  const { app } = createApp(new LocalStore(null), {}, {
    demo: s,
    google: fakeGoogleApi().google,
    calendar: {
      create: async (_token, event) => {
        const id = `ev-${++n}`;
        events.set(id, event.deadline);
        return { eventId: id, htmlLink: `https://calendar.google.com/event?eid=${id}` };
      },
      remove: async (_token, id) => void events.delete(id),
    },
  });
  const sync = async () => (await (await app.request('/api/students/demo/calendar/sync', { method: 'POST' })).json()) as any;

  assert.equal((await app.request('/api/students/demo/calendar/sync', { method: 'POST', headers: { 'x-google-access-token': 'tok' } })).status, 400, 'needs Google connected on the server');
  connectGoogle(s);
  assert.deepEqual(await sync(), { added: 2, removed: 0, errors: [] });
  assert.equal(events.size, 2);
  assert.equal(s.getApplication(a!.id)!.calendar.state, 'synced');
  assert.equal(s.getApplication(c!.id)!.calendar.state === 'synced', false, 'Interested is not put on the calendar');

  // Nothing changed: nothing is added twice.
  assert.deepEqual(await sync(), { added: 0, removed: 0, errors: [] });
  // A new deadline moves the event; applied takes it off.
  s.setApplication(a!.id, { deadline: '2027-03-01T23:59:00.000Z' });
  s.setApplication(b!.id, { status: 'applied' });
  assert.deepEqual(await sync(), { added: 1, removed: 1, errors: [] });
  assert.deepEqual([...events.values()], ['2027-03-01T23:59:00.000Z']);
  // The last sync is kept for Settings to show.
  assert.deepEqual({ ...s.getCalendarSync(), at: 'x' }, { at: 'x', added: 1, removed: 1, errors: [] });
  assert.equal(s.student().calendarSync?.added, 1);
});

test('google: students connect once; the backend keeps fresh access from the stored refresh token and uses it for calendar writes', async () => {
  const s = await student();
  const o = s.student().feed.find((f) => f.opportunity.deadline)!.opportunity;
  const calls: string[] = [];
  let refreshes = 0;
  const fakeGoogle = (async (url: string | URL | Request, init?: RequestInit) => {
    const body = new URLSearchParams(String(init?.body ?? ''));
    calls.push(`${String(url).split('?')[0]} ${body.get('grant_type') ?? ''}`);
    if (body.get('grant_type') === 'authorization_code') {
      assert.equal(body.get('code'), 'the-code');
      assert.ok(body.get('code_verifier'));
      const idToken = ['x', Buffer.from(JSON.stringify({ email: 'ana@gmail.com' })).toString('base64url'), 'sig'].join('.');
      return new Response(JSON.stringify({ access_token: 'acc-1', expires_in: 3600, refresh_token: 'refresh-1', id_token: idToken, scope: 'openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/spreadsheets' }));
    }
    if (body.get('grant_type') === 'refresh_token') {
      refreshes++;
      return new Response(JSON.stringify({ access_token: `acc-r${refreshes}`, expires_in: 3600 }));
    }
    return new Response('{}');
  }) as typeof fetch;
  const used: string[] = [];
  const { app } = createApp(new LocalStore(null), {}, {
    demo: s,
    google: { client: { clientId: 'cid', clientSecret: 'secret' }, redirectBase: 'http://127.0.0.1:8787', fetch: fakeGoogle },
    calendar: {
      create: async (token) => {
        used.push(token);
        return { eventId: 'ev', htmlLink: 'https://calendar.google.com/e' };
      },
      remove: async () => {},
    },
  });
  const json = async (path: string, init?: RequestInit) => (await (await app.request(path, init)).json()) as any;

  assert.deepEqual(await json('/api/google/config'), { enabled: true, problem: null, needs: [], redirectUri: 'http://127.0.0.1:8787/auth/google/callback' });
  const before = await json('/api/students/demo/google');
  assert.deepEqual([before.connected, before.services, before.email], [false, [], null]);
  // With sign-in off, the local user is the demo student and may connect.
  assert.equal(before.mayConnect, true);
  assert.equal((await app.request('/api/students/demo/google/connect', { method: 'POST' })).status, 200);

  // Signed in, the consent screen asks for lasting access; Google's reply links the account.
  const user = { uid: 'u1', name: 'Ana', email: 'ana@example.org', picture: null, provider: 'google' as const, emailVerified: true };
  const ana = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  await ana.trigger('first');
  const { app: signedIn } = createApp(new LocalStore(null), {}, {
    demo: s,
    webConfig: { apiKey: 'k', projectId: 'p', authDomain: 'x' },
    verify: async () => user,
    forUser: () => ana,
    google: { client: { clientId: 'cid', clientSecret: 'secret' }, redirectBase: 'http://127.0.0.1:8787', fetch: fakeGoogle },
    calendar: {
      create: async (token) => {
        used.push(token);
        return { eventId: 'ev', htmlLink: 'https://calendar.google.com/e' };
      },
      remove: async () => {},
    },
  });
  const go = await signedIn.request('/api/students/me/google/connect', { method: 'POST', headers: { authorization: 'Bearer t', 'content-type': 'application/json' }, body: '{"services":["calendar","sheets"]}' });
  assert.equal(go.status, 200);
  const consent = new URL(((await go.json()) as any).url);
  assert.equal(consent.origin + consent.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(consent.searchParams.get('access_type'), 'offline');
  assert.equal(consent.searchParams.get('redirect_uri'), 'http://127.0.0.1:8787/auth/google/callback');
  assert.match(consent.searchParams.get('scope')!, /calendar\.events.*spreadsheets/);
  assert.match(consent.searchParams.get('scope')!, /^openid email /, 'asks who the account is, for Settings to show');
  // With sign-in on, the shared guest cannot connect.
  assert.equal((await signedIn.request('/api/students/demo/google/connect', { method: 'POST' })).status, 401);
  assert.equal(consent.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(consent.searchParams.get('login_hint'), 'ana@example.org');

  const back = await signedIn.request(`/auth/google/callback?code=the-code&state=${consent.searchParams.get('state')}`);
  assert.equal(back.status, 200);
  assert.match(await back.text(), /Google is connected/);
  assert.deepEqual(ana.getGoogle()?.services, ['calendar', 'sheets']);
  assert.equal(ana.memorySnapshot().profile.google?.refreshToken, 'refresh-1', 'kept with the account');
  assert.ok(!JSON.stringify(ana.student()).includes('refresh-1'), 'never sent to a page');
  assert.equal(ana.getGoogle()?.email, 'ana@gmail.com', 'the Google account, from the id_token');
  const status = (await (await signedIn.request('/api/students/me/google', { headers: { authorization: 'Bearer t' } })).json()) as any;
  assert.deepEqual([status.connected, status.email, status.services], [true, 'ana@gmail.com', ['calendar', 'sheets']]);
  for (const secret of ['refresh-1', 'acc-1', 'secret']) assert.ok(!JSON.stringify(status).includes(secret), `the status never carries ${secret}`);
  assert.deepEqual(ana.student().google, { email: 'ana@gmail.com', services: ['calendar', 'sheets'], connectedAt: ana.getGoogle()!.connectedAt, allCalendars: false });
  // A used link cannot be used again.
  assert.equal((await signedIn.request(`/auth/google/callback?code=x&state=${consent.searchParams.get('state')}`)).status, 400);

  // A status change puts the deadline on the calendar with no token from the page.
  const h = { authorization: 'Bearer t', 'content-type': 'application/json' };
  const target = ana.student().feed.find((f) => f.opportunity.deadline)!.opportunity;
  await signedIn.request(`/api/students/me/applications/${target.id}`, { method: 'PUT', headers: h, body: JSON.stringify({ status: 'applying' }) });
  assert.deepEqual(used, ['acc-1']);
  assert.equal(ana.getApplication(target.id)!.calendar.state, 'synced');

  // After a restart the memory still holds the connection: a fresh token is made from it.
  const restarted = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  restarted.restore(JSON.parse(JSON.stringify(ana.memorySnapshot())));
  const { app: again } = createApp(new LocalStore(null), {}, {
    demo: s,
    webConfig: { apiKey: 'k', projectId: 'p', authDomain: 'x' },
    verify: async () => user,
    forUser: () => restarted,
    google: { client: { clientId: 'cid', clientSecret: 'secret' }, redirectBase: 'http://127.0.0.1:8787', fetch: fakeGoogle },
    calendar: {
      create: async (token) => {
        used.push(token);
        return { eventId: 'ev', htmlLink: 'https://calendar.google.com/e' };
      },
      remove: async () => {},
    },
  });
  // No route hands an access token to a page any more.
  assert.equal((await again.request('/api/students/me/google/token', { method: 'POST', headers: h, body: '{"service":"calendar"}' })).status, 404);
  const twice = restarted.student().feed.filter((f) => f.opportunity.deadline).slice(0, 2).map((f) => f.opportunity.id);
  for (const id of twice) await again.request(`/api/students/me/applications/${id}`, { method: 'PUT', headers: h, body: JSON.stringify({ status: 'to_apply' }) });
  assert.equal(refreshes, 1, 'one fresh token from the refresh token, reused until it is about to expire');
  assert.equal(used.at(-1), 'acc-r1');

  // Disconnecting forgets it, and Google is told to.
  await again.request('/api/students/me/google', { method: 'DELETE', headers: h });
  assert.equal(restarted.getGoogle(), null);
  assert.equal(restarted.student().google, null);
  assert.ok(calls.some((c) => c.startsWith('https://oauth2.googleapis.com/revoke')), 'the grant is revoked at Google');
  const after = (await (await again.request('/api/students/me/calendar/sync', { method: 'POST', headers: h })).json()) as any;
  assert.equal(after.reason, 'not_connected');
  void o;
  void json;
  void calls;
});

test('google: leaving the permission boxes unticked is caught and explained, not saved as a working connection', async () => {
  const ana = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  // Google gives back only the sign-in basics: the Calendar and Sheets boxes were not ticked.
  const fakeGoogle = (async () =>
    new Response(JSON.stringify({ access_token: 'a', expires_in: 3600, refresh_token: 'r', scope: 'openid https://www.googleapis.com/auth/userinfo.email' }))) as unknown as typeof fetch;
  const { app } = createApp(new LocalStore(null), {}, {
    demo: ana,
    webConfig: { apiKey: 'k', projectId: 'p', authDomain: 'x' },
    verify: async () => ({ uid: 'u1', name: 'Ana', email: null, picture: null, provider: 'google', emailVerified: true }),
    forUser: () => ana,
    google: { client: { clientId: 'cid', clientSecret: 'secret' }, redirectBase: 'http://127.0.0.1:8787', fetch: fakeGoogle },
  });
  const go = await app.request('/api/students/me/google/connect', { method: 'POST', headers: { authorization: 'Bearer t' } });
  const state = new URL(((await go.json()) as any).url).searchParams.get('state');
  const back = await app.request(`/auth/google/callback?code=c&state=${state}`);
  assert.equal(back.status, 400);
  const text = await back.text();
  assert.match(text, /Google Calendar and Google Sheets not allowed/);
  assert.match(text, /tick both permissions/);
  assert.deepEqual(ana.getGoogle()?.services, []);
  // The app sees the answer came back without Calendar, so it can say so instead of waiting.
  const status = (await (await app.request('/api/students/me/google', { headers: { authorization: 'Bearer t' } })).json()) as any;
  assert.deepEqual(status.services, []);
  assert.ok(status.connectedAt);
});

test('google: switching to another Google account shows the account picker and replaces the old connection', async () => {
  const ana = new AgentSystem(new SimBrain({ speed: 0, now: () => NOW }), { now: () => NOW, feedTarget: 0 });
  ana.setGoogle({ refreshToken: 'old-refresh', services: ['calendar', 'sheets'], connectedAt: NOW.toISOString() });
  const revoked: string[] = [];
  const fakeGoogle = (async (url: string | URL | Request) => {
    if (String(url).includes('/revoke')) {
      revoked.push(new URL(String(url)).searchParams.get('token')!);
      return new Response('{}');
    }
    return new Response(JSON.stringify({ access_token: 'a', expires_in: 3600, refresh_token: 'new-refresh', scope: 'https://www.googleapis.com/auth/calendar.events' }));
  }) as typeof fetch;
  const { app } = createApp(new LocalStore(null), {}, {
    demo: ana,
    webConfig: { apiKey: 'k', projectId: 'p', authDomain: 'x' },
    verify: async () => ({ uid: 'u1', name: 'Ana', email: 'ana@example.org', picture: null, provider: 'google', emailVerified: true }),
    forUser: () => ana,
    google: { client: { clientId: 'cid', clientSecret: 'secret' }, redirectBase: 'http://127.0.0.1:8787', fetch: fakeGoogle },
  });
  const go = await app.request('/api/students/me/google/connect', { method: 'POST', headers: { authorization: 'Bearer t', 'content-type': 'application/json' }, body: JSON.stringify({ services: ['calendar'], switchAccount: true }) });
  const url = new URL(((await go.json()) as any).url);
  assert.equal(url.searchParams.get('prompt'), 'consent select_account');
  assert.equal(url.searchParams.get('login_hint'), null, 'no account is suggested when switching');
  await app.request(`/auth/google/callback?code=c&state=${url.searchParams.get('state')}`);
  assert.deepEqual(ana.getGoogle()?.services, ['calendar'], 'only what the new account allowed');
  assert.equal(ana.getGoogle()?.refreshToken, 'new-refresh');
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(revoked, ['old-refresh'], "the old account's access is given back");
});
