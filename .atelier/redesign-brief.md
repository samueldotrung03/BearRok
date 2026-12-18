# Brief: redesign the whole BearRok app in the liquid glass atelier style

Status: active, started 2026-12-17. Owner request: "redesign the whole app" with the liquid
glass setup, "all the Apple design guidelines have to pass before ship". The owner is not
available for questions until the app is done. Nothing is pushed, merged or published.

## Goal

Every route of the dashboard app (`dashboard/src/App.tsx`) looks, reads and moves in Samuel's
liquid glass atelier style, built on the kit that setup commit `8c29266` installed, and
passes `dashboard/DESIGN_RULES.md` plus the Apple guideline gate below. Behaviour, data,
routes and tests stay as they are.

Excluded: `website/`, `backend/` (including `backend/public/*.html`), new features, copy
rewrites, any edit inside `dashboard/src/components/liquid-glass/`.

## Before and after

Before (`docs/screenshots/today.png`): a saturated blue sky header, white Instrument Serif
headline, white cards, DM Sans, a blue brand button, a dark slate "Ask BearRok" pill.

After, the same `/today` route: daylight canvas `#FBF8F1` with the slow `Scene` behind it;
the dock, header controls, tabs, menus, dialogs and "Ask BearRok" are kit glass; the stat
cards and lists sit on plain warm paper with fine ink dividers; text is ink `#1B1A17` in
Inter; exactly one solid lapis `#1F4FB8` action on the screen; a faint sepia sketch along
one edge. Switching Settings → Appearance to Dark gives the atelier dark values. With
"Reduce motion" on, the scene is still; with "Reduce transparency" on, glass is opaque.

## Read first (every worker)

1. `~/.claude/skills/synced/b338435c-62d4-4d0a-bfac-1766ec9ee260_4a6af6db-1f87-41fc-91c4-d7b0d13c6842/design-liquid-glass-atelier/SKILL.md`
   whole file. This app is **App mode, Guide A**. It is the design authority.
2. `dashboard/LIQUID_GLASS.md` and `dashboard/DESIGN_RULES.md`.
3. Kit docs, local only, never online: `~/.claude/vendor/liquid-glass-design_clone/skills/liquid-glass/SKILL.md`,
   then `references/layout.md`. `references/components.md` is 270 KB: search it for the one
   component you need, do not read it whole.
4. This brief. Setup is done; do not rerun `design-liquid-glass-setup`.

## Repository evidence

- Stack: React 19, Vite 8, Tailwind v4, Electron shell (`dashboard/package.json`). Kit path: React.
- Setup commit `8c29266`: kit in `dashboard/src/components/liquid-glass/` (identical to the
  local kit, commit `476bd84`), `Scene` in `dashboard/src/components/scene/` (not mounted),
  atelier tokens appended in `dashboard/src/index.css`, Inter and IM Fell English loaded in
  `dashboard/src/main.tsx`, `@/` alias in `tsconfig.json` and `vite.config.ts`.
- Styling today: Tailwind utilities inline in TSX plus about 20,800 lines of CSS:
  `src/index.css` (2,875 lines: shell, dock, reel, and page sections for calendar, roadmap
  evidence, applications, opportunity details), `src/styles/*.css`, `src/pages/signin.css`.
  Theme tokens in `src/styles/theme.css` (`--surface*`, `--ok`, `--warn`, `--danger`, dark
  values under `:root[data-theme='dark']`), dark overrides in `dark-shell.css` and
  `dark-apps-cal.css`. Over 1,000 hard-coded colours in CSS, some in TSX.
- Shell: `src/components/Page.tsx` (sky header, used by every page), `Dock.tsx`,
  `ProfileMenu.tsx`, `Assistant.tsx`, `Spotlight.tsx`, `Brand.tsx`. Theme switch: `src/lib/theme.ts`.
- Baseline on `8c29266`: `npm run typecheck` passes. `npm test`: 605 of 606 pass. The one
  failure, `src/lib/cal/planner.test.ts` "only places blocks for real calendar items", pins
  `TODAY = '2026-11-18'` while `src/data/sample.ts` dates follow the real clock. It is a
  test defect, not a design matter.
- `.atelier/plan.md` (2026-11-22) kept the Agents page out of the atelier palette. The
  owner's new request covers the whole app, so that note no longer applies to colour and
  glass. The live map's structure, states and behaviour described there stay.

## Decisions (made by the manager for the absent owner; all reported at hand-over)

