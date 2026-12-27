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

**Fix.** `--dock-offset` is 0 by default, 84 px when the dock is pinned (or the device cannot hover) from 640 to 959, and 246 px from 960 up. The page, the reel header, and the list scroller all use it. From 640 to 959 the sidebar is a 64 px icon rail. The card cannot grow wider than the space beside that offset. A first pass laid the short-window rail over the poster; that covered the caption, so the follow-up below puts the column back beside the card.

### 9. Reel scroller focus had no ring

**What.** The reel container ("Recommended opportunities. Scroll or use …") took keyboard focus with no visible ring.

**Why.** `.reel-scroller { outline: none }` came later than the global `:focus-visible` rule (G8).

**Fix.** That `outline: none` is gone. `:focus-visible` draws a 2 px brand ring, inset 4 px so the reel's overflow does not clip it.

### 10. Poster type at 200% zoom (not blocking)

**What.** Poster text scales with the poster. At 200% the kicker is about 8 px.

**Why.** Posters are content (D5). Their type is in card units so the layout stays in proportion. Finding 5 only floors the units that were already under 11 px on a 390 px poster.

**Fix.** None. The kicker, headline, organisation, pitch, chips, and big stats still scale. Recorded so a later gate does not treat that as a shell regression.

## Follow-up on 23955a5

The manager ran verify (typecheck, 607 tests, build, design-check) and the browser gate on `23955a5`. Findings 1 and 3 to 9 were fixed. Four screenshot problems remained. This worker did not start the app or a browser.

### A. Deadline date missing under reduced transparency and more contrast

**What.** At 390 px in dark, with both preferences on, the poster showed the "DEADLINE" label and not the date under it ("Jan 24"). Plain dark at the same size showed the date. Light needed the same check.

**Why.** The date is the first stat's `dd`, coloured with the poster accent, on a translucent chip (`rgb(8 10 16 / 0.72)`). The label is the poster text colour. Those preference blocks (the opaque canvas fill from finding 7) flatten that chip onto the canvas, and the accent matches it. The label stays. G4, G5.

**Fix.** When either preference matches, the date uses the poster text colour (the colour still visible on the label) at full opacity, and the overlay chips, headline, and pitch use a solid `rgb(8 10 16)` with no blur. `forced-color-adjust: none` keeps the poster's own colours. Light formal posters use their dark text on cream; photos use white on the solid chip.

### B. Disc over the phone mark

**What.** At 390 px, light and dark, a disc covered half of the BearRok mark at the top left. White in light, black in dark.

**Why.** On a phone the wordmark is hidden, so the header link's round surface pill is only a disc behind the transparent mark. A glass pin button can also leave a lens there if `hidden` loses to an unlayered display rule. G9, G11.

**Fix.** At 639 px or narrower the header link has no fill, shadow, or radius, so the mark sits on the canvas. The pin button uses `max-sm:!hidden` and is not painted.

### C. Actions cover the caption at 200% zoom

**What.** At 720 CSS pixels and 2×, Save, Like, Dislike, Details, and Open sat on the caption. The organisation and description were covered, the caption title went white over a light part of the poster, and the poster deadline was cropped.

**Why.** Below 760 px tall, the rail was `position: absolute` over the card and the stage was `overflow: hidden`. That cut off the bottom of the poster and lifted the caption off its scrim. The caption type is `--on-photo` (cream), which fails on a light poster without the scrim. G1, G11.

**Fix.** At that size the rail stays beside the card, in flow, with 40 px icons and a 6 px gap so Open still fits in the short slide. The stage is not clipped. The caption box uses `--photo-shade`, so the title, organisation, and description stay on the dark scrim.

### D. Save covers the end of the title at 390 px

**What.** The Save button covered the end of the poster title ("2027").

**Why.** The phone rail is 58 px wide and 8 px from the right. The caption is already inset 86 px; the poster words were not. G11.

