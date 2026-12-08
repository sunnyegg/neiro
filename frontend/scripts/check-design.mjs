// Keeps the design system from eroding. See src/components/ui/README.md.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = fileURLToPath(new URL('../src', import.meta.url))

// Still built on styles.css. Remove a file from this list once it is migrated;
// never add one.
const NOT_MIGRATED = new Set([
  'App.tsx',
  'components/AlbumGrid.tsx',
  'components/ConfirmDialog.tsx',
  'components/EditMetadataDialog.tsx',
  'components/EmptyState.tsx',
  'components/ImportDialog.tsx',
  'components/ImportFailureNotice.tsx',
  'components/ImportPreviewTable.tsx',
  'components/LyricsDrawer.tsx',
  'components/LyricsPanel.tsx',
  'components/PlayerBar.tsx',
  'components/SongDetailsDialog.tsx',
  'components/SongRow.tsx',
  'components/legacy-button.tsx',
  'screens/ArtistsScreen.tsx',
  'screens/HomeScreen.tsx',
  'screens/LibraryScreen.tsx',
  'screens/PlaylistScreen.tsx',
])

// The old stylesheet may only shrink. Lower this after moving a screen.
const MAX_STYLES_LINES = 2270

const RULES = [
  [/legacy-button/, 'use Button from components/ui/button'],
  [/<(select|textarea|input)\b/, 'use a control from components/ui (add one if missing)'],
  [/(?<![\w-])[a-z][a-z-]*-\[[^\]]*\]/, 'no one-off values; use a token, or add one to index.css'],
  [/#[0-9a-fA-F]{3,8}\b(?![\w-])/, 'no raw colours; use a colour token'],
]

const problems = []
const files = readdirSync(src, { recursive: true }).map(String)
for (const file of files) {
  const name = file.replaceAll('\\', '/')
  if (!name.endsWith('.tsx') || name.startsWith('components/ui/') || NOT_MIGRATED.has(name)) continue
  readFileSync(join(src, file), 'utf8')
    .split('\n')
    .forEach((line, index) => {
      for (const [pattern, advice] of RULES) {
        if (pattern.test(line)) problems.push(`src/${name}:${index + 1}: ${advice}`)
      }
    })
}

for (const name of NOT_MIGRATED) {
  if (!files.includes(name)) problems.push(`${name} is gone; remove it from NOT_MIGRATED`)
}

const lines = readFileSync(join(src, 'styles.css'), 'utf8').split('\n').length - 1
if (lines > MAX_STYLES_LINES) {
  problems.push(
    `styles.css grew to ${lines} lines (limit ${MAX_STYLES_LINES}); style new UI with Tailwind`,
  )
}

if (problems.length > 0) {
  console.error(`design check failed in ${relative(process.cwd(), src) || '.'}:\n${problems.join('\n')}`)
  process.exit(1)
}
console.log(`design check ok (${NOT_MIGRATED.size} files and ${lines} lines of old CSS left)`)