| # | Decision | Reason |
|---|---|---|
| D1 | Scope is the dashboard app: 17 routes, the shell, the Electron window colours. | "The app" is the dashboard; `website/` is built output of a landing page. |
| D2 | The app's tokens change value, not name: `--color-canvas` `#FBF8F1`, `--color-ink` `#1B1A17`, `--color-ink-2` `#55524B`, `--color-brand` and `--brand-text` → lapis, `--font-sans` → Inter. Sky gradients go. Instrument Serif and DM Sans leave the UI. | One move shifts every page; the skill names these colours and Inter. |
| D3 | Light and dark both stay, switched as today. Dark uses the skill's values: canvas `#16140F`, ink `#EFE9DC`, secondary `#B8B0A0`, lapis `#93ADF0`, sepia `#C7A67F`. | Dark is an existing feature and Apple expects both appearances. |
| D4 | Colours are canvas, ink, lapis, sepia and their tints. One extra token, `--danger`, a muted red, only for destructive actions and error text, always with an icon or words. `--ok` and `--warn` become ink or sepia with an icon and words. | The skill allows four colours; Apple expects destructive actions to be marked. |
| D5 | Content keeps its own colours: opportunity posters (`src/lib/poster.ts`, `components/feed/`, `styles/poster.css`), photos, organization logos, the BearRok mark. Grok bots keep their shapes; their fills move to lapis, sepia and ink tints. | The skill keeps a product's own colours inside real imagery. |
| D6 | Glass is for the interface layer only: dock, header controls, tabs, toolbars, menus, popovers, dialogs, toasts, the assistant, at most one focal card per screen. Lists, text, tables and forms sit on plain or lightly tinted paper. Never glass on glass. | Guide A step 6 and Apple's Liquid Glass guidance. |
| D7 | Kit files are never edited and the app keeps its strict compiler options for app code. The kit reaches app code through declarations (recommended: a TypeScript project reference from `tsconfig.json` to `tsconfig.kit.json`). | Settles the open point in `LIQUID_GLASS.md`. |
| D8 | Existing copy stays. Only dialog buttons that break the alert rule change (verb buttons, Cancel first, main action last, never Yes/No/OK). Each changed line is recorded. | The skill asks that Samuel sees new wording before shipping. |
| D9 | No hero, slogan or marketing section anywhere in the app. Page titles shrink to app density. | Guide A. |
| D10 | The date-pinned planner test is fixed in the test only. | Needed for a green gate; planner behaviour is out of scope. |

## Apple guideline gate

Every milestone passes all of G1 to G12 for the screens it touched, in light and dark, and
records the result in `dashboard/DESIGN_REVIEW.md` (screen, What, Why, Fix, states checked,
states not checked). A failed G item blocks the milestone.

| # | Check | How |
|---|---|---|
| G1 | Text contrast is at least 4.5:1 (3:1 for text 24 px and up, and for control borders and icons), over the lightest and darkest part of the scene, and with glass unavailable. | `design-check` computes token pairs; look at screenshots for text over the scene. |
| G2 | Every control is at least 44 × 44 px at 390 px wide, and at least 28 × 28 px on desktop, with 8 px or more between glass buttons. | Measure in the browser. |
| G3 | No text under 11 px. At 200% text size nothing essential is clipped, overlapped or lost. | `design-check` for sizes; browser zoom for 200%. |
| G4 | Reduce Motion: no travel, zoom, blur, stagger or drift; the final state shows at once; every outcome is still reachable. | Emulate `prefers-reduced-motion`. |
| G5 | Reduce Transparency and Increase Contrast: glass and translucent surfaces become opaque canvas with a visible border. | Emulate `prefers-reduced-transparency: reduce` and `prefers-contrast: more`. |
| G6 | Light and dark both complete: no hard-coded colour outside tokens and content. | `design-check` colour rule. |
| G7 | Colour is never the only signal: state also has an icon, a word or a shape. | Read each status, error and selection. |
| G8 | Full keyboard use: logical order, a visible focus ring on every control, Escape closes, focus returns to the opener, no trap. | Keyboard-only round trip of the screen's main task. |
| G9 | Every control has an accessible name; decorative layers (scene, sketches, visual copies) are hidden from assistive technology and take no clicks. | Read the accessibility tree. |
| G10 | Dialogs and alerts: a title that says what happens, verb buttons, Cancel first, main action last, a destructive action marked and never the default. | Open each one. |
| G11 | Layout: 390 px, 768 px, 1024 px and 1440 px with no horizontal scroll or overlap; the macOS traffic lights and window drag region stay clear; glass sits on the control layer, not on content. | Screenshots at each width; `npm run app:dev` for the window. |
| G12 | Every screen has its empty, loading, error and done states, with feedback beside the control, and one dominant action. | Trigger each state. |

## Verification

`node dashboard/scripts/verify.mjs` (created in task A) runs, from any checkout: `npm ci`
when `dashboard/node_modules` is missing, `npm run typecheck`, `npm test`, `npm run build`,
and `node scripts/design-check.mjs`. All must exit 0. Expected: every test passes, no
type errors, a production build, and `design-check` printing each rule as passed.

`design-check` asserts: the kit folder matches its recorded checksums; G1 token pairs in
light and dark; no font size under 11 px; no colour literal in `src/` CSS or TSX outside
token files, content files and a shrinking list of not-yet-converted files; no
`window.confirm`/`window.alert`, no button labelled Yes, No or OK; the reduced-motion,
reduced-transparency and more-contrast rules exist.

Manual: each worker previews its screens in the Browser panel and saves screenshots at
390 px and 1440 px, light and dark, to its artifact directory.

## Task ledger

One worker at a time (project worker limit is 1). Each task is a fresh session, starts
from the tip of `review/liquid-glass-redesign`, and is integrated and verified by the
manager before the next starts. Phase 2 and 3 are registered when the phase before is
verified, with that tip as the base.

| ID | Phase | Task | State |
|---|---|---|---|
| A | 1 | Foundation, shell and the Feed route (`/`), end to end | ready |
| B | 2 | Today, Saved, Search | pending A |
| C | 2 | Roadmap and Roadmap list | pending A |
| D | 2 | Discover | pending A |
| E | 2 | Applications, portal, application view | pending A |
| F | 2 | Calendar | pending A |
| G | 2 | Agents | pending A |
| H | 2 | Profile, Settings, sign-in, sign-up, forgot password | pending A |
| Z | 3 | Whole-app audit against the gate, Electron window, screenshots, visible-text list | pending B–H |

Handoff for every task: changed files, commit, `verify.mjs` output, the
`DESIGN_REVIEW.md` entry, screenshots, limitations, and anything in a file it does not
own that needs changing.

## Remaining questions

None block the work. For the owner at hand-over: D2 (the blue identity is replaced), D4
(one red), D5 (bot colours), and whether `website/` should follow in Page mode.
