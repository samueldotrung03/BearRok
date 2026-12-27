// HTTP and live-event API for the agent system.
//   /api/students/demo/...  the shared demo student, open to anyone. With sign-in off, this is the local user.
//   /api/students/me/...    the signed-in student; needs a sign-in token (Google or email and password)
import { readFileSync } from 'node:fs';
import type { Context, Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { withOrigin } from '../ai/origin.ts';
import type { AuthUser, Verifier } from '../auth.ts';
import { createDeadlineEvent, deleteEvent, deleteStudentEvent, expired, insertStudentEvent, readStudentCalendar, updateStudentEvent, type EventDraft } from '../calendar.ts';
import { readResume, RESUME_MAX_BYTES, RESUME_TYPES } from '../resume.ts';
import { applicationTrackerItems, exportApplications, openSheet, parseSheetId, savedTrackerItems, trackerRows, writeTracker } from '../sheets.ts';
import type { Store } from '../store/index.ts';
import { provider } from '../config.ts';
import * as harness from '../harness.ts';
import { extractResumeProfile, type ResumeExtraction } from '../resumeExtract.ts';
import { cleanTimes, defaultTimes, validTimeZone } from './autoMode.ts';
import { randomBytes } from 'node:crypto';
import { allCalendarsIn, consentUrl, emailFromIdToken, exchangeCode, OAUTH_ENV, pkce, refreshAccess, revoke, servicesIn, type GoogleService, type OAuthClient } from '../googleOAuth.ts';
import type { AgentSystem } from './system.ts';
import { PORTAL_LIMITS } from './portal.ts';
import { cleanThreshold } from './match.ts';
import { AGENT_GROUPS, APPLICATION_STATUSES, CATEGORIES, CATEGORY_OF, type Action, type AgentGroup, type AgentSettings, type OppType, type Category, type ClassYear, type LinkedSheet, type Profile, type StudentPreferences } from './types.ts';
import { RoadmapRequest, type RoadmapWriter } from '../roadmap.ts';
import { ownMatches, searchContext, SearchRequest, type SearchWriter } from '../search.ts';

export interface AgentsOptions {
  demo: AgentSystem;
  /** Makes the agent system for a student signing in for the first time. */
  forUser?: (user: AuthUser) => AgentSystem;
  verify?: Verifier | null;
  /** Firebase settings handed to the browser so it can start Google sign-in. */
  webConfig?: object | null;
  /** Calendar calls, replaceable in tests. */
  calendar?: { create: typeof createDeadlineEvent; remove: typeof deleteEvent };
  sheets?: typeof exportApplications;
  /** Writes the saved tracker to Google Sheets, replaceable in tests. */
  tracker?: typeof writeTracker;
  /** Writes a roadmap. Absent when no model is connected; replaceable in tests. */
  roadmap?: RoadmapWriter | null;
  /** Searches the web and ranks for the student on the Search page. Absent when no model is connected. */
  search?: SearchWriter | null;
  /** Where each student's memory is kept. Without it nothing outlives the backend. */
  memory?: Pick<Store, 'loadStudent' | 'saveStudent' | 'deleteStudent'>;
  /**
   * A lasting Google connection: with an OAuth client, students connect Calendar and Sheets once
   * and the backend keeps them connected. `redirectBase` is where Google sends them back.
   */
  google?: { client: OAuthClient; redirectBase: string; fetch?: typeof fetch } | null;
  /** Why the server has no OAuth client although one was meant to be set (a bad file, half the pair). */
  googleProblem?: string | null;
  /** Opens a sheet the student picked, replaceable in tests. */
  openSheet?: (accessToken: string, spreadsheetId: string) => ReturnType<typeof openSheet>;
  /** Told each time a student proves who they are, with the token they proved it with. */
  onToken?: (uid: string, token: string) => void;
  /** How long to wait after a change before saving, so a burst of changes is one write. */
  saveDelayMs?: number;
  /** What the agents are connected to, read on every request since it can change while running. */
  grok?: Connection | (() => Connection);
  /** Whether a model is connected now, for the roadmap and search writers. */
  live?: () => boolean;
  /** Reads an uploaded résumé into profile fields. Tests pass a stand-in; the server uses the connected model or the simulated reader. */
  extractResume?: (text: string) => Promise<ResumeExtraction>;
  /** Told of each student's agent system as it is made, with the key its memory is kept under. */
  onSystem?: (key: string, system: AgentSystem) => void;
}

const ACTIONS: Action[] = ['save', 'like', 'dislike', 'open', 'apply'];
const YEARS: ClassYear[] = ['Freshman', 'Sophomore', 'Junior', 'Senior'];
/** A web address as typed ("example.org/apply" is taken as https), or null when it is not one. */
function webLink(raw: string): string | null {
  for (const candidate of [raw, `https://${raw}`]) {
    try {
      const url = new URL(candidate);
      if ((url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.')) return url.toString().slice(0, 2000);
    } catch {}
  }
  return null;
}

const strings = (v: unknown, max = 12) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : null);

/** The profile page's answers, with sizes capped so a request cannot store arbitrary amounts. */
function cleanPreferences(raw: any): StudentPreferences | null {
  if (!raw || typeof raw !== 'object') return null;
  const fields = (strings(raw.fields, 80) ?? []).map((f) => f.slice(0, 60));
  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw.answers ?? {}).slice(0, 40)) if (typeof v === 'string' && v.trim()) answers[k.slice(0, 40)] = v.trim().slice(0, 2000);
  const lists: Record<string, string[]> = {};
  if (raw.lists && typeof raw.lists === 'object' && !Array.isArray(raw.lists)) {
    for (const [k, v] of Object.entries(raw.lists).slice(0, 40)) {
      const entries = (Array.isArray(v) ? v : [])
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 12);
      if (entries.length) lists[k.slice(0, 40)] = entries;
    }
  }
  const checks: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw.checks ?? {}).slice(0, 40)) if (v === true) checks[k.slice(0, 40)] = true;
  const topField = typeof raw.topField === 'string' && fields.includes(raw.topField) ? raw.topField : null;
  const notes = (Array.isArray(raw.notes) ? raw.notes : [])
    .slice(0, 20)
    .map((n: any) => ({ title: typeof n?.title === 'string' ? n.title.trim().slice(0, 80) : '', body: typeof n?.body === 'string' ? n.body.trim().slice(0, 4000) : '' }))
    .filter((n: { title: string; body: string }) => n.title || n.body);
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const month = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) ? v : '');
  const exp = raw.experience && typeof raw.experience === 'object' ? raw.experience : {};
  const experience = {
    linkedin: str(exp.linkedin, 200),
    links: (strings(exp.links, 8) ?? []).map((l) => l.trim().slice(0, 200)).filter(Boolean),
    entries: (Array.isArray(exp.entries) ? exp.entries : [])
      .slice(0, 30)
      .map((e: any) => ({
        kind: str(e?.kind, 40),
        role: str(e?.role, 100),
        organization: str(e?.organization, 100),
        location: str(e?.location, 100),
        start: month(e?.start),
        end: month(e?.end),
        current: e?.current === true,
        summary: str(e?.summary, 1500),
        skills: (strings(e?.skills, 12) ?? []).map((s) => s.trim().slice(0, 40)).filter(Boolean),
        link: str(e?.link, 200),
      }))
      // An entry with nothing in it is not kept.
      .filter((e: any) => e.role || e.organization || e.summary || e.skills.length || e.link || e.start || e.location),
  };
  return { fields, topField, answers, lists, checks, notes, experience };
}

