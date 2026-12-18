# Task B — Today (`/today`), Saved (`/saved`), Search (`/search`)

Judged from the code on `ao/dev/you-are-the-7/today-saved-search` at `61ba275`. This worker did not run a browser, `design-check`, or `verify.mjs`. Light and dark, 390 and 1440, 200% text, reduced motion, reduced transparency, more contrast, keyboard focus, and the Electron window are unchecked.

Dialog button lines changed: none. These pages have no `window.alert`, `window.confirm`, or button labelled Yes, No, or OK. The opportunity details dialog lives in `OpportunityCard.tsx`, which this task does not own.

Copy is unchanged. Class names and a few data attributes moved so the styles can target them.

## What changed

Paper cards (`--surface`, `--line`, `--shadow-card`). Kit glass is only the two Today shortcuts (Search everything, Add a reminder): `GlassButton` size `lg` with `className="relative"`. One solid lapis action per screen uses `--lapis` and `--on-brand`. Sepia marks “must”, soon, and closing this week. Danger marks late. Passed items use `--ink-2` plus the group title “deadline passed”, not opacity alone. Instrument Serif headings on the empty states became Inter sizes in CSS (18px and 22px). Staggered entrance motion on Today sections was removed.

Phone width (`max-width: 639px`) raises the named Today links, day buttons, ticks, reminder field, Saved tabs, and Saved page controls to at least 44px. Desktop (`min-width: 640px`) keeps those at least 28px. The day strip scrolls sideways on a phone (`flex: 0 0 44px`) and becomes a 7-column grid from 640px. The reminder toast sits at `bottom: 96px` under 640px so it clears the dock.

## Screens

### `/today`

Greeting and date stay in `Page`. Quick actions: two kit glass buttons and “Open the feed” as `.db-main` (solid lapis, 48px). Stat cards, applications summary, “What your goal asks for”, profile strength, and “This week” are paper. “Open the manager”, “1 of 6”, “Edit”, “Open the feed”, and “Calendar” use `.db-jump` / `.db-head a` / `.db-more` (28px, 44px on a phone) in `--brand-text`. Day buttons are 44px square on a phone. “Mark done” ticks are 44px, 28px from 640px. “Add a reminder for today” input and its Add button are 44px, 28px from 640px; Add is bordered paper, not a second lapis. Agents “Search again” is `.db-run`, bordered paper. The profile ring is a solid `var(--lapis)` stroke on a `--surface-3` track. The decorative sketch is `aria-hidden` and `display: none` under 640px.

States in the component: empty cards (dashed `.db-empty`), loading is the page’s existing data (no extra spinner), reminder added (toast with sepia icon and pale-lapis Undo), reminder field disabled while empty, a day with no items, must versus should dots (sepia versus lapis, plus the word on the item). `DoToday` is still not mounted; the page test still asserts the words “Do today” are absent. Its emerald utility was changed to `text-ink` so the file has no colour literal if it is mounted later.

### `/saved`

Same feed grid, soonest deadline first. View switch stays the existing buttons (`aria-label="Saved views"`, labels “List” and “Sheet view”) so `saved.test.ts` still matches. They are a paper segmented control: selected tab is `--surface` with an inset `--line-strong`, not a second lapis fill. Empty list: “Go to the feed” is `.btn-primary.saved-main` (the one lapis on that state). Filter empty: “Show everything saved” is `.saved-quiet` (paper). “Closing this week” is `.saved-group-title.is-soon` (sepia plus the heading words). Details toggle is `.saved-details-toggle` (paper, 44px, 28px from 640px). Sheet chrome uses `--surface` and `--line`. Column min-widths are unchanged.

On a phone, `.saved-page :is(a, button, select)` is at least 44px. That raises Official posting, Save, the status select, and links inside an open row on this page only. It does not restyle Applications rows.

### `/search`

Search field and submit stay. Submit is `.btn-primary.srch-go` (the one lapis, `--on-brand`, 52px). Kind chips, source tabs, filters, suggestion clear, cites, chips, and reset are paper, 44px, 28px from 640px. A selected kind or tab is `--lapis-pale` with a `--lapis` border and `--ink` text, not a solid second lapis. The suggestion list stays a combobox. Company letters still use `style={{ background: company.color }}` (organisation colour, D5). The letter glyph is `--on-photo`. Empty heading “Nothing matched” uses `.srch-empty-title` (22px Inter). Offline and error notes keep their words; error uses the existing `role="alert"`.

States in the component: idle, searching (dots), results, nothing matched, offline, error, suggestion list open, a flashed result. Reduced motion stops the dots, the flash, and the suggestion panel animation.

