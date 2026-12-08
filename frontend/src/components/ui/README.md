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
- Square corners. Uppercase mono is for control labels and badges only.
- Do not add to `styles.css`. It is the old stylesheet and only shrinks.

`pnpm lint` enforces the mechanical rules (`scripts/check-design.mjs`).

## Moving a screen over

1. Take a WebKitGTK screenshot of the screen as it is.
2. Replace its classes and `legacy-button` with components and utilities.
3. Delete the CSS it no longer uses from `styles.css`.
4. Remove it from `NOT_MIGRATED` and lower `MAX_STYLES_LINES`.
5. Screenshot again and compare, in both themes.

When `NOT_MIGRATED` is empty: delete `styles.css` and `legacy-button.tsx`, keep
the theme variables and fonts in `index.css`, and turn on Tailwind's preflight.
