// Rules the atelier restyle broke once: theme-aware contrast, window placement and clipping.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(process.cwd(), 'src');
const read = (path: string) => readFileSync(join(src, path), 'utf8');
const theme = read('styles/theme.css');

function token(name: string, dark: boolean): string {
  const block = dark ? theme.slice(theme.indexOf(":root[data-theme='dark'] {")) : theme;
  const value = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`).exec(block)?.[1];
  if (!value) throw new Error(`no --${name}`);
  return value;
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('atelier styles', () => {
  it.each([false, true])('keeps labels readable on sepia and lapis (dark: %s)', (dark) => {
    expect(contrast(token('on-sepia', dark), token('sepia', dark))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('on-brand', dark), token('lapis', dark))).toBeGreaterThanOrEqual(4.5);
  });

  it('uses the matching label colour on every sepia badge and lapis hover', () => {
    const files = ['components/OpportunityCard.tsx', 'components/feed/ReelCaption.tsx'].map(read).join('\n');
    expect(files).not.toMatch(/bg-sepia[^'"`]*text-on-photo/);
    expect(files).not.toMatch(/hover:bg-brand[^'"`]*hover:text-white/);
  });

  it("follows the app's own theme in dark: classes, not the system's", () => {
    expect(read('index.css')).toMatch(/@custom-variant dark \(&:where\(\[data-theme='dark'\]/);
  });

  it('never overrides where the kit places a dialog', () => {
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && !f.includes('liquid-glass'));
    const moved = files.filter((f) => /<GlassDialogContent\b[^>]*className="[^"]*\b(relative|absolute|static|sticky)\b/.test(read(f)));
    expect(moved).toEqual([]);
  });

  it('keeps a calendar column no wider than the window, however long a line inside it is', () => {
    expect(read('styles/calendar.css')).toMatch(/\.cx-main,\s*\.cx-aside \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  });

  it('lets a tall month scroll inside the calendar frame', () => {
    expect(read('styles/calendar.css')).toMatch(/\.cx-view-box > \.cx-month-wrap[^{]*\{[^}]*overflow-y: auto/);
  });

  it('gives a calendar title its own lines, so the kind word cannot use them up', () => {
    const css = read('styles/calendar.css');
    expect(css).toMatch(/:is\(\.cal-pill, \.cx-ghost-pill, \.cx-tg-chip, \.cx-tg-event\) > \.cx-kind \{[^}]*white-space: nowrap/);
    expect(css).toMatch(/\n\.cx-name \{[^}]*-webkit-line-clamp: 2/);
    for (const file of ['MonthGrid', 'TimeGrid']) {
      const source = read(`components/calendar/${file}.tsx`);
      // Every all-day chip and month pill puts its title in .cx-name, right after the kind.
      const bare = source.match(/className="cx-kind">.*<\/span>\s*\{(item\.title|hoursLabel)/g);
      expect(bare, file).toBeNull();
      expect(source).toContain('<span className="cx-name">');
    }
  });

  it('drops the word Today, not half of it, from a month cell too narrow for it', () => {
    expect(read('styles/calendar-base.css')).toMatch(/\n\.cal-cell \{[^}]*container: cal-cell \/ inline-size/);
    expect(read('styles/calendar.css')).toMatch(/@container cal-cell \(max-width: \d+px\) \{\s*\.cx-today-word \{\s*display: none/);
  });

  it.each(['.poster-kicker', '.poster-stats dd', '.poster-chips li'])('breaks a long word in %s instead of cutting it off', (selector) => {
    const css = read('styles/poster.css');
    const rule = css.slice(css.indexOf(`\n${selector} {`)).split('}')[0];
    expect(rule).toContain('overflow-wrap: anywhere');
  });

  it('keeps room for a short date beside a long stat', () => {
    expect(read('styles/poster.css')).toMatch(/\n\.poster-stats div \{[^}]*min-width: 14cqw/);
  });
});