function cleanProfile(body: any): Partial<Profile> {
  const patch: Partial<Profile> = {};
  if (YEARS.includes(body.year)) patch.year = body.year;
  if (typeof body.remoteOk === 'boolean') patch.remoteOk = body.remoteOk;
  for (const field of ['name', 'school', 'major', 'location'] as const) {
    if (typeof body[field] === 'string' && body[field].trim()) patch[field] = body[field].trim().slice(0, 80);
  }
  // A major can be cleared; the others keep their last value.
  if (typeof body.major === 'string' && !body.major.trim()) patch.major = '';
  const interests = strings(body.interests);
  if (interests) patch.interests = interests;
  const skills = strings(body.skills);
  if (skills) patch.skills = skills;
  if (body.preferences !== undefined) {
    const preferences = cleanPreferences(body.preferences);
    if (preferences) patch.preferences = preferences;
  }
  const careerInterests = strings(body.careerInterests);
  if (careerInterests) patch.careerInterests = careerInterests.map((s) => s.slice(0, 60));
  const eventTypes = strings(body.eventTypes);
  if (eventTypes) patch.eventTypes = eventTypes.map((s) => s.slice(0, 60));
  const categories = strings(body.categories)?.filter((c): c is Category => CATEGORIES.includes(c as Category));
  if (categories?.length) patch.categories = categories;
  return patch;
}

/** The résumé without its file or text, as pages are shown it. */
const resumeInfoOf = (r: { name: string; type: string; size: number; uploadedAt: string; text: string | null } | null) =>
  r ? { name: r.name, type: r.type, size: r.size, uploadedAt: r.uploadedAt, readable: r.text !== null } : null;

class HttpError extends Error {
  status: 401 | 404 | 409 | 503;
  constructor(status: 401 | 404 | 409 | 503, message: string) {
    super(message);
    this.status = status;
  }
}

export interface Connection {
  connected: boolean;
  mode: 'api' | 'cli' | 'claude' | 'codex' | 'grok' | 'simulated';
  detail: string;
}

