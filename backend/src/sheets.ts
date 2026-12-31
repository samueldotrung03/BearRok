// Google Sheets: write the student's applications (Saved first, then To apply, Applying, Applied)
// to a spreadsheet in their own Drive. The access token comes from the backend's lasting Google
// connection for each call; it is never stored here or sent to a page.
import type { Application, Opportunity } from './agents/types.ts';

/** The status "interested" is shown as Interested. The stored value stays "interested". */
export const STATUS_LABEL: Record<Application['status'], string> = { interested: 'Interested', to_apply: 'To apply', applying: 'Applying', applied: 'Applied' };
const HEADER = ['Opportunity', 'Organizer', 'Status', 'Deadline', 'Next reminder', 'Apply at', 'Materials', 'Prompts'];

export function sheetRows(applications: Application[]): string[][] {
  return [
    HEADER,
    ...applications.map((a) => [
      a.title,
      a.organizer,
      STATUS_LABEL[a.status],
      a.deadline ? a.deadline.slice(0, 10) : 'Unknown',
      a.reminders[0] ? `${a.reminders[0].at.slice(0, 10)} (${a.reminders[0].label})` : '',
      a.actionUrl ?? '',
      a.materials.join(', '),
      a.prompts.join(' | '),
    ]),
  ];
}

