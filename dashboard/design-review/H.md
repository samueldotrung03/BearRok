# Task H — Profile, Settings, account pages, résumé review

Judged from the code. No browser was available in this session, so widths, themes, zoom, keyboard, and the reduced-motion, reduced-transparency, and more-contrast gates are not visually confirmed. The manager runs the browser gate. `design-pending.json` was not edited.

## /profile — Experience, Career interests, Restrictions, Custom notes

Files: `src/pages/Profile.tsx`, `src/pages/ProfileExperience.tsx`, `src/styles/resume.css`, `src/components/resume/ResumeReview.tsx`.

The page frame is still `Page`. The four sections are a `GlassTabs` control (glass on the control only). On a phone the tabs stack, because the four labels do not fit one lens row at 390px; each item is at least 44px tall there. The panel is a section named with the current tab. Content sits on the paper card with line dividers.

Autosave copy is unchanged: Saving…, Saved, Saved on this device, and the idle line. Empty notes stay a dashed paper prompt; "Write a note" is the one solid lapis action on that empty state. An open note uses a quiet "New note". Tick lists stay native checkboxes. The row is the hit target (44px on a phone, 32px from 640px). The box itself is 18px. Selected chips are not used here; a ticked row is ink text on a pale hover, plus the checked box.

Experience entries, the résumé upload, and the links use paper. "Done" on an open entry, and "Add" when the list is empty, are the lapis action. Delete on an entry is still immediate (no new dialog) and is danger text. Résumé states in markup: sign-in required, reading, error with Try again, a saved file that is readable or not, and the review dialog.

## /settings — Appearance, Connections, On this computer, Agents and reminders, Account and data

Files: `src/pages/Settings.tsx`, `src/pages/SettingsMore.tsx`, `src/components/ThemePicker.tsx`, `src/components/settingsParts.tsx`, `src/components/ModelConnections.tsx`, `src/components/settings/GoogleConnections.tsx`, `src/components/NotifySettings.tsx`, `src/components/ShortcutSettings.tsx`.

Appearance is the kit's `GlassTabs` (Light and Dark, the only choices the app has). The old `.theme-picker` class is not used, so the unowned rules in `theme.css` do not size it. On a phone the tabs are at least 44px.

Rows, status, notes, and buttons share `settingsParts`. Status is words plus a dot: on is pale lapis, off is surface-3, waiting is pale lapis with a sepia dot, warning is sepia. Errors use danger. The kit Switch is not used. Its visible label would add copy, an empty label would drop the accessible name, and its on-colour cannot be a token. The existing switch keeps its accessible name. The track is 28px and the hit target is 44px.

Connections keep one lapis action per row (Connect, Use for agents, Check again). That is the existing hierarchy: each row is its own choice, and the page has more than one of them. Disconnect, Stop waiting, and the sheet links are quiet. Google text actions and the sheet address field are 44px on a phone and 28px from 640px. Command samples sit on surface-3. Google markup is still plain React, so the server render test does not mount glass.

On this computer, the permission switches are the same control. Agents and reminders: the schedule and the reminder chips stay paper and wrap, because the sentences would break a glass lens. A chosen chip is pale lapis, ink text, and a check icon, not a second solid lapis. "Run now" is the lapis action in that card.

Account and data: Download, Change password, and Resend link stay quiet or primary as before. Sign out (only when there is an account), Clear history, Start a clean demo, and Delete account open alert dialogs. A guest still has Sign in, with no dialog. Keyboard shortcuts use the same row buttons. The key being recorded is a lapis chip with on-brand text; it is a status, not a second button.

## /signin, /signup, /forgot-password

Files: `src/auth/ui.tsx`, `src/pages/signin.css`, `src/pages/SignIn.tsx`, `src/pages/SignUp.tsx`, `src/pages/ForgotPassword.tsx`. `src/auth/AuthProvider.tsx` has no interface and was left as it is.

The marketing hero is gone. The scene already mounted by the app stays behind a centered paper card (`max-w-md`). There is no dock. The wordmark and the appearance tabs share one wrapping row. Titles are Inter, not a display face. The page scrolls; nothing inside the card is a fixed-height scroller. On the desktop app the card starts below the drag strip, and the controls are no-drag.

Every provider button, message, and signup step remains. Google, X, Back, Skip, and the guest link are quiet paper buttons. The submit is the one solid lapis action. Password rules use a sepia mark and the words, not a green dot. Class year is a paper segmented control that wraps; Sophomore can wrap inside its cell. Interest chips are paper, pale lapis when chosen. The step list sticks to the top of the card and names only the current step, with the others available to assistive technology. Empty, invalid, sent, and error messages are the existing `Message` tones: danger, surface-2, or pale lapis.

## Résumé review

The discard step stays a native `dialog` (`class="rr-dialog"`, `aria-labelledby="rr-title"`, inner `role="alertdialog"`). It is not a glass dialog, because the test renders that markup and the review is a long form, not a two-button alert. The title is Inter at 1.25rem. Discard is no longer the solid lapis button: it is danger text (`rr-danger`) and it is not focused first. "Keep reviewing" stays the first button and takes focus. Button words are unchanged. Controls are 44px below 640px and 28px from there; the close control is 44px and 32px. The focus ring is the global one. Reduced motion stops the spinner. Reduced transparency drops the backdrop blur. `color-mix` is gone.

