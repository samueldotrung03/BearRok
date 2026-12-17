// Applications the student is working on: To apply, Applying and Applied. Saving a card does not
// put it here; it stays on Saved as Interested until the status moves on. The student can also
// start one from a saved posting or a blank one. Each row opens the application's portal. Sheet
// view shows the Applications tab of the same Google Sheet the Saved page writes. An old
// ?stage=saved link goes to /saved. The rules live in src/lib/portal/list.ts.
import { GlassTabs } from '@/components/liquid-glass';
import { X as XSmall } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { serviceState } from '../lib/google/connection.ts';
import { ApplicationListRow } from '../components/applications/list/ApplicationListRow.tsx';
import { ListToolbar } from '../components/applications/list/ListToolbar.tsx';
import { NewApplicationButton } from '../components/applications/list/NewApplication.tsx';
import { SheetView } from '../components/applications/SheetView.tsx';
import { Card, Page } from '../components/Page.tsx';
import {
  DEFAULT_PREFS,
  dueWithinWeek,
  filterApplications,
  filterExceptStatus,
  mergeApplications,
  normalizePrefs,
  sortApplications,
  stageFromQuery,
  statusCounts,
  type ApplicationRecord,
  type ListPrefs,
} from '../lib/portal/list.ts';
import { useLocal } from '../lib/useLocal.ts';
import { useLive } from '../state/live.tsx';
import { useStore } from '../state/StoreProvider.tsx';
import '../styles/applications.css';

type View = 'list' | 'sheet';

