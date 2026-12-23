// Design gate for the dashboard. Prints each rule as "passed" or "failed".
// Exits 0 only when every rule passes.
//
// Colour literals (hex, rgb/hsl/oklch functions, and the words white/black in CSS)
// are allowed in token files, content files (design-content.json) and the
// not-yet-converted list (design-pending.json). The liquid glass kit is vendor
// code: it is checksummed, never edited, and not scanned for colours.
// Font sizes under 11px are checked in app CSS and TSX, including content files.
// Pending files stay skipped. Container and viewport units are measured at 390px.
// A clamp() with a fixed lower bound under 11px fails even when the 390px value is larger.
// Later tasks delete their own paths from design-pending.json when they convert them.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const dashboard = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(dashboard, 'src');
const kitDir = join(srcDir, 'components/liquid-glass');
// Read for contrast. Colour literals inside an @theme block or a bare :root token
// block are the tokens themselves; the rest of these files is still scanned.
const themeSources = ['src/index.css', 'src/styles/theme.css'];

const failed = [];

function rule(name, ok, detail = '') {
  const extra = detail ? ` — ${detail}` : '';
  console.log(`${name}: ${ok ? 'passed' : 'failed'}${extra}`);
  if (!ok) failed.push(name);
}

function read(path) {
  return readFileSync(path, 'utf8');
}

function rel(path) {
  return relative(dashboard, path).split('\\').join('/');
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === '.DS_Store') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

function gitBlobSha1(buf) {
  const hash = createHash('sha1');
  hash.update(`blob ${buf.length}\0`);
  hash.update(buf);
  return hash.digest('hex');
}

function checkKit() {
  const recorded = JSON.parse(read(join(dashboard, 'scripts/kit-checksums.json')));
  const expect = recorded.files ?? {};
  const found = new Map();
  for (const path of walk(kitDir)) {
    const key = rel(path);
    found.set(key, gitBlobSha1(readFileSync(path)));
  }
  const problems = [];
  for (const [key, sum] of Object.entries(expect)) {
    if (!found.has(key)) problems.push(`missing ${key}`);
    else if (found.get(key) !== sum) problems.push(`changed ${key}`);
  }
  for (const key of found.keys()) {
    if (!(key in expect)) problems.push(`unexpected ${key}`);
  }
  rule('kit checksums', problems.length === 0, problems.slice(0, 8).join('; '));
}

function lin(channel) {
  const x = channel / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function luminance(color) {
  return 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
}

function composite(fg, bg) {
  const a = fg.a ?? 1;
  if (a >= 0.999) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1,
  };
}

