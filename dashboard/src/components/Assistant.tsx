// "Ask BearRok": one assistant on every page. A button in the corner (or its shortcut) opens a
// small chat that answers from the student's own data and offers the next action as a button.
import { ArrowUp, Sparkles, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { postingPool } from '../lib/calendar.ts';
import { matchesShortcut, useShortcuts } from '../lib/shortcuts.ts';
import { respond, suggestionsFor, type AssistantAction, type AssistantReply } from '../lib/assistant.ts';
import { useLive } from '../state/live.tsx';
import { useStore } from '../state/StoreProvider.tsx';
import type { Opportunity } from '../types.ts';
import { GlassButton, GlassCard } from '@/components/liquid-glass';
import { Details } from './OpportunityCard.tsx';
import { tabTarget } from './assistantTab.ts';

/** Opens the assistant from anywhere in the app and asks it a question. */
export function askAssistant(question: string) {
  window.dispatchEvent(new CustomEvent('bearrok:ask', { detail: question }));
}

/** One Ask button. `header` is the phone slot; `corner` is the floating button. Only one is mounted. */
function Launcher({ placement, onOpen }: { placement: 'header' | 'corner'; onOpen: (source: HTMLElement) => void }) {
  const header = placement === 'header';
  return (
    <GlassButton
      type="button"
      size="lg"
      className={header ? 'assistant-inline !size-12 !px-0' : 'assistant-launch'}
      onClick={(event) => onOpen(event.currentTarget)}
      aria-label="Ask BearRok"
      data-assistant-launcher=""
      icon={<Sparkles aria-hidden="true" />}
      iconPosition="start"
    >
      {header ? <span className="sr-only">Ask BearRok</span> : 'Ask BearRok'}
    </GlassButton>
  );
}

/** Controls inside the open panel, in tab order. */
function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])')].filter(
    (el) => el.tabIndex !== -1 && !el.hasAttribute('hidden'),
  );
}

function mountedLauncher(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-assistant-launcher]');
}

function useNarrow(): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia('(max-width: 639px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)');
    const onChange = () => setMatches(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return matches;
}

type Turn = { from: 'student'; text: string } | { from: 'assistant'; reply: AssistantReply; done: string[] };

