// One career's guide, as four parts shown one at a time in the order a student needs them: the
// basics, what people in the job say, what the interviews ask, and how to start. Each part fills in
// when the agents finish it. "Add more" opens a window where the student tells the agents what they
// want more of. Each interview format links to the steps of how to start that prepare for it. While
// the agents work, one line says what they are doing and each tab says where its part is. A part
// that failed says why and can be searched again on its own. The header says plainly when the guide
// is partial, simulated, stopped by an empty Grok balance, or shown from the last copy while the
// agents cannot be reached, and lets the student keep the career in their career interests.
import { ArrowRight, Check, ExternalLink, Map as MapIcon, Plus, RotateCw, Target } from 'lucide-react';
import { useInRouterContext, useNavigate } from 'react-router';
import { userKey } from '../../lib/localKeys.ts';
import { GUIDES_KEY, type GuideStart } from '../../lib/roadmapx/journey.ts';
import { useUserId } from '../../lib/useLocal.ts';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  guideState,
  isBusy,
  isResearching,
  partLine,
  providerLabel,
  SECTION_IDS,
  SECTION_TITLES,
  stepLine,
  type Basics,
  type Guide,
  type Interview,
  type PostTopic,
  type SectionId,
  type SectionState,
  type Skill,
  type SkillKind,
  type Start,
  type Voices,
  stepsFor,
} from '../../lib/discover/guide.ts';
import { AskAgents } from './AskAgents.tsx';
import { PartIcon } from './CareerGuideIcons.tsx';

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  return dateLabel(iso);
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="dc-link">
      {children}
      <ExternalLink className="size-3.5" aria-hidden="true" />
    </a>
  );
}

