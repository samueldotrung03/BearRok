# Task C — Roadmap and Roadmap list

Judged from the code. No browser was available in this session, so widths, themes, zoom, keyboard, and the reduced-motion, reduced-transparency, and more-contrast gates are not visually confirmed. The manager runs the browser gate.

Dialog lines changed: none. No `window.alert` or `window.confirm`. No button labelled Yes, No, or OK. Visible copy is unchanged. One accessible name changed: each step pip on the journey rail now says "Next step" or "Step", plus ", done" when the step is done.

## /roadmap — journey, overview, and career map

Files: `src/pages/Roadmap.tsx`, `src/components/journey/*`, `src/styles/journey.css`.

The page frame is still `Page`. The career hue (`journey.accent`) is no longer painted onto the scene; `--rm3-accent` stays lapis. The scene remains the one illustrated moment: canvas sky, sepia road, lapis walked path and goal marker, ink for a finished marker. Phase names on the ground stay IM Fell italic. Instrument Serif is gone from titles, progress, fit scores, and section headings; those are Inter semibold.

Chrome sits on paper (`--surface` / `--surface-glass`, which is the same opaque paper). Backdrop blurs on the old mode switch, picker, progress chip, step card, and path tray are removed. Unused `.rm3-modes` and `.rm3-pick` rules are deleted. Menus, the step card, and the cards under the map are paper with a line border.

One solid lapis action in the step panel: "Mark done", "Go to your next step", "Start with the most common option", or "Add to my path" when the path is still empty. Once any option is on the path, Add becomes a quiet button and "Build my roadmap" is the lapis action. "Make this my goal", view tabs, mix chips, and picked plus-buttons use an ink fill. The empty-applications links are ink and paper, not lapis. The goal name on the career map and "Where it leads" on the overview are paper, not a second lapis bar. The goal marker in the scene stays lapis because it is part of the illustration.

States covered in markup, recolored, not opened in a browser: career and application search (including no matches and a typed career the app does not hold), no applications in progress, exploring versus committed, writer ready / writing / failed / not connected, journey, overview, career map with an empty board, mixes, an empty path and a built path, skipped steps, related paths, skills, process, and "what else to add".

## /roadmap/list — the step list

Files: `src/pages/RoadmapList.tsx`, `src/components/roadmap/*`, `src/styles/roadmap.css`, `src/styles/roadmap-evidence.css`.

Content stays on paper cards. The selected goal chip is the page's solid lapis. Field toggles, the coach's first suggestion, the coach send button, and a done checkbox are ink, with a check icon on the done control. "Do this next" is lapis pale with lapis text. Due-soon and "did not fit" use sepia. Overdue uses danger. The toast is ink; a milestone toast is lapis. The coach orb is a still lapis disc. The readiness ring runs sepia to lapis. Progress, week bars, and evidence bars use lapis on surface-3. Instrument Serif is gone from "Your plan", the phase index, the percent, the coach greeting, the week hours, and the readiness score.

The dark-theme duplicate block in `roadmap.css` is deleted; the tokens switch themselves. Reduced motion stops coach, toast, flash, bar, and type animations. A revealed step keeps a steady lapis outline when motion is reduced.

States covered in markup: goal field and goal chips, requirements met and unmet, phases and step rows, week planner including steps that did not fit, coach greeting and a thread with actions, readiness, timeline, suggestions, coming up, summary, toast. Empty coach thread is the greeting. Loading is the typing dots. There is no separate error panel on this route; the journey writer carries the failed and offline lines.

## Gate, from the code