**Fix.** At 639 px or narrower the reel poster's top row and text column are inset 74 px on the right, the column plus its inset and a small gap.

### E. Second brand next to the rail (not blocking)

**What.** At 200% zoom the desktop rail's mark and a floating "BearRok" pill both showed.

**Why.** The feed header pill stays at the left of the reel, and from 640 to 959 a pinned (or no-hover) dock is already the 64 px rail with its own mark.

**Fix.** While that rail is showing, the feed header pill is hidden. The rail keeps the one mark. On a hover-capable desktop with the dock unpinned, the rail is hidden and the header pill stays. Poster type under 11 px at 200% zoom (finding 10, D5) is unchanged.

### F. Poster type under 11 px at 200% zoom

Recorded in finding 10. Posters are content (D5). No further change.

### Checks run here

- `npm run typecheck` exits 0 (`tsc -b tsconfig.kit.json` and `tsc --noEmit`).
- `npm test`: 76 files, 607 tests passed.
- `npm run build` exits 0.

This worker did not run `design-check`, `verify.mjs`, the dev server, or a browser. The manager runs those.

### Still unverified until the manager retests

The four fixes above, in light and dark, at 390 and at 720 CSS pixels with 2×, including reduced transparency and more contrast together. The Electron window and routes other than the shell and Feed. Pending stylesheets (saved board, calendar, roadmap evidence, applications, and the rest of `design-pending.json`) belong to later page tasks.

### Files

`src/components/Page.tsx`, `src/pages/Feed.tsx`, `src/index.css`, `src/styles/feed-list.css`, `src/styles/poster.css`. The liquid-glass kit was not edited.

## Follow-up on 1d72aef

The manager ran verify (typecheck, 607 tests, build, design-check) and the browser gate on `1d72aef`. Confirmed fixed there: A in light, C at 200% zoom, and D at 390 px in light. This worker did not start the app, a browser, or design-check.

### 1. Sidebar covers the page at 1440

**What.** At 1440×900 with empty storage the sidebar was open and drew on top of every Page route. On /today the greeting, the date, the first stat and the left column started under it, and the header's own BearRok mark was half covered. The Feed hid the same overlap because the reel is centred. At 720 px a second BearRok pill sat beside the rail (finding 4).

**Why.** The sidebar is `position: fixed` and shown when it is open, pinned, or the pointer query does not match. The page only moved aside for `data-dock-pinned` or `(hover: none)`. Those two queries do not match the shown sidebar, so `--dock-offset` stayed 0. G11.

**Fix.** The dock sets `data-dock-shown` whenever the sidebar, not the phone bar, is on screen. From 960 px the page starts 246 px in; from 640 to 959 it starts 84 px in. The header mark is hidden while that sidebar is shown and shown when it is not, on the Feed and on Page routes (`/today`, `/agents`, `/settings`). The desktop window-button inset is dropped in that same state so the header is not padded twice.

### 2. Phone title and deadline under the rail inset

**What.** At 390 px, dark, with reduced transparency and more contrast, the 74 px inset wrapped the poster title to five lines. "Spring 2027" was clipped and the DEADLINE label and date were off the poster.

**Why.** The fitter only shrank type when a line was wider than its box. A wrapped title is not wider, so it never shrank, and trimming chips and the picture still left the title taller than the column. G11.

**Fix.** `textColumn` / `headlineSize` size the title for the 74 px inset, keeping a long title to about four lines. After drawing, if the deadline is past the column the fitter keeps shrinking the title until the label and the date are back on the poster. The inset stays, so Save does not cover the title. The same path runs in light and dark, with and without those preferences.

### 3. Disc over the phone mark

**What.** At 390 px, light and dark, a white disc still covered the right half of the BearRok mark in the phone header. B was not fixed.

