// Today's model calls and the daily limit on the ones the app makes on its own: the backend's
// GET and PUT /api/ai/usage, and the words the dashboard says about them.

export type AiUsage = { automatic: number; byHand: number; cap: number; capReached: boolean };

/** How many model calls one search takes: an estimate until it is measured. */
export const CALLS_PER_SEARCH = 50;

/** The same limits the backend accepts. */
export const CAP_RANGE = { min: 1, max: 5000 } as const;
export const CAP_PROBLEM = `The daily limit must be a whole number from ${CAP_RANGE.min} to ${CAP_RANGE.max}.`;
const NOT_SAVED = 'The limit was not saved. Check that the agent backend is running, then try again.';

export function usageLine(u: AiUsage): string {
  if (u.capReached) return `Automatic AI use has reached today's limit of ${u.cap}. Searches you start yourself still run.`;
  return `Automatic today: ${u.automatic} of ${u.cap}. Started by you: ${u.byHand}.`;
}

export function searchesPerDay(cap: number, callsPerSearch: number): number {
  return Math.max(0, Math.floor(cap / callsPerSearch));
}

export function searchesHint(cap: number): string {
  const searches = searchesPerDay(cap, CALLS_PER_SEARCH);
  if (searches === 0) return 'Less than one search a day';
  return `About ${searches} ${searches === 1 ? 'search' : 'searches'} a day`;
}

/** The number typed into the limit field, or null when the backend would refuse it. */
export function parseCap(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const cap = Number(text.trim());
  return cap >= CAP_RANGE.min && cap <= CAP_RANGE.max ? cap : null;
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const isAiUsage = (body: unknown): body is AiUsage => {
  const u = body as Partial<AiUsage> | null;
  return typeof u?.automatic === 'number' && typeof u.byHand === 'number' && typeof u.cap === 'number' && typeof u.capReached === 'boolean';
};

/** Null when the backend is not there or has no count to give. */
export async function loadAiUsage(apiUrl: string, fetcher: Fetcher = fetch): Promise<AiUsage | null> {
  try {
    const res = await fetcher(`${apiUrl}/api/ai/usage`, undefined);
    const body: unknown = await res.json();
    return res.ok && isAiUsage(body) ? body : null;
  } catch {
    return null;
  }
}

export async function saveAiCap(apiUrl: string, cap: number, fetcher: Fetcher = fetch): Promise<{ usage: AiUsage } | { error: string }> {
  try {
    const res = await fetcher(`${apiUrl}/api/ai/usage`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cap }) });
    const body = (await res.json()) as { error?: string };
    if (res.ok && isAiUsage(body)) return { usage: body };
    // Only a refused number has a sentence written for the student.
    return { error: res.status === 400 && body.error ? body.error : NOT_SAVED };
  } catch {
    return { error: NOT_SAVED };
  }
}
