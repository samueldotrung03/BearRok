# Task Z — Whole-app shell finish

Judged from the code. No browser was available in this session, and the allowed commands were typecheck, test, and build. The manager runs `verify.mjs`, `design-check`, and the browser gate.

## Exemption list

`dashboard/scripts/design-pending.json` is `[]`. Page tasks A–H had already cleared their files. The manager confirmed that an empty list left one design-check failure, `RoadmapPanel.tsx`. That file is deleted (below), so the scan no longer has a pending path to skip or a missing pending file to reject.

## Dead components

Searched `dashboard/src` for `Masonry` and `RoadmapPanel`. The only matches were their own exports. Nothing imported either file. Deleted:

- `dashboard/src/components/Masonry.tsx`
- `dashboard/src/components/RoadmapPanel.tsx`

`RoadmapPanel.tsx` still had `stroke="rgb(...)"`, `bg-white`, and `text-orange-700` (recorded in task B). Removing it is what lets an empty exemption list pass the colour rule. Gate: G6.

## Shared search focus ring

`dashboard/src/styles/feed-list.css`. `.feed-search` wraps the text inputs on Saved, Search (`srch-input`), and Applications.

The input set `outline: none`, so keyboard focus only changed the wrapper's border colour. `.feed-search:focus-within` now also draws `outline: 2px solid var(--color-brand)` with `outline-offset: 2px`. The same outline is repeated under `@media (prefers-contrast: more)`, so Increase Contrast keeps the ring. Existing background and border declarations on that rule are unchanged.

The input stretches to the wrapper (`align-self: stretch`, `height: auto`). Its floor is 44px below 640px and 28px from 640px. The wrapper stays 44px tall, and the existing phone rule still gives it a 48px minimum, so the box meets both floors and the field fills it. Other rules in the file were not restyled. Gate: G2, G5, G8.

## Phone Ask launcher on /agents

`dashboard/src/components/Assistant.tsx`. The phone launcher is still a separate button, portaled into `#assistant-slot`, keyed by route (`header-${pathname}`). The panel is still `role="dialog"`, `aria-modal="true"`, labelled by `assistant-title`. Close still returns focus to the opener.

The slot lookup no longer runs only when `narrow` or `pathname` changes. While the viewport is narrow, a `MutationObserver` on `document.body` (`childList`, `subtree`) calls `setSlot` whenever `#assistant-slot` is replaced or reconnected, and the observer is disconnected on cleanup. `setSlot` bails out when the element is the same node, so the portal moving into the slot does not loop. Above the phone width the observer is off and the slot is cleared, so the corner launcher is unchanged.

Agents renders `Page` twice on `/agents`: first "Checking your models", then the live board. That replaces the header slot. The old effect kept the launcher in the detached node, so at 390px there was no Ask button. Gate: G8, G11.

## Electron window colour

`dashboard/electron/main.cjs`. The window background was `#0a0b0f` / `#f3f7fc`. It is now the atelier canvas: dark `#16140F`, light `#FBF8F1`, chosen from `nativeTheme.shouldUseDarkColors` when the window is created. A single `nativeTheme` `updated` listener calls `setBackgroundColor` on the live window with the matching colour, so the strip behind the page follows the system theme. The listener is registered once, not inside `createWindow`.

Checked the rest of `dashboard/electron/`, `MenuBarBridge.tsx`, and `StoreProvider.tsx` for the old palette. No other colour literals. Those two components were left unchanged. Gate: G6.

## Could not do

- Did not run `design-check` or `verify.mjs`. The manager runs those.
- Did not open the app, so 390px /agents, the search ring, light and dark window chrome, and keyboard focus return were not seen.
- Did not push or open the pull request. This session may run git (no push), typecheck, test, and build only.
- `website/` and `backend/` still use the old `#f3f7fc` page in places. They are outside this task.
