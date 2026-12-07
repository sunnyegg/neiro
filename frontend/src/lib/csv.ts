export type ColumnMap = {
  title: number
  artist?: number
  album?: number
  durationSec?: number
  url?: number
}

/** Delimiter dipilih dari baris header: titik-koma menang bila lebih banyak. */
export function detectDelimiter(raw: string): string {
  const firstLine = raw.split(/\r?\n/, 1)[0] ?? ''
  const commas = (firstLine.match(/,/g) ?? []).length
  const semicolons = (firstLine.match(/;/g) ?? []).length
  return semicolons > commas ? ';' : ','
}

/** Parser CSV dengan dukungan quote dan quote ganda (""). */
export function parseCsv(raw: string, delimiter?: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const sep = delimiter ?? detectDelimiter(text)
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let inQuotes = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
    } else if (char === sep) {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((entry) => entry.some((cell) => cell.trim() !== ''))
}

const TITLE_HEADERS = ['judul', 'title', 'song', 'lagu', 'track']
const ARTIST_HEADERS = ['artist', 'penyanyi', 'artis', 'singer', 'band']
const ALBUM_HEADERS = ['album']
const DURATION_HEADERS = ['duration', 'durasi', 'panjang', 'length']
const URL_HEADERS = ['url', 'link', 'youtube', 'video', 'tautan']

function findColumn(header: string[], candidates: string[]): number | undefined {
  for (const candidate of candidates) {
    const index = header.findIndex((cell) => cell.trim().toLowerCase() === candidate)
    if (index >= 0) return index
  }
  for (const candidate of candidates) {
    const index = header.findIndex((cell) => cell.trim().toLowerCase().includes(candidate))
    if (index >= 0) return index
  }
  return undefined
}

/** Auto-detect mapping kolom dari header; null bila kolom judul tidak ada. */
export function autoMap(header: string[]): ColumnMap | null {
  const title = findColumn(header, TITLE_HEADERS)
  if (title === undefined) return null
  const artist = findColumn(header, ARTIST_HEADERS)
  const album = findColumn(header, ALBUM_HEADERS)
  const durationSec = findColumn(header, DURATION_HEADERS)
  const url = findColumn(header, URL_HEADERS)
  return { title, artist, album, durationSec, url }
}

/** "3:45", "1:02:03", "225", "3:45.5" → detik. Null bila tidak valid. */
export function parseDuration(text: string): number | null {
  const value = text.trim()
  if (!value) return null

  if (/^\d+(\.\d+)?$/.test(value)) {
    const seconds = Number(value)
    return Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds) : null
  }

  if (!/^\d{1,3}(:\d{1,2}){1,2}(\.\d+)?$/.test(value)) return null

  const parts = value.split(':').map(Number)
  if (parts.some((part) => !Number.isFinite(part))) return null
  // Hanya satuan paling kiri boleh ≥ 60 (menit/jam), sisanya detik yang valid.
  if (parts.slice(1).some((part) => part >= 60)) return null

  let seconds = 0
  for (const part of parts) seconds = seconds * 60 + part
  return Math.round(seconds)
}
