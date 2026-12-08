import { normalizeName } from '@/lib/catalog'
import type { LibrarySort, Playlist, Song } from '@/types'

/** YouTube Music names an album's playlist "Album - <title>". */
const ALBUM_PLAYLIST_PREFIX = 'Album - '

export type AlbumGroup = {
  /** Empty for the group of songs that have no album. */
  key: string
  title: string
  artist: string
  /** In the order they were added, which is track order for an imported album. */
  songs: Song[]
  addedAt: number
}

export function albumKey(song: Song): string {
  if (!song.album) return ''
  return song.albumId ?? `${normalizeName(song.artist)}/${normalizeName(song.album)}`
}

const byAdded = (a: Song, b: Song) => a.createdAt - b.createdAt
const compareText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' })

export function groupAlbums(songs: Song[]): AlbumGroup[] {
  const groups = new Map<string, Song[]>()
  for (const song of songs) {
    const key = albumKey(song)
    const members = groups.get(key)
    if (members) members.push(song)
    else groups.set(key, [song])
  }
  return [...groups].map(([key, members]) => {
    const sorted = [...members].sort(byAdded)
    return {
      key,
      title: key ? sorted[0].album : 'No album',
      artist: key ? sorted[0].artist : '',
      songs: sorted,
      addedAt: sorted[sorted.length - 1].createdAt,
    }
  })
}

/** The "No album" group always goes last. */
export function sortAlbums(groups: AlbumGroup[], sort: LibrarySort): AlbumGroup[] {
  return [...groups].sort((a, b) => {
    if (!a.key || !b.key) return a.key ? -1 : b.key ? 1 : 0
    if (sort === 'title') return compareText(a.title, b.title)
    if (sort === 'artist') return compareText(a.artist, b.artist) || compareText(a.title, b.title)
    return b.addedAt - a.addedAt
  })
}

export function sortSongs(songs: Song[], sort: LibrarySort): Song[] {
  if (sort === 'title') return [...songs].sort((a, b) => compareText(a.title, b.title))
  if (sort === 'artist') {
    return [...songs].sort(
      (a, b) =>
        compareText(a.artist, b.artist) || compareText(a.album, b.album) || byAdded(a, b),
    )
  }
  // Newest first, but an album stays together in track order instead of reversed.
  const batch = (song: Song) => albumKey(song) || song.id
  const addedAt = new Map<string, number>()
  for (const song of songs) {
    addedAt.set(batch(song), Math.max(addedAt.get(batch(song)) ?? 0, song.createdAt))
  }
  return [...songs].sort(
    (a, b) =>
      addedAt.get(batch(b))! - addedAt.get(batch(a))! ||
      compareText(batch(a), batch(b)) ||
      byAdded(a, b),
  )
}

export function albumTitleFromPlaylist(name: string): string {
  return name.startsWith(ALBUM_PLAYLIST_PREFIX)
    ? name.slice(ALBUM_PLAYLIST_PREFIX.length).trim()
    : ''
}

/**
 * Songs imported before albums were recorded, with the title their album
 * playlist gives them. Songs whose metadata was edited are left alone.
 */
export function albumBackfill(
  songs: Song[],
  playlists: Playlist[],
): { song: Song; album: string }[] {
  const byId = new Map(songs.map((song) => [song.id, song]))
  const found = new Map<string, { song: Song; album: string }>()
  for (const playlist of playlists) {
    const album = albumTitleFromPlaylist(playlist.name)
    if (!album) continue
    for (const { songId } of playlist.entries) {
      const song = byId.get(songId)
      if (song && !song.album && !song.metaEditedAt && !found.has(songId)) {
        found.set(songId, { song, album })
      }
    }
  }
  return [...found.values()]
}
