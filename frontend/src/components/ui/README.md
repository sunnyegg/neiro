# Design system

Tailwind v4. Tokens are in `src/index.css`, components in this folder. See them
all at `/#/ui` while the dev server runs (both themes).

## Rules

- Build screens from these components. A missing control gets added here, with an
  entry in `src/gallery/Gallery.tsx`, not styled in place.
- Use tokens only: the colours in `index.css`, text sizes `xs sm base lg xl 2xl`,
  tracking `tight normal wide`, and Tailwind's spacing scale. No `[13px]` values
  and no hex colours outside this folder.
- Controls have two heights. `md` (36px) in toolbars and rows, `lg` (44px) in
  forms. Controls that sit side by side use the same one.
- One `primary` button per view or dialog. Everything else is `secondary`,
  `quiet`, or `danger` for destructive actions.
- Frosted glass is for what floats above the content: sidebar, player bar, dialogs
  and the lyrics drawer (`glass`, `glass-strong`). Rows and lists stay solid.
- Corners are rounded: `rounded-panel` for glass, `rounded-control` for controls,
  `rounded-chip` inside a control, `rounded-pill` for icon buttons and badges.
- Mono is for numbers that line up (times, the version). Labels, badges and
  buttons are sans, in sentence case.
- Colour behind the glass comes from `Backdrop`, which follows the playing cover.
- No other stylesheets. A rule many places need becomes a component here or a
  `@utility` in `index.css`.

`pnpm lint` enforces the mechanical rules (`scripts/check-design.mjs`).

## Checking a change

Colours switch with `data-theme` on `<html>`, so look at both themes. The app
runs in WebKitGTK; `verify-task` has a headless screenshot script for it.