function contrast(fg, bg) {
  const over = composite(fg, bg);
  const a = luminance(over);
  const b = luminance(bg);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

function parseColor(input) {
  if (!input) return null;
  const s = input.trim().toLowerCase();
  const hex = s.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return {
      r: Number.parseInt(h.slice(0, 2), 16),
      g: Number.parseInt(h.slice(2, 4), 16),
      b: Number.parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? Number.parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  const rgb = s.match(/^rgba?\(\s*([0-9.]+)\s*[, ]\s*([0-9.]+)\s*[, ]\s*([0-9.]+)(?:\s*[/ ,]\s*([0-9.]+%?))?\s*\)$/);
  if (!rgb) return null;
  let alpha = 1;
  if (rgb[4]) alpha = rgb[4].endsWith('%') ? Number.parseFloat(rgb[4]) / 100 : Number.parseFloat(rgb[4]);
  return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a: alpha };
}

function extractBlock(css, from) {
  const open = css.indexOf('{', from);
  if (open < 0) return '';
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return '';
}

function declarations(block) {
  const map = new Map();
  for (const part of block.split(';')) {
    const cut = part.indexOf(':');
    if (cut < 0) continue;
    const name = part.slice(0, cut).trim();
    const value = part.slice(cut + 1).trim();
    if (name.startsWith('--') && value) map.set(name, value);
  }
  return map;
}

function blocks(css) {
  const light = [];
  const dark = [];
  const themeAt = css.indexOf('@theme');
  if (themeAt >= 0) light.push(extractBlock(css, themeAt));
  const re = /:root(\[data-theme=(['"])dark\2\])?/g;
  let match = re.exec(css);
  while (match) {
    const body = extractBlock(css, match.index);
    if (match[1]) dark.push(body);
    else light.push(body);
    match = re.exec(css);
  }
  return { light, dark };
}

function merge(maps) {
  const out = new Map();
  for (const map of maps) for (const [key, value] of map) out.set(key, value);
  return out;
}

function resolveColor(name, map, seen = new Set()) {
  const raw = map.get(name);
  if (!raw || seen.has(name)) return null;
  seen.add(name);
  const ref = raw.match(/^var\(\s*(--[\w-]+)\s*\)$/);
  if (ref) return resolveColor(ref[1], map, seen);
  return parseColor(raw);
}

function loadThemes() {
  const lightBlocks = [];
  const darkBlocks = [];
  for (const file of themeSources) {
    const path = join(dashboard, file);
    if (!existsSync(path)) continue;
    const parsed = blocks(read(path));
    lightBlocks.push(...parsed.light.map(declarations));
    darkBlocks.push(...parsed.dark.map(declarations));
  }
  const light = merge(lightBlocks);
  const dark = merge([light, ...darkBlocks]);
  return { light, dark };
}

function checkContrast() {
  const themes = loadThemes();
  const pairs = [
    ['--color-ink', '--color-canvas', 4.5, 'ink on canvas'],
    ['--color-ink-2', '--color-canvas', 4.5, 'secondary ink on canvas'],
    ['--color-ink-3', '--color-canvas', 4.5, 'tertiary ink on canvas'],
    ['--color-ink', '--surface', 4.5, 'ink on paper'],
    ['--color-ink-2', '--surface', 4.5, 'secondary ink on paper'],
    ['--brand-text', '--color-canvas', 4.5, 'lapis text on canvas'],
    ['--on-brand', '--color-brand', 4.5, 'label on the solid action'],
    ['--danger', '--color-canvas', 4.5, 'danger on canvas'],
    ['--danger', '--surface', 4.5, 'danger on paper'],
    ['--sepia', '--color-canvas', 4.5, 'sepia note on canvas'],
    ['--line-strong', '--color-canvas', 3, 'control border on canvas'],
  ];
  for (const mode of ['light', 'dark']) {
    const map = themes[mode];
    for (const [fgName, bgName, min, label] of pairs) {
      const fg = resolveColor(fgName, map);
      const bg = resolveColor(bgName, map);
      if (!fg || !bg) {
        rule(`contrast ${mode} ${label}`, false, `missing ${fg ? bgName : fgName}`);
        continue;
      }
      const ratio = contrast(fg, bg);
      rule(`contrast ${mode} ${label}`, ratio + 1e-6 >= min, `${ratio.toFixed(2)}:1 needs ${min}:1`);
    }
  }
}

function checkThemeColor() {
  const themes = loadThemes();
  const light = resolveColor('--color-canvas', themes.light);
  const dark = resolveColor('--color-canvas', themes.dark);
  const html = read(join(dashboard, 'index.html'));
  const themeTs = read(join(srcDir, 'lib/theme.ts'));
  const meta = html.match(/name="theme-color"\s+content="(#[0-9a-fA-F]{6})"/);
  const js = themeTs.match(/theme === 'dark' \? '(#[0-9a-fA-F]{6})' : '(#[0-9a-fA-F]{6})'/);
  const lightHex = light ? rgbHex(light) : '';
  const darkHex = dark ? rgbHex(dark) : '';
  rule('theme-color light', Boolean(meta && js && meta[1].toLowerCase() === lightHex && js[2].toLowerCase() === lightHex), `html ${meta?.[1] ?? '?'} js ${js?.[2] ?? '?'} token ${lightHex || '?'}`);
  rule('theme-color dark', Boolean(js && js[1].toLowerCase() === darkHex), `js ${js?.[1] ?? '?'} token ${darkHex || '?'}`);
}

function rgbHex(color) {
  const hex = (n) => Math.round(n).toString(16).padStart(2, '0');
  return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`;
}

function listJson(name) {
  return JSON.parse(read(join(dashboard, 'scripts', name)));
}

function sourceFiles() {
  const out = [];
  for (const path of walk(srcDir)) {
    if (path.startsWith(kitDir + '/') || path === kitDir) continue;
    if (path.endsWith('.css') || path.endsWith('.tsx')) out.push(path);
  }
  return out;
}

function exemptSets() {
  const pending = new Set(listJson('design-pending.json'));
  const content = listJson('design-content.json');
  const contentFiles = new Set(content.map((item) => item.file));
  const missingPending = [...pending].filter((file) => !existsSync(join(dashboard, file)));
  const missingContent = [...contentFiles].filter((file) => !existsSync(join(dashboard, file)));
  const reasons = content.every((item) => typeof item.reason === 'string' && item.reason.trim().length > 0);
  rule('pending files exist', missingPending.length === 0, missingPending.slice(0, 8).join(', '));
  rule('content files exist', missingContent.length === 0 && reasons, missingContent.join(', ') || 'each content file needs a reason');
  const skip = new Set([...pending, ...contentFiles]);
  return { skip, pending, contentFiles };
}

// Drops token blocks so their colour values are not treated as stray literals.
function stripTokenBlocks(css) {
  const re = /(?:@theme|:root(?:\[data-theme=(['"])dark\1\])?)\s*\{/g;
  let out = '';
  let cursor = 0;
  let match = re.exec(css);
  while (match) {
    const open = match.index + match[0].length - 1;
    let depth = 0;
    let end = open;
    for (let i = open; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    out += css.slice(cursor, match.index);
    cursor = end;
    re.lastIndex = end;
    match = re.exec(css);
  }
  out += css.slice(cursor);
  return out;
}

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function checkLiterals(skip) {
  const hex = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
  const fn = /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/gi;
  const named = /(?:^|[^\w-])(?:white|black)(?![\w-])/gi;
  const hits = [];
  for (const path of sourceFiles()) {
    const file = rel(path);
    if (skip.has(file)) continue;
    const text = stripTokenBlocks(stripComments(read(path)));
    const found = [];
    if (hex.test(text)) found.push('hex');
    hex.lastIndex = 0;
    if (fn.test(text)) found.push('function');
    fn.lastIndex = 0;
    if (path.endsWith('.css') && named.test(text)) found.push('named');
    named.lastIndex = 0;
    if (found.length) hits.push(`${file} (${found.join(', ')})`);
  }
  rule('colour literals', hits.length === 0, hits.slice(0, 12).join('; '));
}

const FONT_REF = 390;
const LENGTH_UNIT = 'px|rem|em|cqw|cqi|cqh|cqb|cqmin|cqmax|vw|vh|vmin|vmax|vi|vb';

function lengthOf(token) {
  const match = token.match(new RegExp(`^([0-9.]+)(${LENGTH_UNIT})$`));
  if (!match) return null;
  const n = Number(match[1]);
  const unit = match[2];
  const fixed = unit === 'px' || unit === 'rem' || unit === 'em';
  const px = unit === 'px' ? n : fixed ? n * 16 : (n / 100) * FONT_REF;
  return { px, fixed };
}

function splitArgs(inner) {
  const args = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < inner.length; i += 1) {
    const c = inner[i];
    if (c === '(') depth += 1;
    else if (c === ')') depth -= 1;
    else if (c === ',' && depth === 0) {
      args.push(inner.slice(start, i));
      start = i + 1;
    }
  }
  args.push(inner.slice(start));
  return args.map((part) => part.trim()).filter(Boolean);
}

function substituteVars(input) {
  let cur = input;
  for (let i = 0; i < 6; i += 1) {
    const next = cur.replace(/var\(\s*--[\w-]+\s*(?:,\s*([^()]*))?\s*\)/g, (_full, fallback) => (fallback === undefined ? 'unset' : fallback.trim()));
    if (next === cur) return cur;
    cur = next;
  }
  return cur;
}

function productPx(expr) {
  const body = expr.replace(/^calc\((.*)\)$/, '$1');
  const parts = body.split('*').map((part) => part.trim());
  let px = null;
  let factor = 1;
  for (const part of parts) {
    const len = lengthOf(part);
    if (len) {
      if (px !== null) return null;
      px = len.px;
      continue;
    }
    if (/^[0-9.]+$/.test(part)) {
      factor *= Number(part);
      continue;
    }
    return null;
  }
  return px === null ? null : px * factor;
}

/** Smallest readable size this declaration can be, measured with a 390px container. Null means skip. */
function measureFont(expr) {
  const s = substituteVars(expr).replace(/\s+/g, '');
  if (!s || s.includes('var(') || s.includes('unset')) return null;
  const call = s.match(/^(clamp|min|max|calc)\((.*)\)$/);
  if (!call) {
    const len = lengthOf(s);
    return len ? len.px : null;
  }
  const args = splitArgs(call[2]);
  if (call[1] === 'calc') return productPx(s);
  if (call[1] === 'clamp') {
    if (args.length !== 3) return null;
    const parts = args.map((arg) => measureFont(arg));
    if (parts.some((value) => value === null)) return null;
    const used = Math.max(parts[0], Math.min(parts[1], parts[2]));
    const floor = lengthOf(args[0]);
    if (floor?.fixed && floor.px < 11) return floor.px;
    return used;
  }
  const parts = args.map((arg) => measureFont(arg));
  if (parts.some((value) => value === null)) return null;
  return call[1] === 'max' ? Math.max(...parts) : Math.min(...parts);
}

function checkFontSize(skip) {
  const hits = [];
  for (const path of sourceFiles()) {
    const file = rel(path);
    if (skip.has(file)) continue;
    const text = stripComments(read(path));
    let bad = false;
    for (const match of text.matchAll(/font-size\s*:\s*([^;]+)/gi)) {
      const px = measureFont(match[1].replace(/!important/gi, ''));
      if (px !== null && Number.isFinite(px) && px < 11 - 1e-6) bad = true;
    }
    for (const match of text.matchAll(/text-\[([^\]]+)\]/gi)) {
      const px = measureFont(match[1]);
      if (px !== null && Number.isFinite(px) && px < 11 - 1e-6) bad = true;
    }
    if (bad) hits.push(file);
  }
  rule('font size', hits.length === 0, hits.slice(0, 12).join(', '));
}

function checkDialogs() {
  const files = walk(srcDir).filter((path) => path.endsWith('.ts') || path.endsWith('.tsx'));
  const alerts = [];
  const labels = [];
  const button = /<(?:button|GlassDialogClose|GlassButton|GlassButtonGroupItem)\b[^>]*>\s*(Yes|No|OK|Ok)\s*</g;
  for (const path of files) {
    if (path.startsWith(kitDir)) continue;
    const text = stripComments(read(path));
    if (/window\s*\.\s*confirm\s*\(/.test(text)) alerts.push(`${rel(path)} window.confirm`);
    if (/window\s*\.\s*alert\s*\(/.test(text)) alerts.push(`${rel(path)} window.alert`);
    if (path.endsWith('.tsx') && button.test(text)) labels.push(rel(path));
    button.lastIndex = 0;
  }
  rule('no window.confirm or window.alert', alerts.length === 0, alerts.join(', '));
  rule('no button labelled Yes, No or OK', labels.length === 0, labels.join(', '));
}

function appCss() {
  return sourceFiles().filter((path) => path.endsWith('.css')).map((path) => read(path)).join('\n');
}

function checkPreferences() {
  const css = appCss();
  rule('reduced motion', /prefers-reduced-motion\s*:\s*reduce/.test(css));
  rule('reduced transparency', /prefers-reduced-transparency\s*:\s*reduce/.test(css));
  rule('more contrast', /prefers-contrast\s*:\s*more/.test(css));
}

checkKit();
checkContrast();
checkThemeColor();
const { skip, pending } = exemptSets();
checkLiterals(skip);
checkFontSize(pending);
checkDialogs();
checkPreferences();

if (failed.length > 0) {
  console.error(`\ndesign-check: ${failed.length} failed`);
  process.exit(1);
}
console.log('\ndesign-check: passed');
