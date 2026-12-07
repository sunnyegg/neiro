import type { Song } from '@/types'

/** Sumber yang dipakai saat play tanpa pilihan eksplisit: file dulu (offline), lalu YouTube. */
export function preferredSourceIndex(song: Song): number {
  const fileIndex = song.sources.findIndex((source) => source.type === 'file')
  if (fileIndex >= 0) return fileIndex
  return song.sources.length > 0 ? 0 : -1
}

export function findSong(songs: Song[], songId: string): Song | undefined {
  return songs.find((song) => song.id === songId)
}

export function matchesQuery(song: Song, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return (
    song.title.toLowerCase().includes(needle) ||
    song.artist.toLowerCase().includes(needle) ||
    song.album.toLowerCase().includes(needle)
  )
}

export function matchesSourceFilter(song: Song, filter: 'all' | 'youtube' | 'file'): boolean {
  if (filter === 'all') return true
  return song.sources.some((source) => source.type === filter)
}
