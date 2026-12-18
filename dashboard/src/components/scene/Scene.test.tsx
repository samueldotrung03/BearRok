import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
// Imported through the '@/' alias on purpose, so a broken alias fails here.
import { Scene } from '@/components/scene/Scene.tsx';

describe('Scene', () => {
  it('renders the stage, light and grain, hidden from assistive tech', () => {
    const html = renderToStaticMarkup(createElement(Scene));
    expect(html).toContain('class="scene"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('scene-stage');
    expect(html).toContain('scene-light');
    expect(html).toContain('scene-grain');
    expect(html).not.toContain('scene-scrim');
  });

  it('adds the scrim only when asked', () => {
    expect(renderToStaticMarkup(createElement(Scene, { scrim: true }))).toContain('scene-scrim');
  });
});
