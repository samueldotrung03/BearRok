import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialState } from '../data/sample.ts';
import { roadmapRequest } from '../lib/roadmapx/ai.ts';
import { useAiRoadmap } from './aiRoadmap.ts';

vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ status: 'signedIn', getToken: async () => 'token' }) }));

const nursing = roadmapRequest(initialState, 'Nursing', null, []);
const design = roadmapRequest(initialState, 'Design', null, []);

let asked: { goal: string; fresh?: boolean }[];
/** What the writer answers with; 0 is a backend that cannot be reached. */
let status: number;
/** Set to make the writer take its time. */
let ready: Promise<void> | undefined;

/** Runs the hook in React's own renderer, over a page that shows nothing. */
function open() {
  const root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { nodeType: 9, addEventListener() {}, defaultView: null } } as unknown as Element);
  const seen: { now?: ReturnType<typeof useAiRoadmap> } = {};
  function Page({ request }: { request: typeof nursing }) {
    seen.now = useAiRoadmap(request);
    return null;
  }
  return {
    look: (request: typeof nursing) => act(async () => root.render(createElement(Page, { request }))),
    rewrite: () => act(async () => seen.now!.rewrite()),
    summary: () => seen.now!.answer?.roadmap.summary,
    status: () => seen.now!.status,
  };
}

beforeEach(() => {
  asked = [];
  status = 200;
  ready = undefined;
  const data = new Map<string, string>();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {} });
  vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) });
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    asked.push(JSON.parse(String(init.body)) as (typeof asked)[number]);
    const roadmap = { summary: `answer ${asked.length}`, phases: [{ steps: [{}] }] };
    await ready;
    if (status === 0) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify({ roadmap, citations: [], writer: 'cli' }), { status });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('the written roadmap', () => {
  it('asks once, and again with "fresh" when the student wants it rewritten', async () => {
    const page = open();
    await page.look(nursing);
    expect(page.summary()).toBe('answer 1');
    expect(asked[0]!.fresh).toBeFalsy();
    await page.rewrite();
    expect(page.summary()).toBe('answer 2');
    expect(asked[1]).toMatchObject({ goal: 'Nursing', fresh: true });
    await page.rewrite();
    expect(page.summary()).toBe('answer 3');

    // The rewrite is the one kept for the next visit.
    const later = open();
    await later.look(nursing);
    expect(later.summary()).toBe('answer 3');
    expect(asked).toHaveLength(3);
  });

  it('gives a page opened during a rewrite the new answer, with no call of its own', async () => {
    const page = open();
    await page.look(nursing);
    let finish = () => {};
    ready = new Promise((resolve) => (finish = resolve));
    await page.rewrite();
    const other = open();
    await other.look(nursing);
    expect(other.status()).toBe('writing');
    await act(async () => finish());
    expect([page.summary(), other.summary()]).toEqual(['answer 2', 'answer 2']);
    expect(asked).toHaveLength(2);
  });

  it('rewrites only the roadmap on screen', async () => {
    const page = open();
    await page.look(nursing);
    await page.rewrite();
    await page.look(design);
    expect(asked[2]!.goal).toBe('Design');
    expect(asked[2]!.fresh).toBeFalsy();
    await page.look(nursing);
    expect(page.summary()).toBe('answer 2');
    await page.look(design);
    expect(page.summary()).toBe('answer 3');
    expect(asked).toHaveLength(3);
  });

  it.each([
    [502, 'failed'],
    [0, 'off'],
  ])('keeps the roadmap on screen when a rewrite ends in a %i', async (code, shown) => {
    const page = open();
    await page.look(nursing);
    status = code;
    await page.rewrite();
    expect(asked).toHaveLength(2);
    expect([page.status(), page.summary()]).toEqual([shown, 'answer 1']);

    const later = open();
    await later.look(nursing);
    expect([later.status(), later.summary()]).toEqual(['ready', 'answer 1']);
  });

  it.each([
    [503, 'off'],
    [400, 'failed'],
    [401, 'failed'],
    [500, 'failed'],
    [502, 'failed'],
  ])('says after a %i that the writer is "%s"', async (code, shown) => {
    status = code;
    const page = open();
    await page.look(nursing);
    expect(page.status()).toBe(shown);
  });
});
