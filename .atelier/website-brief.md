# Website atelier redesign · brief

Manager-owned planning file. Worker sessions own every change under `website/`.

## Goal

Restyle and rewrite the BearRok pitch site (`website/dist/`, plain HTML, CSS and JS, no build) in the Liquid Glass atelier **Page mode** (landing page guide). The site should look like the redesigned app (`dashboard/`) and pass the same Apple guideline gate (G1–G12 in `.atelier/redesign-brief.md`), adapted for a light-only landing page as noted below.

**Out of scope:** `dashboard/`, `backend/`, the demo video `assets/demo-walkthrough.webm` and its poster `assets/demo-poster.jpg` (both stay exactly as they are). No publishing: the work stays on the local branch `review/website-atelier` until the owner approves a push.

## Before → after example

Before: the home hero shows the slogan "Find your chapter / Find your next thing" in DM Sans with an Instrument Serif italic, over blue wave lines, and a PNG screenshot of the old blue app (`assets/project-feed.png`). The closing call to action reads "Install the app now!". The Agent workflow and Follow-a-result sections are dark navy. About Us sits on a Van Gogh-style campus painting.

After: a calm daylight page on `#FBF8F1` canvas with ink `#1B1A17` text in Inter. A soft cinematic light falls from the upper left, with a faint grain. Sepia `#8B6B4A` Da Vinci-style sketches, construction lines and short mirror-writing-style notes gather along one edge and lead the eye to the main action. The hero has one short promise and one lapis `#1F4FB8` main action, beside a hand-built HTML/CSS mockup of the **redesigned** app's Feed. The mockup uses atelier colours and is labelled as an illustration. A single frosted `.glass` panel floats at the edge of that scene, showing one real result. Every section is in daylight. The closing line is calm, with no exclamation mark or pressure. About Us shows the team on the daylight canvas with sepia sketches; the campus painting is gone.

## Repository evidence

- `website/dist/index.html` (963 lines) contains all three views. Hash routing in `website/dist/app.js` (625 lines) switches between them: `#home` (landing: hero, How it works, Agent workflow, The evidence / Follow a result, Technology, close), `#demo-preview` (video plus Grok walkthrough), and `#about-us` (team). It also has the `#evidence-dialog` dialog.
- `website/dist/styles.css` (1386 lines) imports DM Sans and Instrument Serif from Google Fonts and uses many blue/teal/navy literals. `.about-view::before` uses `assets/berkeley-campus.webp` (the painting). `--detail-art` uses `assets/flow-detail.svg`.
- `website/check-demo.cjs` is a Node test of the hash routes. It checks element ids `landing`, `home-edge-lenses`, `demo-preview-view`, `public-header`, `about-view`, `public-art` and `demo-preview-video`, and that legacy hashes redirect to `#demo-preview`. Keep these ids and behaviours, or update the test to match any intentional change.
- `README.md:378` describes `website/` as "pitch site, built files only".
- The app's tokens and Apple gate: `dashboard/src/styles/theme.css`, `dashboard/DESIGN_RULES.md`, `.atelier/redesign-brief.md` (G1–G12).

## Decisions (agreed with the owner, 2026-12-17)

