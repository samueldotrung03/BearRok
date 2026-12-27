import { describe, expect, it, vi } from 'vitest';
import { CALLS_PER_SEARCH, loadAiUsage, parseCap, saveAiCap, searchesHint, searchesPerDay, usageLine } from './aiUsage';

const usage = { automatic: 40, byHand: 6, cap: 150, capReached: false };
const answer = (status: number, body: unknown) => vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));

describe('usageLine', () => {
  it('says how much was automatic, the limit, and what the student started', () => {
    expect(usageLine(usage)).toBe('Automatic today: 40 of 150. Started by you: 6.');
  });

  it('says the limit is reached and that searches by hand still run', () => {
    expect(usageLine({ ...usage, automatic: 150, capReached: true })).toBe("Automatic AI use has reached today's limit of 150. Searches you start yourself still run.");
  });

  it('shows zeros before any call', () => {
    expect(usageLine({ automatic: 0, byHand: 0, cap: 150, capReached: false })).toBe('Automatic today: 0 of 150. Started by you: 0.');
  });
});

describe('searchesPerDay', () => {
  it('counts only whole searches', () => {
    expect(searchesPerDay(150, 50)).toBe(3);
    expect(searchesPerDay(149, 50)).toBe(2);
  });

  it('is zero when the limit is below one search, and never negative', () => {
    expect(searchesPerDay(49, 50)).toBe(0);
    expect(searchesPerDay(-10, 50)).toBe(0);
  });

  it('assumes 50 calls a search until it is measured', () => {
    expect(CALLS_PER_SEARCH).toBe(50);
  });
});

describe('searchesHint', () => {
  it('words the number of searches a limit allows', () => {
    expect(searchesHint(150)).toBe('About 3 searches a day');
    expect(searchesHint(50)).toBe('About 1 search a day');
    expect(searchesHint(10)).toBe('Less than one search a day');
  });
});

describe('parseCap', () => {
  it('accepts a whole number from 1 to 5000 and nothing else', () => {
    expect(parseCap('1')).toBe(1);
    expect(parseCap(' 5000 ')).toBe(5000);
    for (const text of ['', ' ', '0', '5001', '1.5', '-3', '1e3', 'many']) expect(parseCap(text)).toBeNull();
  });
});

describe('loadAiUsage', () => {
  it("reads today's counts from the backend", async () => {
    const fetcher = answer(200, { day: '2026-12-26', byPurpose: {}, ...usage });
    await expect(loadAiUsage('http://backend', fetcher)).resolves.toMatchObject(usage);
    expect(fetcher).toHaveBeenCalledWith('http://backend/api/ai/usage', undefined);
  });

  it('is null when the backend cannot give the counts', async () => {
    await expect(loadAiUsage('', answer(404, { error: 'not found' }))).resolves.toBeNull();
    await expect(loadAiUsage('', answer(200, { something: 'else' }))).resolves.toBeNull();
    await expect(loadAiUsage('', async () => Promise.reject(new TypeError('offline')))).resolves.toBeNull();
  });
});

describe('saveAiCap', () => {
  it('sends the new limit and returns the counts the backend answers with', async () => {
    const fetcher = answer(200, { ...usage, cap: 200 });
    await expect(saveAiCap('http://backend', 200, fetcher)).resolves.toEqual({ usage: { ...usage, cap: 200 } });
    expect(fetcher).toHaveBeenCalledWith('http://backend/api/ai/usage', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{"cap":200}' });
  });

  it("passes on the backend's own sentence when it refuses", async () => {
    const error = 'The daily limit must be a whole number from 1 to 5000.';
    await expect(saveAiCap('', 9000, answer(400, { error }))).resolves.toEqual({ error });
  });

  it('says the limit was not saved when the backend cannot be reached', async () => {
    const unsaved = { error: 'The limit was not saved. Check that the agent backend is running, then try again.' };
    await expect(saveAiCap('', 10, async () => Promise.reject(new TypeError('offline')))).resolves.toEqual(unsaved);
    await expect(saveAiCap('', 10, answer(500, {}))).resolves.toEqual(unsaved);
  });
});
