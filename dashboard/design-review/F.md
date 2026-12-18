# Design review F — Calendar and deadline reminders

Worker judgement from the code only. This session did not run `design-check`, `verify.mjs`, the dev server, or a browser. The manager runs those and the browser gate.

Screen: `/calendar`. `DeadlineNotifier` is mounted on every page and still renders nothing.

## What changed

### Calendar (`/calendar`)

- The page still uses `Page`. Title and subtitle are unchanged. No hero was added.
- Month, week, day, and agenda stay. The stored default is still month. Nothing removes a view.
- The view switch is kit `GlassTabs` (label "Calendar view", `size="lg"`, `highlightClassName="bg-surface"`). The host has `position: relative`. Items are `role="radio"` in one radiogroup, so arrows move the view and Tab leaves in one stop. The page test now looks for that radiogroup and the four labels. It used to look for `role="tab"`.
- One solid lapis action on the page: Add event (`btn-primary` plus `text-white`, which the theme maps to `--on-brand`). Plan "Accept all", the unused brief's "Plan my week", and the chat send are paper. Inside a dialog, the solid is that dialog's main action (Save changes, Add to calendar, or Open details).
- Content sits on `--surface` with `--line` dividers. Glass is the view switch and the undo toast (`GlassCard`, `live`, `relative`). No second glass behind the tabs.
- Have-to and the student's own items are a solid sepia wash. BearRok items (deadline, reminder, starts, roadmap step) are a lapis diagonal stripe. Google events are a dashed ink border. Each row also says the kind (`Deadline`, `Reminder`, `Starts`, `Roadmap step`, `Your own`, `Google Calendar`, or `Suggested`). Done is a line through plus the word "Done". Today is an ink ring plus the word "Today". A clash keeps the warning icon and the count, in `--danger` on `--danger-soft`.
- The month, week, and day grids keep their keyboard behaviour (`moveByKey`). Agenda arrows stay in the DOM and stay visually hidden.
- On a phone, week and day use a stacked day list (44 px rows, a clock on each timed event, the words "All day"). The desktop time grid is unchanged for the server render and the page test, because `usePhoneWidth` starts false when `matchMedia` is absent. A 30-minute desktop event is at least 28 px tall, so it can overlap the next slot by a few pixels. `eventLines` is still called with the unclamped height.
- Phone month (390 px): the card padding drops to 8 px and the grid gap to 1 px, so each day button is at least 44 px wide. Event titles are not drawn in the cell. Up to four items show as lapis dots, and a busier day shows a count. The button name still says how many items it has. The selected day's items are listed in full under the grid, with the kind word and the same stripe, sepia, or dashed pattern. That list is hidden from 640 px up, where the cells keep their titles.
- Phone view switch: Month, Week, Day, and Agenda sit on their own row, icons hidden, each label in full, each control at least 44 px tall. The accessible name is still the full label.
- Side cards (schedule recommendation, Google Calendar, deadlines) are paper. "Plan my week" / "Hide the week plan" stays a paper toggle. Due within seven days is a sepia inset bar and still says the date. Empty deadlines still say they go on your Google Calendar.
- The chat stays a paper field. The send control is a paper circle. Busy is the line "Adding it…". The pulse on the icon is gone.
- Empty, loading bars, clash, plan-not-connected ("Grok will plan once the agents are connected"), and the undo toast are still there. The undo toast sits above the phone dock.
- `BriefCard`, `WeekView`, `DayView`, and `FilterBar` are not mounted. They were restyled anyway. `WeekView` still says "Free" on an empty day. The live week view does not.

### Deadline reminders

- `DeadlineNotifier` still returns `null`. It only fires system notifications when the student already allowed them. No in-app toast was added, because there was no surface to restyle.

### Colour and type

- Owned styles use atelier tokens. `dark-calendar.css` no longer has its own palette. Dark mode follows `theme.css`. `--cx-must` remains as token aliases in `calendar-base.css`.
- `white-space` is the only place the letters "white" appear in the styles, and the checker treats that as a property name.
- `text-white` remains only on `btn-primary` (Add event, the event form submit, and Open details).
- No owned rule or `text-[…]` class sets type under 11 px. The old 10.5 px clash line and the `font-size: 0` pill rules were deleted. Kind and Today words are 11 px.

