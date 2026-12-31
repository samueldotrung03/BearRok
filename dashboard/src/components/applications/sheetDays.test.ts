// The sheet's rows come from the backend. These check that the page tells it the student's time
// zone every time, and that the days it then writes are the ones the other screens show.
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { opportunities } from '../../data/sample.ts';
import { dayKey } from '../../lib/calendar.ts';
import { daysUntil } from '../../lib/time.ts';
import { LiveProvider, useLive } from '../../state/live.tsx';
import { StoreProvider } from '../../state/StoreProvider.tsx';
import { SHEET_COLUMNS, SheetView } from './SheetView.tsx';

vi.mock('../../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ status: 'guest', user: null, getToken: async () => null }) }));

const startZone = process.env.TZ;
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  if (startZone === undefined) delete process.env.TZ;
  else process.env.TZ = startZone;
});

describe.each(['America/Los_Angeles', 'UTC', 'Asia/Ho_Chi_Minh'])('sheet days in %s', (zone) => {
  it('are the ones every other screen shows', async () => {
    process.env.TZ = zone;
    const { trackerRows } = (await import(new URL('../../../../backend/src/sheets.ts', import.meta.url).href)) as { trackerRows: (items: object[], now: Date, timeZone: string) => string[][] };
    const now = new Date(2026, 11, 30, 17);
    const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
    const row = (deadline: string) => {
      const [, cells] = trackerRows([{ opportunity: { ...opportunities[0]!, deadline, evidence: [] }, application: null, savedAt: null }], now, zone);
      return [cells![SHEET_COLUMNS.indexOf('Deadline')], cells![SHEET_COLUMNS.indexOf('Days left')]];
    };
    expect([row('2026-12-30'), row(at(30, 23, 59)), row(at(30, 9))]).toEqual([['2026-12-30', '0'], ['2026-12-30', '0'], ['2026-12-30', 'Passed']]);
    expect(row('2027-01-15')).toEqual(['2027-01-15', '16']);
    for (const deadline of ['2026-12-29', '2026-12-31', '2027-01-06', '2027-01-15', at(29, 20), at(31, 0, 30), at(37, 18)]) {
      const days = daysUntil(deadline, now.getTime());
      expect(row(deadline), deadline).toEqual([dayKey(deadline), days < 0 ? 'Passed' : String(days)]);
    }
  });

  it("are asked for in the student's time zone, on the page and in the Google Sheet", async () => {
    process.env.TZ = zone;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const asked: string[] = [];
    let emit = (_name: string, _data: object) => {};
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('window', { HTMLIFrameElement: class {}, setTimeout, clearTimeout, setInterval, clearInterval, addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.includes('/sheet')) asked.push(`${init?.method ?? 'GET'} ${url.slice(url.indexOf('/sheet'))}`);
      return new Response('{}', { status: 503 });
    });
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener(name: string, listen: (e: { data: string }) => void) {
          const before = emit;
          emit = (given, data) => (given === name ? listen({ data: JSON.stringify(data) }) : before(given, data));
        }
        close() {}
      },
    );
    let live!: ReturnType<typeof useLive>;
    const Page = () => {
      live = useLive();
      // Its effects run; what it would draw is not needed here.
      SheetView({ refreshKey: '', tab: 'saved' });
      return null;
    };
    const root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { nodeType: 9, addEventListener() {}, defaultView: null } } as unknown as Element);
    await act(async () => root.render(createElement(StoreProvider, null, createElement(LiveProvider, null, createElement(Page)))));
    await act(async () => {
      await live.syncSheet();
      await live.linkSheet('sheet-1');
    });
    await act(async () => emit('student', { feed: [], saved: [], applications: [], sheet: { spreadsheetId: 'sheet-1' }, google: { email: null, services: ['sheets'], connectedAt: 'x', allCalendars: false } }));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await act(async () => root.unmount());
    // Browsers may know the same zone by an older name.
    const query = `timeZone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`;
    expect([...new Set(asked)].sort()).toEqual([`GET /sheet?tab=saved&${query}`, `POST /sheet/link?${query}`, `POST /sheet/sync?${query}`]);
    // Once on request, once on its own after the list changed.
    expect(asked.filter((one) => one.startsWith('POST /sheet/sync'))).toHaveLength(2);
  });
});