| ID | Decision |
| --- | --- |
| W1 | **Copy may be rewritten freely** to the landing guide: one short promise, one action and one real product scene per page; the middle answers a visitor's real questions, each paired with a view of the product; the close returns to the opening motif and names the next action honestly. Calm, plain, whole sentences; no pressure, urgency or guilt words, no exclamation marks; captions and figure titles never end with a period. Claim only what the app, a recorded run or the demo shows; label concepts as concepts; no invented reviews, user counts or stats. Every changed line is listed for the owner at hand-over. |
| W2 | **All sections move to daylight.** No dark navy sections. The site is light only (`color-scheme: light`); G6 is checked in light only. |
| W3 | **Art layer: sepia Da Vinci-style sketches, not Van Gogh.** Remove the campus painting from the site (`berkeley-campus.webp`, and `campus.webp` if it is the same art) and the blue wave lines. Draw new sepia SVG sketches (construction lines, compass arcs, a bear or tower study, short mirror-writing-style notes). They are decorative, gathered along one edge, `aria-hidden`, and take no clicks. |
| W4 | **The hero gets a hand-built HTML/CSS mockup** of the redesigned app's Feed, in atelier tokens (paper canvas, ink, lapis action, Inter, the phone or desktop shell of the new app). Replace `assets/project-feed.png` in the hero. The mockup is decorative to assistive technology (one accessible description), and is captioned as an illustration of the app. |
| W5 | **The demo video and poster stay unchanged** (`demo-walkthrough.webm`, `demo-poster.jpg`). Restyle only the frame around them. |
| W6 | **CSS glass, not the WebGL kit.** The React kit cannot run on a plain HTML site. Add a `.glass` class: `background: rgb(251 248 241 / .55)`, `backdrop-filter: blur(18px) saturate(1.4)`, a `1px rgb(255 255 255 / .6)` border, an inset highlight and a soft lapis shadow, radius 20px. `.glass--tinted` uses lapis `rgb(31 79 184 / .82)` with white text. Under `@supports not (backdrop-filter…)`, `prefers-reduced-transparency: reduce` and `prefers-contrast: more`, both become opaque with a visible border. Glass goes only on controls (header nav, buttons) and **one** focal panel per page, never on layout boxes. |
| W7 | **Tokens and fonts:** `--canvas #FBF8F1`, `--ink #1B1A17`, `--ink-2 #55524B`, `--lapis #1F4FB8`, `--lapis-pale #E6ECF8`, `--sepia #8B6B4A`, `--danger` only if needed. Fonts: Inter for everything; IM Fell English italic only for short margin notes and captions. Load both from Google Fonts in place of DM Sans and Instrument Serif. Full-strength lapis appears only on the main action of each view. Colour literals live only in the `:root` token block (plus SVG sketch files). |
| W8 | **Scene layer:** one fixed layer behind the page (`position: fixed; inset: 0; z-index: -1; pointer-events: none`). It holds a soft daylight gradient from canvas toward lapis-pale, a warm radial light from the upper left, an SVG `feTurbulence` grain at about 0.05, and the sepia sketches. It drifts slowly (about 40 s) and is completely still under `prefers-reduced-motion: reduce`. |
| W9 | **Motion:** page changes use about 420 ms out and 600 ms in, with `--ease-out cubic-bezier(.22,1,.36,1)` and a subtle 1.015 → 1 scale; no bounce. Under reduced motion nothing travels, zooms, blurs, staggers or drifts. Moving to a view focuses its heading (`tabindex="-1"`, `focus({preventScroll:true})`). Back restores the previous view. |
| W10 | Header buttons: "Sign In" (not available) and "Get Started" must be honest. A control that does nothing is removed or replaced with a working link; never show a disabled-looking button with "Not available yet" below it. The one main action per view is full lapis. |

## Apple gate for the site

G1–G5, G7–G9 and G11 from `.atelier/redesign-brief.md` apply as written, light theme only. G6: no colour literals outside the token block and SVG art. G10: `#evidence-dialog` has a title that says what it shows, a Close or Done button, Escape closes it and focus returns to the opener. G12: images and the video reserve space before they load, and the page reads correctly with images delayed and with JavaScript failing (landing still visible).

Breakpoints to check: 390, 768, 1024 and 1440 px; 200% text; reduced motion; reduced transparency with more contrast; keyboard only.

## Verification

- `node website/check-demo.cjs` exits 0 (route test).
- `node website/scripts/design-check.cjs` exits 0. The worker writes this new script. It checks:
  - colour literals in `styles.css` appear only inside the `:root` token block
  - no `font-size` under 11px
  - no reference to `berkeley-campus.webp`, `campus.webp`, `DM Sans` or `Instrument Serif`
  - no `!` in visible copy of `index.html` (text nodes only)
  - every `<img>` has `width`, `height` and `alt`
  - the AA contrast ratios of the token pairs (ink, ink-2 and lapis on canvas; white on lapis; sepia on canvas for notes), at least 4.5:1
- The manager's browser gate (`gate.cjs` style) on all three views at 390 and 1440 px, at 200% zoom, and in the reduced configuration. Expected: no overflow, no small targets, no text under 11 px, a focus ring on every stop, named controls, no console errors.

## Task ledger

| ID | State | Owner | Owns | Depends | Checks |
| --- | --- | --- | --- | --- | --- |
| W | ready | — | `website/` | — | check-demo, design-check |

One worker. The site is three tightly coupled files, so splitting by view would overlap ownership. The manager reviews after the worker's first report and sends findings back to the same worker until the gate passes.

## Open questions

None. The owner answered copy (rewrite freely), dark sections (daylight), art (sepia sketches, no Van Gogh), hero (hand-built HTML mockup) and video (keep both).
