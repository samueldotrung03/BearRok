'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const cssPath = path.join(root, 'dist', 'styles.css');
const htmlPath = path.join(root, 'dist', 'index.html');
const jsPath = path.join(root, 'dist', 'app.js');

const css = fs.readFileSync(cssPath, 'utf8');
const html = fs.readFileSync(htmlPath, 'utf8');
const js = fs.readFileSync(jsPath, 'utf8');

const failed = [];

function report(name, ok, detail) {
  if (ok) console.log(name + ': passed');
  else {
    console.log(name + ': failed — ' + detail);
    failed.push(name);
  }
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '');
}

function stripRootBlocks(source) {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const at = source.indexOf(':root', i);
    if (at < 0) {
      out += source.slice(i);
      break;
    }
    out += source.slice(i, at);
    const open = source.indexOf('{', at);
    if (open < 0) {
      out += source.slice(at);
      break;
    }
    let depth = 0;
    let j = open;
    for (; j < source.length; j += 1) {
      if (source[j] === '{') depth += 1;
      else if (source[j] === '}') {
        depth -= 1;
        if (depth === 0) {
          j += 1;
          break;
        }
      }
    }
    i = j;
  }
  return out;
}

function checkColorLiterals() {
  const rest = stripRootBlocks(stripComments(css));
  const problems = [];
  const fn = /(?:\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\s*\(|\bcolor\s*\()/gi;
  let match = fn.exec(rest);
  while (match) {
    problems.push(rest.slice(match.index, match.index + 24).replace(/\s+/g, ' '));
    match = fn.exec(rest);
  }
  const hex = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/g;
  match = hex.exec(rest);
  while (match) {
    problems.push(match[0]);
    match = hex.exec(rest);
  }
  const words = /(?<![\w-])(?:white|black)(?![\w-])/gi;
  match = words.exec(rest);
  while (match) {
    problems.push(match[0]);
    match = words.exec(rest);
  }
  report('color-literals', problems.length === 0, problems.slice(0, 6).join(', '));
}

function toPx(token) {
  const m = String(token).trim().toLowerCase().match(/^([0-9.]+)(px|rem|em|vw|vh|svh|dvh)$/);
  if (!m) return null;
  const n = Number(m[1]);
  if (m[2] === 'px') return n;
  if (m[2] === 'rem' || m[2] === 'em') return n * 16;
  if (m[2] === 'vw') return (n * 390) / 100;
  return (n * 390) / 100;
}

function checkFontSize() {
  const source = stripComments(css);
  const problems = [];
  const decl = /font-size\s*:\s*([^;}{]+)/gi;
  let match = decl.exec(source);
  while (match) {
    const value = match[1].trim();
    const lengths = value.match(/[0-9.]+(?:px|rem|em|vw|vh|svh|dvh)/gi) || [];
    const clamp = value.match(/^clamp\(\s*([^,]+)\s*,/i);
    const floor = clamp ? toPx(clamp[1]) : toPx(value);
    if (floor !== null && floor < 11) problems.push(value + ' (' + floor.toFixed(2) + 'px)');
    lengths.forEach(token => {
      const unit = token.toLowerCase();
      if (!/(px|rem|em)$/.test(unit)) return;
      const px = toPx(token);
      if (px !== null && px < 11) problems.push(token + ' in ' + value);
    });
    match = decl.exec(source);
  }
  report('font-size', problems.length === 0, problems.slice(0, 6).join(', '));
}

function checkRetired() {
  const haystack = html + '\n' + css + '\n' + js;
  const names = ['berkeley-campus.webp', 'campus.webp', 'DM Sans', 'Instrument Serif'];
  const hits = names.filter(name => haystack.includes(name));
  report('retired-references', hits.length === 0, hits.join(', '));
}

function visibleText(source) {
  return source
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ');
}

function checkExclamation() {
  const text = visibleText(html);
  const marks = [];
  if (text.includes('!')) marks.push('!');
  if (/&#33;|&excl;/i.test(text)) marks.push('entity');
  report('exclamation-marks', marks.length === 0, 'visible text contains ' + marks.join(', '));
}

function checkImages() {
  const tags = html.match(/<img\b[^>]*>/gi) || [];
  const problems = [];
  tags.forEach(tag => {
    const missing = ['width', 'height', 'alt'].filter(attr => !new RegExp('\\b' + attr + '\\s*=').test(tag));
    if (missing.length) problems.push(missing.join('+') + ' missing on ' + tag.slice(0, 80));
  });
  report('image-attributes', problems.length === 0, problems.slice(0, 4).join('; '));
}

function lin(channel) {
  const x = channel / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function luminance(color) {
  return 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
}

function parseColor(input) {
  if (!input) return null;
  const s = input.trim().toLowerCase();
  const hex = s.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return {
      r: Number.parseInt(h.slice(0, 2), 16),
      g: Number.parseInt(h.slice(2, 4), 16),
      b: Number.parseInt(h.slice(4, 6), 16)
    };
  }
  const rgb = s.match(/^rgba?\(\s*([0-9.]+)\s*[, ]\s*([0-9.]+)\s*[, ]\s*([0-9.]+)/);
  if (!rgb) return null;
  return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) };
}

function contrast(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

function tokenMap() {
  const blockStart = css.indexOf(':root');
  const open = css.indexOf('{', blockStart);
  let depth = 0;
  let end = open;
  for (; end < css.length; end += 1) {
    if (css[end] === '{') depth += 1;
    else if (css[end] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  const block = css.slice(open + 1, end);
  const map = new Map();
  block.split(';').forEach(part => {
    const cut = part.indexOf(':');
    if (cut < 0) return;
    const name = part.slice(0, cut).trim();
    const value = part.slice(cut + 1).trim();
    if (name.startsWith('--') && value) map.set(name, value);
  });
  return map;
}

function checkContrast(name, fgToken, bgToken) {
  const tokens = tokenMap();
  const fg = parseColor(fgToken.startsWith('#') ? fgToken : tokens.get(fgToken));
  const bg = parseColor(bgToken.startsWith('#') ? bgToken : tokens.get(bgToken));
  if (!fg || !bg) {
    report(name, false, 'could not read ' + fgToken + ' or ' + bgToken);
    return;
  }
  const ratio = contrast(fg, bg);
  report(name, ratio + 1e-6 >= 4.5, ratio.toFixed(2) + ':1');
}

checkColorLiterals();
checkFontSize();
checkRetired();
checkExclamation();
checkImages();
checkContrast('contrast-ink-on-canvas', '--ink', '--canvas');
checkContrast('contrast-ink-2-on-canvas', '--ink-2', '--canvas');
checkContrast('contrast-lapis-on-canvas', '--lapis', '--canvas');
checkContrast('contrast-white-on-lapis', '--on-lapis', '--lapis');
checkContrast('contrast-sepia-on-canvas', '--sepia', '--canvas');

if (failed.length) {
  console.log('design-check: ' + failed.length + ' failed');
  process.exit(1);
}
console.log('design-check: passed');
