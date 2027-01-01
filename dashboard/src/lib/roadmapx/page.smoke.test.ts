// Renders the Roadmap page on the server for a goal outside technology, so a missing piece of
// data for the newer fields shows up in `vitest` without a browser.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../auth/AuthProvider.tsx';
import { careerPaths } from '../../data/sample.ts';
import { RoadmapList as Roadmap } from '../../pages/RoadmapList.tsx';
import { LiveProvider } from '../../state/live.tsx';
import { StoreProvider } from '../../state/StoreProvider.tsx';
import type { useAiRoadmap } from '../../state/aiRoadmap.ts';
import type { AiAnswer } from './ai.ts';

/** What the writer has given the page. Nothing yet, unless a test says otherwise. */
const nothing: ReturnType<typeof useAiRoadmap> = { status: 'writing', answer: null, rewrite: () => {} };
let written = nothing;
vi.mock('../../state/aiRoadmap.ts', () => ({ useAiRoadmap: () => written }));

const render = () =>
  renderToString(
    createElement(
      MemoryRouter,
      null,
      createElement(AuthProvider, null, createElement(StoreProvider, null, createElement(LiveProvider, null, createElement(Roadmap)))),
    ),
  );

// The store saves under a versioned key that is not exported, so match it by its prefix.
function stubGoal(goalId: string) {
  const data = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (key: string) => data.get(key) ?? (key.startsWith('bearrok.dashboard') ? JSON.stringify({ goalId }) : null),
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

afterEach(() => {
  written = nothing;
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

// Importing a page pulls in the app shell. That render takes about seven seconds here, past Vitest's five-second default.
describe('Roadmap page', { timeout: 20_000 }, () => {
  it('opens the goal picker on the field of the current goal and lists only that field’s goals', () => {
    stubGoal('path-health');
    const html = render();
    expect(html).toContain('Clinical internship, summer 2027');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Science, engineering and health/);
    expect(html).toContain('Healthcare and pre-med');
    expect(html).toContain('Mechanical and aerospace engineering');
    expect(html).not.toContain('>Software engineering<');
  });

  it('renders every goal without a missing value', () => {
    for (const path of careerPaths) {
      stubGoal(path.id);
      const html = render();
      expect(html, path.id).not.toMatch(/undefined|NaN/);
    }
  });
});

describe('Roadmap journey page', { timeout: 20_000 }, () => {
  it('renders the 3D journey for every goal without a missing value', async () => {
    const { Roadmap: Journey } = await import('../../pages/Roadmap.tsx');
    for (const path of careerPaths) {
      stubGoal(path.id);
      const html = renderToString(
        createElement(MemoryRouter, null, createElement(AuthProvider, null, createElement(StoreProvider, null, createElement(LiveProvider, null, createElement(Journey))))),
      );
      expect(html, path.id).not.toMatch(/undefined|NaN/);
      expect(html, path.id).toContain('rm3-opt');
      expect(html, path.id).toContain('How people got in');
      expect(html, path.id).toContain('Recommended');
      expect(html, path.id).toContain(path.title);
    }
  });

  it('calls the roadmap a draft only when it is one', async () => {
    const { Roadmap: Journey } = await import('../../pages/Roadmap.tsx');
    const answer: AiAnswer = {
      writer: 'cli',
      citations: [],
      roadmap: {
        summary: 'Start with one hospital shift.',
        fit: { score: 40, met: [], missing: [] },
        phases: [{ title: 'Experience', window: '', steps: [{ title: 'Volunteer on a ward', detail: 'One shift a week.', kind: 'join', source: 'people', hours: 4, skills: [], strength: null, why: '', resources: [] }] }],
        howPeopleGotIn: [],
      },
    };
    const page = (status: typeof written.status, kept: AiAnswer | null) => {
      written = { ...nothing, status, answer: kept };
      stubGoal('path-health');
      return renderToString(
        createElement(MemoryRouter, null, createElement(AuthProvider, null, createElement(StoreProvider, null, createElement(LiveProvider, null, createElement(Journey))))),
      );
    };
    for (const [status, said] of [['failed', 'The writer could not finish this one.'], ['off', 'Grok is not connected.']] as const) {
      expect(page(status, null)).toContain(`${said} This is a draft by fixed rules.`);
      const html = page(status, answer);
      expect(html).toContain(`${said} This is the last one written for you.`);
      expect(html).toContain('Volunteer on a ward');
    }
  });
});