function Sources({ list }: { list: { title: string; url: string }[] }) {
  if (!list.length) return null;
  return (
    <p className="dc-sources">
      <span>Sources</span>
      {list.map((s) => (
        <Link key={s.url} href={s.url}>
          {s.title}
        </Link>
      ))}
    </p>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="dc-eyebrow">{title}</h3>
      <ul className="dc-list">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** How many things a part holds, for the line under its title. */
export function itemCount(id: SectionId, data: unknown): number {
  if (!data) return 0;
  if (id === 'basics') {
    const d = data as Basics;
    return (d.dayInLife?.length ?? 0) + d.whatTheyDo.length + d.whereTheyWork.length + (d.specialties?.length ?? 0) + d.skills.length;
  }
  if (id === 'voices') return (data as Voices).posts.length;
  if (id === 'start') return (data as Start).steps.length + (data as Start).resources.length;
  return (data as Interview).formats.length + (data as Interview).questions.length;
}

const SKILL_GROUPS: { kind: SkillKind; label: string }[] = [
  { kind: 'tool', label: 'Tools' },
  { kind: 'method', label: 'Methods' },
  { kind: 'knowledge', label: 'Knowledge' },
  { kind: 'credential', label: 'Credentials' },
];

/** The technical keywords of the job, under the kind of thing each one is. Plain words from older guides sit under Knowledge. */
function Skills({ skills }: { skills: (string | Skill)[] }) {
  const all: Skill[] = skills.map((s) => (typeof s === 'string' ? { name: s, kind: 'knowledge' } : s));
  const groups = SKILL_GROUPS.map((g) => ({ ...g, items: all.filter((s) => s.kind === g.kind) })).filter((g) => g.items.length);
  if (!groups.length) return null;
  return (
    <div className="dc-block">
      <h3 className="dc-eyebrow">Technical skills</h3>
      <dl className="dc-skills">
        {groups.map((g) => (
          <div key={g.kind}>
            <dt>{g.label}</dt>
            <dd>
              {g.items.map((s) => (
                <span key={s.name} className="dc-tag">
                  {s.name}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function BasicsBody({ data }: { data: Basics }) {
  return (
    <>
      <p className="dc-summary">{data.summary}</p>
      <Skills skills={data.skills} />
      {data.dayInLife && data.dayInLife.length > 0 && (
        <div className="dc-block">
          <h3 className="dc-eyebrow">A typical day</h3>
          <ol className="dc-day">
            {data.dayInLife.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </div>
      )}
      <div className="dc-cols dc-block">
        <List title="What they do" items={data.whatTheyDo} />
        <List title="Where they work" items={data.whereTheyWork} />
      </div>
      {data.specialties && data.specialties.length > 0 && (
        <div className="dc-block">
          <h3 className="dc-eyebrow">Areas people specialise in</h3>
          <ul className="dc-specialties">
            {data.specialties.map((s) => (
              <li key={s.name}>
                <span className="font-semibold text-ink">{s.name}</span>
                <span className="text-ink-2">{s.what}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <dl className="dc-facts">
        <div>
          <dt>Education</dt>
          <dd>{data.education ?? <span className="text-ink-3">Not stated</span>}</dd>
        </div>
        <div>
          <dt>Typical pay</dt>
          <dd>{data.pay ? <Link href={data.pay.url}>{data.pay.figure}</Link> : <span className="text-ink-3">No pay figure found</span>}</dd>
        </div>
        <div>
          <dt>Outlook</dt>
          <dd>{data.outlook ?? <span className="text-ink-3">Not stated</span>}</dd>
        </div>
      </dl>
      <Sources list={data.sources} />
    </>
  );
}

const TOPICS: { id: PostTopic; label: string }[] = [
  { id: 'the work', label: 'The work' },
  { id: 'getting in', label: 'Getting in' },
  { id: 'advice', label: 'Advice' },
  { id: 'pay and life', label: 'Pay and life' },
];

function VoicesBody({ data, sample }: { data: Voices; sample: boolean }) {
  const [topic, setTopic] = useState<PostTopic | 'all'>('all');
  const present = TOPICS.filter((t) => data.posts.some((p) => p.topic === t.id));
  const shown = topic === 'all' ? data.posts : data.posts.filter((p) => p.topic === topic);
  if (!data.posts.length) return <p className="dc-empty">No posts from people in this job were found on X this time. Try Add more.</p>;
  return (
    <>
      {data.summary && (
        <div className="dc-overall">
          <h3 className="dc-eyebrow">What they say overall</h3>
          <p>{data.summary}</p>
        </div>
      )}
      {sample && <p className="dc-note">Sample stories with made-up people, to show what this part looks like. Grok will find real posts on X once it is connected.</p>}
      {present.length > 1 && (
        <div className="dc-filter" role="group" aria-label="Show posts about">
          <button type="button" className={`dc-chip ${topic === 'all' ? 'is-on' : ''}`} aria-pressed={topic === 'all'} onClick={() => setTopic('all')}>
            All {data.posts.length}
          </button>
          {present.map((t) => (
            <button key={t.id} type="button" className={`dc-chip ${topic === t.id ? 'is-on' : ''}`} aria-pressed={topic === t.id} onClick={() => setTopic(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      )}
      <ul className="dc-voices">
        {shown.map((post, i) => (
          <li key={`${post.author}-${i}`} className="dc-voice">
            <span className="dc-avatar" aria-hidden="true">
              {post.author.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <p className="dc-voice-head">
                <span className="font-semibold text-ink">{post.author}</span>
                {post.handle && <span className="text-ink-3">{post.handle}</span>}
                <span className="text-ink-3">· {post.role}</span>
              </p>
              <p className="dc-voice-text">{post.text}</p>
              <p className="dc-takeaway">
                <span>What to take from it</span> {post.takeaway}
              </p>
              <p className="dc-voice-meta">
                <span className="dc-tag">Grok · X</span>
                {sample && <span className="dc-tag is-sample">Sample</span>}
                {post.date && <span>{dateLabel(post.date)}</span>}
                {post.url && <Link href={post.url}>Open on X</Link>}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Hands the steps to the roadmap page and opens it there as a road. */
export function openAsRoadmap(title: string, guide: GuideStart, uid: string | null) {
  try {
    const kept = JSON.parse(localStorage.getItem(userKey(GUIDES_KEY, uid)) ?? '{}') as Record<string, GuideStart>;
    localStorage.setItem(userKey(GUIDES_KEY, uid), JSON.stringify({ ...kept, [title]: guide }));
    localStorage.setItem(userKey('bearrok.roadmap.career', uid), JSON.stringify(`custom:${title}`));
    localStorage.setItem(userKey('bearrok.roadmap.open', uid), JSON.stringify('career'));
    localStorage.setItem(userKey('bearrok.roadmap.look', uid), JSON.stringify('journey'));
  } catch {
    // Storage can be full or blocked; the roadmap page then opens on the student's own goal.
  }
}

/** The way from the list of steps to the same steps as a road on the Roadmap page. */
function RoadButton({ title, guide }: { title: string; guide: GuideStart }) {
  const navigate = useNavigate();
  const uid = useUserId();
  return (
    <button
      type="button"
      className="dc-road"
      onClick={() => {
        openAsRoadmap(title, guide, uid);
        navigate('/roadmap');
      }}
    >
      <span className="dc-road-icon" aria-hidden="true">
        <MapIcon />
      </span>
      <span>
        <strong>See these {guide.steps.length} steps as a roadmap</strong>
        <small>Walk them as a road you can move along, open and tick off, instead of reading a list.</small>
      </span>
      <ArrowRight aria-hidden="true" />
    </button>
  );
}

function StartBody({ data, target, title, provider, sample }: { data: Start; target: number[]; title: string; provider: GuideStart['provider']; sample: boolean }) {
  // The guide is also drawn outside the app's pages, where there is nowhere to go to.
  const canGo = useInRouterContext();
  return (
    <>
      {canGo && data.steps.length > 0 && <RoadButton title={title} guide={{ steps: data.steps, provider, sample }} />}
      <ol className="dc-steps-list">
        {data.steps.map((step, i) => (
          <li key={step.title} id={`guide-step-${i}`} className={target.includes(i) ? 'is-target' : ''} tabIndex={-1}>
            <span className="dc-num" aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                {step.title}
                {step.when && <span className="dc-tag">{step.when}</span>}
              </p>
              <p className="mt-0.5 text-ink-2">{step.detail}</p>
              {(step.prepares ?? []).length > 0 && (
                <p className="dc-prepares">
                  <span>Prepares you for</span>
                  {step.prepares!.map((p) => (
                    <span key={p} className="dc-tag">
                      {p}
                    </span>
                  ))}
                </p>
              )}
              {step.resource && (
                <p className="mt-1">
                  <Link href={step.resource.url}>{step.resource.title}</Link>
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      {data.resources.length > 0 && (
        <div className="dc-block">
          <h3 className="dc-eyebrow">Good places to learn</h3>
          <ul className="dc-rows">
            {data.resources.map((r) => (
              <li key={r.url}>
                <Link href={r.url}>{r.title}</Link>
                <span className="dc-tag">{r.kind}</span>
                {r.free === true && <span className="dc-tag is-ok">Free</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function InterviewBody({ data, start, onPrepare }: { data: Interview; start: Start | null; onPrepare: (steps: number[]) => void }) {
  // Questions are grouped under the format that asks them, in the order the formats are listed.
  const groups = useMemo(() => {
    const order = [...data.formats.map((f) => f.name), ...data.questions.map((q) => q.kind)];
    const kinds = order.filter((k, i) => order.indexOf(k) === i && data.questions.some((q) => q.kind === k));
    return kinds.map((kind) => ({ kind, questions: data.questions.filter((q) => q.kind === kind) }));
  }, [data]);
  return (
    <>
      <ul className="dc-rows dc-formats">
        {data.formats.map((f) => (
          <li key={f.name}>
            <div>
              <p className="font-semibold text-ink">{f.name}</p>
              <p className="mt-0.5 text-ink-2">{f.tests}</p>
              <p className="mt-0.5 text-ink-2">
                <span className="text-ink-3">How to practise:</span> {f.howToPractice}
              </p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                {(() => {
                  const steps = stepsFor(start, f.name);
                  return steps.length ? (
                    <button type="button" className="dc-link" onClick={() => onPrepare(steps.map((s) => s.i))}>
                      {`How to prepare: ${steps[0]!.step.title}${steps.length > 1 ? ` and ${steps.length - 1} more` : ''}`}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </button>
                  ) : null;
                })()}
                {f.url && <Link href={f.url}>Source</Link>}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {groups.length > 0 && (
        <div className="dc-block">
          <h3 className="dc-eyebrow">Questions you might get</h3>
          {groups.map((g) => (
            <div key={g.kind} className="dc-qgroup">
              <p className="dc-qkind">{g.kind}</p>
              <ul className="dc-questions">
                {g.questions.map((q) => (
                  <li key={q.question}>
                    <span className="text-ink">{q.question}</span>
                    {q.tip && <span className="dc-tip">{`A strong answer: ${q.tip.charAt(0).toLowerCase() + q.tip.slice(1)}`}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <Sources list={data.sources} />
    </>
  );
}

function Skeleton({ label }: { label: string }) {
  return (
    <div className="dc-skel" aria-hidden="true">
      <span />
      <span />
      <span className="w-2/3" />
      <p>{label}</p>
    </div>
  );
}

/** The line under a part's title: how much it holds and what the last "Add more" or search did. */
function partMeta(id: SectionId, s: SectionState<unknown>): string | null {
  if (!s.data) return null;
  const n = itemCount(id, s.data);
  const base = `${n} ${n === 1 ? 'item' : 'items'}`;
  if (s.status === 'working') return `${base} · ${s.mode === 'more' ? 'finding more' : s.stage === 'validating' ? 'checking the new search' : 'searching again'}`;
  if (s.error) return `${base} · ${s.error}`;
  if (s.unchecked) return `${base} · ${s.unchecked}`;
  if (s.added) return `${base} · ${s.added.count ? `added ${s.added.count} new` : 'nothing new found'} ${timeAgo(s.added.at)}`;
  return base;
}

function Part({
  id,
  index,
  guide,
  guideBusy,
  onAddMore,
  onRetry,
  onNext,
  children,
}: {
  id: SectionId;
  index: number;
  guide: Guide;
  guideBusy: boolean;
  onAddMore: (opener: HTMLButtonElement) => void;
  /** Searches this part again on its own. Resolves to an error line, or null once the agents have started. */
  onRetry?: (id: SectionId) => Promise<string | null>;
  onNext?: () => void;
  children: ReactNode;
}) {
  const state = guide.sections[id] as SectionState<unknown>;
  const working = state.status === 'working';
  const meta = partMeta(id, state);
  const [retryNote, setRetryNote] = useState<string | null>(null);
  // A part can be searched again when it is not running and not still waiting its turn in the first search.
  const canRetry = Boolean(onRetry) && !working && !(state.status === 'waiting' && isResearching(guide)) && guide.status !== 'planning';
  const retry = async () => {
    setRetryNote(null);
    setRetryNote((await onRetry?.(id)) ?? null);
  };
  const body =
    state.data !== null ? (
      children
    ) : state.status === 'failed' ? (
      <div className="dc-failed" role="status">
        <p className="font-semibold text-ink">{partLine(guide, id)}</p>
        <p className="mt-1 text-ink-2">{state.error ?? 'This part could not be researched this time.'}</p>
        {onRetry && (
          <button type="button" className="dc-soft mt-3" onClick={retry} disabled={!canRetry}>
            <RotateCw className="size-4" aria-hidden="true" />
            Search this part again
          </button>
        )}
      </div>
    ) : (
      <Skeleton label={partLine(guide, id)} />
    );
  return (
    <section id={`guide-panel-${id}`} role="tabpanel" aria-labelledby={`guide-tab-${id}`} className="dc-panel dc-sec" aria-busy={working}>
      <header className="dc-sec-head">
        <div className="min-w-0">
          <h2 className="dc-sec-title">
            <span className="dc-num" aria-hidden="true">
              {index + 1}
            </span>
            {SECTION_TITLES[id]}
          </h2>
          {meta && (
            <p className="dc-sec-meta" aria-live="polite">
              {meta}
            </p>
          )}
        </div>
        {state.data !== null && (
          <div className="dc-sec-actions">
            {onRetry && (
              <button type="button" className="dc-soft dc-icon" onClick={retry} disabled={!canRetry || guideBusy} aria-label="Search this part again" title="Search this part again">
                <RotateCw className="size-4" aria-hidden="true" />
              </button>
            )}
            <button type="button" className="dc-soft" onClick={(event) => onAddMore(event.currentTarget)} disabled={guideBusy || working} aria-haspopup="dialog">
              <Plus className="size-4" aria-hidden="true" />
              {working && state.mode === 'more' ? 'Finding more' : 'Add more'}
            </button>
          </div>
        )}
      </header>
      {retryNote && (
        <p className="dc-notice is-warn mb-4" role="alert">
          {retryNote}
        </p>
      )}
      {body}
      {onNext && (
        <footer className="dc-sec-foot">
          <button type="button" className="dc-link" onClick={onNext}>
            {`Next: ${SECTION_TITLES[SECTION_IDS[index + 1]!]}`}
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </footer>
      )}
    </section>
  );
}

function Tabs({ guide, current, onPick }: { guide: Guide; current: SectionId; onPick: (id: SectionId) => void }) {
  const refs = useRef<Partial<Record<SectionId, HTMLButtonElement | null>>>({});
  const move = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? SECTION_IDS.length - 1 : step ? (i + step + SECTION_IDS.length) % SECTION_IDS.length : -1;
    if (to < 0) return;
    e.preventDefault();
    const id = SECTION_IDS[to]!;
    onPick(id);
    refs.current[id]?.focus();
  };
  return (
    <div className="dc-steps" role="tablist" aria-label="Guide parts" aria-orientation="vertical">
      {SECTION_IDS.map((id, i) => {
        const s = guide.sections[id];
        const selected = id === current;
        return (
          <button
            key={id}
            ref={(el) => {
              refs.current[id] = el;
            }}
            id={`guide-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`guide-panel-${id}`}
            tabIndex={selected ? 0 : -1}
            className={`dc-step ${selected ? 'is-on' : ''}`}
            onClick={() => onPick(id)}
            onKeyDown={(e) => move(e, i)}
            title={`Press ${i + 1}`}
          >
            <span className={`dc-step-mark ${s.status === 'working' ? 'is-working' : s.data ? 'is-done' : s.status === 'failed' ? 'is-failed' : ''}`} aria-hidden="true">
              <PartIcon id={id} />
            </span>
            <span className="min-w-0 flex-1 text-left">
              <span className="block">{SECTION_TITLES[id]}</span>
              {/* Where each part is, while the guide is being researched or when a part did not finish. */}
              {s.status !== 'done' || s.failure ? (
                <span className={`dc-step-state ${s.status === 'failed' || s.failure ? 'is-bad' : ''}`}>{partLine(guide, id)}</span>
              ) : (
                <span className="sr-only">, ready</span>
              )}
            </span>
            <kbd className="dc-kbd dc-step-key" aria-hidden="true">
              {i + 1}
            </kbd>
          </button>
        );
      })}
    </div>
  );
}

export function CareerGuide({
  guide,
  onSearchAgain,
  onRetryPart,
  onAddMore,
  onSuggest = async () => [],
  goalAction,
  interest,
  offline = false,
  firstPart = 'basics',
}: {
  guide: Guide;
  onSearchAgain: () => void;
  /** "Search again" on one part only. */
  onRetryPart?: (section: SectionId) => Promise<string | null>;
  /** Sends what the student asked for one part. Resolves to an error line, or null once the agents have started. */
  onAddMore: (section: SectionId, prompt: string) => Promise<string | null>;
  /** Requests the agents suggest for one part. */
  onSuggest?: (section: SectionId) => Promise<string[]>;
  /** Shown when this career is one of the roadmap paths and not already the goal. */
  goalAction?: () => void;
  /** Whether the career is in the student's career interests, and how to add or take it out. */
  interest?: { added: boolean; onToggle: () => void; note: string | null };
  /** The backend could not be reached on the last refresh; the guide shown is the last copy. */
  offline?: boolean;
  /** The part shown when the guide opens. */
  firstPart?: SectionId;
}) {
  const [current, setCurrent] = useState<SectionId>(firstPart);
  /** The part whose "Add more" window is open, and the button that opened it. */
  const [asking, setAsking] = useState<SectionId | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  /** Steps of how to start reached from an interview format, highlighted until the student moves on. */
  const [target, setTarget] = useState<number[]>([]);
  const line = stepLine(guide);
  const researching = isResearching(guide);
  const state = guideState(guide);
  // Parts that did not finish; a part being searched again is not counted until it settles.
  const missing = SECTION_IDS.filter((id) => guide.sections[id].status !== 'working' && (!guide.sections[id].data || guide.sections[id].failure));
  const s = guide.sections;
  const topRef = useRef<HTMLDivElement>(null);

  const pick = (id: SectionId) => {
    setCurrent(id);
    setTarget([]);
    // Keep the new part's top in view when a long part was scrolled.
    const top = topRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) topRef.current?.scrollIntoView({ block: 'start' });
  };

  // 1 to 4 switch parts, as long as the student is not typing.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('dialog[open], [role="dialog"]')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= SECTION_IDS.length) pick(SECTION_IDS[n - 1]!);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // From an interview format to the steps that prepare for it.
  const prepare = (steps: number[]) => {
    setCurrent('start');
    setTarget(steps);
    requestAnimationFrame(() => {
      const first = document.getElementById(`guide-step-${steps[0]}`);
      first?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      first?.focus({ preventScroll: true });
    });
  };

  const index = SECTION_IDS.indexOf(current);
  const bodies: Record<SectionId, ReactNode> = {
    basics: s.basics.data && <BasicsBody data={s.basics.data} />,
    voices: s.voices.data && <VoicesBody data={s.voices.data} sample={s.voices.sample} />,
    interview: s.interview.data && <InterviewBody data={s.interview.data} start={s.start.data} onPrepare={prepare} />,
    start: s.start.data && <StartBody data={s.start.data} target={target} title={guide.title} provider={guide.provider} sample={s.start.sample} />,
  };

  return (
    <div className="grid gap-5">
      <header className="dc-panel dc-guide-head">
        <div className="min-w-0">
          <p className="dc-eyebrow">Career guide</p>
          <h2 className="mt-1 text-2xl font-semibold leading-tight text-ink">{guide.title}</h2>
          {guide.oneLine && <p className="mt-1 text-[15px] text-ink-2">{guide.oneLine}</p>}
          <p className="dc-line" aria-live="polite">
            {line ? (
              <>
                <span className="dc-live" aria-hidden="true" />
                {line}
                {guide.provider === 'simulated' && <span className="text-ink-3">· simulated agents, not research</span>}
              </>
            ) : (
              <span className="text-ink-3">
                {guide.provider === 'simulated'
                  ? `Simulated example, written ${dateLabel(guide.startedAt)} by simulated agents, not researched. Connect Grok in Settings for a real guide.`
                  : `Researched ${dateLabel(guide.startedAt)} by ${providerLabel(guide.provider)}`}
              </span>
            )}
          </p>
          {state === 'out-of-balance' && (
            <p className="dc-notice is-warn" role="alert">
              {`Grok's usage balance is used up (HTTP 402), so the agents stopped. ${missing.length ? 'Finished parts are kept. ' : ''}Top up the Grok balance, then search the missing parts again.`}
            </p>
          )}
          {state === 'partial' && missing.length > 0 && (
            <p className="dc-notice" role="status">
              {`${SECTION_IDS.length - missing.length} of ${SECTION_IDS.length} parts are ready. ${missing.map((id) => SECTION_TITLES[id]).join(', ')}: did not finish. Open it to see why and search it again.`}
            </p>
          )}
          {offline && (
            <p className="dc-notice" role="status">
              Your agents cannot be reached right now. This is the last copy they sent; it updates when they are back.
            </p>
          )}
          {interest?.note && (
            <p className="dc-notice" role="status">
              {interest.note}
            </p>
          )}
        </div>
        <div className="dc-guide-actions">
          {interest && (
            <button
              type="button"
              className={`dc-soft ${interest.added ? 'is-on' : ''}`}
              onClick={interest.onToggle}
              aria-pressed={interest.added}
              title={interest.added ? 'Take it out of your career interests' : 'Your agents search for the careers in your career interests'}
            >
              {interest.added ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
              {interest.added ? 'In your career interests' : 'Add to my career interests'}
            </button>
          )}
          {goalAction && (
            <button type="button" className="dc-soft" onClick={goalAction}>
              <Target className="size-4" aria-hidden="true" />
              Make this my goal
            </button>
          )}
          <button type="button" className="dc-soft" onClick={onSearchAgain} disabled={isBusy(guide)}>
            <RotateCw className="size-4" aria-hidden="true" />
            {researching ? 'Searching' : 'Search again'}
          </button>
        </div>
      </header>

      {guide.status === 'failed' && !SECTION_IDS.some((id) => s[id].data) ? (
        <p className="dc-panel dc-empty p-6">{guide.error ?? 'The guide could not be researched.'} Search again to try once more.</p>
      ) : (
        <div ref={topRef} className="dc-guide scroll-mt-6">
          <Tabs guide={guide} current={current} onPick={pick} />
          <Part
            key={current}
            id={current}
            index={index}
            guide={guide}
            guideBusy={researching}
            onAddMore={(button) => {
              opener.current = button;
              setAsking(current);
            }}
            onRetry={onRetryPart}
            onNext={index < SECTION_IDS.length - 1 ? () => pick(SECTION_IDS[index + 1]!) : undefined}
          >
            {bodies[current]}
          </Part>
        </div>
      )}
      {asking && (
        <AskAgents
          guide={guide}
          section={asking}
          onSend={(prompt) => onAddMore(asking, prompt)}
          onSuggest={() => onSuggest(asking)}
          finalFocus={() => opener.current}
          onClose={() => {
            const back = opener.current;
            setAsking(null);
            requestAnimationFrame(() => back?.focus());
          }}
        />
      )}
    </div>
  );
}
