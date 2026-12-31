// Shapes shared by the agent system, its API and the visualization.
// Opportunity fields follow dashboard/src/types.ts so the dashboard can read them directly.
import type { Match } from './match.ts';
export type { Match, MatchPart, MatchFactor } from './match.ts';
import type { Poster } from './poster.ts';

export type Category = 'internship' | 'event' | 'club' | 'program';
export type OppType = 'internship' | 'event' | 'club' | 'hackathon' | 'research' | 'scholarship';
export type Format = 'online' | 'in_person' | 'hybrid';
export type ClassYear = 'Freshman' | 'Sophomore' | 'Junior' | 'Senior';
export type Origin = 'prepared' | 'live';

/** "freshmen", "sophomores", ... */
export const yearPlural = (y: ClassYear) => (y === 'Freshman' ? 'freshmen' : `${y.toLowerCase()}s`);

export const CATEGORIES: Category[] = ['internship', 'event', 'club', 'program'];

export const CATEGORY_OF: Record<OppType, Category> = {
  internship: 'internship',
  event: 'event',
  club: 'club',
  hackathon: 'program',
  research: 'program',
  scholarship: 'program',
};

export const CATEGORY_LABEL: Record<Category, string> = {
  internship: 'Internships',
  event: 'Events and networking',
  club: 'Clubs and communities',
  program: 'Programs',
};

export interface Profile {
  name: string;
  school: string;
  year: ClassYear;
  major: string;
  location: string;
  remoteOk: boolean;
  interests: string[];
  skills: string[];
  /** Kinds of opportunity the student wants searched. */
  categories: Category[];
  /** Career paths the student is considering, in their words. */
  careerInterests: string[];
  /** Kinds of event the student wants found, such as career fairs or hackathons. */
  eventTypes: string[];
  /** The profile page's three tabs: career interests, restrictions, and notes. */
  preferences: StudentPreferences | null;
  /**
   * Minimum match, a whole percent from 0 to 100: postings scoring below it are left out of the
   * feed. Unset means the default (30). Set from the agent settings; kept beside `preferences`
   * because the Profile page replaces that object whole on every save.
   */
  matchThreshold?: number;
}

export interface StudentPreferences {
  /** Fields the student ticked, including ones they added. */
  fields: string[];
  /** The one field that matters most to them. */
  topField: string | null;
  /** Typed answers by question id, such as rolesWanted, cities, minPay, lookingFor. */
  answers: Record<string, string>;
  /** Answers with several entries by question id, such as dreamCompanies, cities, skipIndustries. Non-empty entries in order. */
  lists: Record<string, string[]>;
  /** Ticked boxes by id, such as remote, paidOnly, onlyMyYear. */
  checks: Record<string, boolean>;
  /** Custom notes the student wrote. Read first; they override everything else. */
  notes: { title: string; body: string }[];
  /** What the student has done so far, from the Experience tab. */
  experience: StudentExperience;
}

export interface ExperienceEntry {
  /** Internship, Research, Project, and so on. Every part is optional and may be empty. */
  kind: string;
  role: string;
  organization: string;
  location: string;
  /** YYYY-MM, or empty. */
  start: string;
  end: string;
  current: boolean;
  summary: string;
  skills: string[];
  link: string;
}

export interface StudentExperience {
  linkedin: string;
  links: string[];
  entries: ExperienceEntry[];
}

export type Action = 'save' | 'like' | 'dislike' | 'open' | 'apply';

export interface Interaction {
  opportunityId: string;
  action: Action;
  at: string;
}

export interface Evidence {
  field: string;
  quote: string;
  url: string;
}

