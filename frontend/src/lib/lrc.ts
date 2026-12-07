export type TimedLine = { timeMs: number; text: string }

export type ParsedLrc = {
  synced: boolean
  instrumental: boolean
  lines: TimedLine[]
}

const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
const META_TAG = /^\[(ar|ti|al|by|offset|length|re|ve|tool):(.*)\]$/i

function parseTimeMs(min: string, sec: string, frac: string | undefined): number {
  const fraction = frac ?? ''
  const fractionMs = fraction ? Number(fraction) / 10 ** fraction.length : 0
  return Math.round(Number(min) * 60_000 + Number(sec) * 1000 + fractionMs * 1000)
}

/**
 * Parser LRC. Mendukung beberapa timestamp per baris, tag metadata, dan tag
 * offset (ms; positif menggeser lirik lebih awal).
 */
export function parseLrc(raw: string): ParsedLrc {
  const text = raw.replace(/\r\n?/g, '\n').trim()
  if (!text) return { synced: false, instrumental: false, lines: [] }

  let offsetMs = 0
  const lines: TimedLine[] = []
  let sawTimeTag = false

  for (const line of text.split('\n')) {
    TIME_TAG.lastIndex = 0
    const times: number[] = []
    let match: RegExpExecArray | null
    while ((match = TIME_TAG.exec(line)) !== null) {
      times.push(parseTimeMs(match[1], match[2], match[3]))
    }

    const content = line.replace(TIME_TAG, '').trim()

    if (times.length === 0) {
      const meta = META_TAG.exec(line.trim())
      if (meta) {
        if (meta[1].toLowerCase() === 'offset' && meta[2].trim()) {
          const value = Number(meta[2].trim())
          if (Number.isFinite(value)) offsetMs = value
        }
      } else if (content) {
        // Baris teks polos tanpa tag waktu.
        lines.push({ timeMs: 0, text: content })
      }
      continue
    }

    sawTimeTag = true
    for (const timeMs of times) {
      lines.push({ timeMs: timeMs - offsetMs, text: content })
    }
  }

  lines.sort((a, b) => a.timeMs - b.timeMs)

  const instrumental =
    /\[instrumental\]/i.test(text) || (lines.length > 0 && lines.every((line) => line.text === ''))

  return { synced: sawTimeTag, instrumental, lines }
}

/** Index baris aktif pada waktu tertentu; -1 sebelum baris pertama. */
export function activeLineIndex(lines: TimedLine[], timeMs: number): number {
  let active = -1
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].timeMs <= timeMs) active = index
    else break
  }
  return active
}