| Gate | Judgment |
| --- | --- |
| G1 | Text uses ink, ink-2, ink-3, brand-text, sepia, danger, or canvas-on-ink / canvas-on-lapis. No text sits on a translucent blur. Scene phase names are sepia on the ground. Not measured on a screenshot. |
| G2 | Phone rules (`max-width: 639px`) set 44px minimums on the journey and list controls, including the week slider, the step status menu, rail pips, and text buttons that were only a line tall. Desktop sizes stay at least 28px. "Plan my week around it" is `min-h-11` below 640px and `sm:min-h-7` (28px) above. The status menu's own stylesheet is 30px; `roadmap.css` overrides it inside `.rm-step`. Scene pins are 76px orbs and were not given a min-height, because the pin box is `width: 0` for the 3D layout. |
| G3 | Owned CSS floors type at 11px. No `text-[Npx]` under 11. Clamp on the scene is a height, not type. 200% zoom was not checked. |
| G4 | `prefers-reduced-motion: reduce` sets `animation` and `transition` to none on the journey tree and on the coach, toast, flash, and bars. Orb hover, focus, next, and burst transforms are cleared. Pointer tilt in `Scene.tsx` does not run when motion is reduced. Dragging the road to change step still works. Hover lifts on controls were removed. The scene may still bob and lift when motion is allowed. |
| G5 | No backdrop-filter remains in the owned CSS. Surfaces are opaque tokens, so reduced transparency and more contrast do not depend on a glass treatment here. Not emulated. |
| G6 | Owned CSS and TSX have no hex, `rgb()`, `hsl()`, `color-mix`, or the words white or black as colours. `white-space` remains. Posters, photos, logos, and organisation colours are not in these files. |
| G7 | Done has a check and the word or a line-through. Next has words ("Do this next", "Next step" on the rail) or a sepia pip plus the accessible name. Writer status has words, not only the dot. Pace, overdue, and milestones use words. The scene's next orb is lapis border plus its label. |
| G8 | Global focus ring still applies. The coach field (`.rm-form`) draws a 2px lapis outline on `:focus-within`, and the input draws the same outline on `:focus` and `:focus-visible`. Search, the note, and the goal rename use a border or lapis-pale ring. The scene pin draws the ring on the orb. Menus close on Escape in the existing key handlers. Not walked with a keyboard in this session. |
| G9 | Scene sky, road, fog, hint, phase lettering, budget bar, and mile dots are `aria-hidden` or `pointer-events: none`. Buttons and links keep their existing names, plus the rail name noted above. The dismiss shade behind a menu is `aria-hidden` and still takes the click that closes the menu. |
| G10 | No dialog copy in these files. Opportunity details stay in the shared card, which this task does not own. |
| G11 | The applications strip wraps: the note stays with its icon, and below 960px the two links sit on the next row. The career-map goal pill is constrained to the column and its title wraps. The "see the mix" chips wrap inside the board instead of widening the page. The board, stage, and page root use `min-width: 0` and `max-width: 100%` so a long row cannot stretch the document. The step rail can still scroll sideways on a phone because each pip is 44px. The manager's first pass found 12px of page scroll at 390 and 952px at a 720px layout (200% zoom); this change is the fix, not yet remeasured here. |
| G12 | Empty, writing, failed, offline, done, and the list's open-plan states exist in the markup. One lapis action is described per screen above. Not triggered in a browser. |

## Owned files that can leave design-pending.json

Free of colour literals and of type under 11px, from a source read:

- `src/pages/Roadmap.tsx`
- `src/pages/RoadmapList.tsx`
- `src/components/journey/CareerMap.tsx`
- `src/components/journey/Overview.tsx`
- `src/components/journey/Scene.tsx`
- `src/components/journey/StepPanel.tsx`
- `src/components/roadmap/Coach.tsx`
- `src/components/roadmap/Momentum.tsx`
- `src/components/roadmap/PathEvidence.tsx`
- `src/components/roadmap/ReadinessCard.tsx`
- `src/components/roadmap/StepRow.tsx`
- `src/components/roadmap/Timeline.tsx`
- `src/components/roadmap/WeekPlanner.tsx`
- `src/styles/journey.css`
- `src/styles/roadmap.css`
- `src/styles/roadmap-evidence.css`

`src/components/roadmap/motion.ts` was not restyled. It has no colour literal. `design-pending.json` was not edited.

## Follow-up after the browser gate

The manager's desktop pass of light and dark looked right. Three failures are fixed in code and still need a remeasure:

- `/roadmap` at 390 and at a 720px layout (200% zoom) scrolled sideways. The empty-applications strip now wraps (text, then the links). The "Toward …" pill and the mix chips stay inside the column.
- `/roadmap/list` "Plan my week around it" was 20px tall. It is now at least 44px on a phone and 28px on desktop.
- The coach field showed no keyboard focus ring because the input cleared `outline` and the form ring was only a shadow. The form and the input now draw a 2px lapis outline.

## Not checked here

This session still has no browser. Light and dark, 390 / 768 / 1024 / 1440, 200% zoom, keyboard only, reduced motion, reduced transparency, and more contrast need the manager's gate again. The shared status menu's arrow artwork and any colours outside `.rm-step` stay in `applications-base.css` and `dark-applications.css`.