/** What an extractor returns for one posting. */
export interface Candidate {
  type: OppType;
  title: string;
  organizer: string;
  sourceUrl: string;
  actionUrl: string | null;
  format: Format | null;
  location: string | null;
  field: string | null;
  tags: string[];
  /** One or two sentences on what it is, written from the page. Absent on records from before descriptions, and on samples. */
  description?: string | null;
  eligibility: string | null;
  eligibleYears: ClassYear[] | null;
  deadline: string | null;
  /**
   * Where the deadline was read: "official" is the organizer's own pages, "listing" is another
   * public posting of the same opportunity (a job board, a directory, a school's page). Null with no deadline.
   */
  deadlineSource?: 'official' | 'listing' | null;
  startTime: string | null;
  image: string | null;
  /**
   * What the picture is, best first: the event's own, the organizer's logo, a free stock photo,
   * or an AI-generated illustration. Unset until the image finder has looked.
   */
  imageKind?: 'event' | 'logo' | 'stock' | 'generated' | null;
  /** The photographer and licence of a stock photo, or the label on a generated one. */
  imageCredit?: string | null;
  imageCreditUrl?: string | null;
  /** When pictures were last looked for. One that found none is looked for again a day later. */
  imageTriedAt?: string;
  /** The For You poster the presentation agent designed for it (poster.ts). Unset until designed. */
  poster?: Poster | null;
  /** When a poster was last asked for. One that failed is asked for again a day later. */
  posterTriedAt?: string;
  /**
   * The Feed tab's icon for a card whose picture is not a logo: an SVG the presentation agent drew
   * (as a data URL), in the style of the flyer when there is one. Unset until drawn.
   */
  icon?: string | null;
  iconTriedAt?: string;
  evidence: Evidence[];
}

/** A deadline found on a page other than the organizer's, with the words it was read from. */
export interface FoundDeadline {
  deadline: string;
  url: string;
  quote: string;
}

export interface ApplicationInfo {
  prompts: string[];
  materials: string[];
}

export interface Unknown {
  field: string;
  label: string;
}

/** A validated record, as stored and as shown on a card. */
export interface Opportunity extends Candidate {
  id: string;
  origin: Origin;
  fitExplanation: string;
  unknowns: Unknown[];
  foundAt: string;
  lastCheckedAt: string;
  /** Validator's fit score before the student's history is applied, 0 to 1: the match score / 100. */
  baseScore: number;
  /** The criteria reviewer's match score, with its breakdown. Absent on records from before match scores. */
  match?: Match;
  /** Search manager whose workers found it. */
  foundBy: string;
  alsoSeenAt: string[];
  application: ApplicationInfo | null;
}

export interface Brief {
  goal: string;
  hardCriteria: string[];
  preferences: string[];
  avoid: string[];
  interests: string[];
  year: ClassYear;
  location: string;
  remoteOk: boolean;
  /**
   * The student's custom notes, word for word. Highest priority: every agent that sees the brief
   * follows a note over any other line in it.
   */
  notes: string[];
  /** Roles and careers the student is aiming at, from the profile. */
  roles?: string[];
  /** Skills the student has, from the profile. */
  skills?: string[];
  /** The kinds of opportunity this search is for. */
  kinds?: OppType[];
}

/** The angle a search manager covers its category from. */
export type Lens = 'all' | 'field' | 'employer' | 'location' | 'source';

export interface Assignment {
  managerId: string;
  name: string;
  category: Category;
  /** The kind of opportunity this manager works on, and kinds it also covers. */
  kind?: OppType;
  also?: OppType[];
  lens: Lens;
  focus: string[];
  /** Worker jobs this manager may use. */
  budget: number;
  /** What the other managers on the same category cover. */
  others: string[];
}

export type NodeStatus = 'idle' | 'running' | 'done' | 'failed';

export interface AgentNode {
  id: string;
  level: 'master' | 'manager' | 'presentation';
  name: string;
  role: string;
  status: NodeStatus;
  detail: string;
}

/** guide-research and guide-review are the career discovery skill's researchers and validators. */
export type JobKind = 'scout' | 'extract' | 'application' | 'deadline' | 'image' | 'guide-research' | 'guide-review';

export interface Job {
  id: string;
  kind: JobKind;
  managerId: string;
  label: string;
  status: 'queued' | 'running' | 'done' | 'failed' | 'skipped';
  result: string | null;
  attempts: number;
}

/**
 * What one validation agent looks at. Every posting is reviewed once for each of these, by
 * separate agents, and is kept only if all of them keep it.
 */
export type ReviewFocus = 'criteria' | 'status';

export const REVIEWERS: { focus: ReviewFocus; name: string; checks: string }[] = [
  { focus: 'criteria', name: 'Criteria reviewer', checks: "meets the student's rules and is what they are looking for" },
  { focus: 'status', name: 'Status reviewer', checks: 'is real, still open, and its dates hold up on the official page' },
];