## Dialog lines

The add and edit event dialog is still a native `<dialog class="cx-event-dialog">`. It was not replaced with `GlassDialog`.

- Removed the icon-only header control: a 28 px button, `aria-label="Cancel"`, showing an X.
- Added a text button, label `Cancel`, class `cx-cancel`, as the first control in `.cx-form-actions`.
- The submit stays last. Its labels are unchanged: `Save changes`, `Add to calendar and Google Calendar`, and `Add to calendar`.
- Delete is still immediate, with the same undo toast. It is not a confirm dialog. The event card's `aria-label` stays `Event`.

## Gate, judged from the code

| Gate | Judgement |
|---|---|
| G1 | Token pairs are the ones task A already checked (`--ink` on `--surface`, `--on-brand` on `--lapis`, `--danger` on `--danger-soft`, `--sepia` on `--warn-soft`). Not measured here. The toast's glass fallback colours live in the kit. |
| G2 | Phone rules at 639 px set min-height 44 px on the view switch, period controls, Add event, agenda and week rows, plan steppers, side controls, dialog actions, and the undo button. Month day buttons get their width from an 8 px card pad and a 1 px grid gap, which is at least 44 px at a 390 px viewport. Desktop controls are at least 28 px. Not measured in a browser. |
| G3 | Owned styles and the kind and Today words are at least 11 px. On a phone the month cell no longer wraps a title into single letters: it shows lapis dots or a count, and the selected day is written out under the grid. 200% zoom was not checked here. |
| G4 | Owned CSS has no keyframes and no new backdrop filter. The chat icon no longer pulses. Kit glass motion is the kit's, plus task A's global rule. Not emulated here. |
| G5 | The grids, side cards, chat, and dialog body are opaque paper. Glass is the view switch and the undo toast. Task A's reduced-transparency and more-contrast rules cover kit hosts. Not emulated here. |
| G6 | Owned stylesheets have no colour literals for the checker, aside from `white-space`. Organisation and poster colours are not on this page. |
| G7 | Kind is a word plus a pattern (stripe, solid sepia, or dashed border). Today is a ring plus the word. Done is a line through plus the word. Clash keeps an icon and a count. Status dots are extra shapes beside those words. |
| G8 | The native dialog still traps focus and closes on Escape and on a backdrop click. The grid still uses `moveByKey`. Focus return and a full keyboard pass were not run. |
| G9 | Decorative icons are `aria-hidden`. The view switch, Add event, period arrows, Today, and Cancel keep accessible names. The "Now" marker has the word Now for assistive technology. The scene is task A's. |
| G10 | Cancel is now a verb and comes first. The submit is last. Labels are not Yes, No, or OK. Delete stays undo. |
| G11 | Glass is on the view switch and the toast. The calendar, side column, and chat are paper. At 390 px the four view labels sit on one full row, icons hidden, words intact. The fixed frame is still 618 px from 1024 px up. Widths were not screenshotted here. |
| G12 | Empty days, hidden-by-filters, nothing due, Google not connected, plan not connected, chat error, and the undo toast are still in the markup. One solid action on the page, as listed above. States were not triggered in a browser. |

## States not checked

No browser, no dev server, no design-check, no verify script. The manager still needs to look at:

- 390, 768, 1024, and 1440, light and dark.
- Reduced motion, reduced transparency, and more contrast.
- Keyboard: view switch arrows, month and week grid arrows, open Add event, Escape, and focus back on Add event.
- Phone week and day as the stacked list, including a 30-minute event and the all-day row. The lens on the view switch may not match a 44 px row.
- Month today ring and the word Today. A BearRok item, a have-to item, a student's own item, and a Google event side by side.
- Empty month, a clash, an accepted plan block, deadlines empty and due soon, Google connected and not connected.
- Chat busy ("Adding it…") and chat error.
- Undo toast, including that it clears the dock on a phone.
- Text over the scene behind the glass tabs and the toast, with glass unavailable.
- Unselected tab labels use the kit's `text-neutral-500` and `dark:text-neutral-400`. Fixing that means editing the kit, which this task cannot do.
