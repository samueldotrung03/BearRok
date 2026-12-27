import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AiCounter, DEFAULT_AUTOMATIC_CAP, aiCounter, configureAiCounter } from '../src/ai/counter.ts';
import { currentOrigin, withOrigin } from '../src/ai/origin.ts';

const la = () => 'America/Los_Angeles';
const noon = () => new Date('2026-12-26T18:00:00Z');

const tempFile = (t: { after: (fn: () => void) => void }) => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-counter-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'nested', 'ai-usage.json');
};

test('ai counter: counts by origin and purpose', () => {
  const c = new AiCounter(null, noon, la);
  c.record('automatic', 'scout'); c.record('by-hand', 'draft'); c.record('automatic', 'scout');
  assert.deepEqual(c.today(), { day: '2026-12-26', automatic: 2, byHand: 1, byPurpose: { scout: 2, draft: 1 } });
});

test('ai counter: a call belongs to the local day it was made, and the cap resets once', () => {
  let now = new Date('2026-12-27T07:59:00Z'); // 23:59 on the 26th in Los Angeles
  const c = new AiCounter(null, () => now, la);
  c.setCap(1); c.record('automatic', 'scout');
  assert.equal(c.capReached(), true);
  now = new Date('2026-12-27T08:01:00Z');
  assert.equal(c.capReached(), false);
  assert.equal(c.today().day, '2026-12-27');
  c.record('automatic', 'scout');
  assert.equal(c.capReached(), true);
});

test('ai counter: a time zone change that moves the day neither loses nor doubles a call', () => {
  let tz = 'America/Los_Angeles'; // 06:00Z is still the 26th here
  const c = new AiCounter(null, () => new Date('2026-12-27T06:00:00Z'), () => tz);
  c.record('automatic', 'scout'); tz = 'America/New_York'; c.record('automatic', 'scout'); // and the 27th here
  assert.deepEqual([c.today().day, c.today().automatic], ['2026-12-27', 1]);
  tz = 'America/Los_Angeles';
  assert.deepEqual([c.today().day, c.today().automatic], ['2026-12-26', 1]);
});

test('ai counter: survives a restart and is written 0600', (t) => {
  const file = tempFile(t);
  const first = new AiCounter(file, noon, la);
  first.setCap(7);
  first.record('automatic', 'scout');

  const second = new AiCounter(file, noon, la);
  assert.equal(second.cap(), 7);
  assert.deepEqual(second.today(), { day: '2026-12-26', automatic: 1, byHand: 0, byPurpose: { scout: 1 } });
  assert.equal(statSync(file).mode & 0o777, 0o600);
});

test('ai counter: keeps the newest 14 days', (t) => {
  const file = tempFile(t);
  let now = noon();
  const c = new AiCounter(file, () => now, la);
  for (let i = 0; i < 16; i++) {
    now = new Date(noon().getTime() + i * 86_400_000);
    c.record('automatic', 'scout');
  }
  const { days } = JSON.parse(readFileSync(file, 'utf8')) as { days: { day: string }[] };
  assert.equal(days.length, 14);
  assert.deepEqual([days[0]?.day, days.at(-1)?.day], ['2026-12-28', '2027-01-10']);
});

test('ai counter: an unreadable file starts from nothing', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-counter-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'ai-usage.json');
  writeFileSync(file, 'not json');
  const log = t.mock.method(console, 'error', () => {});
  const c = new AiCounter(file, noon, la);
  assert.equal(c.cap(), DEFAULT_AUTOMATIC_CAP);
  assert.equal(c.today().automatic, 0);
  assert.equal(log.mock.callCount(), 1);
});

test('ai counter: a failed save keeps the count and lets the call go on', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ai-counter-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const blocker = join(dir, 'a-file');
  writeFileSync(blocker, '');
  const log = t.mock.method(console, 'error', () => {});
  const c = new AiCounter(join(blocker, 'ai-usage.json'), noon, la); // its folder cannot be made
  c.record('automatic', 'scout');
  assert.equal(c.today().automatic, 1);
  assert.ok(log.mock.callCount() >= 1);
  assert.throws(() => c.setCap(3));
});

test('ai counter: the cap is a whole number from 1 to 5000', () => {
  const c = new AiCounter(null, noon, la);
  assert.equal(c.cap(), 150);
  for (const bad of [0, 5001, 1.5, -1, Number.NaN]) assert.throws(() => c.setCap(bad), RangeError);
  assert.equal(c.cap(), 150);
  c.setCap(5000);
  assert.equal(c.cap(), 5000);
});

test('ai counter: by-hand calls never reach the cap', () => {
  const c = new AiCounter(null, noon, la);
  c.setCap(1);
  for (let i = 0; i < 5; i++) c.record('by-hand', 'draft');
  assert.equal(c.capReached(), false);
});

test('ai counter: the shared counter can be replaced', () => {
  aiCounter().record('by-hand', 'draft');
  assert.equal(aiCounter().today().byHand, 1);
  const next = new AiCounter(null, noon, la);
  configureAiCounter(next);
  assert.equal(aiCounter(), next);
});

test('ai origin: nested withOrigin uses the inner value', async () => {
  assert.equal(currentOrigin(), undefined);
  await withOrigin('by-hand', async () => {
    await withOrigin('automatic', async () => {
      await Promise.resolve();
      assert.equal(currentOrigin(), 'automatic');
    });
    assert.equal(currentOrigin(), 'by-hand');
  });
  assert.equal(currentOrigin(), undefined);
});
