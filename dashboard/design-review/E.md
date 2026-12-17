# Design review E — Applications, portal, and view

Worker judgement from the code only. This session did not run `design-check`, `verify.mjs`, the dev server, or a browser. The manager runs those and the browser gate.

Screens: `/applications`, `/applications/:id`, `/applications/:id/view`. Older board, overview, summary, sheet, and workspace components in the same folder were restyled too. Nothing currently routes to them.

## What changed

### Applications list (`/applications`)

- List and Sheet view are kit glass tabs (`GlassTabs`, label "Applications views"). The host is `position: relative` so the canvas stays on the control.
- One solid lapis action. With rows on the list, that is New application in the header. On an empty list it is the New application button in the empty card, and the header button stays paper. On Sheet view, Create Google Sheet is the solid when it is shown, and New application stays paper until the sheet exists.
- Each row's Open application is a paper button (`.apl-open`), not a second solid. Status stays a word (`statusLabel`) plus a shape: lapis for in progress, sepia for applied. Due-soon is sepia and still says the date.
- Covers stay. A custom application with no photo uses `--surface-2` and `--ink-3`. Kind pills keep `typeMeta.tint` (category colour from shared meta). The fallback pill uses surface and ink tokens.
- Empty, loading ("Loading your applications…"), offline ("Your applications cannot be reached"), filter-empty ("Nothing matches"), and the load-failed banner are paper. The banner is `role="alert"` in `--danger` on `--danger-soft`.
- The offline card has no retry control. That was already true. Nothing was added.
- New application stays a native `<dialog>` (focus trap, Escape, backdrop click). It was not replaced with `GlassDialog`, so the form and the existing tests keep their behaviour. Title uses Inter, not Instrument Serif. Close is 44 px. The error line uses `--danger`. Footer is still Cancel, then Start application.
- Filter chips, search, and selects stay the existing controls. Search and selects are already at least 44 px from the shared feed styles.

### Portal (`/applications/:id`)

- Export (.docx) and View all are kit glass buttons (`GlassButton`, size md, 40 px, 44 px on a phone). Mark as done, or Reopen once it is applied, is the one solid lapis button. Add, Choose files, and the empty-state Try again are paper, so they are not a second solid.
- The writing area and the reader body are plain `--surface` paper in Inter. They are not glass.
- Delete a part and Remove a file use `--danger`. Delete is still immediate, with the same undo toast (8 seconds, Undo, Dismiss). It was not changed to `GlassToaster`, because that would replace the timer. The toast is paper (`--surface`, `--ink`, `--line`).
- Status in the header is still the word from `statusLabel`. Saving, Saved, and Not saved: retrying each have an icon and words. Over the word limit is `--danger` and still says the count.
- Loading ("Opening your application…"), missing, and offline come from `PortalMessage`. Offline's Try again is the solid on that screen, because Mark as done is not on it. Back to all applications is secondary.
- Empty portal states stay: agents looking, agents could not look, agents found no questions, and no parts yet.
- Picking a part on a narrow window still scrolls to the editor. The scroll is `auto` when reduced motion is on, and `smooth` otherwise.
- Spinners use `motion-reduce:animate-none`.

### View all (`/applications/:id/view`)

- Back to the portal is a glass button. Print is the one solid. The reader is the same paper article. Print CSS uses the system `Canvas` and `CanvasText` colours.

### Shared sheet, and the older application components

- Sheet view (also used by Saved): the icon is lapis, not emerald. Errors use `--danger` and `role="alert"`. Other actions are paper. Cell links are at least 44 px tall on a phone.
- Saved details (used by Saved): deadline soon is sepia and still says the date. Apply is solid. Official page is paper. No `text-white` on the solid, so dark lapis uses `--on-brand`.
- Readiness numbers use Inter, and the size is at least 11 px.
- Board, overview, summary, workspace, prompt editor, and the detail sheet drop Instrument Serif and the old slate, orange, emerald, and white utility colours. Urgent dates are sepia with the date words. Sent uses ink plus the word "Sent" and a check icon.

### Colour and type

- Colour literals (hex, `rgb`, the words white and black) are gone from the four stylesheets, aside from `white-space` and a print comment. Dark colour overrides in `applications.css` were removed so the theme tokens cover both themes. `color-scheme: dark` remains on the fields.
- SVG chevrons stay percent-encoded. Light matches `--ink-2` (`#55524b`). Dark now matches dark `--ink-2` (`#b8b0a0`).
- No owned rule sets type under 11 px. `.ap-fact-src` is 11 px. The readiness ring floors at 11.

## Dialog lines

No dialog copy changed.

- New application: title "New application". Buttons remain Cancel, then Start application.
- Board detail sheet: Close only. No alert buttons.
- Delete a part and Remove a file are not dialogs. They stay immediate, with undo.

## Gate, judged from the code

| Gate | Judgement |
|---|---|
| G1 | Token pairs are the ones task A already checked (`--ink` on `--surface`, `--on-brand` on `--lapis`, `--danger` on `--danger-soft`, `--brand-text` on `--surface`). Not measured here. Glass fallback colours live in the kit, which this task cannot edit. |
| G2 | Phone rules at 639 px set min-height 44 px on the list, portal, and sheet controls this task owns. Desktop controls are at least 28 px (`.pt-move` was 22 px and is now 28). Glass button gap in the portal bar is 8 px. Not measured in a browser. |
| G3 | Owned styles and the ring floor are at least 11 px. 200% zoom was not checked. |
| G4 | Owned CSS turns off the application animations and the portal transitions. Tab scroll uses `auto` under reduced motion. Spinners stop. Kit glass motion is the kit's, plus task A's global rule. Not emulated here. |
| G5 | Content is opaque paper. Glass is only on the view switch, Export, View all, and Back. Task A's global reduced-transparency and more-contrast rules cover kit hosts. Not emulated here. |
| G6 | Owned stylesheets have no colour literals for the checker. Kind tints still come from `typeMeta` in shared meta, which this task does not own. Posters and logos are unchanged. |
| G7 | Status, due-soon, over-limit, save state, and errors keep a word or an icon. Applied is sepia, not green, so it is not a success colour. The word "applied" is the signal. |
| G8 | Native dialogs still trap focus and close on Escape. Buttons keep their names. Focus return and a full keyboard pass were not run. |
| G9 | Icons that are decorative are `aria-hidden`. Status, Export, View all, Print, Delete, and Remove keep accessible names. The scene is task A's. |
| G10 | New application already had a title and verb buttons, Cancel first and Start application last. No alert was rewritten. Delete stays undo, not a dialog. |
| G11 | Glass is on controls. The writing area, reader, rows, and sheet table are paper. Widths 390, 768, 1024, and 1440 were not screenshotted. |
| G12 | Empty, loading, error, and done copy is still on each route. One solid action per screen, as listed above. States were not triggered in a browser. |

## States not checked

No browser, no dev server, no design-check, no verify script. The manager still needs to look at:

- 390, 768, 1024, and 1440, light and dark.
- Reduced motion, reduced transparency, and more contrast.
- Keyboard: open New application, Escape, and focus back on New application. Portal tabs, Add menu, delete and undo, Mark as done and Reopen.
- Empty list, loading, offline, filter-empty, and the load-failed banner.
- Portal loading, missing, offline, agents looking, agents failed, no questions found, and a finished application (Reopen).
- Undo toast still leaves after 8 seconds.
- View all and Print.
- Sheet view with and without a linked Google Sheet.
- Text over the scene behind the glass buttons, with glass unavailable.