## Dialog lines that changed

Copy elsewhere is unchanged. These are the alert-rule edits:

- Clear history: the safe button "Keep" is now "Cancel", and it is first. "Clear" stays last, in danger, and is not the default.
- Start a clean demo: "Keep" is now "Cancel", first. "Clear and reload" stays last, in danger.
- Delete account: the title is now "Delete my account?" (the question mark is new). Cancel is first; it used to follow "Delete forever". "Delete forever" stays last, in danger, and stays disabled until the field says DELETE. The row sentence is repeated as the dialog description: "Removes your account and everything the agents hold about you. This cannot be undone." A failed delete stays in the dialog.
- Delete note: "Keep" is now "Cancel", first. "Delete" stays last, in danger.
- Sign out, only when an account is signed in: new title "Sign out?" and a new Cancel before "Sign out". "Sign out" is last and in danger. A failed sign-out stays in the dialog. Guest "Sign in" is unchanged and has no dialog.
- Résumé discard: no word changed. "Keep reviewing" then "Discard". Discard is no longer drawn as the primary.

## Gate, from the code

| Gate | Judgment |
| --- | --- |
| G1 | Text uses ink, ink-2, ink-3, sepia, danger, or on-brand on lapis. Content sits on opaque paper. The account card is paper on the scene. Not measured on a screenshot. Kit tab labels use the kit's own neutral text; that file is not owned. |
| G2 | Text buttons and fields are `min-h-11` below 640px and `sm:min-h-7` (28px) from there, including Google's text actions, the sheet field, résumé buttons, and auth fields. Icon buttons are 44px and 32px. The switch track is 28px with a 44px hit target. Tick rows are 44px and 32px; the 18px box is inside the row. Signup step numbers are status, not controls. |
| G3 | Owned CSS and TSX have no `font-size` or `text-[…]` under 11px. The résumé flag is 12px. 200% zoom was not checked. |
| G4 | Account card rise and colour transitions stop under `prefers-reduced-motion`. The résumé spinner stops. Glass motion is the kit's, and the global rule already covers it. Not emulated. |
| G5 | Account and profile content do not use a backdrop blur. Appearance and profile tabs are kit glass, covered by the global reduced-transparency and more-contrast rules on `[data-glass-host]`. The résumé backdrop blur is cleared under reduced transparency. Not emulated. |
| G6 | Owned CSS and TSX have no hex, `rgb()`, `hsl()`, `color-mix`, or the words white or black as colours. Photos, logos, and organisation colours are not painted here. |
| G7 | Chosen schedule, reminder, interest, and class-year options use a check or a selected surface plus the words and `aria-pressed` or the native control. Status pills keep their words. The switch keeps `aria-checked`. |
| G8 | `outline-none` is removed from the note title, the sheet field, the résumé title, and the résumé fields, so the global focus ring shows. Account inputs do not clear the outline. Dialogs are the kit alert, which focuses Cancel first, or the résumé dialog, which focuses "Keep reviewing". Escape still cancels the résumé dialog. Not walked with a keyboard. |
| G9 | Decorative icons are `aria-hidden`. The résumé progress marks are `aria-hidden`. Buttons keep their existing names. The profile panel is named with the tab's words. Theme tabs keep the label "Appearance". |
| G10 | See the dialog lines above. Cancel (or "Keep reviewing") is first. The dangerous action is last, in `--danger`, and is not the default. Titles say what happens. No Yes, No, or OK. |
| G11 | Profile tabs stack on a phone. Schedule, reminder, interest, and class-year choices wrap. The account column is `max-w-md` and the header row wraps. Google actions wrap. Not measured at 390, 768, 1024, or 1440. |
| G12 | Empty, loading, error, and done states listed above exist in the markup. One lapis action is the rule on profile, account forms, and each settings card, except Connections, where each model or Google row keeps its own connect action. Not triggered in a browser. |

## Owned files that can leave design-pending.json

Free of colour literals and of type under 11px, from a source read:

- `src/auth/AuthProvider.tsx` (unchanged; no interface)
- `src/auth/ui.tsx`
- `src/components/ModelConnections.tsx`
- `src/components/NotifySettings.tsx` (unchanged; it already used the shared rows)
- `src/components/ShortcutSettings.tsx`
- `src/components/ThemePicker.tsx`
- `src/components/resume/ResumeReview.tsx`
- `src/components/settings/GoogleConnections.tsx`
- `src/components/settingsParts.tsx`
- `src/pages/ForgotPassword.tsx` (unchanged; it uses the shared account shell)
- `src/pages/Profile.tsx`
- `src/pages/ProfileExperience.tsx`
- `src/pages/Settings.tsx`
- `src/pages/SettingsMore.tsx`
- `src/pages/SignIn.tsx`
- `src/pages/SignUp.tsx`
- `src/pages/signin.css`
- `src/styles/resume.css`

## Not checked here

This session has no browser. Light and dark, 390 / 768 / 1024 / 1440, 200% zoom, keyboard only, reduced motion, reduced transparency, and more contrast need the manager's gate. The kit's own tab and dialog colours were not edited. If a gate measures the checkbox box rather than its row, the box is 18px.
