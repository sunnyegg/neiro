export type LoadStatus = 'loading' | 'ready' | 'error'

export type YoutubeSource = {
  type: 'youtube'
  videoId: string
  originalUrl: string
}

export type FileSource = {
  type: 'file'
  fileName: string
  sizeBytes: number
  blobKey: string
}

export type SongSource = YoutubeSource | FileSource

export type Artist = {
  id: string
  name: string
  nameKey: string
  createdAt: number
}

export type Album = {
  id: string
  artistId: string
  title: string
  titleKey: string
  createdAt: number
}

export type Song = {
  id: string
  title: string
  artist: string
  album: string
  artistId?: string
  albumId?: string
  durationSec: number
  artworkKey?: string
  sources: SongSource[]
  createdAt: number
  metaEditedAt?: number
  /** Times the song was listened to; missing means never. */
  playCount?: number
}

export type PlaylistEntry = { entryId: string; songId: string }

export type Playlist = {
  id: string
  name: string
  entries: PlaylistEntry[]
  createdAt: number
  updatedAt: number
}

export type LyricsSource = 'lrclib' | 'youtube-music' | 'youtube' | 'manual' | 'file'

export type Lyrics = {
  songId: string
  text: string
  synced: boolean
  instrumental: boolean
  source: LyricsSource
  updatedAt: number
}

export type Theme = 'light' | 'dark'

export type RepeatMode = 'off' | 'all' | 'one'

export type LibraryView = 'songs' | 'albums'

export type LibrarySort = 'recent' | 'title' | 'artist'

export type Settings = {
  libraryView?: LibraryView
  librarySort?: LibrarySort
  theme: Theme
  volume?: number
  muted?: boolean
  repeat?: RepeatMode
  shuffle?: boolean
  youtubeApiKey?: string
}
