// How many model calls were made on each local day, and the daily cap on automatic ones.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { localDay } from '../agents/autoMode.ts';
import { DAILY_CAP_MESSAGE, RunLimitError } from '../quota.ts';
import { currentOrigin, type AiOrigin } from './origin.ts';

export interface DayCount {
  day: string;
  automatic: number;
  byHand: number;
  byPurpose: Record<string, number>;
}

export const DEFAULT_AUTOMATIC_CAP = 150;
const MAX_CAP = 5000;
const DAYS_KEPT = 14;

const validCap = (cap: unknown): cap is number => Number.isInteger(cap) && (cap as number) >= 1 && (cap as number) <= MAX_CAP;

export class AiCounter {
  private file: string | null;
  private now: () => Date;
  private timeZone: () => string;
  private limit = DEFAULT_AUTOMATIC_CAP;
  private days: DayCount[] = [];

  /** With no file the counts live in memory only. */
  constructor(
    file: string | null,
    now: () => Date = () => new Date(),
    timeZone: () => string = () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  ) {
    this.file = file;
    this.now = now;
    this.timeZone = timeZone;
    this.load();
  }

  record(origin: AiOrigin, purpose: string): void {
    const count = this.today();
    if (origin === 'automatic') count.automatic++;
    else count.byHand++;
    count.byPurpose[purpose] = (count.byPurpose[purpose] ?? 0) + 1;
    this.days = [...this.days.filter((d) => d.day !== count.day), count]
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(-DAYS_KEPT);
    try {
      this.save();
    } catch (e) {
      // The call being counted still goes ahead; the count stays right until the app closes.
      console.error(`could not save AI usage ${this.file}: ${e instanceof Error ? e.message : e}`);
    }
  }

  /** A copy of today's counts, where today is the local day right now. */
  today(): DayCount {
    const day = localDay(this.now(), this.timeZone());
    const found = this.days.find((d) => d.day === day);
    return found ? { ...found, byPurpose: { ...found.byPurpose } } : { day, automatic: 0, byHand: 0, byPurpose: {} };
  }

  cap(): number {
    return this.limit;
  }

  setCap(cap: number): void {
    if (!validCap(cap)) throw new RangeError(`the daily cap must be a whole number from 1 to ${MAX_CAP}`);
    this.limit = cap;
    this.save();
  }

  capReached(): boolean {
    return this.today().automatic >= this.limit;
  }

  private load() {
    if (!this.file) return;
    try {
      if (!existsSync(this.file)) return;
      const saved = JSON.parse(readFileSync(this.file, 'utf8')) as { cap?: unknown; days?: unknown };
      if (validCap(saved.cap)) this.limit = saved.cap;
      if (Array.isArray(saved.days)) this.days = saved.days as DayCount[];
    } catch (e) {
      // A damaged file is not fatal: counting starts again, and the next call rewrites it.
      console.error(`could not read AI usage ${this.file}: ${e instanceof Error ? e.message : e}`);
    }
  }

  private save() {
    if (!this.file) return;
    const tmp = `${this.file}.tmp`;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(tmp, JSON.stringify({ cap: this.limit, days: this.days }));
    // The mode option of writeFileSync is skipped for a leftover file and narrowed by the umask.
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.file);
  }
}

let shared = new AiCounter(null);

/** The counter every model call reports to. */
export const aiCounter = (): AiCounter => shared;

export const configureAiCounter = (counter: AiCounter): void => {
  shared = counter;
};

/**
 * Count one model call, about to be made, under the origin of the work it is part of. Work the app
 * started on its own is refused once today's cap is reached.
 */
export function countAi(purpose: string): void {
  let origin = currentOrigin();
  if (!origin) {
    // Under tests a missing tag is a bug in the code that started the work. In the app it is
    // counted as automatic, the side the daily cap protects.
    if (process.env.NODE_TEST_CONTEXT) throw new Error(`AI call without an origin: ${purpose}`);
    origin = 'automatic';
  }
  if (origin === 'automatic' && shared.capReached()) throw new RunLimitError('daily cap', DAILY_CAP_MESSAGE);
  shared.record(origin, purpose);
}
