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
  typechecks the app. The build command is `tsc -b tsconfig.kit.json` (build mode does not
  take `-p`). `glass-dialog.tsx` is excluded from that emit: its title and description props
  name a local binding, so TypeScript cannot write the declaration (TS4078) without editing
  the kit. App imports of that file resolve to `src/types/liquid-glass-dialog.d.ts` instead.
  Vite still bundles the kit source via the `@/` alias. A real import lives in
  `src/lib/liquidGlassKit.test.ts`. Do not edit anything under `src/components/liquid-glass/`.
- **`@/` alias:** `@/*` → `src/*` in `tsconfig.json` and `vite.config.ts`.
- **Tokens:** colours live in `src/styles/theme.css` (`:root` for light, `:root[data-theme='dark']`
  for dark). `src/index.css` `@theme` maps `--color-*`, `--font-sans` and the calm shadows onto
  those names, so Tailwind utilities follow the active theme. `--font-sans` is Inter.
  `--font-display` stays Instrument Serif for posters and for headlines on pages that are not
  converted yet. Sky gradients are gone; `.sky` is a canvas fill so existing class names still
  resolve. `--ease-out` is the atelier curve (it replaces Tailwind's default, which the app did
  not use). One muted `--danger` is reserved for destructive actions and error text. `--ok` is
  ink and `--warn` is sepia.
- **Fonts:** Inter (400, 500, 600), Instrument Serif and IM Fell English italic via `@fontsource`,
  imported in `src/main.tsx`. DM Sans is not loaded. Poster faces stay: Geist, Geist Mono, Oswald,
  Playfair Display and Space Grotesk.
- **Scene:** `src/components/scene/Scene.tsx` (+ `scene.css`). Mounted once in `App.tsx`, behind
  the shell, so glass has the daylight to bend. It drifts for 40s and stops under reduced motion.
- **Design rules:** `DESIGN_RULES.md`, next to this file.

## Surfaces

- **product-design:** the dashboard app, `dashboard/src/` (routes in `src/App.tsx`).
  Preview: `npm run dev` in `dashboard/` (http://localhost:5173), or `npm run app:dev` for
  the Electron shell with the dev server running.
- **landing-page:** none set up. `website/` holds only built output and was left alone.