/** One validation agent's review of one posting. */
export interface Review {
  focus: ReviewFocus;
  reviewer: string;
  status: 'checking' | 'kept' | 'rejected';
  reason: string | null;
  fit: number | null;
  /** The criteria reviewer's match score. */
  match?: Match | null;
}

/** A posting under review: one entry per posting, with a review from every validation agent. */
export interface Validation {
  id: string;
  title: string;
  managerId: string;
  /** kept when the hard checks pass and the match is at or above the student's minimum. */
  status: 'checking' | 'kept' | 'rejected';
  reason: string | null;
  fit: number | null;
  match?: Match | null;
  /** Rejected only because the match was below the student's minimum; it passed the hard checks. */
  belowThreshold?: boolean;
  reviews: Review[];
}

export interface LogEvent {
  seq: number;
  at: string;
  agent: string;
  text: string;
  tone: 'info' | 'good' | 'bad';
}

/** fill: the agents started again on their own because the feed was short of its target. */
export type Trigger = 'manual' | 'profile' | 'feedback' | 'schedule' | 'first' | 'fill' | 'auto';

export interface RunSnapshot {
  id: string;
  number: number;
  trigger: Trigger;
  mode: 'simulated' | 'live';
  /** stopped: the student stopped it part way. */
  status: 'running' | 'complete' | 'failed' | 'stopped';
  startedAt: string;
  finishedAt: string | null;
  brief: Brief | null;
  agents: AgentNode[];
  assignments: Assignment[];
  jobs: Job[];
  validations: Validation[];
  log: LogEvent[];
  /**
   * rejected: dropped by a hard check (fake, closed, expired, no link). belowThreshold: passed them
   * but scored under the minimum match, which was `threshold` for this run.
   */
  stats: { jobs: number; skipped: number; candidates: number; merged: number; kept: number; rejected: number; added: number; belowThreshold?: number; threshold?: number; funnel?: RunFunnel };
  error: string | null;
}

export interface ReasonCount {
  reason: string;
  count: number;
}

/**
 * Where postings dropped between search and feed, stage by stage. Written when the worker fleet
 * finishes and completed once every review is in. Runs saved before it existed have none.
 */
export interface RunFunnel {
  /** Jobs the fleet started (scouts, readers and the rest). */
  jobs: number;
  scouts: { done: number; failed: number; skipped: number };
  /** Leads the scouts brought back, and how many another worker already had. */
  leads: number;
  duplicates: number;
  readers: { done: number; empty: number; failed: number; skipped: number; skippedReasons: ReasonCount[] };
  /** Readers' postings with no usable official link. */
  noLink: number;
  /** Postings turned down in an earlier run, not checked again. */
  alreadyRejected: number;
  /** Postings sent to the validation agents. */
  reviewed: number;
  rejected: number;
  rejectedReasons: ReasonCount[];
  /** Passed the hard checks but scored below the student's minimum match (`threshold`, a percent). */
  belowThreshold?: number;
  threshold?: number;
  /** Below the minimum in an earlier run and still below it now, so not reviewed again. */
  alreadyBelowThreshold?: number;
  /** Reviews that could not run (the posting is reviewed again next time). */
  unfinishedReviews: number;
  kept: number;
  /** New in the feed. */
  saved: number;
}

export interface ScoreParts {
  apply: number;
  save: number;
  like: number;
  open: number;
  dislike: number;
}

export interface FeedEntry {
  opportunity: Opportunity;
  score: number;
  parts: ScoreParts;
  /** How much the student's history pulls this card up (positive) or down (negative), -1 to 1. */
  affinity: number;
  reason: string;
  /** True when the student's custom notes asked for this. */
  fromNotes: boolean;
  reaction: 'like' | 'dislike' | null;
  saved: boolean;
  isNew: boolean;
}

export interface MemorySummary {
  likes: { feature: string; weight: number }[];
  dislikes: { feature: string; weight: number }[];
  /** Fields the student has disliked often enough that the agents should stop searching for them. */
  avoidFields: string[];
  counts: Record<Action, number>;
  /** Share of search manager slots each category earned from engagement. */
  categoryWeights: Record<Category, number>;
}