export function mountAgents(app: Hono, opts: AgentsOptions) {
  const conn = (): Connection | undefined => (typeof opts.grok === 'function' ? opts.grok() : opts.grok);
  const live = () => opts.live?.() ?? true;
  const signedIn = new Map<string, Promise<AgentSystem>>();
  const saving = new Map<string, NodeJS.Timeout>();
  /** Students whose last save did not go through, and how to try it again. */
  const unsaved = new Map<string, () => void>();

  /**
   * Tie a student's agents to their stored memory: put back what was saved under their account,
   * then save again after every change.
   */
  async function remember(key: string, system: AgentSystem): Promise<AgentSystem> {
    opts.onSystem?.(key, system);
    const memory = opts.memory;
    if (!memory) return system;
    // If the saved memory cannot be read, the student is not given an empty one in its place:
    // saving that would wipe what is stored. The request fails and the next one tries again.
    const saved = await memory.loadStudent(key);
    if (saved) system.restore(saved);
    // Cards stored before pictures were looked for get them now, not on the next search.
    // The app's own doing, even when a request is what loaded the student.
    void withOrigin('automatic', () => system.fillPictures());
    const write = () => {
      saving.delete(key);
      memory.saveStudent(key, system.memorySnapshot()).then(
        () => unsaved.delete(key),
        (e) => {
          // Kept, and tried again on the next change or the next time the student connects.
          unsaved.set(key, write);
          console.error(`could not save the memory of ${key}: ${e instanceof Error ? e.message : e}`);
        },
      );
    };
    system.onChange(() => {
      if (saving.has(key)) return;
      const timer = setTimeout(write, opts.saveDelayMs ?? 400);
      timer.unref();
      saving.set(key, timer);
    });
    return system;
  }
  /** The guest student's memory is kept too, under a name no account id can have. */
  const demo = remember('guest:demo', opts.demo).catch((e) => {
    console.error('could not load the guest memory:', e);
    return opts.demo;
  });
  const enabled = Boolean(opts.verify && opts.forUser && opts.webConfig);

  async function userOf(c: Context): Promise<AuthUser> {
    if (!enabled) throw new HttpError(503, 'sign-in is not configured on this server');
    // EventSource cannot send headers, so the live stream passes the token in the query string.
    const header = c.req.header('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7) : c.req.query('token');
    if (!token) throw new HttpError(401, 'sign in first');
    try {
      const user = await opts.verify!(token);
      opts.onToken?.(user.uid, token);
      // A save that failed while the student was away is tried again now that they are back.
      unsaved.get(user.uid)?.();
      return user;
    } catch {
      throw new HttpError(401, 'sign-in expired or invalid; sign in again');
    }
  }

  /** The agent system the request is about: the demo student, or the signed-in one. */
  async function systemOf(c: Context): Promise<AgentSystem> {
    const id = c.req.param('id');
    if (id === 'demo') return demo;
    if (id !== 'me') throw new HttpError(404, 'unknown student');
    const user = await userOf(c);
    // The memory is keyed by the account, so it follows the student to any device they sign in on.
    let system = signedIn.get(user.uid);
    if (!system) {
      system = remember(user.uid, opts.forUser!(user));
      signedIn.set(user.uid, system);
    }
    try {
      return await system;
    } catch (e) {
      if (signedIn.get(user.uid) === system) signedIn.delete(user.uid);
      console.error(`could not load the memory of ${user.uid}:`, e);
      throw new HttpError(503, 'your saved data could not be loaded; check the connection and try again');
    }
  }

  // What is connected on the server side, for the settings page. Nothing secret is returned.
  app.get('/api/connections', (c) =>
    c.json({
      grok: conn() ?? { connected: false, mode: 'simulated', detail: 'Agents are simulated on sample data.' },
      signIn: enabled,
    }),
  );

  app.get('/api/auth/config', (c) => c.json(enabled ? { enabled: true, providers: ['google', 'x', 'password'], firebase: opts.webConfig } : { enabled: false }));
  app.get('/api/auth/me', async (c) => c.json({ user: await userOf(c) }));

  const base = '/api/students/:id';

  app.get(`${base}/state`, async (c) => {
    const system = await systemOf(c);
    return c.json({ student: system.student(), run: system.currentRun() });
  });
  app.get(`${base}/feed`, async (c) => c.json({ feed: (await systemOf(c)).student().feed }));

  app.put(`${base}/profile`, async (c) => {
    const system = await systemOf(c);
    const patch = cleanProfile(await c.req.json().catch(() => ({})));
    if (Object.keys(patch).length === 0) return c.json({ error: 'nothing to change' }, 400);
    return c.json({ student: system.setProfile(patch) });
  });

  app.post(`${base}/interactions`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    if (!ACTIONS.includes(body.action)) return c.json({ error: 'unknown action' }, 400);
    const student = system.interact(String(body.opportunityId ?? ''), body.action);
    return student ? c.json({ student }) : c.json({ error: 'opportunity not found' }, 404);
  });

  // A roadmap written for this student. With no model connected it says so, and the dashboard
  // falls back to its own rule-built draft rather than showing invented work as Grok's.
  app.post(`${base}/roadmap`, async (c) => {
    const system = await systemOf(c);
    if (!opts.roadmap || !live()) return c.json({ error: 'no model is connected, so no roadmap can be written' }, 503);
    const parsed = RoadmapRequest.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'that roadmap request is not valid' }, 400);
    try {
      // The résumé comes from the file this student uploaded, so a request cannot pass one off as theirs.
      const resume = (system.getResume()?.text ?? '').slice(0, 6000);
      const { data, citations } = await opts.roadmap({ ...parsed.data, resume });
      return c.json({ roadmap: data, citations, writer: conn()?.mode ?? 'api' });
    } catch (error) {
      return c.json({ error: `the roadmap could not be written: ${error instanceof Error ? error.message : 'unknown error'}` }, 502);
    }
  });

  // The Search page. /search/local answers at once with the student's own postings that match;
  // /search has the agents' model search the web and rank everything for this student. With no
  // model connected /search says so, and the page shows only their own matches.
  app.post(`${base}/search/local`, async (c) => {
    const system = await systemOf(c);
    const parsed = SearchRequest.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'type at least two characters to search for' }, 400);
    const student = system.student();
    const context = parsed.data.personal ? searchContext(student.profile, system.getResume()?.text ?? '') : { parts: [] };
    return c.json({ results: ownMatches(student, parsed.data), contextParts: context.parts, ai: Boolean(opts.search) && live(), writer: conn()?.mode ?? 'simulated' });
  });
  app.post(`${base}/search`, async (c) => {
    const system = await systemOf(c);
    if (!opts.search || !live()) return c.json({ error: 'no model is connected, so the web cannot be searched' }, 503);
    const parsed = SearchRequest.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'type at least two characters to search for' }, 400);
    const student = system.student();
    const context = parsed.data.personal ? searchContext(student.profile, system.getResume()?.text ?? '').text : '';
    try {
      const { data } = await opts.search({ request: parsed.data, context, own: ownMatches(student, parsed.data) });
      return c.json({ ...data, writer: conn()?.mode ?? 'api' });
    } catch (error) {
      return c.json({ error: `the search could not finish: ${error instanceof Error ? error.message : 'unknown error'}` }, 502);
    }
  });

  // Stop the search in flight. What it already checked stays; nothing follows on its own.
  app.post(`${base}/runs/stop`, async (c) => {
    const system = await systemOf(c);
    return c.json({ stopped: system.stop() });
  });

  // Search again now; with { type } the search is for more of that one kind of opportunity.
  app.post(`${base}/runs`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    if (typeof body?.type === 'string' && Object.hasOwn(CATEGORY_OF, body.type)) void system.searchFor(body.type as OppType);
    else void system.trigger(system.student().runCount === 0 ? 'first' : 'manual', 'by-hand');
    return c.json({ ok: true }, 202);
  });

  app.put(`${base}/schedule`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    system.setSchedule(Number(body.seconds) || 0);
    return c.json({ student: system.student() });
  });

  // ---- résumé --------------------------------------------------------------------------
  // The file is sent as the request body, with its type in Content-Type and its name (URL-encoded)
  // in X-File-Name. While sign-in is on, only the signed-in student can upload: the demo student
  // is shared. While sign-in is off, the demo student is this machine's local user and the résumé
  // is kept with that student in the same store.
  const localResume = (id: string) => !enabled && id === 'demo';
  app.put(`${base}/resume`, async (c) => {
    const id = c.req.param('id');
    if (id !== 'me' && !localResume(id)) return c.json({ error: 'sign in to upload a résumé' }, 403);
    const system = await systemOf(c);
    const type = (c.req.header('content-type') ?? '').split(';')[0]!.trim();
    if (!RESUME_TYPES.includes(type)) return c.json({ error: 'upload a PDF, a Word document, or a plain text file' }, 415);
    if (Number(c.req.header('content-length') ?? 0) > RESUME_MAX_BYTES) return c.json({ error: 'the file is larger than 5 MB' }, 413);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.length === 0) return c.json({ error: 'the file is empty' }, 400);
    if (bytes.length > RESUME_MAX_BYTES) return c.json({ error: 'the file is larger than 5 MB' }, 413);
    let name = 'resume';
    try {
      name = decodeURIComponent(c.req.header('x-file-name') ?? 'resume').replace(/[\\/\u0000-\u001f]/g, '').slice(0, 120) || 'resume';
    } catch {
      // keep the default name
    }
    const text = await readResume(bytes, type);
    return c.json({ resume: system.setResume({ name, type, size: bytes.length, uploadedAt: new Date().toISOString(), text, bytes }) });
  });

  app.get(`${base}/resume`, async (c) => {
    const id = c.req.param('id');
    if (id !== 'me' && !localResume(id)) return c.json({ error: 'not found' }, 404);
    const resume = (await systemOf(c)).getResume();
    if (!resume) return c.json({ error: 'no résumé uploaded' }, 404);
    return new Response(resume.bytes.slice().buffer, { headers: { 'content-type': resume.type, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(resume.name)}` } });
  });

  app.delete(`${base}/resume`, async (c) => {
    const id = c.req.param('id');
    if (id !== 'me' && !localResume(id)) return c.json({ error: 'not found' }, 404);
    (await systemOf(c)).setResume(null);
    return c.json({ resume: null });
  });

  // The file is already stored. This asks Grok (or the simulated reader) for the profile fields in it.
  // Nothing is written onto the profile: the student confirms each part first.
  app.post(`${base}/resume/extract`, async (c) => {
    const id = c.req.param('id');
    if (id !== 'me' && !localResume(id)) return c.json({ error: 'sign in to upload a résumé' }, 403);
    const resume = (await systemOf(c)).getResume();
    if (!resume) return c.json({ error: 'No résumé is uploaded yet.' }, 404);
    const text = resume.text?.trim() ?? '';
    if (!text) return c.json({ error: 'No text could be read from this file. If it is a scan, upload a PDF or Word document with selectable text.' }, 422);
    try {
      const read = opts.extractResume ?? ((body: string) => extractResumeProfile(body, { live: provider() !== 'simulated' }));
      return c.json(await read(text));
    } catch (e) {
      console.error('résumé extract failed:', e instanceof Error ? e.message : e);
      return c.json({ error: 'The résumé could not be read. Try again.' }, 502);
    }
  });

  // Settings that change how the agents behave for this student.
  // matchThreshold is the minimum match, a whole percent from 0 to 100 (default 30), stored with the profile.
  const preferencesOf = (system: AgentSystem) => ({ reminderDays: system.getReminderDays(), scheduleSeconds: system.student().scheduleSeconds, matchThreshold: system.getMatchThreshold() });
  app.get(`${base}/preferences`, async (c) => {
    const system = await systemOf(c);
    return c.json(preferencesOf(system));
  });
  app.put(`${base}/preferences`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    // Checked before anything is saved, so a bad value changes nothing.
    if (body.matchThreshold !== undefined && cleanThreshold(body.matchThreshold) === null) return c.json({ error: 'matchThreshold must be a whole percent from 0 to 100' }, 400);
    if (body.matchThreshold !== undefined) system.setMatchThreshold(body.matchThreshold);
    if (Array.isArray(body.reminderDays)) system.setReminderDays(body.reminderDays.filter((d: unknown): d is number => typeof d === 'number'));
    // Never more often than every five minutes, so a setting cannot drain the Grok allowance.
    if (typeof body.scheduleSeconds === 'number') system.setSchedule(body.scheduleSeconds <= 0 ? 0 : Math.max(300, Math.min(body.scheduleSeconds, 7 * 86_400)));
    return c.json(preferencesOf(system));
  });

  // A signed-in student removes everything the backend holds about them.
  app.delete(base, async (c) => {
    if (c.req.param('id') !== 'me') return c.json({ error: 'only your own data can be deleted' }, 400);
    const user = await userOf(c);
    const system = await signedIn.get(user.uid);
    if (system) {
      system.onChange(() => {});
      // Timers (schedule and Automode) and stream listeners all stop.
      system.dispose();
      await system.idle();
      signedIn.delete(user.uid);
    }
    clearTimeout(saving.get(user.uid));
    saving.delete(user.uid);
    await opts.memory?.deleteStudent(user.uid);
    return c.json({ ok: true });
  });

  // The student's memory as the agents read it: the part they wrote, and the part the app learned.
  app.get(`${base}/memory`, async (c) => {
    const system = await systemOf(c);
    const { profile, learned } = system.memorySnapshot();
    const count = (action: Action) => learned.interactions.filter((i) => i.action === action).length;
    return c.json({
      profile: { profile: profile.profile, resume: resumeInfoOf(profile.resume), reminderDays: profile.reminderDays, scheduleSeconds: profile.scheduleSeconds },
      learned: {
        counts: { saves: count('save'), likes: count('like'), dislikes: count('dislike'), opens: count('open'), applies: count('apply'), found: learned.opportunities.length, rejected: learned.rejected.length, searches: learned.searches.length, runs: learned.runs.length },
        summary: system.student().memory,
        interactions: learned.interactions.slice(-200),
        searches: learned.searches.slice(-100),
        runs: learned.runs,
        found: learned.opportunities.map((o) => ({ id: o.id, title: o.title, organizer: o.organizer, type: o.type, sourceUrl: o.sourceUrl, deadline: o.deadline, foundAt: o.foundAt, lastCheckedAt: o.lastCheckedAt })),
        rejected: learned.rejected,
      },
      stored: Boolean(opts.memory),
    });
  });

  app.post(`${base}/reset`, async (c) => {
    const system = await systemOf(c);
    await system.idle();
    system.reset();
    return c.json({ student: system.student() });
  });

  // ---- the lasting Google connection ---------------------------------------------------------
  // Every Google token stays here. A page asks for what it wants done (sync, read the calendar,
  // link a sheet) and the backend makes the call with an access token from the stored grant.
  const oauth = opts.google ?? null;
  const googleFetch = oauth?.fetch ?? fetch;
  const redirectUri = oauth ? `${oauth.redirectBase}/auth/google/callback` : '';
  /** Consent screens opened and not yet answered, by state. They expire after ten minutes. */
  const consents = new Map<string, { system: AgentSystem; verifier: string; expires: number; services: GoogleService[]; replace: boolean }>();
  /** Access tokens already traded for, so Google is not asked on every call. Memory only. */
  const access = new WeakMap<AgentSystem, { token: string; expires: number; grant: string }>();
  const SERVICE_NAME: Record<GoogleService, string> = { calendar: 'Google Calendar', sheets: 'Google Sheets' };

  /** Why there is no access token for a call, in words for the page, with the HTTP status to send. */
  class NoAccess extends Error {
    readonly status: 400 | 401 | 503;
    readonly reason: 'not_configured' | 'not_connected' | 'not_granted' | 'revoked' | 'failed';
    constructor(message: string, status: NoAccess['status'], reason: NoAccess['reason']) {
      super(message);
      this.status = status;
      this.reason = reason;
    }
  }

  /**
   * An access token for one Google service, made from the student's lasting connection. Throws
   * NoAccess when there is none, saying why. Nothing a request carries is ever used as a token.
   */
  async function googleAccess(system: AgentSystem, service: GoogleService): Promise<string> {
    if (!oauth) throw new NoAccess('Google is not set up on this server.', 503, 'not_configured');
    const grant = system.getGoogle();
    if (!grant) throw new NoAccess('Connect your Google account in Settings first.', 400, 'not_connected');
    if (!grant.services.includes(service)) throw new NoAccess(`${SERVICE_NAME[service]} was not allowed when Google was connected. Connect again and tick it on Google's screen.`, 400, 'not_granted');
    const cached = access.get(system);
    // Only reused for the grant it was made from, so a replaced connection never gets the old one's access.
    if (cached && cached.grant === grant.refreshToken && cached.expires > Date.now() + 60_000) return cached.token;
    try {
      const fresh = await refreshAccess(oauth.client, grant.refreshToken, oauth.fetch);
      access.set(system, { token: fresh.access_token, expires: Date.now() + fresh.expires_in * 1000, grant: grant.refreshToken });
      return fresh.access_token;
    } catch (e) {
      // The student took the access back in their Google account: forget the connection.
      if ((e as { revoked?: boolean }).revoked) {
        system.setGoogle(null);
        throw new NoAccess('Google access was taken back from your Google account. Connect again.', 401, 'revoked');
      }
      throw new NoAccess('Google could not be reached just now. Try again in a moment.', 503, 'failed');
    }
  }

  /** The token, or null when there is none for a call that can go on without Google. */
  const googleAccessOrNull = (system: AgentSystem, service: GoogleService) => googleAccess(system, service).catch(() => null);

  /** A NoAccess as the page's answer; anything else is passed on. */
  const noAccess = (c: Context, e: unknown) => {
    if (e instanceof NoAccess) return c.json({ error: e.message, reason: e.reason }, e.status);
    throw e;
  };

  /**
   * Who may connect Google: a signed-in student, or the local user when sign-in is off (that one
   * person is the demo student). With sign-in on, the shared guest cannot.
   */
  const mayConnect = (c: Context) => c.req.param('id') === 'me' || (!enabled && c.req.param('id') === 'demo');

  // Whether the server can connect Google at all, and if not what to set. No secret is ever sent.
  app.get('/api/google/config', (c) =>
    c.json({ enabled: Boolean(oauth), problem: oauth ? null : (opts.googleProblem ?? null), needs: oauth ? [] : OAUTH_ENV, redirectUri: oauth ? redirectUri : null }),
  );

  // ---- agent settings: models per agent group and minimums per kind ------------------------------
  const GROUP_LABEL: Record<AgentGroup, string> = {
    master: 'Master agent',
    managers: 'Search managers',
    workers: 'Worker fleet (scouts, readers, deadline finders)',
    validators: 'Validation agents',
    presentation: 'Presentation manager',
    helpers: 'Helpers (pictures, calendar)',
  };
  // The picker offers the models of the harness the agents run on.
  const choices = () => harness.modelChoices().map((m) => m.id);
  const harnessList = () =>
    harness.HARNESS_IDS.map((id) => {
      const h = harness.HARNESSES[id];
      return {
        id,
        name: h.name,
        cli: h.cli,
        connected: harness.connectedHarnesses().includes(id),
        models: h.models,
        defaults: { normal: harness.modelLabel(h.defaults.normal), low: harness.modelLabel(h.defaults.low) },
      };
    });

  app.get(`${base}/agent-settings`, async (c) => {
    const system = await systemOf(c);
    const settings = system.getAgentSettings();
    const allowed = new Set(choices());
    const tiers = harness.tierModels();
    return c.json({
      // A choice for another harness (a Grok model while on Claude) shows as the default.
      settings: { ...settings, models: Object.fromEntries(Object.entries(settings.models ?? {}).filter(([, m]) => allowed.has(m as string))) },
      groups: AGENT_GROUPS.map((id) => ({ id, label: GROUP_LABEL[id], tier: harness.modelLabel(id === 'workers' || id === 'helpers' ? tiers.low : tiers.normal) })),
      models: [...allowed],
      modelLabels: Object.fromEntries([...allowed].map((m) => [m, harness.modelLabel(m)])),
      // The harnesses on this computer, and the one the agents run on (null: none connected).
      harnesses: harnessList(),
      harness: harness.activeHarness(),
      auto: system.autoStatus(),
      // What searches cover when nothing is ticked.
      profileKinds: system.profileKinds(),
      // Whether the choices are in use now: while any model is connected.
      applied: harness.liveAvailable(),
    });
  });

  app.put(`${base}/agent-settings`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    // The harness is chosen first, for the whole computer; the models are then that harness's.
    if (body?.harness !== undefined && !(harness.isHarnessId(body.harness) && harness.setActive(body.harness)))
      throw new HttpError(409, 'connect that model in Settings first');
    const allowed = new Set(choices());
    // Choices for other harnesses are kept, so switching between them loses none.
    const kept = Object.entries(system.getAgentSettings().models ?? {}).filter(([, m]) => !allowed.has(m as string));
    const models = Object.fromEntries([
      ...kept,
      ...AGENT_GROUPS.flatMap((g) => (typeof body?.models?.[g] === 'string' && allowed.has(body.models[g]) ? [[g, body.models[g]]] : [])),
    ]) as AgentSettings['models'];
    const minimums = Object.fromEntries(
      [...Object.keys(CATEGORY_OF), 'any'].flatMap((t) => {
        const n = Number(body?.minimums?.[t]);
        // A kind up to 50; the total across kinds up to 100.
        return Number.isInteger(n) && n > 0 ? [[t, Math.min(n, t === 'any' ? 100 : 50)]] : [];
      }),
    ) as AgentSettings['minimums'];
    const kinds = (Array.isArray(body?.kinds) ? body.kinds : []).filter((k: unknown): k is OppType => typeof k === 'string' && Object.hasOwn(CATEGORY_OF, k));
    // Automode: on or off, one to six clock times, in the student's time zone.
    let auto: AgentSettings['auto'] | undefined;
    if (body?.auto && typeof body.auto === 'object') {
      const times = cleanTimes(body.auto.times);
      auto = { on: body.auto.on === true && times.length > 0, times: times.length ? times : defaultTimes(1), timeZone: validTimeZone(body.auto.timeZone) ?? Intl.DateTimeFormat().resolvedOptions().timeZone, since: null };
    }
    system.setAgentSettings({ models, minimums, kinds: [...new Set(kinds)] as OppType[], ...(auto ? { auto } : {}) });
    return c.json({ settings: system.getAgentSettings(), auto: system.autoStatus() });
  });

  // The calendar's chat box: a sentence becomes an event the page then adds (and puts on Google
  // Calendar), or a question back when something is missing.
  app.post(`${base}/calendar/ask`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 300) : '';
    if (!text) return c.json({ ok: false, reply: 'Say what to add and when.' });
    const today = typeof body?.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : new Date().toISOString().slice(0, 10);
    const timeZone = typeof body?.timeZone === 'string' && body.timeZone.length < 60 ? body.timeZone : 'UTC';
    try {
      return c.json(await system.draftCalendarEvent(text, today, timeZone));
    } catch (e) {
      return c.json({ ok: false, reply: `That could not be added just now: ${e instanceof Error ? e.message : 'unknown error'}` });
    }
  });

  // The calendar's "Career only" filter: the agents' model sorts the student's own calendar events
  // into career-related and personal. Only titles, calendar names and places are sent, 80 at most.
  // The page sorts on its own as events load, and says so with { auto: true }.
  app.post(`${base}/calendar/sort`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    const events = (Array.isArray(body?.events) ? body.events : [])
      .slice(0, 80)
      .flatMap((e: any) => (text(e?.id, 300) && text(e?.title, 200) ? [{ id: text(e.id, 300)!, title: text(e.title, 200)!, calendar: text(e.calendar, 120), location: text(e.location, 120) }] : []));
    return c.json({ verdicts: await withOrigin(body?.auto === true ? 'automatic' : 'by-hand', () => system.sortCalendarEvents(events)) });
  });

  // Where the student's Google connection stands, for Settings and the Calendar page. Never a token.
  app.get(`${base}/google`, async (c) => {
    const system = await systemOf(c);
    const grant = system.getGoogle();
    return c.json({
      enabled: Boolean(oauth),
      problem: oauth ? null : (opts.googleProblem ?? null),
      needs: oauth ? [] : OAUTH_ENV,
      mayConnect: mayConnect(c),
      connected: Boolean(grant),
      email: grant?.email ?? null,
      services: grant?.services ?? [],
      connectedAt: grant?.connectedAt ?? null,
      allCalendars: grant?.allCalendars === true,
      calendarSync: system.getCalendarSync(),
      sheet: system.getSheet(),
    });
  });

  // The address of Google's consent screen, for the page to open in the student's browser. Asked
  // for with the sign-in header, so no BearRok token goes into a URL. One consent covers the
  // account, Calendar and Sheets.
  app.post(`${base}/google/connect`, async (c) => {
    if (!oauth) return c.json({ error: 'Google is not set up on this server.', reason: 'not_configured', needs: OAUTH_ENV }, 503);
    if (!mayConnect(c)) return c.json({ error: 'sign in first' }, 401);
    const system = await systemOf(c);
    const user = c.req.param('id') === 'me' ? await userOf(c) : null;
    const body = await c.req.json().catch(() => ({}));
    const asked: unknown[] = Array.isArray(body?.services) ? body.services : ['calendar', 'sheets'];
    const wanted = asked.filter((s): s is GoogleService => s === 'calendar' || s === 'sheets');
    // Switching to another Google account starts afresh: nothing from the old one is carried over.
    const switching = body?.switchAccount === true;
    const services = switching ? wanted : [...new Set([...wanted, ...(system.getGoogle()?.services ?? [])])];
    const asking: GoogleService[] = services.length ? services : ['calendar', 'sheets'];
    const { verifier, challenge } = pkce();
    const state = randomBytes(24).toString('base64url');
    for (const [k, v] of consents) if (v.expires < Date.now()) consents.delete(k);
    consents.set(state, { system, verifier, expires: Date.now() + 10 * 60_000, services: asking, replace: switching });
    return c.json({ url: consentUrl(oauth.client, { redirectUri, services: asking, state, challenge, loginHint: switching ? null : (user?.email ?? null), chooseAccount: switching }) });
  });

  // Google sends the student back here with a code, which is traded for the lasting connection.
  app.get('/auth/google/callback', async (c) => {
    const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
    const page = (title: string, text: string, status: 200 | 400 | 502 = 200) =>
      c.html(
        `<!doctype html><meta charset="utf-8"><title>BearRok</title><body style="font:16px system-ui;display:grid;place-items:center;min-height:90vh;margin:0;background:#f3f7fc;color:#152b43"><div style="max-width:420px;text-align:center"><h1 style="font-size:22px">${esc(title)}</h1><p>${esc(text)}</p></div></body>`,
        status,
      );
    const pending = consents.get(c.req.query('state') ?? '');
    if (!oauth || !pending) return page('That link has expired', 'Go back to BearRok and press Connect again.', 400);
    consents.delete(c.req.query('state')!);
    if (c.req.query('error')) return page('Not connected', 'Google access was not given. You can close this window.', 400);
    try {
      const tokens = await exchangeCode(oauth.client, c.req.query('code') ?? '', pending.verifier, redirectUri, oauth.fetch);
      const previous = pending.system.getGoogle();
      const before = pending.replace ? null : previous;
      // The old account's access is given back when the student switches to another one.
      if (pending.replace && previous && previous.refreshToken !== tokens.refresh_token) void revoke(previous.refreshToken, oauth.fetch);
      const refreshToken = tokens.refresh_token ?? before?.refreshToken;
      if (!refreshToken) return page('Not connected', 'Google did not give BearRok lasting access. Press Connect again.', 502);
      const granted = servicesIn(tokens.scope);
      const services = [...new Set([...(before?.services ?? []), ...granted])];
      const email = emailFromIdToken(tokens.id_token) ?? before?.email ?? null;
      pending.system.setGoogle({ refreshToken, services, connectedAt: new Date().toISOString(), allCalendars: allCalendarsIn(tokens.scope) || (before?.allCalendars ?? false), email });
      access.set(pending.system, { token: tokens.access_token, expires: Date.now() + tokens.expires_in * 1000, grant: refreshToken });
      // Google's consent screen has a box for each permission, unticked to start with. Continuing
      // without ticking them gives BearRok nothing it can use, so the student is told plainly.
      const missing = pending.services.filter((s) => !services.includes(s));
      if (missing.length) {
        return page(
          `${missing.map((s) => SERVICE_NAME[s]).join(' and ')} not allowed`,
          `Google did not give BearRok access to ${missing.map((s) => SERVICE_NAME[s]).join(' or ')}. Go back to BearRok, press Connect again, and on Google's screen tick ${missing.length === 2 ? 'both permissions (or "Select all")' : 'the permission'} before you press Continue. If Google showed no boxes to tick, the app's Google setup does not list these permissions yet.`,
          400,
        );
      }
      return page('Google is connected', 'BearRok keeps your calendar and sheet up to date from now on, and will not ask again. You can close this window and go back to the app.');
    } catch (e) {
      return page('Not connected', `Google said: ${e instanceof Error ? e.message : String(e)}`, 502);
    }
  });

  // Disconnect: Google is told to forget the grant, and nothing of it is kept here. The linked sheet
  // stays linked (it is the student's own file) and is written again once Google is connected.
  app.delete(`${base}/google`, async (c) => {
    const system = await systemOf(c);
    const grant = system.getGoogle();
    if (grant) await revoke(grant.refreshToken, oauth?.fetch);
    access.delete(system);
    system.setGoogle(null);
    return c.json({ connected: false, services: [] });
  });

  // ---- the student's own Google Calendar, for the Calendar page --------------------------------
  /** A Calendar call; access that has run out is dropped so the next call makes a fresh one. */
  const calendarCall = async <T,>(c: Context, system: AgentSystem, run: (token: string) => Promise<T>) => {
    try {
      const token = await googleAccess(system, 'calendar');
      return c.json(await run(token));
    } catch (e) {
      if (e instanceof NoAccess) return noAccess(c, e);
      if (expired(e)) {
        access.delete(system);
        return c.json({ error: 'Google access has run out. Try again; connect Google again if it keeps happening.', reason: 'expired' }, 401);
      }
      return c.json({ error: e instanceof Error ? e.message : String(e), reason: 'failed' }, 502);
    }
  };
  const draftFrom = (body: any): EventDraft | null => {
    const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    const hhmm = (v: unknown) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : null);
    const title = text(body?.title, 300);
    const day = typeof body?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : null;
    if (!title || !day) return null;
    return { title, day, time: hhmm(body.time), endTime: hhmm(body.endTime), description: text(body.description, 4000) ?? undefined, timeZone: validTimeZone(body.timeZone) ?? 'UTC' };
  };

  app.get(`${base}/google/calendar/events`, async (c) => {
    const system = await systemOf(c);
    const from = c.req.query('from') ?? '';
    const to = c.req.query('to') ?? '';
    if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return c.json({ error: 'from and to must be times' }, 400);
    return calendarCall(c, system, (token) => readStudentCalendar(token, from, to, googleFetch));
  });

  app.post(`${base}/google/calendar/events`, async (c) => {
    const system = await systemOf(c);
    const draft = draftFrom(await c.req.json().catch(() => null));
    if (!draft) return c.json({ error: 'send a title and a day' }, 400);
    return calendarCall(c, system, (token) => insertStudentEvent(token, draft, googleFetch));
  });

  app.patch(`${base}/google/calendar/events/:eventId`, async (c) => {
    const system = await systemOf(c);
    const draft = draftFrom(await c.req.json().catch(() => null));
    if (!draft) return c.json({ error: 'send a title and a day' }, 400);
    return calendarCall(c, system, async (token) => {
      await updateStudentEvent(token, c.req.param('eventId'), draft, googleFetch);
      return { ok: true };
    });
  });

  app.delete(`${base}/google/calendar/events/:eventId`, async (c) => {
    const system = await systemOf(c);
    return calendarCall(c, system, async (token) => {
      await deleteStudentEvent(token, c.req.param('eventId'), googleFetch);
      return { ok: true };
    });
  });

  // ---- application manager -------------------------------------------------------------
  const calendar = opts.calendar ?? { create: createDeadlineEvent, remove: deleteEvent };

  app.get(`${base}/applications`, async (c) => c.json({ applications: (await systemOf(c)).listApplications() }));

  // Start an application as To apply: { opportunityId } tracks a posting (one already tracked comes
  // back unchanged, 200), { title, organizer?, deadline?, actionUrl? } makes the student's own (201).
  app.post(`${base}/applications`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') return c.json({ error: 'send a posting id or a title' }, 400);
    if (typeof body.opportunityId === 'string' && body.opportunityId) {
      if (system.applicationCount() >= 200 && !system.getApplication(body.opportunityId)) return c.json({ error: 'You have reached 200 applications. Remove some you no longer need first.' }, 409);
      const made = system.createApplication({ opportunityId: body.opportunityId });
      if (!made) return c.json({ error: 'opportunity not found' }, 404);
      return c.json({ application: made.application }, made.created ? 201 : 200);
    }
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, PORTAL_LIMITS.title) : '';
    if (!title) return c.json({ error: 'Give the application a title.' }, 400);
    const organizer = typeof body.organizer === 'string' ? body.organizer.trim().slice(0, PORTAL_LIMITS.title) : '';
    let deadline: string | null = null;
    if (typeof body.deadline === 'string' && body.deadline.trim()) {
      if (Number.isNaN(Date.parse(body.deadline))) return c.json({ error: 'The deadline is not a date.' }, 400);
      deadline = new Date(body.deadline).toISOString();
    }
    let actionUrl: string | null = null;
    if (typeof body.actionUrl === 'string' && body.actionUrl.trim()) {
      actionUrl = webLink(body.actionUrl.trim());
      if (!actionUrl) return c.json({ error: 'The link is not a web address.' }, 400);
    }
    const made = system.createApplication({ title, organizer, deadline, actionUrl });
    if (!made) return c.json({ error: 'You have reached 200 applications. Remove some you no longer need first.' }, 409);
    return c.json({ application: made.application }, 201);
  });

  // The application portal: the application's parts as tabs, written and kept inside the app.
  app.get(`${base}/applications/:oppId/portal`, async (c) => {
    const found = (await systemOf(c)).getPortal(c.req.param('oppId'));
    if (!found) return c.json({ error: 'application not found' }, 404);
    return c.json(found);
  });

  // Save every tab, in order. The tabs are cleaned and cut to size before they are kept.
  app.put(`${base}/applications/:oppId/portal`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => null);
    if (!body || !Array.isArray(body.tabs)) return c.json({ error: 'send the tabs as a list' }, 400);
    const saved = system.savePortal(c.req.param('oppId'), body.tabs.slice(0, PORTAL_LIMITS.tabs * 5));
    if (!saved.ok && saved.reason === 'not found') return c.json({ error: 'application not found' }, 404);
    if (!saved.ok) return c.json({ error: 'This application is too long to save. Shorten an answer or remove a tab, then try again.' }, 413);
    return c.json({ portal: saved.portal });
  });

  // Ask the agents for the application's questions and uploads; they are added as new tabs.
  // The app asks on its own when an empty application is first opened, and says so with { auto: true }.
  app.post(`${base}/applications/:oppId/portal/draft`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    const portal = await withOrigin(body?.auto === true ? 'automatic' : 'by-hand', () => system.draftPortal(c.req.param('oppId')));
    if (!portal) return c.json({ error: 'application not found' }, 404);
    return c.json({ portal });
  });

  // Set a status, save draft answers, or supply a missing deadline. Marking to_apply or applying
  // sets reminders, and puts the deadline on Google Calendar when the student has connected it.
  app.put(`${base}/applications/:oppId`, async (c) => {
    const system = await systemOf(c);
    const oppId = c.req.param('oppId');
    const body = await c.req.json().catch(() => ({}));
    if (body.status !== undefined && !APPLICATION_STATUSES.includes(body.status)) return c.json({ error: 'unknown status' }, 400);
    const drafts = body.drafts && typeof body.drafts === 'object' ? Object.fromEntries(Object.entries(body.drafts).filter(([, v]) => typeof v === 'string').slice(0, 20)) as Record<string, string> : undefined;
    const application = system.setApplication(oppId, { status: body.status, drafts, deadline: typeof body.deadline === 'string' ? body.deadline : undefined });
    if (!application) return c.json({ error: 'opportunity not found' }, 404);

    const google = await googleAccessOrNull(system, 'calendar');
    const event = application.status === 'to_apply' || application.status === 'applying' ? system.calendarEvent(application) : null;
    if (google) {
      try {
        // Replace rather than duplicate when the deadline or status changes.
        if (application.calendar.eventId) await calendar.remove(google, application.calendar.eventId);
        if (event) {
          const made = await calendar.create(google, event);
          system.setCalendar(oppId, { state: 'synced', eventId: made.eventId, htmlLink: made.htmlLink, error: null, syncedDeadline: application.deadline });
        } else {
          system.setCalendar(oppId, { state: 'none', eventId: null, htmlLink: null, error: null, syncedDeadline: null });
        }
      } catch (e) {
        system.setCalendar(oppId, { error: e instanceof Error ? e.message : String(e) });
      }
    }
    return c.json({ application: system.getApplication(oppId) });
  });

  /**
   * Bring the student's Google Calendar in line with their applications: every To apply or
   * Applying application with a deadline gets one event, a changed deadline moves it, and one that
   * is no longer active loses it. The app calls this on its own whenever Google Calendar is
   * connected, and Settings has Sync now. The outcome is kept for Settings to show.
   */
  app.post(`${base}/calendar/sync`, async (c) => {
    const system = await systemOf(c);
    let google: string;
    try {
      google = await googleAccess(system, 'calendar');
    } catch (e) {
      return noAccess(c, e);
    }
    let added = 0;
    let removed = 0;
    const errors: string[] = [];
    for (const app of system.listApplications()) {
      const active = app.status === 'to_apply' || app.status === 'applying';
      const event = active ? system.calendarEvent(app) : null;
      const current = app.calendar.state === 'synced' && app.calendar.syncedDeadline === app.deadline;
      try {
        if (event && !current) {
          if (app.calendar.eventId) await calendar.remove(google, app.calendar.eventId).catch(() => {});
          const made = await calendar.create(google, event);
          system.setCalendar(app.opportunityId, { state: 'synced', eventId: made.eventId, htmlLink: made.htmlLink, error: null, syncedDeadline: app.deadline });
          added++;
        } else if (!event && app.calendar.eventId) {
          await calendar.remove(google, app.calendar.eventId);
          system.setCalendar(app.opportunityId, { state: 'none', eventId: null, htmlLink: null, error: null, syncedDeadline: null });
          removed++;
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        system.setCalendar(app.opportunityId, { error: message });
        errors.push(`${app.title}: ${message}`);
      }
    }
    system.setCalendarSync({ at: new Date().toISOString(), added, removed, errors });
    return c.json({ added, removed, errors });
  });

  // Write the application tracker to a new Google Sheet in the student's Drive, once.
  app.post(`${base}/applications/export`, async (c) => {
    const system = await systemOf(c);
    try {
      const google = await googleAccess(system, 'sheets');
      const sheet = await (opts.sheets ?? exportApplications)(google, system.listApplications(), new Date());
      return c.json(sheet);
    } catch (e) {
      if (e instanceof NoAccess) return noAccess(c, e);
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 502);
    }
  });

  // The tracker, split the way the two pages show it. ?tab=saved is every saved posting (and an
  // Interested record). ?tab=applications is To apply, Applying and Applied. With no tab, the full
  // tracker is returned so older callers keep working. The same rows are written to the linked sheet.
  const trackerView = (system: AgentSystem, tab: string | undefined) => {
    const items = system.trackerItems();
    if (tab === 'saved') return savedTrackerItems(items, new Set(system.student().saved));
    if (tab === 'applications') return applicationTrackerItems(items);
    return items;
  };
  app.get(`${base}/sheet`, async (c) => {
    const system = await systemOf(c);
    const items = trackerView(system, c.req.query('tab'));
    const [header, ...rows] = trackerRows(items, new Date());
    return c.json({ header, rows, ids: items.map((i) => i.opportunity?.id ?? i.application!.opportunityId), linked: system.getSheet() });
  });

  /** Write both tabs to `target` (or a new sheet when null) and link that one spreadsheet. */
  const writeAndLink = async (c: Context, system: AgentSystem, target: LinkedSheet | null) => {
    try {
      const google = await googleAccess(system, 'sheets');
      const now = new Date();
      const items = system.trackerItems();
      const savedIds = new Set(system.student().saved);
      const written = await (opts.tracker ?? ((t, l, r, d) => writeTracker(t, l, r, d, googleFetch)))(google, target, {
        saved: trackerRows(savedTrackerItems(items, savedIds), now),
        applications: trackerRows(applicationTrackerItems(items), now),
      }, now);
      system.setSheet({ spreadsheetId: written.spreadsheetId, url: written.url, title: written.title ?? target?.title ?? null, tab: written.tab, syncedAt: now.toISOString() });
      return c.json({ linked: system.getSheet() });
    } catch (e) {
      if (e instanceof NoAccess) return noAccess(c, e);
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 502);
    }
  };

  // Write the tracker to the student's linked Google Sheet, making one the first time.
  // { create: true } makes a new sheet even when one is linked (the old one stays in Drive).
  app.post(`${base}/sheet/sync`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    return writeAndLink(c, system, body?.create === true ? null : system.getSheet());
  });

  // Use a sheet the student already has: { sheet: its link or id }. It is opened, given whichever
  // of the Saved and Applications tabs it is missing, linked, and both tabs are written straight away.
  app.post(`${base}/sheet/link`, async (c) => {
    const system = await systemOf(c);
    const body = await c.req.json().catch(() => ({}));
    const id = typeof body?.sheet === 'string' ? parseSheetId(body.sheet) : null;
    if (!id) return c.json({ error: 'Paste the address of a Google Sheet (docs.google.com/spreadsheets/d/…).' }, 400);
    let opened: Awaited<ReturnType<typeof openSheet>>;
    try {
      const google = await googleAccess(system, 'sheets');
      opened = await (opts.openSheet ?? ((t, i) => openSheet(t, i, googleFetch)))(google, id);
    } catch (e) {
      if (e instanceof NoAccess) return noAccess(c, e);
      const status = (e as { status?: number }).status;
      return c.json({ error: e instanceof Error ? e.message : String(e) }, status === 404 || status === 403 ? 400 : 502);
    }
    return writeAndLink(c, system, { ...opened, syncedAt: '' });
  });

  // Stop writing to the linked sheet. The file stays in the student's Drive.
  app.delete(`${base}/sheet`, async (c) => {
    const system = await systemOf(c);
    system.setSheet(null);
    return c.json({ linked: null });
  });

  app.delete(`${base}/applications/:oppId`, async (c) => {
    const system = await systemOf(c);
    const removed = system.removeApplication(c.req.param('oppId'));
    if (!removed) return c.json({ error: 'application not found' }, 404);
    const google = await googleAccessOrNull(system, 'calendar');
    if (google && removed.calendar.eventId) await calendar.remove(google, removed.calendar.eventId).catch(() => {});
    return c.json({ ok: true });
  });

  // Live updates: the full run snapshot and the student state whenever either changes.
  app.get(`${base}/stream`, async (c) => {
    const system = await systemOf(c);
    return streamSSE(c, async (stream) => {
      const send = (event: string, data: unknown) => stream.writeSSE({ event, data: JSON.stringify(data) }).catch(() => {});
      await send('student', system.student());
      await send('run', system.currentRun());
      const unsubscribe = system.subscribe((event, data) => void send(event, data));
      // Nobody has to ask: the first viewer finds the agents already starting. A student still
      // signing up is waited for; saving their profile starts the search.
      if (system.student().runCount === 0) {
        if (system.knowsStudent()) setTimeout(() => void system.trigger('first'), 900);
      }
      // A student coming back to a remembered feed that is short gets it topped up.
      else setTimeout(() => void withOrigin('automatic', () => {
        system.fillIfShort();
        return system.fillPictures();
      }), 900);
      const beat = setInterval(() => void stream.writeSSE({ event: 'ping', data: '1' }).catch(() => {}), 15_000);
      await new Promise<void>((resolve) => stream.onAbort(resolve));
      clearInterval(beat);
      unsubscribe();
    });
  });

  // `/` is the animated view of the agents; `/console` is the testing console with the profile and feed.
  const page = (name: string) => readFileSync(new URL(`../../public/${name}`, import.meta.url), 'utf8');
  app.get('/', (c) => c.html(page('index.html')));
  app.get('/console', (c) => c.html(page('console.html')));

  return { HttpError, systemOf };
}

export { HttpError };