**Why.** The mark's artwork is transparent through the middle. The header link was a round surface pill, the desktop pin is a glass circle beside it, and the tab lens is drawn larger than the tab row. Any of those sitting behind the artwork reads as a disc. Clearing the pill to transparent let the white lens show through. G9, G11.

**Fix.** On a phone the link is not a pill: square, no shadow, canvas behind the artwork, and stacked above the tabs. The pin button is not displayed. The tab row clips its lens. The mark is the only thing at the top left.

### 4. Second BearRok pill at 200% (not blocking)

**What.** At 720 px the rail's mark and the header pill were both on screen.

**Why.** The pill was hidden only when the dock was pinned or the pointer could not hover, not whenever the rail was actually shown.

**Fix.** The same `data-dock-shown` rule as finding 1 hides the header mark whenever the sidebar is shown. One mark remains.

### Checks run here

- `npm run typecheck` exits 0 (`tsc -b tsconfig.kit.json` and `tsc --noEmit`).
- `npm test`: 76 files, 607 tests passed.
- `npm run build` exits 0. The Vite chunk-size warning is the existing one.

This worker did not run design-check, verify.mjs, the dev server, or a browser. The manager runs those.

## Follow-up on e35e79f

The manager retested `e35e79f`. verify passed (typecheck, 607 tests, build, design-check). Confirmed fixed there: the sidebar pushes `/today`, `/agents`, and `/settings` with one BearRok mark; the URAP poster title fits and DEADLINE and the date show in reduced-transparency dark; the second pill is gone. This worker did not start the app, a browser, or design-check.

### 1. Image posters shrank under 11 px at 390

**What.** On image-style posters (NODE "Human in the Loop: Creative Hackathon", "Agentic AI Hackathon 2.0 - SF", "Trading Agents Winterhack", "The Great Business Bake Off") the title rendered at 4.8 to 6.9 px and the date ("Dec 4", "Dec 15") at 7.1 px. Unreadable. G3.

**Why.** When the deadline sat past the column, the fitter narrowed the title up to 14 steps before giving up chips or the picture, and the same factor scaled the date (`0.9^14` on `8cqw` is about 7 px). The picture was supposed to shrink first.

**Fix.** The headline is `max(11px, var(--p-headline))`, so it cannot go under 11 px at 390 or at 1440. The date is no longer scaled. On overflow the fitter steps a grow back, then trims (chips, pitch, then the picture from trim 4), and only then narrows the title while its measured size is still above 11 px (at most 8 steps). At the floor the title clamps to a few lines with an ellipsis. A date that spills sideways does not shrink the title or the date. The URAP overlay still fits without that clamp.

### 2. Glass disc behind the phone mark

**What.** At 390 px, light and dark, the mark is whole, but a grey round lens sits behind it and a square canvas-coloured patch cuts into that lens. `elementsFromPoint(30, 30)` is `img.brand-mark` > `a.page-brand` > `div.reel-header-lead`.

**Why.** The square is the canvas fill this pass had painted on `.page-brand` and the feed link, to cover whatever showed through the artwork. The lens is the pin button's glass canvas: it is drawn larger than the button, `pointer-events: none`, so the hit test skips it and lands on the mark. Hiding the button with `display: none` left that canvas able to paint. G9, G11.

**Fix.** Below 640 px the pin is not mounted, on the Feed and on Page, so its canvas is not in the document. The link and `.page-brand` are transparent; the header is already canvas. Canvases and `::before` / `::after` of `.reel-header-lead` and `.page-brand` are not drawn. Nothing in that corner but the mark.

### Checks run here

- `npm run typecheck` exits 0 (`tsc -b tsconfig.kit.json` and `tsc --noEmit`).
- `npm test`: 76 files, 607 tests passed.
- `npm run build` exits 0. The Vite chunk-size warning is the existing one.

This worker did not run design-check, verify.mjs, the dev server, or a browser. The manager runs those. Every poster variant at 390 px in light and dark, and at 1440, is for that retest.

## Follow-up on dd37139

