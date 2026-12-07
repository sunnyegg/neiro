import { parseDuration } from '@/lib/csv'
import { parseVideoId } from '@/lib/youtube'
import type { Song, SongSource } from '@/types'

/** Baris hasil import sebelum diputuskan. */
export type ImportRow = {
  title: string
  artist: string
  album: string
  durationSec: number | null
  url: string
}

export type ImportStatus = 'recognized' | 'duplicate' | 'invalid' | 'unavailable' | 'tooLong'

export type ImportPreviewRow = {
  row: ImportRow
  status: ImportStatus
  reason: string
  videoId: string | null
}

export type ExportSong = {
  title: string
  artist?: string
  album?: string
  durationSec?: number
  youtubeUrl?: string
  lyrics?: string
  lyricsSynced?: boolean
}

export type ExportPlaylist = {
  name: string
  songIndexes: number[]
}

export type ExportFile = {
  version: 1
  songs: ExportSong[]
  playlists?: ExportPlaylist[]
}

export function youtubeKey(videoId: string): string {
  return `yt:${videoId.toLowerCase()}`
}

export function fileKey(fileName: string, sizeBytes: number): string {
  return `file:${fileName.trim().toLowerCase()}:${sizeBytes}`
}

function sourceKeys(song: Song): Set<string> {
  const keys = new Set<string>()
  for (const source of song.sources) {
    if (source.type === 'youtube') keys.add(youtubeKey(source.videoId))
    else keys.add(fileKey(source.fileName, source.sizeBytes))
  }
  return keys
}

/** Dedupe: videoId sama atau file identik (nama + ukuran). Judul saja tidak cukup. */
export function existingKeys(songs: Song[]): Set<string> {
  const keys = new Set<string>()
  for (const song of songs) {
    for (const key of sourceKeys(song)) keys.add(key)
  }
  return keys
}

function clean(value: string, max: number): string {
  return value.trim().slice(0, max)
}

export function rowFromCsv(
  cells: string[],
  map: { title: number; artist?: number; album?: number; durationSec?: number; url?: number },
): ImportRow {
  const read = (index: number | undefined) => (index === undefined ? '' : (cells[index] ?? ''))
  const durationText = read(map.durationSec)
  return {
    title: clean(read(map.title), 200),
    artist: clean(read(map.artist), 120),
    album: clean(read(map.album), 120),
    durationSec: parseDuration(durationText),
    url: clean(read(map.url), 400),
  }
}

/**
 * Klasifikasikan satu baris import.
 * - invalid: tanpa judul dan tanpa URL yang bisa dibaca
 * - unavailable: URL YouTube ada tapi video ID tidak bisa diparse
 * - duplicate: sumber sudah ada di rak
 * - tooLong: durasi diketahui dan melewati batas unduh
 * - recognized: siap dibuat (YouTube atau lagu manual tanpa sumber)
 */
export function classifyRow(
  row: ImportRow,
  keys: Set<string>,
  options: { maxDurationSec?: number | null } = {},
): ImportPreviewRow {
  const videoId = row.url ? parseVideoId(row.url) : null
  const hasUrl = row.url.trim() !== ''
  const maxDurationSec = options.maxDurationSec ?? null

  if (!row.title && !hasUrl) {
    return { row, status: 'invalid', reason: 'Empty row: needs a title or a link.', videoId: null }
  }

  if (hasUrl && !videoId) {
    return {
      row,
      status: 'unavailable',
      reason: 'Link is not a readable YouTube video.',
      videoId: null,
    }
  }

  if (videoId && keys.has(youtubeKey(videoId))) {
    return { row, status: 'duplicate', reason: 'This video is already in your library.', videoId }
  }

  if (!row.title) {
    return {
      row,
      status: 'invalid',
      reason: 'No title. Add a title column or type one.',
      videoId,
    }
  }

  if (maxDurationSec && videoId && row.durationSec !== null && row.durationSec > maxDurationSec) {
    return {
      row,
      status: 'tooLong',
      reason: `Longer than ${Math.round(maxDurationSec / 60)} minutes.`,
      videoId,
    }
  }

  return {
    row,
    status: 'recognized',
    reason: videoId ? 'YouTube song ready to add.' : 'Manual song ready to add.',
    videoId,
  }
}

/** Validasi file export JSON app; null bila bentuknya tidak dikenal. */
export function parseExportFile(raw: string): ExportFile | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null

  const file = data as Record<string, unknown>
  if (file.version !== 1) return null
  if (!Array.isArray(file.songs)) return null

  const songs: ExportSong[] = []
  for (const entry of file.songs) {
    if (typeof entry !== 'object' || entry === null) continue
    const song = entry as Record<string, unknown>
    if (typeof song.title !== 'string' || !song.title.trim()) continue
    songs.push({
      title: clean(song.title, 200),
      artist: typeof song.artist === 'string' ? clean(song.artist, 120) : undefined,
      album: typeof song.album === 'string' ? clean(song.album, 120) : undefined,
      durationSec:
        typeof song.durationSec === 'number' && Number.isFinite(song.durationSec)
          ? Math.round(song.durationSec)
          : undefined,
      youtubeUrl: typeof song.youtubeUrl === 'string' ? clean(song.youtubeUrl, 400) : undefined,
      lyrics: typeof song.lyrics === 'string' ? song.lyrics : undefined,
      lyricsSynced: song.lyricsSynced === true,
    })
  }

  const playlists: ExportPlaylist[] = []
  if (Array.isArray(file.playlists)) {
    for (const entry of file.playlists) {
      if (typeof entry !== 'object' || entry === null) continue
      const playlist = entry as Record<string, unknown>
      if (typeof playlist.name !== 'string' || !playlist.name.trim()) continue
      if (!Array.isArray(playlist.songIndexes)) continue
      const indexes = playlist.songIndexes.filter(
        (index): index is number =>
          typeof index === 'number' &&
          Number.isInteger(index) &&
          index >= 0 &&
          index < songs.length,
      )
      playlists.push({ name: clean(playlist.name, 80), songIndexes: indexes })
    }
  }

  return { version: 1, songs, playlists }
}

/** Bentuk sumber untuk lagu hasil import. */
export function sourceForRow(videoId: string | null): SongSource[] {
  if (!videoId) return []
  return [{ type: 'youtube', videoId, originalUrl: rowUrlFor(videoId) }]
}

function rowUrlFor(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`
}