export async function exportApplications(accessToken: string, applications: Application[], today: Date, fetchImpl: typeof fetch = fetch): Promise<{ spreadsheetId: string; url: string }> {
  const cell = (value: string, bold = false) => ({ userEnteredValue: { stringValue: value }, ...(bold ? { userEnteredFormat: { textFormat: { bold: true } } } : {}) });
  const rows = sheetRows(applications);
  const res = await fetchImpl('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      properties: { title: `BearRok applications ${today.toISOString().slice(0, 10)}` },
      sheets: [
        {
          properties: { title: 'Applications', gridProperties: { frozenRowCount: 1 } },
          data: [{ startRow: 0, startColumn: 0, rowData: rows.map((row, i) => ({ values: row.map((v) => cell(v, i === 0)) })) }],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Google Sheets ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { spreadsheetId: string; spreadsheetUrl?: string };
  return { spreadsheetId: body.spreadsheetId, url: body.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${body.spreadsheetId}` };
}

// ---- the Saved tracker: every saved posting with its details and links, in one sheet ----------


/** One row's worth: the posting, where the student stands on it, and when they saved it. */
export interface TrackerItem {
  opportunity: Opportunity | null;
  application: Application | null;
  savedAt: string | null;
}

export const TRACKER_HEADER = [
  'Opportunity',
  'Organizer',
  'Type',
  'Status',
  'Deadline',
  'Days left',
  'Deadline from',
  'Starts',
  'Format',
  'Location',
  'Who can apply',
  'Apply link',
  'Official page',
  'Materials needed',
  'Application questions',
  'Calendar',
  'Next reminder',
  'Saved on',
  'Fit',
];

const TYPE_LABEL: Record<string, string> = { internship: 'Internship', event: 'Event', club: 'Club', hackathon: 'Hackathon', research: 'Research', scholarship: 'Scholarship' };
const FORMAT_LABEL: Record<string, string> = { online: 'Online', in_person: 'In person', hybrid: 'Hybrid' };

const LATER_STATUS: ReadonlySet<Application['status']> = new Set(['to_apply', 'applying', 'applied']);

/**
 * The Saved tab: every posting the student saved, at whatever status it has now, plus an Interested
 * record that is still tracked. To apply and later stay here only while the posting is saved.
 */
export function savedTrackerItems(items: TrackerItem[], savedIds: ReadonlySet<string>): TrackerItem[] {
  return items.filter((item) => {
    const id = item.opportunity?.id ?? item.application?.opportunityId;
    if (!id) return false;
    if (savedIds.has(id)) return true;
    return item.application?.status === 'interested';
  });
}

/** The Applications tab: To apply, Applying and Applied. Interested stays on the Saved tab only. */
export function applicationTrackerItems(items: TrackerItem[]): TrackerItem[] {
  return items.filter((item) => item.application != null && LATER_STATUS.has(item.application.status));
}

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** The day a time falls on in the time zone; a date that names only a day is that day everywhere. */
const dayIn = (iso: string, timeZone: string) =>
  DAY_ONLY.test(iso) || Number.isNaN(Date.parse(iso)) ? iso.slice(0, 10) : new Date(iso).toLocaleDateString('sv-SE', { timeZone });

/**
 * Days left as every other screen counts them: 0 on the deadline's day while it is still open,
 * negative once it has passed. One that names only a day is open until that day ends.
 */
function daysLeft(deadline: string, now: Date, timeZone: string): number {
  const days = (Date.parse(dayIn(deadline, timeZone)) - Date.parse(dayIn(now.toISOString(), timeZone))) / 86_400_000;
  return !DAY_ONLY.test(deadline) && Date.parse(deadline) < now.getTime() ? -1 : days;
}

/**
 * The tracker as rows of text, header first. The same rows feed the app's sheet and the Google
 * Sheet. Days are the student's own in `timeZone`; without one (an older app) they are UTC days.
 */
export function trackerRows(items: TrackerItem[], now: Date, timeZone: string | null = null): string[][] {
  const day = (iso: string | null | undefined) => (!iso ? '' : timeZone ? dayIn(iso, timeZone) : iso.slice(0, 10));
  return [
    TRACKER_HEADER,
    ...items.map(({ opportunity: o, application: a, savedAt }) => {
      const deadline = a?.deadline ?? o?.deadline ?? null;
      const days = !deadline ? null : timeZone ? daysLeft(deadline, now, timeZone) : Math.ceil((Date.parse(deadline) - now.getTime()) / 86_400_000);
      const source = deadline ? (o?.deadlineSource === 'listing' ? `Another listing: ${o.evidence.find((e) => e.field === 'deadline')?.url ?? ''}`.trim() : a && !o?.deadline ? 'Added by you' : "Organizer's page") : '';
      return [
        o?.title ?? a?.title ?? '',
        o?.organizer ?? a?.organizer ?? '',
        o ? (TYPE_LABEL[o.type] ?? o.type) : '',
        STATUS_LABEL[a?.status ?? 'interested'],
        deadline ? day(deadline) : 'Not stated',
        days === null ? '' : days < 0 ? 'Passed' : String(days),
        source,
        day(o?.startTime),
        o?.format ? FORMAT_LABEL[o.format] ?? o.format : '',
        o?.location ?? '',
        o?.eligibility ?? '',
        a?.actionUrl ?? o?.actionUrl ?? o?.sourceUrl ?? '',
        o?.sourceUrl ?? '',
        (a?.materials.length ? a.materials : (o?.application?.materials ?? [])).join(', '),
        (a?.prompts.length ? a.prompts : (o?.application?.prompts ?? [])).join(' | '),
        a?.calendar.state === 'synced' ? (a.calendar.htmlLink ?? 'On Google Calendar') : a && (a.status === 'to_apply' || a.status === 'applying') ? (deadline ? 'Added once Google Calendar is connected' : 'Needs a deadline') : '',
        a?.reminders[0] ? `${day(a.reminders[0].at)} (${a.reminders[0].label})` : '',
        day(savedAt),
        o ? `${Math.round(o.baseScore * 100)}%` : '',
      ];
    }),
  ];
}

/** The Applications tab. Sheets linked when this was the only tab BearRok added still name it. */
export const SHEET_TAB = 'Applications';
/** The Saved tab. Sheets linked before Applications existed were written here, and keep that file. */
export const LEGACY_TAB = 'Saved';

/** Both tabs of the one linked spreadsheet, written together. Each matrix includes its header row. */
export interface TrackerSheets {
  saved: string[][];
  applications: string[][];
}

const TRACKER_TABS: { title: string; key: keyof TrackerSheets }[] = [
  { title: LEGACY_TAB, key: 'saved' },
  { title: SHEET_TAB, key: 'applications' },
];

const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const sheetUrl = (id: string) => `https://docs.google.com/spreadsheets/d/${id}`;

/** A spreadsheet id from what the student pasted: the sheet's address, or the id itself. Null if neither. */
export function parseSheetId(input: string): string | null {
  const text = input.trim();
  const fromUrl = text.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (fromUrl) return fromUrl[1]!;
  return /^[a-zA-Z0-9_-]{20,}$/.test(text) ? text : null;
}

/** A Sheets error with Google's status kept, so the routes can answer in words. */
const fail = async (res: Response) => Object.assign(new Error(`Google Sheets ${res.status}: ${(await res.text()).slice(0, 200)}`), { status: res.status });

const addTab = (fetchImpl: typeof fetch, headers: Record<string, string>, id: string, title: string) =>
  fetchImpl(`${API}/${id}:batchUpdate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ requests: [{ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } }] }),
    signal: AbortSignal.timeout(20_000),
  });

/**
 * Open a sheet the student picked, to link it. Whichever of the Saved and Applications tabs is
 * missing is added; nothing already in the sheet is changed, and no new file is made. A sheet that
 * cannot be opened is an error in words the student can act on.
 */
export async function openSheet(accessToken: string, spreadsheetId: string, fetchImpl: typeof fetch = fetch): Promise<{ spreadsheetId: string; url: string; title: string | null; tab: string }> {
  const headers = { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' };
  const id = encodeURIComponent(spreadsheetId);
  const res = await fetchImpl(`${API}/${id}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`, { headers, signal: AbortSignal.timeout(20_000) });
  if (res.status === 404) throw Object.assign(new Error('That sheet was not found. Check the link, or create a new sheet.'), { status: 404 });
  if (res.status === 403) throw Object.assign(new Error('The connected Google account cannot open that sheet. Share it with that account, or create a new sheet.'), { status: 403 });
  if (!res.ok) throw await fail(res);
  const body = (await res.json()) as { spreadsheetId: string; spreadsheetUrl?: string; properties?: { title?: string }; sheets?: { properties?: { title?: string } }[] };
  const tabs = (body.sheets ?? []).map((t) => t.properties?.title);
  for (const { title } of TRACKER_TABS) {
    if (tabs.includes(title)) continue;
    const add = await addTab(fetchImpl, headers, id, title);
    if (!add.ok) throw await fail(add);
  }
  return { spreadsheetId: body.spreadsheetId, url: body.spreadsheetUrl ?? sheetUrl(body.spreadsheetId), title: body.properties?.title ?? null, tab: SHEET_TAB };
}

/**
 * Write both tabs to the student's linked Google Sheet, or make one sheet with both when none is
 * linked or the linked file was deleted. A sheet stored as "Saved" or "Applications" keeps that
 * file and gains whichever tab is missing. A tab that was renamed or deleted is added back. Uses
 * the access token for this call only.
 */
export async function writeTracker(
  accessToken: string,
  linked: { spreadsheetId: string; tab?: string; title?: string | null } | null,
  rows: TrackerSheets,
  today: Date,
  fetchImpl: typeof fetch = fetch,
): Promise<{ spreadsheetId: string; url: string; title: string | null; tab: string }> {
  const headers = { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' };
  const writeOne = async (id: string, tab: string, values: string[][]): Promise<Response> => {
    const clear = await fetchImpl(`${API}/${id}/values/${encodeURIComponent(`${tab}!A1:Z`)}:clear`, { method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(20_000) });
    if (!clear.ok) return clear;
    const put = await fetchImpl(`${API}/${id}/values/${encodeURIComponent(`${tab}!A1`)}?valueInputOption=RAW`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ values }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!put.ok) throw await fail(put);
    return put;
  };
  if (linked) {
    const id = encodeURIComponent(linked.spreadsheetId);
    let missing = false;
    for (const { title: tab, key } of TRACKER_TABS) {
      let res = await writeOne(id, tab, rows[key]);
      // 400: that tab was renamed or deleted. It is added back and written, so the file stays linked.
      if (res.status === 400) {
        const add = await addTab(fetchImpl, headers, id, tab);
        if (!add.ok) throw await fail(add);
        res = await writeOne(id, tab, rows[key]);
      }
      if (res.ok) continue;
      // 404: the sheet was deleted. 403: it belongs to another Google account than the one now
      // connected (the student switched). Either way a new sheet is made below, and Settings shows
      // its name and link, so the change is in plain sight.
      if (res.status === 404 || res.status === 403) {
        missing = true;
        break;
      }
      throw await fail(res);
    }
    if (!missing) {
      // Keep the name this link already stored (Saved, from before Applications, or Applications).
      return { spreadsheetId: linked.spreadsheetId, url: sheetUrl(linked.spreadsheetId), title: linked.title ?? null, tab: linked.tab ?? LEGACY_TAB };
    }
  }
  const title = `BearRok applications (${today.toISOString().slice(0, 10)})`;
  const cell = (value: string, bold = false) => ({ userEnteredValue: { stringValue: value }, ...(bold ? { userEnteredFormat: { textFormat: { bold: true } } } : {}) });
  const res = await fetchImpl(API, {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      properties: { title },
      sheets: TRACKER_TABS.map(({ title: tab, key }) => ({
        properties: { title: tab, gridProperties: { frozenRowCount: 1 } },
        data: [{ startRow: 0, startColumn: 0, rowData: rows[key].map((row, i) => ({ values: row.map((v) => cell(v, i === 0)) })) }],
      })),
    }),
  });
  if (!res.ok) throw await fail(res);
  const body = (await res.json()) as { spreadsheetId: string; spreadsheetUrl?: string; properties?: { title?: string } };
  return { spreadsheetId: body.spreadsheetId, url: body.spreadsheetUrl ?? sheetUrl(body.spreadsheetId), title: body.properties?.title ?? title, tab: SHEET_TAB };
}
