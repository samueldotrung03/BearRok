// Left-edge navigation: a full-height liquid-glass sidebar that stays hidden until the pointer
// reaches the left edge of the window, the way the macOS Dock hides. Pinned, it stays open and
// the page moves over to make room. On a phone it is five tabs, and the other pages live in More.
import {
  BookmarkSimple,
  CalendarDots,
  ClipboardText,
  Compass,
  DotsThree,
  GearSix,
  House,
  MagnifyingGlass,
  Path,
  PushPin,
  PushPinSlash,
  Robot,
  SquaresFour,
  UserCircle,
  X,
  type Icon,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { roadmaps } from '../data/sample.ts';
import { matchesShortcut, useShortcuts } from '../lib/shortcuts.ts';
import { relativeTime } from '../lib/time.ts';
import { useLive, useOpportunities, type LiveAgents } from '../state/live.tsx';
import { useStore } from '../state/StoreProvider.tsx';
import { GlassCard } from '@/components/liquid-glass';
import { BrandMark } from './Brand.tsx';

interface DockItem {
  to: string;
  label: string;
  icon: Icon;
  /** Sits at the bottom of the dock, apart from the main pages. */
  bottom?: boolean;
}

export const dockItems: DockItem[] = [
  { to: '/today', label: 'Dashboard', icon: SquaresFour },
  { to: '/', label: 'Feed', icon: House },
  { to: '/roadmap', label: 'Roadmap', icon: Path },
  { to: '/discover', label: 'Career discovery', icon: Compass },
  { to: '/applications', label: 'Applications', icon: ClipboardText },
  { to: '/calendar', label: 'Calendar', icon: CalendarDots },
  { to: '/saved', label: 'Saved', icon: BookmarkSimple },
  { to: '/agents', label: 'Agents', icon: Robot },
  { to: '/search', label: 'Search', icon: MagnifyingGlass },
  { to: '/settings', label: 'Settings', icon: GearSix, bottom: true },
  { to: '/profile', label: 'Profile', icon: UserCircle, bottom: true },
];

const CLOSE_DELAY = 420;
const PEEK_MS = 2600;
const TOGGLE_EVENT = 'dock:toggle';
const PIN_KEY = 'bearrok.dock.pinned';
/** Phone bar, in this order. Every other destination is in the More sheet. */
const PHONE_BAR = ['/', '/today', '/roadmap', '/applications'];

function onPhoneTab(pathname: string) {
  return PHONE_BAR.some((to) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`)));
}

/** The pages that do not fit on the phone bar. */
function MoreSheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // No close() on cleanup: StrictMode runs effects twice, and closing would fire onClose
  // and shut the sheet the moment it opened. Unmounting removes the dialog.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="dock-more"
      aria-labelledby="dock-more-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) ref.current?.close();
      }}
    >
      <div className="dock-more-bar">
        <h2 id="dock-more-title">More</h2>
        <button type="button" className="dock-more-close" onClick={() => ref.current?.close()}>
          Close
        </button>
      </div>
      <nav aria-label="More">
        {dockItems
          .filter((item) => !PHONE_BAR.includes(item.to))
          .map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} className="dock-more-item" onClick={() => ref.current?.close()}>
              <item.icon weight="regular" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          ))}
      </nav>
    </dialog>
  );
}


/** Lets a button elsewhere on the page pin the dock open, or unpin it. */
export function toggleDock() {
  window.dispatchEvent(new Event(TOGGLE_EVENT));
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** True at the phone width, where the dock is a bottom bar and the header pin is not drawn. */
export function usePhoneWidth(): boolean {
  return useMediaQuery('(max-width: 639px)');
}

/** Every agent in the latest search, top of the chain first. Empty before the first search. */
function everyAgent(run: LiveAgents | null) {
  if (!run) return [];
  return [run.master, ...run.managers, ...run.workers, ...run.validators, run.presenter].filter((node) => node !== null);
}

/** Live panel in the dock: what the agents did on their latest search and where the student stands. */
/** The full agent report, opened from the small "Agents live" button in the dock. */
function UsageWindow({ onClose }: { onClose: () => void }) {
  const { state } = useStore();
  const shown = useOpportunities();
  const ref = useRef<HTMLDialogElement>(null);
  const live = useLive();
  const team = live.agents;
  const all = everyAgent(team);
  const running = all.filter((node) => node.status === 'running');
  const agentEvents = team?.events ?? [];
  const jobs = team?.workers.length ?? 0;

  const steps = roadmaps.find((r) => r.goalId === state.goalId)?.phases.flatMap((phase) => phase.steps) ?? [];
  const done = steps.filter((step) => state.doneSteps.includes(step.id)).length;
  const stats = [
    { label: 'in feed', value: shown.filter((o) => !state.dismissed.includes(o.id)).length },
    { label: 'saved', value: state.saved.length },
    { label: 'applications', value: Object.keys(state.applications).length },
    { label: 'roadmap', value: steps.length ? `${Math.round((done / steps.length) * 100)}%` : '0%' },
  ];

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) ref.current.close();
      }}
      aria-labelledby="usage-title"
      className="usage-window"
    >
      <div className="usage-hero">
        <div className="flex items-center justify-between">
          <h2 id="usage-title" className="flex items-center gap-2 text-sm font-semibold">
            Your agents
            <span className="font-normal text-ink-2">
              {live.status === 'offline' ? 'offline' : all.length === 0 ? 'no search yet' : `${running.length} of ${all.length} working`}
            </span>
          </h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="usage-close">
            <X weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5">
          <p className="font-display text-6xl leading-none">{jobs}</p>
          <p className="mt-1.5 text-sm text-ink-2">searches and pages read in the latest search</p>
          {team && <p className="mt-3 text-sm text-ink-2">{team.summary}</p>}
        </div>

        <dl className="mt-5 grid grid-cols-4 gap-1 border-t border-line pt-4 text-center">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dd className="text-lg font-bold">{stat.value}</dd>
              <dt className="text-xs text-ink-3">{stat.label}</dt>
            </div>
          ))}
        </dl>
      </div>

      <div className="grid gap-6 p-6 sm:grid-cols-2">
        <section>
          <h3 className="text-sm font-semibold">Working now</h3>
          <ul className="mt-3 space-y-3">
            {running.length === 0 && <li className="text-sm text-ink-3">Nothing running right now.</li>}
            {running.map((node) => (
              <li key={node.id} className="flex gap-2.5">
                <span className="live-dot mt-1.5 size-2 shrink-0 rounded-full bg-sepia" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{node.name}</p>
                  <p className="text-sm leading-snug text-ink-3">{node.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="text-sm font-semibold">Latest activity</h3>
          <ul className="mt-3 space-y-3">
            {agentEvents.length === 0 && <li className="text-sm text-ink-3">Nothing yet.</li>}
            {agentEvents.slice(0, 3).map((event) => (
              <li key={event.id}>
                <p className="text-sm leading-snug text-ink-2">{event.text}</p>
                <p className="text-xs text-ink-3">
                  {event.agent} · {relativeTime(event.at)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="flex items-center justify-between border-t border-line px-6 py-4">
        <span className="text-xs text-ink-3">{live.usingLive ? 'From your agents' : 'No results yet'}</span>
        <Link to="/agents" onClick={() => ref.current?.close()} className="btn-primary flex h-9 items-center rounded-lg px-4 text-sm text-white">
          Open the Agents page
        </Link>
      </div>
    </dialog>
  );
}

/** A one-line summary in the dock. Clicking it opens the full report in a window. */
function DockUsage() {
  const [open, setOpen] = useState(false);
  const live = useLive();
  const all = everyAgent(live.agents);
  const running = all.filter((node) => node.status === 'running').length;

  return (
    <>
      <button type="button" className="dock-usage" aria-haspopup="dialog" aria-label="Agent activity. Open the report" onClick={() => setOpen(true)}>
        <span className="flex min-w-0 flex-col items-start">
          <span className="flex items-center gap-2 text-xs font-semibold">
            {running > 0 && <span className="live-dot size-1.5 rounded-full bg-sepia" aria-hidden="true" />}
            Your agents
          </span>
          <span className="mt-0.5 text-[11px] text-ink-3">
            {live.status === 'offline' ? 'Offline' : all.length === 0 ? 'No search yet' : running > 0 ? `${running} of ${all.length} working` : 'Latest search finished'}
          </span>
        </span>
      </button>
      {/* Outside the dock, so it stays up when the dock slides away. */}
      {open && createPortal(<UsageWindow onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

export function Dock() {
  const canHover = useMediaQuery('(hover: hover) and (pointer: fine)');
  const narrow = useMediaQuery('(max-width: 639px)');
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);

  // Starts open for a moment so a first-time visitor sees where navigation lives.
  const [open, setOpen] = useState(true);
  const [pinned, setPinned] = useState(() => localStorage.getItem(PIN_KEY) === '1');
  const closeTimer = useRef<number | undefined>(undefined);

  const cancelClose = useCallback(() => window.clearTimeout(closeTimer.current), []);
  const scheduleClose = useCallback(
    (delay = CLOSE_DELAY) => {
      cancelClose();
      closeTimer.current = window.setTimeout(() => setOpen(false), delay);
    },
    [cancelClose],
  );
  const show = useCallback(() => {
    cancelClose();
    setOpen(true);
  }, [cancelClose]);

  useEffect(() => {
    scheduleClose(PEEK_MS);
    return cancelClose;
  }, [scheduleClose, cancelClose]);

  useEffect(() => {
    const onToggle = () => setPinned((value) => !value);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.dock-zone')) document.activeElement.blur();
    };
    window.addEventListener(TOGGLE_EVENT, onToggle);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(TOGGLE_EVENT, onToggle);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const visible = open || pinned || !canHover || narrow;
  // Phones use the bottom bar, which does not cover the page. Everywhere else, a shown
  // sidebar has to push the page: a hover query in CSS does not always match this one.
  const sidebar = visible && !narrow;

  // The page reads these attributes to make room, and to keep a single BearRok mark.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.dockPinned = String(pinned);
    root.dataset.dockShown = sidebar ? 'true' : 'false';
    localStorage.setItem(PIN_KEY, pinned ? '1' : '0');
    return () => {
      delete root.dataset.dockShown;
    };
  }, [pinned, sidebar]);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname, narrow]);

  // Each page opens with its keyboard shortcut. Settings lists them and lets the student change them.
  const navigate = useNavigate();
  const { shortcuts } = useShortcuts();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const item = dockItems.find((page) => matchesShortcut(event, shortcuts[`page:${page.to}`]));
      if (!item) return;
      event.preventDefault();
      navigate(item.to);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, shortcuts]);

  const renderItem = (item: DockItem) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.to === '/'}
      className="dock-item"
      aria-label={item.label}
    >
      <span className="dock-tile">
        <item.icon weight="regular" aria-hidden="true" />
      </span>
      <span className="dock-name" aria-hidden="true">
        {item.label}
      </span>
      <span className="dock-dot" aria-hidden="true" />
    </NavLink>
  );

  return (
    <>
      <div className="dock-edge" onPointerEnter={show} aria-hidden="true" />
      <div className="dock-handle" style={{ opacity: visible ? 0 : 1 }} aria-hidden="true" />
      <div
        className="dock-zone"
        data-open={visible}
        data-pinned={pinned}
        onPointerEnter={show}
        onPointerLeave={() => scheduleClose()}
        onFocus={show}
        onBlur={() => scheduleClose()}
      >
        <GlassCard className="dock-panel rounded-[26px]">
        <nav className="dock" aria-label="Primary">
          <Link to="/" className="dock-item dock-brand" aria-label="BearRok home">
            <BrandMark />
            <span className="dock-name" aria-hidden="true">
              BearRok
            </span>
          </Link>
          <div className="dock-divider" aria-hidden="true" />
          {narrow ? (
            <>
              {PHONE_BAR.map((to) => {
                const item = dockItems.find((entry) => entry.to === to);
                return item ? renderItem(item) : null;
              })}
              <button
                ref={moreButton}
                type="button"
                className="dock-item"
                aria-label="More"
                aria-haspopup="dialog"
                aria-expanded={moreOpen}
                aria-current={onPhoneTab(pathname) ? undefined : 'page'}
                onClick={() => setMoreOpen(true)}
              >
                <span className="dock-tile">
                  <DotsThree weight="regular" aria-hidden="true" />
                </span>
                <span className="dock-dot" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              {dockItems.filter((item) => !item.bottom).map(renderItem)}
              <div className="dock-spacer" />
              <DockUsage />
              {dockItems.filter((item) => item.bottom).map(renderItem)}
              <button
                type="button"
                className="dock-item dock-pin"
                aria-pressed={pinned}
                aria-label="Keep the sidebar open"
                onClick={() => setPinned((value) => !value)}
              >
                <span className="dock-pin-icon">
                  {pinned ? <PushPinSlash weight="regular" aria-hidden="true" /> : <PushPin weight="regular" aria-hidden="true" />}
                </span>
                <span className="dock-name" aria-hidden="true">
                  {pinned ? 'Unpin sidebar' : 'Keep sidebar open'}
                </span>
              </button>
            </>
          )}
        </nav>
        </GlassCard>
      </div>
      {narrow &&
        moreOpen &&
        createPortal(
          <MoreSheet
            onClose={() => {
              setMoreOpen(false);
              moreButton.current?.focus();
            }}
          />,
          document.body,
        )}
    </>
  );
}