## Gate

| Gate | From the code | Not checked here |
|---|---|---|
| G1 | Owned text is ink, ink-2, ink-3, brand-text, on-brand, sepia, or danger on surface, lapis, or a pale tint. Quick actions are kit glass (ink on the kit) plus lapis / on-brand. The old white-on-grey quick actions are gone. | Measured contrast, including kit glass in dark and reduced transparency, and a cream letter on a light organisation colour. |
| G2 | The named Today failures are sized in CSS: quick actions 48px, jumps 44px under 640px and 28px above, day buttons 44px wide on a phone, ticks 44 / 28, reminder input 44 / 28. Saved and Search controls follow the same split. | Measured hit rectangles, including shared feed rows and the status select. |
| G3 | Owned CSS `font-size` values are 11px or larger. No `clamp()` and no `text-[Npx]` under 11px. `text-sm` in Saved is the app’s 14px utility. | 200% zoom. |
| G4 | Today entrance stagger is gone. Pulse and toast motion are off under reduced motion. Search dots, flash, and suggestion motion are off too. The Saved chevron transition is off. The search switch thumb no longer transitions. | Emulated in a browser. |
| G5 | Content is opaque paper. These files add no `backdrop-filter`. More contrast sets owned card, tab, field, and action borders to `--ink`. Reduced transparency is the global rule on kit glass hosts. | Emulated in a browser. Kit fallback text was not screenshotted. |
| G6 | Owned CSS and the three pages and `components/today/` have no hex, `rgb()`, `hsl()`, or `color-mix()`. `white-space` remains and is not a colour. `company.color` stays. | `design-check` not run. |
| G7 | Must, soon, late, and passed each keep a word or a group title as well as sepia, danger, or ink-2. Day dots sit on a dated button. Selected tabs change fill and border, and `aria-selected` / `aria-checked` stays. | Read on screen. |
| G8 | No new `outline: none`. Search fields dropped theirs so the global `:focus-visible` ring shows. Reminder field uses a lapis border on `:focus-within`. Buttons stay in source order. | Keyboard-only pass. |
| G9 | Sketch, icons, and the company letter are `aria-hidden`. Tabs, kind chips, cites, and the suggestion list keep their names. | Accessibility tree. |
| G10 | No new dialog. No Yes, No, or OK. | Details dialog is outside this task. |
| G11 | Page frame is `Page`. Day strip scrolls inside the card on a phone instead of forcing seven columns into 390px. Search form stacks under 720px. Sheet table still scrolls inside `.saved-sheet`. | Page-level horizontal scroll, 768 and 1024, Electron window. |
| G12 | Empty, error, and done states exist in the three pages as listed above. Loading is the existing data path, not a new spinner. One lapis control is intended per screen, with the limits below. | Triggered in a browser. |

## Limits

- Each Saved row still renders “Official posting” as `.btn-primary` from `OpportunityCard.tsx`. That file is not owned. Overriding `.saved-item a.btn-primary` would also restyle Applications, which uses `saved-item`. On a long Saved list that is more than one lapis.
- Selected category chips use shared `feed-list.css`, not these files.
- The status select’s desktop height (30px) is `applications-base.css`. The Saved phone rule raises it to 44px only under 640px.
- `saved-board.css` is global. Sheet chrome (surface, line, header, hover) also styles the Applications spreadsheet. Column widths were not changed. The 44px phone rule is scoped to `.saved-page`.
- A light organisation colour with a cream letter can fail AA. The colour is content (D5) and was left in place.
- `Masonry.tsx` is unused (only its own export). It was not edited. It has no colour literal and no font size.
- `RoadmapPanel.tsx` is unused (only its own export). It was not edited. It still has `stroke="rgb(21 43 67 / 0.1)"`, `bg-white`, and `text-orange-700`, so it stays in `design-pending.json`.

## Files that can leave `design-pending.json`

No colour literal and no type under 11px, from a source read (not from `design-check`). `design-pending.json` was not edited.

- `src/pages/Today.tsx`
- `src/pages/Saved.tsx`
- `src/pages/Search.tsx` (`company.color` is content, not a literal)
- `src/components/today/Dashboard.tsx`
- `src/components/today/DoToday.tsx`
- `src/components/today/Sections.tsx`
- `src/styles/today.css`
- `src/styles/dashboard.css`
- `src/styles/search.css`
- `src/styles/saved-board.css`
- `src/lib/today/page.test.ts` (unchanged; text assertions only)
- `src/components/Masonry.tsx` (unchanged and unused; already clean)

Keep pending:

- `src/components/RoadmapPanel.tsx`