export type ApplicationStatus = 'interested' | 'to_apply' | 'applying' | 'applied';
export const APPLICATION_STATUSES: ApplicationStatus[] = ['interested', 'to_apply', 'applying', 'applied'];

export interface Reminder {
  /** ISO time the student should be reminded, or the day (YYYY-MM-DD) for a deadline that names only a day. */
  at: string;
  label: string;
}

/** One opportunity the student is tracking, with everything needed to apply. */
export interface Application {
  opportunityId: string;
  title: string;
  organizer: string;
  status: ApplicationStatus;
  updatedAt: string;
  deadline: string | null;
  /** Where the student submits. */
  actionUrl: string | null;
  prompts: string[];
  materials: string[];
  /** The student's draft answers, by prompt text. */
  drafts: Record<string, string>;
  /** Set automatically while the status is to_apply or applying. Empty otherwise. */
  reminders: Reminder[];
  /** True when reminders are wanted but the posting gives no deadline to hang them on. */
  needsDeadline: boolean;
  calendar: {
    /** synced: the deadline is on the student's Google Calendar. link: only the add-to-calendar link is available. */
    state: 'none' | 'link' | 'synced';
    eventId: string | null;
    htmlLink: string | null;
    addUrl: string | null;
    /** The deadline the Google Calendar event was made for, so a changed deadline moves the event. */
    syncedDeadline?: string | null;
    error: string | null;
  };
  /** True for one the student made themselves, with no posting behind it (its id starts "custom-"). */
  custom?: boolean;
  /** The application as the student writes it inside the app, one tab per part. */
  portal?: Portal;
}

// ---- the application portal: one application written inside the app, Common App style -------
// The dashboard has the same shapes in dashboard/src/lib/portal/types.ts; these are the source of truth.

export type PortalTabKind = 'question' | 'upload' | 'note';

/** A file the student attached. Only its name and size are kept with the account; the contents stay on their device. */
export interface PortalFile {
  id: string;
  name: string;
  size: number;
  type: string;
  addedAt: string;
}

/** One part of the application: a question to answer, something to upload, or the student's own note. */
export interface PortalTab {
  id: string;
  kind: PortalTabKind;
  /** Short name shown in the left bar. */
  title: string;
  /** question: the prompt as the organizer words it. upload: what to upload and any rules. note: empty. */
  prompt: string;
  /** A word limit when the organizer gives one. */
  wordLimit: number | null;
  /** The student's answer or note: plain text, paragraphs split by blank lines. */
  body: string;
  files: PortalFile[];
  /** Where the tab came from: the posting itself, the agents' search, or the student. */
  source: 'posting' | 'agents' | 'student';
  done: boolean;
  updatedAt: string;
}

export interface Portal {
  /** In the order the student arranged them. */
  tabs: PortalTab[];
  /** The agents' last look for this application's questions and uploads. */
  drafted: { at: string; found: boolean; note: string } | null;
}

/** Search job a manager hands to a scout. */
export interface ScoutSpec {
  label: string;
  query: string;
  lensValue: string;
  /** How many leads this scout may bring back: as many as its manager's readers can read. Default 4. */
  maxLeads?: number;
}

export interface Lead {
  title: string;
  url: string;
}

export interface Verdict {
  /**
   * Status review: false when the posting is fake, closed or gone. Criteria review: the match
   * score decides, so it is true unless an older reviewer turned the posting down outright.
   */
  keep: boolean;
  reason: string;
  /** 0 to 1. For a criteria review, the match score / 100. */
  fit: number;
  /** The criteria review's match score and breakdown. */
  match?: Match;
  record: Candidate;
}

// ---- the student's memory, as stored in the database ---------------------------------------
// Two sections make up one memory. The student writes the first and is the only one who changes
// it. The app writes the second from what the student does and what the agents find. The agents
// read both before every search, and where they disagree the student's section wins.

/** One search a scout ran, and what it led to. */
export interface SearchRecord {
  query: string;
  label: string;
  category: Category;
  manager: string;
  at: string;
  run: number;
  leads: Lead[];
}

/** The outline of one finished run. */
export interface RunRecord {
  number: number;
  trigger: Trigger;
  status: RunSnapshot['status'];
  startedAt: string;
  finishedAt: string | null;
  stats: RunSnapshot['stats'];
}

