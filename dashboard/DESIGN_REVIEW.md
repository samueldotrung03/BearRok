# Design review

## Milestone: shell and Feed, review gaps

Screen: the app shell and the Feed route `/`. The manager ran the browser gate at commit `fba6d61` (headless Chrome, guest session, simulated mode) at 390×844, 1440×900, and 720 CSS pixels at 2×, in light and dark, and with reduced motion, reduced transparency, and more contrast together. This worker did not start the app or a browser. `design-check` is run by the manager, not here.

Phone control heights were already fixed at `fba6d61` (finding 4). Those 48 px rules are still in place.

### 1. Ask BearRok covered Open at 390 px

**What.** The floating Ask BearRok button sat on the reel's Open action and its label.

**Why.** On a phone the launcher and the action rail both used `bottom: 96px` on the right. Open is the screen's one main action (rule 1, G11).

**Fix.** At 639 px or narrower the launcher is portaled into `#assistant-slot` in the Feed header and in `Page`. It is a 48 px icon button with the accessible name "Ask BearRok". The corner fallback no longer uses `bottom: 96px`, so a missed portal cannot land on Open.

### 2. Header sat on the poster at 390 px

**What.** The BearRok mark overlapped the organisation logo, and the inactive "Feed" tab was unreadable on the poster.

**Why.** The header was absolutely positioned over the full-bleed poster (G1, G11). Inactive tab text is neutral gray, which fails AA on an arbitrary photo.

**Fix.** At 639 px or narrower the reel is a column: a canvas header row, then the scroller. The row wraps so the logo, status, Ask, and account stay on the first line and For you / Feed sit on the second. Tab text uses `--color-ink-2`, which meets AA on the canvas in light and dark.

### 3. Phone bar showed 7 of 11 destinations

**What.** Dashboard, Feed (the current page), Settings, and Profile were off-screen. The bar scrolled through Roadmap to Search.

**Why.** All 11 dock items were one non-wrapping row. Guide A allows 3 to 5 phone tabs, and the current tab has to be visible (G2, G11).

**Fix.** The phone bar is Feed, Dashboard, Roadmap, Applications, and More. Each item is at least 48 px. More opens a paper sheet (not glass) with the other destinations at 48 px, their existing labels, Escape, a Close button, and a backdrop click. If the current page is not one of the four, More carries `aria-current="page"`. Keyboard shortcuts still use the full list.

### 4. Phone control height

**What.** Already fixed at `fba6d61`: phone controls reach 48 px. Not a remaining defect.

**Why.** G2.

**Fix.** Left as it was. New phone controls (More, the sheet rows, Close, the header Ask button) are 48 px. "Why this?" chips are at least 44 px on a phone.

### 5. Type under 11 px at 390, missed by design-check

**What.** Poster "Deadline" and "Starts" rendered at 9.75 px, and photo-credit links at 9.36 px. The badge unit `2.7cqw` is 10.53 px at the same width.

**Why.** Those sizes are container units, so the old check, which only read `px` and `rem`, never saw them. `poster.css` is a content file, so the colour exemption also skipped the font check (G3).

**Fix.** The badge, the stat labels, and the credit use `max(11px, …cqw)`, so a 390 px poster cannot go under 11 px and a larger poster still scales. `design-check` now measures container and viewport units at 390 px, follows `min`, `max`, `calc`, and `clamp`, and fails a `clamp()` whose fixed lower bound is under 11 px. Content files are scanned for type. Pending files stay skipped. The kicker, headline, organisation, pitch, chips, and big stats are not floored.

### 6. "Why this?" chips were 26 px on desktop

**What.** The chips measured 96×26.

**Why.** Vertical padding plus 12 px type came out under the 28 px desktop minimum (G2).

**Fix.** `.reel-chip` has `min-height: 28px` (`border-box`). On a phone the minimum is 44 px.

### 7. Reduced transparency and more contrast

**What.** At 1440 in light, with both preferences on, the dock showed a second "BearRok" wordmark over the first. Account and Ask BearRok lost their fill and border and read as loose text.

**Why.** The kit's unlayered `[data-glass-host][data-glass-ready]` rule forces a transparent background and border and beats a stylesheet rule that only names `[data-glass-host]`. The glass canvas was refracting the header wordmark through the dock (G5, G9).

**Fix.** `html [data-glass-host][data-glass-ready]` sets an opaque canvas fill, a solid border (`--line-strong`, or `--color-ink` when more contrast is on), and no blur. The more-contrast block comes second so its border wins when both match. Host canvases and fallbacks are hidden, so the decorative copy does not paint. The kit files are unchanged.

### 8. Pinned sidebar covered the reel at 200% zoom

**What.** At 720 CSS pixels the pinned sidebar covered the reel's left edge, and Open sat below the fold.

**Why.** The push was a fixed 246 px, and the card's `100vw` width was centered back under that fixed bar. The action rail was taller than the short viewport, so the snap slide grew and Open scrolled out (G3, G11).

**Fix.** `--dock-offset` is 0 by default, 84 px when the dock is pinned (or the device cannot hover) from 640 to 959, and 246 px from 960 up. The page, the reel header, and the list scroller all use it. From 640 to 959 the sidebar is a 64 px icon rail. The card cannot grow wider than the space beside that offset. When the window is also shorter than 760 px, the rail overlays the poster with 40 px icons so Open stays at the bottom of the slide.

### 9. Reel scroller focus had no ring

**What.** The reel container ("Recommended opportunities. Scroll or use …") took keyboard focus with no visible ring.

**Why.** `.reel-scroller { outline: none }` came later than the global `:focus-visible` rule (G8).

**Fix.** That `outline: none` is gone. `:focus-visible` draws a 2 px brand ring, inset 4 px so the reel's overflow does not clip it.

### 10. Poster type at 200% zoom (not blocking)

**What.** Poster text scales with the poster. At 200% the kicker is about 8 px.

**Why.** Posters are content (D5). Their type is in card units so the layout stays in proportion. Finding 5 only floors the units that were already under 11 px on a 390 px poster.

**Fix.** None. The kicker, headline, organisation, pitch, chips, and big stats still scale. Recorded so a later gate does not treat that as a shell regression.

### Checks run here

- `npm run typecheck` exits 0 (`tsc -b tsconfig.kit.json` and `tsc --noEmit`).
- `npm test`: 76 files, 607 tests passed.
- `npm run build` exits 0.

This worker did not run `design-check`, `verify.mjs`, the dev server, or a browser.

### Still unverified until the manager retests

Light and dark screenshots, 390, 720 at 2×, and 1440, keyboard only, reduced motion, reduced transparency, more contrast, the Electron window, and routes other than the shell and Feed. Pending stylesheets (saved board, calendar, roadmap evidence, applications, and the rest of `design-pending.json`) belong to later page tasks.

### Files

`src/components/Assistant.tsx`, `src/components/Dock.tsx`, `src/components/Page.tsx`, `src/pages/Feed.tsx`, `src/index.css`, `src/styles/assistant.css`, `src/styles/feed-list.css`, `src/styles/feed-stage.css`, `src/styles/poster.css`, `src/styles/theme.css`, `scripts/design-check.mjs`. The liquid-glass kit was not edited.
