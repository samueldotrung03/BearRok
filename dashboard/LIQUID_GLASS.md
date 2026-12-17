# Liquid glass setup

Set up on 2026-12-13 with `design-liquid-glass-setup` (repo version from
`samueldotrung03/design_liquid-glass-product_atelier`, `skills/design-liquid-glass-setup/`).

- **Project root:** `dashboard/`. This is the app's own package root (React 19 + Vite +
  Tailwind v4, Electron shell), so this file and `DESIGN_RULES.md` live here rather than at
  the repository root.
- **Path:** React kit.
- **Kit:** copied from the local kit at `~/.claude/vendor/liquid-glass-design_clone`, commit
  `476bd84` (2026-12-09), into `src/components/liquid-glass/`, byte for byte. Never edit it.
- **Packages:** `@ui-sdk/core` and `@ui-sdk/react` pinned to `0.1.0-beta.13`;
  `@hugeicons/react` `^1.1.10` and `@hugeicons/core-free-icons` `^4.4.0` as in the kit.
- **Kit type checking:** the kit keeps its own compiler options in `tsconfig.kit.json`
  (no `noUncheckedIndexedAccess`, no `erasableSyntaxOnly`). That project is composite and
  emits declarations only, into `dashboard/.types/liquid-glass/` (gitignored, outside the
  kit folder). `tsconfig.json` references it and maps `@/components/liquid-glass` to those
  declarations, so app code imports the kit without the app's strict options ever
  typechecking kit sources. `npm run typecheck` builds the kit declarations, then
  typechecks the app. Vite still bundles the kit source via the `@/` alias. A real import
  lives in `src/lib/liquidGlassKit.test.ts`. Do not edit anything under
  `src/components/liquid-glass/`.
- **`@/` alias:** `@/*` → `src/*` in `tsconfig.json` and `vite.config.ts`.
- **Tokens:** `src/index.css`. The atelier tokens sit in a `:root` block after `@theme`;
  `@theme` maps `--color-lapis`, `--color-lapis-pale`, `--color-sepia` and `--font-note`.
  The app's own `--color-canvas`, `--color-ink` and `--font-sans` (DM Sans) are kept;
  `--canvas` and `--ink` follow them, so they also follow the dark theme. Inter is
  available as `--font-atelier-sans`. `--ease-out` is the atelier curve (it replaces
  Tailwind's default, which the app did not use).
- **Fonts:** Inter (400, 500, 600) and IM Fell English italic via `@fontsource`, imported in
  `src/main.tsx`.
- **Scene:** `src/components/scene/Scene.tsx` (+ `scene.css`). Not mounted on any page yet;
  which scene to show is the atelier skill's choice.
- **Design rules:** `DESIGN_RULES.md`, next to this file.

## Surfaces

- **product-design:** the dashboard app, `dashboard/src/` (routes in `src/App.tsx`).
  Preview: `npm run dev` in `dashboard/` (http://localhost:5173), or `npm run app:dev` for
  the Electron shell with the dev server running.
- **landing-page:** none set up. `website/` holds only built output and was left alone.