/** Section 1: what the student told the app. They can edit all of it. */
export interface ProfileMemory {
  profile: Profile;
  /** The uploaded résumé; the file itself is kept as base64 text. */
  resume: { name: string; type: string; size: number; uploadedAt: string; text: string | null; bytes: string } | null;
  reminderDays: number[];
  scheduleSeconds: number;
  /** The one Google Sheet linked for Saved and Applications; their own file, so it sits with what they set. */
  sheet?: LinkedSheet | null;
  /**
   * The student's lasting Google connection (Calendar, Sheets): a refresh token the backend trades
   * for access when it needs it. Never sent to a page.
   */
  google?: {
    refreshToken: string;
    services: ('calendar' | 'sheets')[];
    connectedAt: string;
    allCalendars?: boolean;
    /** The Google account's address, read from Google's sign-in reply. Shown in Settings. */
    email?: string | null;
  } | null;
  /** The last time the deadlines were written to Google Calendar, and what Google refused then. */
  calendarSync?: CalendarSync | null;
  /** Models per agent group and minimums per kind, set on the Agents page. */
  agentSettings?: AgentSettings;
}

export interface LinkedSheet {
  spreadsheetId: string;
  url: string;
  syncedAt: string;
  /** The spreadsheet's name in Drive, when known. */
  title?: string | null;
  /** The tab name stored with the link. Older sheets stored "Saved" or "Applications"; both tabs are written either way. */
  tab?: string;
}

export interface CalendarSync {
  at: string;
  added: number;
  removed: number;
  errors: string[];
}

/** Section 2: what the app learned. The student does not edit it. */
export interface LearnedMemory {
  /** Automode times already run, so a restart does not run them again. */
  autoDone?: string[];
  /** Every save, like, dislike, open and apply, in order. */
  interactions: Interaction[];
  /** Every posting the agents found and kept, with the reason shown on its card. */
  opportunities: Opportunity[];
  reasons: Record<string, string>;
  /** Postings the validation agents turned down, so they are not checked again. */
  rejected: { url: string; reason: string }[];
  rejectedUrls: string[];
  /**
   * Postings that passed the hard checks but scored below the minimum match. One still below the
   * minimum is not reviewed again; lowering the minimum lets it back in. Newest last.
   */
  lowMatch?: { url: string; title: string; score: number; at: string }[];
  /** Searches already run, newest last. */
  searches: SearchRecord[];
  /** Postings read but not yet decided by the validation agents when the memory was saved. */
  pending?: PendingPosting[];
  runs: RunRecord[];
  /**
   * The full latest run, so a restart can show it again. Memories saved before this field
   * have only the outlines in `runs`.
   */
  lastRun?: RunSnapshot | null;
  applications: Application[];
  runCount: number;
}

export interface StudentMemory {
  version: 1;
  updatedAt: string;
  profile: ProfileMemory;
  learned: LearnedMemory;
}

/** A posting a reader brought back, stored before the validation agents have decided on it. */
export interface PendingPosting {
  key: string;
  candidate: Candidate;
  managerId: string;
  alsoSeenAt: string[];
  foundAt: string;
}

export interface AutoMode {
  on: boolean;
  /** Local clock times, "HH:MM", one per run. */
  times: string[];
  /** The student's time zone, from their computer. */
  timeZone: string;
  /** When Automode was last turned on; times before it do not run. */
  since: string | null;
}

/** The agent groups a student can pick a model for. */
export type AgentGroup = 'master' | 'managers' | 'workers' | 'validators' | 'presentation' | 'helpers';
export const AGENT_GROUPS: AgentGroup[] = ['master', 'managers', 'workers', 'validators', 'presentation', 'helpers'];

/**
 * The student's settings for their agents: which Grok model each group runs on (applied while the
 * agents run on Grok), and how many of a kind of opportunity a search must find before it stops.
 */
export interface AgentSettings {
  models: Partial<Record<AgentGroup, string>>;
  /** Per kind, and "any": a total across every kind being searched for, in any mix. */
  minimums: Partial<Record<OppType | 'any', number>>;
  /** The kinds searches cover; empty means what the profile asks for. */
  kinds?: OppType[];
  /** Automode: searches on their own at these local times every day, while BearRok is open. */
  auto?: AutoMode;
}
