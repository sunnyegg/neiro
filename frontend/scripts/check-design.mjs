// Keeps the design system from eroding. See src/components/ui/README.md.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = fileURLToPath(new URL('../src', import.meta.url))

const RULES = [
  [/<(select|textarea|input)\b/, 'use a control from components/ui (add one if missing)'],
  [/(?<![\w-])[a-z][a-z-]*-\[[^\]]*\]/, 'no one-off values; use a token, or add one to index.css'],
  [/#[0-9a-fA-F]{3,8}\b(?![\w-])/, 'no raw colours; use a colour token'],
]

const problems = []
const files = readdirSync(src, { recursive: true }).map((file) => String(file).replaceAll('\\', '/'))
for (const name of files) {
  // One stylesheet only: a second one is where inconsistency starts again.
  if (name.endsWith('.css') && name !== 'index.css') {
    problems.push(`src/${name}: style with Tailwind classes; shared rules go in index.css`)
  }
  if (!name.endsWith('.tsx') || name.startsWith('components/ui/')) continue
  readFileSync(join(src, name), 'utf8')
    .split('\n')
    .forEach((line, index) => {
      for (const [pattern, advice] of RULES) {
        if (pattern.test(line)) problems.push(`src/${name}:${index + 1}: ${advice}`)
      }
    })
}

if (problems.length > 0) {
  console.error(`design check failed in ${relative(process.cwd(), src) || '.'}:\n${problems.join('\n')}`)
  process.exit(1)
}
console.log('design check ok')