The manager retested `dd37139`. verify passed, and the browser gate was clean on `/`, `/today`, `/agents`, and `/settings`. Image posters keep a readable two-line title and a full-size date. One item remained: the disc behind the phone mark. This worker did not start the app, a browser, or design-check.

### 2. Ask BearRok's glass sat on the mark

**What.** At 390 px the BearRok mark still had a grey disc behind it, on `/` and on `/settings`, in light and dark. The Ask BearRok button itself was in the header (about x=274, y=12, 48×48), but its glass canvas (about 64×100) was drawn at about x=-9, y=-11.

**Why.** One GlassButton mounted in the corner, then a portal moved that same button into `#assistant-slot`. The kit measures the host once and does not follow a move, so the canvas stayed at the first place. The phone class also set `position: static`, so that absolute canvas was placed against the page instead of the button. G9, G11.

**Fix.** Below 640 px a separate launcher mounts in the header slot. Above that, the corner launcher mounts. Only one exists at a time. The header button's key includes the route, so a page change remounts it where it lands. The header button is `position: relative`, so its glass canvas stays on the button. Resizing across 640 px swaps the two launchers. The kit was not edited.

### Checks run here

- `npm run typecheck` exits 0 (`tsc -b tsconfig.kit.json` and `tsc --noEmit`).
- `npm test`: 76 files, 607 tests passed.
- `npm run build` exits 0. The Vite chunk-size warning is the existing one.

This worker did not run design-check, verify.mjs, the dev server, or a browser. The manager runs those. The 390 px light and dark check, and a resize across 640 px, are for that retest.

## Follow-up on 47d8c79

The manager retested `47d8c79`. verify passed, and the browser gate was clean on `/`, `/today`, `/agents`, and `/settings` at 390, 1440, and 200%, in light, dark, and reduced transparency. Nothing is drawn behind the phone mark. One Ask BearRok launcher exists at 390, 600, 1200, and 1440, and it swaps across 640 px. The panel opens with focus in its input. One item remained: focus after close. This worker did not start the app, a browser, or design-check.

### Ask BearRok did not return focus (G8)

**What.** After opening Ask BearRok and pressing Escape or Close, focus landed on `body` at 390 and at 1440, not on the launcher that opened it.

**Why.** Closing unmounted the panel and did not move focus. The launcher itself is unmounted while the panel is open, and a width change mounts a different one, so the original node is often gone.

**Fix.** The opener is remembered. On close, focus returns to that node if it is still connected, otherwise to the launcher that is mounted. The panel is `role="dialog"` and `aria-modal="true"`, named by `aria-labelledby="assistant-title"` on the Ask BearRok heading. Tab and Shift+Tab wrap inside the panel while it is open.

### Checks run here

- `npm run typecheck` exits 0 (`tsc -b tsconfig.kit.json` and `tsc --noEmit`).
- `npm test`: 76 files, 607 tests passed.
- `npm run build` exits 0. The Vite chunk-size warning is the existing one.

This worker did not run design-check, verify.mjs, the dev server, or a browser. The manager runs those. Focus after Escape and Close, at 390 and 1440, is for that retest.

## Today's AI use and the daily limit

Screens: the Agents page (`/agents`, live board only) has one line under its header with today's automatic AI use against the limit. Settings (`/settings`) has an "AI use" card with one number field, "Automatic AI calls a day", its hint, and Save.

- The card uses the Settings `Card`, `Row`, `Status`, `ActionButton` and `Note` kit; the line is a paper `Card`. No glass and no new colours (rule 5).
- The field has a visible label, the hint is its description, Enter saves, and the result is announced in a `role="status"` region. A refused number or an unreachable backend is said in words (rule 4).
- With no count to show, the Agents line is left out and the card says the backend is not reachable.

Not checked: 390 px, desktop width, 200% text, light and dark, reduced transparency, and keyboard use in a browser. This worker did not start the app or a browser.
