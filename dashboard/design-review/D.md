# Design review D — Career discovery

Worker judgement from the code only. This session did not run `design-check`, `verify.mjs`, the dev server, or a browser. The manager runs those and the browser gate.

Screen: `/discover`. Compare, path detail, and the career chat are restyled in the same folder. Nothing on this route mounts them. The opportunity details sheet opened from a path is the shared `Details` component, which this task does not own.

## What changed

### Choose a career

- The search panel is paper (`--surface`, `--line`). The field, chips, and "Not sure? Find my path" stay the same controls. Pressing `/` still focuses the field, and it now also does nothing while a dialog is open (`dialog[open]` or `[role="dialog"]`).
- The career input fills the field. The field is 40 px on desktop and 44 px below 640 px. Keyboard focus draws the shell ring: 2 px `--color-brand`, 2 px outside the field, in light, dark, and more contrast. The `/` hint is hidden below 640 px and on touch (`hover: none`).
- Learn is the one solid lapis action while the finder is closed. While the finder is open, Learn is paper, and the quiz owns the solid.
- Quick picks and career interests stay chips. A chosen chip is a lapis border and pale fill, with the label in the brand colour, not a second solid.
- Empty ("Type a career above…"), loading ("Asking your agents about …"), and the error line with Try again stay paper. The error is `role="alert"`.

### Career guide

- The four parts stay a vertical WAI-ARIA tablist (`role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`). Keys 1 to 4 still switch parts, and they do nothing while a dialog is open. Kit `GlassTabs` was not used: it is a radiogroup, its labels do not wrap, and its tallest size is 40 px, under the 44 px phone minimum. A radiogroup would also drop the two-line status under each part.
- Tabs are at least 44 px tall and wrap under 1024 px instead of scrolling sideways. The chosen tab is pale lapis with a lapis bar. Part icons are sepia until that part is ready, then lapis. A failed part is `--danger` and still says why. The working icon blink stops under reduced motion.
- The guide title uses Inter. Add more, Search again, Add to my career interests, and Make this my goal are paper. Search this part again stays paper.
- The roadmap link at the end of "how to start" is paper, with a lapis icon tile. It is not a second solid.
- Empty parts, a failed guide, the out-of-balance alert, the partial status, and the offline status keep their copy.

### Add more

- The window is a kit `GlassDialog`. The pane has `position: relative` so its canvas stays on it. Long content scrolls inside `.dc-ask-scroll`. The pane itself is not a scroll box.
- Send to the agents is a lapis submit. It is not a close button, so the window stays open while the agents work. Cancel is first.
- Focus starts on the text box. On close, focus is sent back to the Add more button that opened the window (`finalFocus`, and a frame later in case the pane has already unmounted).
- Working, suggestions loading, no suggestions, earlier asks, and the error line stay. The live dot is lapis.

### Find my path (quiz and matches)

- Intro, questions, "Weighing your answers…", and the result title use Inter. The streamed explanation and the count-up percent still stop under reduced motion (`motion.ts`, unchanged). Thinking lines also lose their stagger animation in CSS.
- Start the quiz, and on the result Make it my goal or Already your goal, is the solid. On a question, the choices are the action: the chosen one is a lapis border and pale fill, and Back / Next / Skip stay quiet. There is no second solid on that step.
- Match rows are paper. The meter fill is lapis. Goal, moved up, and the level pill keep their words. Compare toggles are not on this route (`compare={[]}`). A toggled one, in the component, is pale lapis rather than a solid, so it does not compete with Learn.

### Compare, path detail, and ask (not mounted)

- Side by side: Inter title. The highest match number uses `--brand-text`. "None" (no core skills left to build) uses `--brand-text` and still says None. One solid in the table: Your goal · roadmap when the goal is in the table, otherwise Set as my goal on the strongest match. The other columns are paper. The table is `min-width: 640px` inside a horizontal scroller.
- Path detail: Inter title and counts. Set as my goal is the solid. When it is already the goal, that button is paper and there is no solid on this article. For and Against keep their icons and names; For is lapis, Against is sepia. You have this uses `--brand-text`. Liked is a filled heart in sepia. Opportunity kind tiles still use `typeMeta.tint` from shared meta.
- Ask about this career: Inter empty title. The orb is solid lapis. Unknown answers are sepia on `--warn-soft` and still say "Not in the data". Suggested chips and the ask field come from shared ask styles this task does not own.

### Marks, colour, and type

