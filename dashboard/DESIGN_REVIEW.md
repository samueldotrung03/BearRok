# Design review

## Milestone: shell and Feed

Screen: the app shell (scene, page header, dock, profile menu, data badge, assistant, spotlight, window drag region, and the shared card, reason, status, photo and ask pieces) and the Feed route `/`. Today, Saved, Search, Roadmap, Discover, Applications, Calendar, Agents, Profile, Settings and the account pages are not restyled here. `/today` was not opened.

### What

Phone controls on the shell and Feed were shorter than 44 px. The Why close control was 28 px. Filter footer actions, Clear filters, Undo, detail close, roadmap add, ask chips, the ask send button, and spotlight rows were 40 px. The phone dock gap was 6 px. The wordmark link on a page header was only as tall as the 36 px mark.

### Why

Apple gate G2, and design rule 2: at 390 px every control is at least 44 px, and glass buttons stay at least 8 px apart. Desktop controls that are already at least 28 px were left at their desktop size.

### Fix

At a viewport of 639 px or narrower, those controls use a 48 px row, the kit's large size. The phone dock gap is 8 px. The wordmark link is at least 48 px. The changes are in `src/index.css`, `src/styles/feed-list.css`, `src/styles/feed-stage.css`, `src/styles/why.css`, `src/styles/opportunity-details.css`, `src/styles/spotlight.css`, `src/styles/assistant.css`, `src/components/ProfileMenu.tsx`, `src/components/Assistant.tsx`, and `src/state/live.tsx`.

### Gate

| Item | Result |
| --- | --- |
| G1 Contrast | Not checked on screen. Token pairs were not run through `design-check`. A hand estimate puts light sepia `#8B6B4A` on canvas `#FBF8F1` near 4.6:1. Text over the scene was not seen. |
| G2 Control size | Sizes above are set in CSS. They were not measured in a browser. |
| G3 Type size | A search of the shell and Feed files found no text under 11 px. `design-check` did not run. 200% text size was not checked. |
| G4 Reduced motion | The `prefers-reduced-motion` rule is in `src/styles/theme.css`. It was not emulated. |
| G5 Reduced transparency and more contrast | Both rules are in `src/styles/theme.css`. They were not emulated. |
| G6 Light and dark | Both token sets are in `src/styles/theme.css`. The screens were not viewed. `design-check` did not run. |
| G7 Colour is not the only signal | In the Feed source, selection uses `aria-pressed` or a tab name, and empty, loading and error lines use words. Not confirmed on screen. |
| G8 Keyboard | Focus rings, Escape on the assistant and spotlight, and named controls are in the source. No keyboard-only pass was done. |
| G9 Names | The scene is `aria-hidden` and `pointer-events: none`. Control names were read in the source, not in an accessibility tree. |
| G10 Dialogs | Not opened. |
| G11 Layout | Not viewed at 390, 768, 1024 or 1440. The Electron window was not started. |
| G12 States | Feed source includes loading, empty, caught up, filter empty, disliked empty, and the undo line. They were not triggered. |

### States checked

- `npm run typecheck` exits 0, including the kit declaration build.
- `npm test`: 76 files, 607 tests passed.
- `npm run build` exits 0.

### States not checked

Light and dark, 390 px and 1440 px, 200% text, keyboard only, reduced motion, reduced transparency, increased contrast, the Electron window, and screenshots of `/` and `/today`. `node dashboard/scripts/verify.mjs` and `node dashboard/scripts/design-check.mjs` were not run. The dashboard dev server was not started. This milestone does not pass the gate until those checks have been seen.

Shell and Feed milestone. Rules G1–G12 were reviewed from the source. Phone hit areas were fixed in CSS. The visual gate and `design-check` are still open.