export function Assistant() {
  const { state, dispatch } = useStore();
  const live = useLive();
  const pool = useMemo(() => postingPool(live.opportunities, live.savedCards), [live.opportunities, live.savedCards]);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const [details, setDetails] = useState<Opportunity | null>(null);
  // A question sent from elsewhere in the app, asked once the panel is open.
  const [pending, setPending] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // The launcher that opened the panel. It unmounts while the panel is open, and a width
  // change mounts a different one, so close falls back to whichever launcher is on the page.
  const opener = useRef<HTMLElement | null>(null);
  const restore = useRef(false);

  const narrow = useNarrow();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const shortcut = useShortcuts().shortcuts['assistant'];
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (matchesShortcut(event, shortcut)) {
        event.preventDefault();
        setOpen((value) => {
          if (value) {
            restore.current = true;
            return false;
          }
          opener.current = mountedLauncher();
          return true;
        });
      } else if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        setOpen((value) => {
          if (!value) return false;
          restore.current = true;
          return false;
        });
      }
    };
    const onAsk = (event: Event) => {
      opener.current = mountedLauncher();
      setOpen(true);
      setPending((event as CustomEvent<string>).detail);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('bearrok:ask', onAsk);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('bearrok:ask', onAsk);
      window.clearTimeout(timer.current);
    };
  }, [shortcut]);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  // After the panel is gone, the launcher for this width is in the document again.
  useLayoutEffect(() => {
    if (open || !restore.current) return;
    restore.current = false;
    const saved = opener.current;
    const live = saved && saved.isConnected ? saved : mountedLauncher();
    live?.focus({ preventScroll: true, focusVisible: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const root = document.getElementById('assistant-panel');
      if (!root) return;
      const focused = document.activeElement;
      const active = focused instanceof HTMLElement && root.contains(focused) ? focused : null;
      // Details and Spotlight open over the panel and keep Tab to themselves.
      const otherWindow = document.querySelector('dialog[open]') !== null || (!active && Boolean(focused?.closest('[role="dialog"], [role="alertdialog"]')));
      const target = tabTarget({ items: focusables(root), active, shift: event.shiftKey, otherWindow });
      if (!target) return;
      event.preventDefault();
      target.focus();
    };
    document.addEventListener('keydown', onTab);
    return () => document.removeEventListener('keydown', onTab);
  }, [open]);

  // On a phone the corner button sits on the reel's Open action, so the header has a slot.
  // The phone launcher is its own button, mounted there. Portaling a button that already
  // mounted in the corner leaves its glass canvas at that first place (over the mark).
  // Agents paints Page twice on the same route (the loading frame, then the board), which
  // replaces #assistant-slot. Follow that element, or the launcher stays in the detached node.
  useLayoutEffect(() => {
    if (!narrow) {
      setSlot(null);
      return;
    }
    const sync = () => {
      const next = document.getElementById('assistant-slot');
      setSlot((current) => (current === next ? current : next));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [narrow]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [thread, thinking]);

  const ask = (question: string) => {
    const text = question.trim();
    if (!text || thinking) return;
    setDraft('');
    setThread((current) => [...current, { from: 'student', text }]);
    setThinking(true);
    // A short pause so the answer reads as a reply rather than a flash.
    timer.current = window.setTimeout(() => {
      setThread((current) => [...current, { from: 'assistant', reply: respond(text, state, Date.now(), pool), done: [] }]);
      setThinking(false);
    }, 450);
  };

  useEffect(() => {
    if (pending === null || thinking) return;
    setPending(null);
    if (pending) ask(pending);
  });

  const run = (turn: number, action: AssistantAction) => {
    if (action.dispatch) dispatch(action.dispatch);
    if (action.open) setDetails(pool.find((o) => o.id === action.open) ?? null);
    if (action.to) navigate(action.to);
    // Store changes are marked done so the same button is not pressed twice by mistake.
    if (action.dispatch) {
      setThread((current) =>
        current.map((entry, index) => (index === turn && entry.from === 'assistant' ? { ...entry, done: [...entry.done, action.label] } : entry)),
      );
    }
  };

  if (pathname === '/signin') return null;

  const openLauncher = (source: HTMLElement) => {
    opener.current = source;
    setOpen(true);
  };
  const closePanel = () => {
    restore.current = true;
    setOpen(false);
  };

  return (
    <>
      {!open && !narrow && <Launcher key="corner" placement="corner" onOpen={openLauncher} />}
      {!open && narrow && slot
        ? createPortal(<Launcher key={`header-${pathname}`} placement="header" onOpen={openLauncher} />, slot)
        : null}

      {open && (
        <GlassCard id="assistant-panel" className="assistant" role="dialog" aria-modal="true" aria-labelledby="assistant-title">
          <header>
            <span className="assistant-mark">
              <Sparkles className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="assistant-title" className="leading-tight font-semibold">Ask BearRok</h2>
              <p className="text-xs text-ink-2">Knows your feed, roadmap, applications and calendar</p>
            </div>
            <button type="button" onClick={closePanel} aria-label="Close" className="assistant-close">
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>

          <div className="assistant-thread" aria-live="polite">
            {thread.length === 0 && (
              <div className="assistant-empty">
                <p className="font-display text-2xl leading-tight">What do you want to get done?</p>
                <p className="mt-1 text-sm text-ink-2">Ask a question, or tell me what to do with a card.</p>
              </div>
            )}
            {thread.map((turn, index) =>
              turn.from === 'student' ? (
                <p key={index} className="assistant-question">
                  {turn.text}
                </p>
              ) : (
                <div key={index} className="assistant-answer">
                  <p>{turn.reply.text}</p>
                  {turn.reply.points && turn.reply.points.length > 0 && (
                    <ul>
                      {turn.reply.points.map((point) => (
                        <li key={point}>
                          {thread.length - 1 === index && turn.reply.actions === undefined ? (
                            <button type="button" onClick={() => ask(point)} className="text-left font-medium text-brand">
                              {point}
                            </button>
                          ) : (
                            point
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {turn.reply.actions && (
                    <div className="assistant-actions">
                      {turn.reply.actions.map((action) => {
                        const done = turn.done.includes(action.label);
                        return (
                          <button key={action.label} type="button" disabled={done} onClick={() => run(index, action)}>
                            {done ? 'Done' : action.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ),
            )}
            {thinking && (
              <div className="assistant-answer assistant-thinking" aria-label="Thinking">
                <span />
                <span />
                <span />
              </div>
            )}
            <div ref={end} />
          </div>

          <div className="assistant-chips">
            {suggestionsFor(pathname).map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => ask(suggestion)}>
                {suggestion}
              </button>
            ))}
          </div>
          <form
            className="assistant-form"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              ask(draft);
            }}
          >
            <label className="sr-only" htmlFor="assistant-input">
              Ask BearRok
            </label>
            <input id="assistant-input" ref={input} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask, or say what to do" autoComplete="off" />
            <button type="submit" disabled={!draft.trim() || thinking} aria-label="Send">
              <ArrowUp className="size-4" aria-hidden="true" />
            </button>
          </form>
          <p className="assistant-note">Answers are built from your own data in this app. Grok answers here once the agents are connected.</p>
        </GlassCard>
      )}

      {details && <Details opportunity={details} onClose={() => setDetails(null)} />}
    </>
  );
}