- Path marks ignore the old per-path hue. A stable hash of the path id picks lapis or sepia, and the icon is what tells paths apart. `hue` stays on the props so callers can still pass it.
- Colour literals (hex, `rgb`, `color-mix`, and the words white and black) are gone from the owned page, components, and `discover.css`, aside from `white-space`. The percent sign was `0.5em` (measured as 8 px) and is 11 px. Skill tags and year labels that were 10 px are 11 px. No owned `text-[…]` size is under 11 px.
- Dark overrides that repeated colours were removed. Tokens already switch with the theme. The old native-dialog scrim, unused now, is `--ink` at 0.4 in light and `--canvas` at 0.72 in dark.

## Dialog lines

One dialog. Wording of the title, the question, the suggestions, the history, and Send is unchanged. Two things moved to match the alert rule:

- The icon button `aria-label="Close"` is now a visible Cancel, and it is the first button.
- Send to the agents (or Sending, or Agents working) is the last button. It submits the form and does not close the window.
- The title `Add more to {part}` now leads. The career name follows it. Both strings are the ones the window already used.

No other dialog, and no other copy, changed.

## Gate, judged from the code

| Gate | Judgement |
|---|---|
| G1 | Text uses the token pairs task A checked (`--ink` on `--surface`, `--brand-text` on paper, `--on-brand` on `--lapis`, `--danger` on `--danger-soft`, `--sepia` on `--warn-soft`). Not measured here. The dialog's dim and glass fallback colours live in the kit. |
| G2 | Phone rules below 640 px set the search field to 44 px and the input to the full height of that field. The same rules set min-height 44 px on chips, paper buttons, Learn, the solid, runners, and the ask close. Compare, dismiss, and progress dots are 44 px squares on a phone. Tabs are 44 px. Desktop controls are at least 28 px; the search field stays 40 px. The level pill (22 px) is a label. The `/` hint is hidden on a phone and on touch. |
| G3 | Owned styles and `text-[…]` sizes are at least 11 px. 200% zoom was not checked. |
| G4 | `motion.ts` already skips the count-up, the streamed text, the smooth scroll, and the quiz timers. CSS now also stops the working-icon blink, the ask and road motion, bar and hover transitions, and the thinking-line stagger. Kit dialog motion is the kit's, plus task A's global rule. Not emulated here. |
| G5 | Guide, quiz, matches, and chat are opaque paper. Glass is the Add more pane only. Task A's reduced-transparency and more-contrast rules cover the kit. Owned panels also drop any leftover blur and use `--canvas` under reduced transparency, and stronger borders under more contrast. Not emulated here. |
| G6 | Owned files have no colour literals for the checker, aside from `white-space`. Path hues are no longer painted. `typeMeta.tint` on path-detail leads still comes from shared meta. |
| G7 | Level, goal, moved up, for, against, have, liked, failed, offline, and out of balance each keep a word or an icon. Sepia is not used as a success green. |
| G8 | The dialog is the kit's: title, Escape, and a focus trap are the kit's. Focus is aimed at the text box on open and back at Add more on close. `/` and keys 1 to 4 ignore an open dialog. The career field uses the shell ring (`outline: 2px solid var(--color-brand); outline-offset: 2px`) on `:focus-within`, including more contrast. The ask field still uses a lapis border and a pale ring. A full keyboard pass was not run here. |
| G9 | Decorative marks, icons, the live dot, and the toast check are hidden from assistive technology. Tabs, Add more, Learn, Cancel, and Send keep their names. The scene is task A's. |
| G10 | Add more has a title. Cancel is first, Send to the agents is last, and neither label is Yes, No, or OK. |
| G11 | Glass is the dialog only. Content is paper. The compare table scrolls inside its wrap from 640 px. Widths 390, 768, 1024, and 1440 were not screenshotted. The guide tabs wrap instead of requiring a sideways scroll. |
| G12 | Empty, loading, error, and done copy is still on the route, including a failed part, a failed guide, suggestions still writing, agents working, and the goal toast. One solid on the route, as listed above. States were not triggered in a browser. |

## States not checked

No browser, no dev server, no design-check, no verify script. The manager still needs to look at:

- 390, 768, 1024, and 1440, light and dark.
- Reduced motion, reduced transparency, and more contrast.
- Keyboard: `/` focuses the search; 1 to 4 switch parts; Escape closes Add more and focus returns to that part's Add more; `/` and 1 to 4 do nothing while it is open.
- Empty guide, agents working, error with Try again, offline, out of balance, a failed part, and Search again.
- Quiz intro, a question, weighing, and the result, including Make it my goal and the toast.
- Add more: suggestions loading, no suggestions, an earlier ask, agents working, and Send disabled until there is text.
- Text over the scene behind the dialog glass, with glass unavailable.
- Compare, path detail, and the career chat are not on the route, so a browser pass of `/discover` will not show them.