export function Applications() {
  const live = useLive();
  const { state } = useStore();
  const [stored, setStored] = useLocal<ListPrefs>('bearrok.applications.list', DEFAULT_PREFS);
  const prefs = normalizePrefs(stored);
  const setPrefs = (next: Partial<ListPrefs>) => setStored((current) => ({ ...normalizePrefs(current), ...next }));
  const [query, setQuery] = useState('');
  // A link to a stage (the dock's old Saved entry, a Saved count elsewhere) or to Sheet view.
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [view, setView] = useState<View>(params.get('view') === 'sheet' ? 'sheet' : 'list');
  useEffect(() => {
    // Saved is its own page. Read this before the query is cleared below.
    if (params.get('stage') === 'saved') {
      navigate('/saved', { replace: true });
      return;
    }
    const stage = stageFromQuery(params.get('stage'));
    if (stage) setPrefs({ status: stage });
    if (params.get('view') === 'sheet') setView('sheet');
    // The address is read once; it then shows plain /applications so a reload keeps the choice made here.
    if (params.has('stage') || params.has('view')) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const [records, setRecords] = useState<ApplicationRecord[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  // The full records (title, custom flag, portal progress) are read when the page opens and again
  // whenever the account's applications change, so one made or moved elsewhere shows up.
  const changeKey = JSON.stringify(Object.values(live.applications).map((a) => [a.opportunityId, a.status, a.deadline]));
  useEffect(() => {
    if (live.status !== 'connected') return;
    let cancelled = false;
    void live
      .request('/applications')
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { applications?: ApplicationRecord[] };
        if (cancelled) return;
        setRecords(body.applications ?? []);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changeKey, live.status]);

  const offline = live.status === 'offline';
  const all = useMemo(
    () => (offline ? [] : mergeApplications(live.applications, records, [...live.savedCards, ...live.opportunities])),
    [offline, live.applications, records, live.savedCards, live.opportunities],
  );
  // The posting behind each application, for its picture and who can apply.
  const postingsById = useMemo(() => new Map([...live.opportunities, ...live.savedCards].map((o) => [o.id, o])), [live.opportunities, live.savedCards]);
  // Waiting for the account, or for the first read of the records while the stream already has some.
  const loading = live.status === 'connecting' || (live.status === 'connected' && records === null && !loadFailed);

  const now = Date.now();
  const others = { kind: prefs.kind, query, dueSoon: prefs.dueSoon };
  const counts = statusCounts(filterExceptStatus(all, others, now));
  const dueSoonCount = filterApplications(all, { ...others, status: prefs.status, dueSoon: true }, now).length;
  const shown = sortApplications(filterApplications(all, { ...others, status: prefs.status }, now), prefs.sort);

  const active = all.filter((a) => a.status === 'to_apply' || a.status === 'applying');
  const dueThisWeek = active.filter((a) => dueWithinWeek(a, now)).length;
  const subtitle =
    all.length === 0
      ? 'The ones you are ready to apply to. Anything you only saved stays on Saved.'
      : `${active.length} in progress${dueThisWeek ? `, ${dueThisWeek} due this week` : ''}.`;

  const clearFilters = () => {
    setQuery('');
    setPrefs({ status: 'all', kind: 'all', dueSoon: false });
  };
  // Sheet view's "Create Google Sheet" is that screen's one solid action. The empty list puts
  // its solid action in the card, so the header button stays quiet there.
  const sheetCreateIsMain = view === 'sheet' && serviceState(live.google, 'sheets') === 'ready' && !live.sheet;
  const headerIsSolid = !offline && !sheetCreateIsMain && !(view === 'list' && all.length === 0);

  // The Google Sheet is read again whenever what is saved, or where it stands, changes.
  const sheetKey = JSON.stringify([state.saved, Object.entries(live.applications).map(([id, a]) => [id, a.status, a.deadline, a.calendar.state])]);

  return (
    <Page
      title="Applications"
      subtitle={subtitle}
      aside={
        <div className="apl-views flex flex-wrap items-center gap-2">
          <GlassTabs
            aria-label="Applications views"
            size="lg"
            value={view}
            onValueChange={setView}
            options={[
              { value: 'list', label: 'List' },
              { value: 'sheet', label: 'Sheet view' },
            ]}
          />
          <NewApplicationButton disabled={offline} variant={headerIsSolid ? 'solid' : 'header'} />
        </div>
      }
    >
      {view === 'sheet' ? (
        <SheetView refreshKey={sheetKey} tab="applications" />
      ) : offline ? (
        <Card className="p-10 text-center">
          <p className="text-lg font-semibold">Your applications cannot be reached</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-2">
            They are kept with your account, and the app cannot reach it right now. They show here again once it can; nothing you wrote is lost.
          </p>
        </Card>
      ) : all.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-lg font-semibold">{loading ? 'Loading your applications…' : 'No applications yet'}</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-2">
            Save a card and it stays on Saved until you are ready to apply. Set it to To apply and it shows here. You can also start a blank application for anything else.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <NewApplicationButton variant="solid" />
            <Link to="/saved" className="apl-secondary inline-flex items-center px-4">
              Go to Saved
            </Link>
            <Link to="/" className="apl-secondary inline-flex items-center px-4">
              Go to the feed
            </Link>
          </div>
        </Card>
      ) : (
        <>
          <ListToolbar prefs={prefs} onPrefs={setPrefs} query={query} onQuery={setQuery} counts={counts} dueSoonCount={dueSoonCount} />
          {loadFailed && (
            <p className="apl-alert-banner" role="alert">
              Progress and the applications you made yourself could not be loaded just now. They show again when the app can reach your account.
            </p>
          )}
          {shown.length === 0 ? (
            <Card className="mt-4 p-8 text-center">
              <p className="font-semibold">Nothing matches</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-ink-2">
                Try fewer words, another kind or another stage. Anything you only saved is on Saved.
              </p>
              <button type="button" onClick={clearFilters} className="apl-secondary mt-4 inline-flex items-center gap-1.5 px-4">
                <XSmall className="size-4" aria-hidden="true" /> Show everything
              </button>
            </Card>
          ) : (
            <ul className="mt-4 flex flex-col gap-3.5" aria-label="Applications">
              {shown.map((a) => (
                <ApplicationListRow key={a.opportunityId} application={a} posting={postingsById.get(a.opportunityId)} tracked={live.applications[a.opportunityId]} now={now} />
              ))}
            </ul>
          )}
        </>
      )}
    </Page>
  );
}
