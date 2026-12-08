import { useCallback, useEffect, useRef, useState } from 'react'
import { PlayerBar } from '@/components/PlayerBar'
import { LyricsDrawer } from '@/components/LyricsDrawer'
import { Button } from '@/components/ui/button'
import { MoonIcon, SunIcon } from '@/components/Icons'
import {
  getBlob,
  getAllPlaylists,
  getAllSongs,
  getSettings,
  getAllArtists,
  getAllAlbums,
  putBlob,
  putLyrics,
  putPlaylist,
  putSong,
  putSettings,
  putArtist,
  putAlbum,
  deleteBlob,
  deleteLyrics,
  deletePlaylist,
  deleteSong,
  deleteArtist,
  deleteAlbum,
} from '@/lib/db'
import { findAlbumByTitle, findArtistByName, mergeArtists, normalizeName } from '@/lib/catalog'
import { uid } from '@/lib/id'
import { ingestAudioFile, ingestYoutubeLink, audioDurationSec } from '@/lib/ingest'
import {
  fetchYoutubeLyrics,
  downloadYoutubeAudio,
  downloadYoutubeArtwork,
  fileNameFor,
  type TrackFailure,
} from '@/lib/ytdlp'
import { parseVideoId } from '@/lib/youtube'
import { useBlobUrl } from '@/lib/blobUrl'
import type { LyricsLookup } from '@/components/LyricsPanel'
import { parseLrc } from '@/lib/lrc'
import { fetchLyrics } from '@/lib/lrclib'
import { existingKeys, fileKey, youtubeKey } from '@/lib/importModel'
import { thumbnailUrlFor } from '@/lib/ingest'
import { appendEntry, moveEntry, removeEntry } from '@/lib/playlistOps'
import { nextQueueIndex } from '@/lib/queueOps'
import { parsePlaylistId } from '@/lib/youtubePlaylist'
import { usePlayer } from '@/lib/player'
import { findSong } from '@/lib/song'
import { loadJSON, loadText, saveJSON, saveText } from '@/lib/storage'
import { ImportScreen, type ImportCommit } from '@/screens/ImportScreen'
import { ImportFailureNotice } from '@/components/ImportFailureNotice'
import { ArtistsScreen } from '@/screens/ArtistsScreen'
import { LibraryScreen } from '@/screens/LibraryScreen'
import { PlaylistScreen } from '@/screens/PlaylistScreen'
import type {
  LoadStatus,
  Lyrics,
  Playlist,
  RepeatMode,
  Settings,
  Song,
  SongSource,
  Theme,
  Artist,
  Album,
} from '@/types'

type View = 'library' | 'playlist' | 'import' | 'artists'

const NAV: { view: View; label: string; no: string }[] = [
  { view: 'library', label: 'Library', no: '01' },
  { view: 'playlist', label: 'Playlists', no: '02' },
  { view: 'artists', label: 'Artists', no: '03' },
  { view: 'import', label: 'Import', no: '04' },
]

function viewFromHash(): View {
  if (window.location.hash === '#/playlist') return 'playlist'
  if (window.location.hash === '#/artists') return 'artists'
  if (window.location.hash === '#/impor') return 'import'
  return 'library'
}

const LYRICS_LOOKUP_TIMEOUT_MS = 12_000
// yt-dlp reads the video page first, which is much slower than LRCLIB.
const YOUTUBE_LYRICS_TIMEOUT_MS = 60_000
const MAX_LABEL = 120

function cleanLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, MAX_LABEL)
}

export default function App() {
  const [view, setView] = useState<View>(viewFromHash)
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [songs, setSongs] = useState<Song[]>([])
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [artists, setArtists] = useState<Artist[]>([])
  const [albums, setAlbums] = useState<Album[]>([])
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null)
  const [importFailures, setImportFailures] = useState<TrackFailure[]>([])
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null)
  const [lyricsMap, setLyricsMap] = useState<Record<string, Lyrics>>({})
  const [lyricsLookup, setLyricsLookup] = useState<{ songId: string; state: LyricsLookup } | null>(
    null,
  )
  const [lyricsOpen, setLyricsOpen] = useState(false)
  const [theme, setTheme] = useState<Theme>(() =>
    loadText('theme') === 'light' ? 'light' : 'dark',
  )
  const storedSettings = useRef<Partial<Settings>>(loadJSON<Partial<Settings>>('settings', {}))
  const [repeat, setRepeat] = useState<RepeatMode>(() => storedSettings.current.repeat ?? 'off')
  const [shuffle, setShuffle] = useState(() => storedSettings.current.shuffle ?? false)

  const songsRef = useRef(songs)
  const artistsRef = useRef(artists)
  const albumsRef = useRef(albums)
  const advanceRef = useRef<(delta: number, auto?: boolean) => void>(() => {})
  const youtubeHostRef = useRef<HTMLDivElement | null>(null)
  const player = usePlayer(youtubeHostRef, {
    onEnded: () => advanceRef.current(1, true),
    initialVolume: storedSettings.current.volume,
    initialMuted: storedSettings.current.muted,
  })
  const repeatRef = useRef(repeat)
  const shuffleRef = useRef(shuffle)

  useEffect(() => {
    songsRef.current = songs
  }, [songs])

  useEffect(() => {
    artistsRef.current = artists
  }, [artists])

  useEffect(() => {
    albumsRef.current = albums
  }, [albums])

  useEffect(() => {
    repeatRef.current = repeat
  }, [repeat])

  useEffect(() => {
    shuffleRef.current = shuffle
  }, [shuffle])

  function persistSettings(patch: Partial<Settings>) {
    const next = { ...storedSettings.current, ...patch }
    storedSettings.current = next
    saveJSON('settings', next)
    putSettings(next as Settings).catch(() => undefined)
  }

  // Volume disimpan dengan debounce supaya geser slider tidak menulis terus.
  useEffect(() => {
    const timer = window.setTimeout(
      () => persistSettings({ volume: player.volume, muted: player.muted }),
      400,
    )
    return () => window.clearTimeout(timer)
  }, [player.volume, player.muted])

  useEffect(() => {
    const onHashChange = () => setView(viewFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#17102b' : '#ede7f4')
  }, [theme])

  useEffect(() => {
    let alive = true
    Promise.all([getAllSongs(), getAllPlaylists(), getSettings(), getAllArtists(), getAllAlbums()])
      .then(([loadedSongs, loadedPlaylists, settings, loadedArtists, loadedAlbums]) => {
        if (!alive) return
        setSongs(loadedSongs)
        setPlaylists(loadedPlaylists)
        setArtists(loadedArtists)
        setAlbums(loadedAlbums)
        if (settings?.theme) setTheme(settings.theme)
        setStatus('ready')
      })
      .catch(() => {
        if (alive) setStatus('error')
      })
    return () => {
      alive = false
    }
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme((previous) => {
      const next: Theme = previous === 'dark' ? 'light' : 'dark'
      saveText('theme', next)
      persistSettings({ theme: next })
      return next
    })
  }, [])

  function toggleShuffle() {
    setShuffle((previous) => {
      persistSettings({ shuffle: !previous })
      return !previous
    })
  }

  function cycleRepeat() {
    setRepeat((previous) => {
      const next: RepeatMode = previous === 'off' ? 'all' : previous === 'all' ? 'one' : 'off'
      persistSettings({ repeat: next })
      return next
    })
  }

  function go(next: View) {
    window.location.hash =
      next === 'library'
        ? '#/'
        : next === 'playlist'
          ? '#/playlist'
          : next === 'artists'
            ? '#/artists'
            : '#/impor'
    setView(next)
  }

  function upsertSong(song: Song) {
    setSongs((previous) => [song, ...previous.filter((item) => item.id !== song.id)])
    putSong(song).catch(() => setStatus('error'))
  }

  function ensureArtist(name: string): Artist | null {
    const clean = cleanLabel(name)
    if (!clean) return null
    const existing = findArtistByName(artistsRef.current, clean)
    if (existing) return existing
    const nameKey = normalizeName(clean)
    if (!nameKey) return null
    const artist: Artist = { id: uid(), name: clean, nameKey, createdAt: Date.now() }
    artistsRef.current = [...artistsRef.current, artist]
    setArtists(artistsRef.current)
    putArtist(artist).catch(() => undefined)
    return artist
  }

  function ensureAlbum(artistId: string, title: string): Album | null {
    const clean = cleanLabel(title)
    if (!clean) return null
    const existing = findAlbumByTitle(albumsRef.current, artistId, clean)
    if (existing) return existing
    const titleKey = normalizeName(clean)
    if (!titleKey) return null
    const album: Album = { id: uid(), artistId, title: clean, titleKey, createdAt: Date.now() }
    albumsRef.current = [...albumsRef.current, album]
    setAlbums(albumsRef.current)
    putAlbum(album).catch(() => undefined)
    return album
  }

  function linkMetadata(artistName: string, albumTitle: string) {
    const artist = ensureArtist(artistName)
    const album = artist ? ensureAlbum(artist.id, albumTitle) : null
    return {
      artistId: artist?.id,
      albumId: album?.id,
      artist: artist ? artist.name : cleanLabel(artistName),
      album: album ? album.title : cleanLabel(albumTitle),
    }
  }

  const onAddYoutube = useCallback(async (url: string): Promise<string | null> => {
    const result = await ingestYoutubeLink(url)
    if (!result.ok) {
      if (parsePlaylistId(url) && !('error' in parsePlaylistId(url))) {
        return 'That link is a playlist, not a single track. Import it from the Import tab.'
      }
      return result.error
    }
    const { song } = result.draft
    const videoId = song.sources[0]?.type === 'youtube' ? song.sources[0].videoId : null
    if (videoId && existingKeys(songsRef.current).has(youtubeKey(videoId))) {
      return 'That video is already in your library.'
    }
    const meta = linkMetadata(song.artist, song.album)
    song.artist = meta.artist
    song.album = meta.album
    song.artistId = meta.artistId
    song.albumId = meta.albumId
    if (videoId) {
      try {
        const [audio, artwork] = await Promise.all([
          downloadYoutubeAudio(videoId, { title: song.title }),
          downloadYoutubeArtwork(videoId),
        ])
        const blobKey = uid()
        await putBlob(blobKey, audio.blob)
        song.sources = [
          {
            type: 'file',
            fileName: fileNameFor(song.title, audio.extension),
            sizeBytes: audio.blob.size,
            blobKey,
          },
          ...song.sources,
        ]
        const durationSec = await audioDurationSec(audio.blob)
        if (durationSec > 0) song.durationSec = durationSec
        if (artwork) {
          const artworkKey = uid()
          await putBlob(artworkKey, artwork)
          song.artworkKey = artworkKey
        }
      } catch (cause) {
        return cause instanceof Error ? cause.message : 'Audio could not be imported. Try again.'
      }
    }
    setSongs((previous) => [song, ...previous.filter((item) => item.id !== song.id)])
    putSong(song).catch(() => undefined)
    return null
  }, [])

  const onAddFiles = useCallback(async (files: File[]): Promise<string[]> => {
    const errors: string[] = []
    const keys = existingKeys(songsRef.current)
    for (const file of files) {
      if (keys.has(fileKey(file.name, file.size))) {
        errors.push(`${file.name}: this file is already in your library.`)
        continue
      }
      const result = await ingestAudioFile(file)
      if (!result.ok) {
        errors.push(result.error)
        continue
      }
      const { draft } = result
      if (draft.audioBlob && draft.song.sources[0]?.type === 'file') {
        await putBlob(draft.song.sources[0].blobKey, draft.audioBlob)
      }
      if (draft.artworkBlob && draft.song.artworkKey) {
        await putBlob(draft.song.artworkKey, draft.artworkBlob)
      }
      const { song } = draft
      const meta = linkMetadata(song.artist, song.album)
      song.artist = meta.artist
      song.album = meta.album
      song.artistId = meta.artistId
      song.albumId = meta.albumId
      setSongs((previous) => [song, ...previous.filter((item) => item.id !== song.id)])
      putSong(song).catch(() => undefined)
      for (const source of song.sources) {
        keys.add(
          source.type === 'youtube'
            ? youtubeKey(source.videoId)
            : fileKey(source.fileName, source.sizeBytes),
        )
      }
    }
    return errors
  }, [])

  const onAttachYoutube = useCallback(async (song: Song, url: string): Promise<string | null> => {
    const videoId = parseVideoId(url)
    if (!videoId) return 'That link is not a YouTube video.'
    if (song.sources.some((source) => source.type === 'youtube' && source.videoId === videoId)) {
      return 'That source is already attached to this song.'
    }
    if (existingKeys(songsRef.current).has(youtubeKey(videoId))) {
      return 'That video is already on another song.'
    }
    const updated: Song = {
      ...song,
      sources: [
        ...song.sources,
        { type: 'youtube', videoId, originalUrl: url.trim().slice(0, 400) },
      ],
    }
    setSongs((previous) => previous.map((item) => (item.id === updated.id ? updated : item)))
    putSong(updated).catch(() => undefined)
    return null
  }, [])

  const onAttachFile = useCallback(async (song: Song, file: File): Promise<string | null> => {
    if (
      song.sources.some(
        (source) =>
          source.type === 'file' && source.fileName === file.name && source.sizeBytes === file.size,
      )
    ) {
      return 'That source is already attached to this song.'
    }
    if (existingKeys(songsRef.current).has(fileKey(file.name, file.size))) {
      return 'That file is already on another song.'
    }
    const result = await ingestAudioFile(file)
    if (!result.ok) return result.error
    const { draft } = result
    const source = draft.song.sources[0]
    if (draft.audioBlob && source.type === 'file') await putBlob(source.blobKey, draft.audioBlob)
    const updated: Song = { ...song, sources: [...song.sources, source] }
    if (!updated.artworkKey && draft.artworkBlob && draft.song.artworkKey) {
      await putBlob(draft.song.artworkKey, draft.artworkBlob)
      updated.artworkKey = draft.song.artworkKey
    }
    setSongs((previous) => previous.map((item) => (item.id === updated.id ? updated : item)))
    putSong(updated).catch(() => undefined)
    return null
  }, [])

  function onUpdateMeta(songId: string, patch: { title: string; artist: string; album: string }) {
    const song = findSong(songsRef.current, songId)
    if (!song) return
    const meta = linkMetadata(patch.artist, patch.album)
    upsertSong({ ...song, ...patch, ...meta, metaEditedAt: Date.now() })
  }

  function renameArtistEntity(artistId: string, name: string): string | null {
    const clean = cleanLabel(name)
    if (!clean) return 'Name is required.'
    const artist = artistsRef.current.find((item) => item.id === artistId)
    if (!artist) return 'Artist not found.'
    const nameKey = normalizeName(clean)
    if (!nameKey) return 'Name is required.'
    if (artistsRef.current.some((item) => item.id !== artistId && item.nameKey === nameKey)) {
      return 'Another artist already uses that name. Merge them instead.'
    }

    const updated: Artist = { ...artist, name: clean, nameKey }
    artistsRef.current = artistsRef.current.map((item) => (item.id === artistId ? updated : item))
    setArtists(artistsRef.current)
    putArtist(updated).catch(() => undefined)

    const affected = songsRef.current.filter((song) => song.artistId === artistId)
    if (affected.length > 0) {
      songsRef.current = songsRef.current.map((song) =>
        song.artistId === artistId ? { ...song, artist: clean } : song,
      )
      setSongs(songsRef.current)
      for (const song of affected) putSong({ ...song, artist: clean }).catch(() => undefined)
    }
    return null
  }

  function mergeArtistEntities(sourceId: string, targetId: string): string | null {
    const result = mergeArtists(
      sourceId,
      targetId,
      artistsRef.current,
      albumsRef.current,
      songsRef.current,
    )
    if (!result) return 'Pick a different artist to merge into.'

    artistsRef.current = result.artists
    albumsRef.current = result.albums
    songsRef.current = result.songs
    setArtists(result.artists)
    setAlbums(result.albums)
    setSongs(result.songs)

    for (const id of result.deletedArtistIds) deleteArtist(id).catch(() => undefined)
    for (const id of result.deletedAlbumIds) deleteAlbum(id).catch(() => undefined)
    for (const album of result.updatedAlbums) putAlbum(album).catch(() => undefined)
    for (const song of result.updatedSongs) putSong(song).catch(() => undefined)
    return null
  }

  function deleteArtistEntity(artistId: string): string | null {
    if (songsRef.current.some((song) => song.artistId === artistId)) {
      return 'This artist still has songs. Move or merge them first.'
    }

    const albumsToRemove = albumsRef.current.filter((album) => album.artistId === artistId)
    for (const album of albumsToRemove) deleteAlbum(album.id).catch(() => undefined)
    albumsRef.current = albumsRef.current.filter((album) => album.artistId !== artistId)
    artistsRef.current = artistsRef.current.filter((artist) => artist.id !== artistId)
    setAlbums(albumsRef.current)
    setArtists(artistsRef.current)
    deleteArtist(artistId).catch(() => undefined)
    return null
  }

  function renameAlbumEntity(albumId: string, title: string): string | null {
    const clean = cleanLabel(title)
    if (!clean) return 'Album title is required.'
    const album = albumsRef.current.find((item) => item.id === albumId)
    if (!album) return 'Album not found.'
    const titleKey = normalizeName(clean)
    if (!titleKey) return 'Album title is required.'
    if (
      albumsRef.current.some(
        (item) =>
          item.id !== albumId && item.artistId === album.artistId && item.titleKey === titleKey,
      )
    ) {
      return 'Another album by this artist uses that title.'
    }

    const updated: Album = { ...album, title: clean, titleKey }
    albumsRef.current = albumsRef.current.map((item) => (item.id === albumId ? updated : item))
    setAlbums(albumsRef.current)
    putAlbum(updated).catch(() => undefined)

    const affected = songsRef.current.filter((song) => song.albumId === albumId)
    if (affected.length > 0) {
      songsRef.current = songsRef.current.map((song) =>
        song.albumId === albumId ? { ...song, album: clean } : song,
      )
      setSongs(songsRef.current)
      for (const song of affected) putSong({ ...song, album: clean }).catch(() => undefined)
    }
    return null
  }

  function deleteSongs(songIds: string[]) {
    const ids = new Set(songIds)
    if (ids.size === 0) return
    const removed = songsRef.current.filter((song) => ids.has(song.id))
    if (removed.length === 0) return

    setSongs((previous) => previous.filter((song) => !ids.has(song.id)))
    setLyricsMap((previous) => {
      const next = { ...previous }
      for (const id of ids) delete next[id]
      return next
    })

    for (const song of removed) {
      deleteSong(song.id).catch(() => undefined)
      deleteLyrics(song.id).catch(() => undefined)
      for (const source of song.sources) {
        if (source.type === 'file') deleteBlob(source.blobKey).catch(() => undefined)
      }
      if (song.artworkKey) deleteBlob(song.artworkKey).catch(() => undefined)
    }

    if (player.activeSongId && ids.has(player.activeSongId)) {
      player.stop()
      setLyricsOpen(false)
      setQueue({ songIds: [], index: -1 })
    }
    if (selectedSongId && ids.has(selectedSongId)) setSelectedSongId(null)

    const affected = playlists.filter((playlist) =>
      playlist.entries.some((entry) => ids.has(entry.songId)),
    )
    if (affected.length > 0) {
      setPlaylists((previous) =>
        previous.map((playlist) =>
          playlist.entries.some((entry) => ids.has(entry.songId))
            ? {
                ...playlist,
                entries: playlist.entries.filter((entry) => !ids.has(entry.songId)),
                updatedAt: Date.now(),
              }
            : playlist,
        ),
      )
      for (const playlist of affected) {
        putPlaylist({
          ...playlist,
          entries: playlist.entries.filter((entry) => !ids.has(entry.songId)),
          updatedAt: Date.now(),
        }).catch(() => undefined)
      }
    }
  }

  function persistPlaylist(playlist: Playlist) {
    setPlaylists((previous) => previous.map((item) => (item.id === playlist.id ? playlist : item)))
    putPlaylist(playlist).catch(() => undefined)
  }

  function onCreatePlaylist(name: string) {
    const playlist: Playlist = {
      id: uid(),
      name,
      entries: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    setPlaylists((previous) => [...previous, playlist])
    putPlaylist(playlist).catch(() => undefined)
    setSelectedPlaylistId(playlist.id)
  }

  function onAddSongToPlaylist(playlistId: string, songId: string) {
    const playlist = playlists.find((item) => item.id === playlistId)
    if (!playlist) return
    persistPlaylist({
      ...playlist,
      entries: appendEntry(playlist.entries, songId, uid()),
      updatedAt: Date.now(),
    })
  }

  async function onCommitImport(commit: ImportCommit) {
    const entryIds: string[] = []
    for (const item of commit.rows) {
      const { row, audio, artwork } = item
      const sources: SongSource[] = []
      if (audio) {
        const blobKey = uid()
        await putBlob(blobKey, audio.blob).catch(() => undefined)
        sources.push({
          type: 'file',
          fileName: audio.fileName,
          sizeBytes: audio.blob.size,
          blobKey,
        })
      }
      if (row.videoId) {
        sources.push({
          type: 'youtube',
          videoId: row.videoId,
          originalUrl: `https://www.youtube.com/watch?v=${row.videoId}`,
        })
      }
      let artworkKey: string | undefined
      if (artwork) {
        artworkKey = uid()
        await putBlob(artworkKey, artwork).catch(() => undefined)
      }
      const meta = linkMetadata(row.row.artist, row.row.album)
      const song: Song = {
        id: uid(),
        title: row.row.title,
        artist: meta.artist,
        album: meta.album,
        artistId: meta.artistId,
        albumId: meta.albumId,
        durationSec: row.row.durationSec ?? 0,
        artworkKey,
        sources,
        createdAt: Date.now(),
      }
      setSongs((previous) => [song, ...previous])
      putSong(song).catch(() => undefined)
      entryIds.push(song.id)
    }
    const playlist: Playlist = {
      id: uid(),
      name: commit.name,
      entries: entryIds.map((songId) => ({ entryId: uid(), songId })),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    setPlaylists((previous) => [...previous, playlist])
    putPlaylist(playlist).catch(() => undefined)
    setSelectedPlaylistId(playlist.id)
    go('playlist')
  }

  // --- Lyrics ---

  const lookupTimerRef = useRef<number | null>(null)

  function toggleLyrics() {
    if (!player.activeSongId) return
    setLyricsOpen((previous) => !previous)
  }

  function applyLyrics(lyrics: Lyrics) {
    setLyricsMap((previous) => ({ ...previous, [lyrics.songId]: lyrics }))
    putLyrics(lyrics).catch(() => undefined)
  }

  /** LRCLIB first, then YouTube Music or subtitles for the song's YouTube video. */
  async function findLyrics(song: Song, onFallback: () => void) {
    const found = await fetchLyrics({
      trackName: song.title,
      artistName: song.artist || undefined,
      albumName: song.album || undefined,
      durationSec: song.durationSec > 0 ? song.durationSec : undefined,
    })
    if (found) return { ...found, source: 'lrclib' as const }

    const youtube = song.sources.find((source) => source.type === 'youtube')
    if (!youtube) return null
    onFallback()
    const lyrics = await fetchYoutubeLyrics(youtube.videoId)
    return lyrics ? { ...lyrics, instrumental: false } : null
  }

  function fetchLyricsFor(song: Song) {
    setLyricsLookup({ songId: song.id, state: 'loading' })
    const startTimeout = (ms: number) => {
      if (lookupTimerRef.current) window.clearTimeout(lookupTimerRef.current)
      lookupTimerRef.current = window.setTimeout(
        () => setLyricsLookup({ songId: song.id, state: 'error' }),
        ms,
      )
    }
    startTimeout(LYRICS_LOOKUP_TIMEOUT_MS)
    findLyrics(song, () => startTimeout(YOUTUBE_LYRICS_TIMEOUT_MS))
      .then((result) => {
        if (lookupTimerRef.current) window.clearTimeout(lookupTimerRef.current)
        if (!result) {
          setLyricsLookup({ songId: song.id, state: 'notfound' })
          return
        }
        setLyricsLookup({ songId: song.id, state: 'idle' })
        applyLyrics({ songId: song.id, ...result, updatedAt: Date.now() })
      })
      .catch(() => {
        if (lookupTimerRef.current) window.clearTimeout(lookupTimerRef.current)
        setLyricsLookup({ songId: song.id, state: 'error' })
      })
  }

  function onSaveLyrics(songId: string, text: string) {
    const parsed = parseLrc(text)
    applyLyrics({
      songId,
      text: text.trim(),
      synced: parsed.synced,
      instrumental: parsed.instrumental,
      source: 'manual',
      updatedAt: Date.now(),
    })
  }

  async function onUploadLyrics(songId: string, file: File) {
    const text = await file.text()
    onSaveLyricsAsFile(songId, text)
  }

  function onSaveLyricsAsFile(songId: string, text: string) {
    const parsed = parseLrc(text)
    applyLyrics({
      songId,
      text: text.trim(),
      synced: parsed.synced,
      instrumental: parsed.instrumental,
      source: 'file',
      updatedAt: Date.now(),
    })
  }

  function onRemoveLyrics(songId: string) {
    setLyricsMap((previous) => {
      const next = { ...previous }
      delete next[songId]
      return next
    })
    deleteLyrics(songId).catch(() => undefined)
  }

  // --- Queue & playback ---

  const [queue, setQueue] = useState<{ songIds: string[]; index: number }>({
    songIds: [],
    index: -1,
  })
  const queueRef = useRef(queue)

  useEffect(() => {
    queueRef.current = queue
  }, [queue])

  function playCurrent(songIds: string[], index: number) {
    const song = findSong(songsRef.current, songIds[index])
    if (!song) return
    const fileIndex = song.sources.findIndex((source) => source.type === 'file')
    const sourceIndex = fileIndex >= 0 ? fileIndex : song.sources.length > 0 ? 0 : -1
    if (sourceIndex < 0) return
    playSource(song, sourceIndex)
  }

  function playSource(song: Song, sourceIndex: number) {
    const source = song.sources[sourceIndex]
    if (!source) return
    if (source.type === 'file') {
      getBlob(source.blobKey)
        .then((blob) => {
          if (blob) player.playFile(song, sourceIndex, blob)
        })
        .catch(() => undefined)
    } else {
      player.playYoutube(song, sourceIndex)
    }
  }

  function startQueue(songIds: string[], startIndex: number) {
    if (songIds.length === 0) return
    setQueue({ songIds, index: startIndex })
    playCurrent(songIds, startIndex)
  }

  function advance(delta: number, auto = false) {
    const current = queueRef.current
    if (current.songIds.length === 0) return
    const next = nextQueueIndex({
      index: current.index,
      length: current.songIds.length,
      delta,
      repeat: repeatRef.current,
      shuffle: shuffleRef.current,
      auto,
    })
    if (next === null) {
      player.stop()
      setLyricsOpen(false)
      return
    }
    setQueue({ ...current, index: next })
    playCurrent(current.songIds, next)
  }

  useEffect(() => {
    advanceRef.current = advance
  })

  // --- Media Session: kontrol dari media key OS dan lock screen (file audio) ---

  // `player` adalah objek baru tiap render (beberapa kali per detik saat lagu
  // jalan), jadi handler membacanya lewat ref dan didaftarkan sekali saja.
  // Tiap setActionHandler membuat WebKitGTK mengirim ulang metadata MPRIS ke
  // desktop; mendaftar ulang tiap render membuat GNOME Shell ngelag.
  const playerRef = useRef(player)
  useEffect(() => {
    playerRef.current = player
  })

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const session = navigator.mediaSession
    session.setActionHandler('play', () => {
      if (!playerRef.current.playing) playerRef.current.toggle()
    })
    session.setActionHandler('pause', () => {
      if (playerRef.current.playing) playerRef.current.toggle()
    })
    session.setActionHandler('previoustrack', () => advanceRef.current(-1))
    session.setActionHandler('nexttrack', () => advanceRef.current(1))
    session.setActionHandler('seekbackward', () => playerRef.current.seekTo(playerRef.current.timeMs / 1000 - 10))
    session.setActionHandler('seekforward', () => playerRef.current.seekTo(playerRef.current.timeMs / 1000 + 10))
    session.setActionHandler('stop', () => {
      playerRef.current.stop()
      setLyricsOpen(false)
    })
    try {
      session.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined) playerRef.current.seekTo(details.seekTime)
      })
    } catch {
      // seekto tidak didukung semua browser; abaikan.
    }
    return () => {
      try {
        for (const action of [
          'play',
          'pause',
          'previoustrack',
          'nexttrack',
          'seekbackward',
          'seekforward',
          'stop',
          'seekto',
        ] as const) {
          session.setActionHandler(action, null)
        }
      } catch {
        // Sudah dibersihkan sendiri saat halaman ditutup.
      }
    }
  }, [])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const session = navigator.mediaSession
    session.playbackState = player.playing ? 'playing' : 'paused'
  }, [player.playing])

  const activeSong = player.activeSongId ? (findSong(songs, player.activeSongId) ?? null) : null
  const activeLyricsLookup: LyricsLookup =
    activeSong && lyricsLookup?.songId === activeSong.id ? lyricsLookup.state : 'idle'
  const activeArtworkUrl = useBlobUrl(activeSong?.artworkKey)

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const session = navigator.mediaSession
    // Saat embed YouTube aktif, biarkan sesi milik iframe-nya sendiri.
    if (!activeSong || player.activeSource?.kind !== 'file') {
      session.metadata = null
      return
    }
    const artwork = activeArtworkUrl ?? thumbnailUrlFor(activeSong)
    try {
      session.metadata = new MediaMetadata({
        title: activeSong.title,
        artist: activeSong.artist || undefined,
        album: activeSong.album || undefined,
        artwork: artwork ? [{ src: artwork, sizes: '512x512' }] : [],
      })
    } catch {
      // MediaMetadata tidak ada; lewati metadata saja.
    }
  }, [activeSong, player.activeSource, activeArtworkUrl])

  // --- Keyboard ---

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key === ' ') {
        event.preventDefault()
        player.toggle()
      } else if (event.key === 'ArrowLeft') {
        player.seekTo(player.timeMs / 1000 - 5)
      } else if (event.key === 'ArrowRight') {
        player.seekTo(player.timeMs / 1000 + 5)
      } else if (event.key === 'n') {
        advanceRef.current(1)
      } else if (event.key === 'p') {
        advanceRef.current(-1)
      } else if (event.key === 'm') {
        player.toggleMute()
      } else if (event.key === 'l') {
        if (player.activeSongId) setLyricsOpen((previous) => !previous)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [player])

  const selectedSong = selectedSongId ? (findSong(songs, selectedSongId) ?? null) : null
  const selectedPlaylist = playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? null

  return (
    <div className="shell">
      <aside className="rail">
        <div className="rail-brand">
          <span className="rail-mark">Neiro</span>
          <span className="rail-tag">Personal catalogue</span>
        </div>

        <nav className="rail-nav" aria-label="Navigasi utama">
          {NAV.map((item) => (
            <button
              key={item.view}
              type="button"
              className="rail-link"
              aria-current={view === item.view ? 'page' : undefined}
              onClick={() => go(item.view)}
            >
              <span className="rail-no">{item.no}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="rail-meta">
          <Button
            type="button"
            variant="ghost"
            className="rail-theme"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
          >
            {theme === 'dark' ? (
              <SunIcon size={16} aria-hidden="true" />
            ) : (
              <MoonIcon size={16} aria-hidden="true" />
            )}
            <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
          </Button>
        </div>
      </aside>

      <main className="main">
        {importFailures.length > 0 && view !== 'import' ? (
          <ImportFailureNotice failures={importFailures} onDismiss={() => setImportFailures([])} />
        ) : null}
        {view === 'library' ? (
          <LibraryScreen
            songs={songs}
            artists={artists}
            albums={albums}
            status={status}
            selectedSong={selectedSong}
            onAddYoutube={onAddYoutube}
            onAddFiles={onAddFiles}
            onAttachYoutube={onAttachYoutube}
            onAttachFile={onAttachFile}
            onSelect={setSelectedSongId}
            onCloseDetail={() => setSelectedSongId(null)}
            onPlay={(song, sourceIndex) => {
              setQueue({ songIds: [song.id], index: 0 })
              playSource(song, sourceIndex)
            }}
            onUpdateMeta={onUpdateMeta}
            onDeleteSongs={deleteSongs}
          />
        ) : view === 'playlist' ? (
          <PlaylistScreen
            playlists={playlists}
            songs={songs}
            status={status}
            selectedPlaylist={selectedPlaylist}
            activeSongId={player.activeSongId}
            onCreate={onCreatePlaylist}
            onRename={(playlistId, name) => {
              const playlist = playlists.find((item) => item.id === playlistId)
              if (playlist) persistPlaylist({ ...playlist, name, updatedAt: Date.now() })
            }}
            onDelete={(playlistId) => {
              setPlaylists((previous) => previous.filter((item) => item.id !== playlistId))
              deletePlaylist(playlistId).catch(() => undefined)
              if (selectedPlaylistId === playlistId) setSelectedPlaylistId(null)
            }}
            onSelect={setSelectedPlaylistId}
            onAddSong={onAddSongToPlaylist}
            onMoveEntry={(playlistId, entryId, delta) => {
              const playlist = playlists.find((item) => item.id === playlistId)
              if (playlist)
                persistPlaylist({
                  ...playlist,
                  entries: moveEntry(playlist.entries, entryId, delta),
                  updatedAt: Date.now(),
                })
            }}
            onRemoveEntry={(playlistId, entryId) => {
              const playlist = playlists.find((item) => item.id === playlistId)
              if (playlist)
                persistPlaylist({
                  ...playlist,
                  entries: removeEntry(playlist.entries, entryId),
                  updatedAt: Date.now(),
                })
            }}
            onPlayQueue={startQueue}
          />
        ) : view === 'artists' ? (
          <ArtistsScreen
            artists={artists}
            albums={albums}
            songs={songs}
            status={status}
            onRenameArtist={renameArtistEntity}
            onMergeArtists={mergeArtistEntities}
            onDeleteArtist={deleteArtistEntity}
            onRenameAlbum={renameAlbumEntity}
            onPlay={(song, sourceIndex) => {
              setQueue({ songIds: [song.id], index: 0 })
              playSource(song, sourceIndex)
            }}
          />
        ) : (
          <ImportScreen
            existingSongs={songs}
            onCommit={onCommitImport}
            onFailures={setImportFailures}
          />
        )}
      </main>

      <PlayerBar
        player={player}
        youtubeHostRef={youtubeHostRef}
        song={activeSong}
        hasNext={shuffle ? queue.songIds.length > 1 : queue.index < queue.songIds.length - 1}
        hasPrev={shuffle ? queue.songIds.length > 1 : queue.index > 0}
        repeat={repeat}
        shuffle={shuffle}
        lyricsOpen={lyricsOpen}
        onToggleLyrics={toggleLyrics}
        onToggleShuffle={toggleShuffle}
        onCycleRepeat={cycleRepeat}
        onNext={() => advance(1)}
        onPrev={() => advance(-1)}
      />

      <LyricsDrawer
        open={lyricsOpen}
        song={activeSong}
        lyrics={activeSong ? lyricsMap[activeSong.id] : undefined}
        lookup={activeLyricsLookup}
        currentTimeMs={player.timeMs}
        syncEnabled={player.activeSongId !== null}
        onClose={() => setLyricsOpen(false)}
        onFetch={() => {
          if (activeSong) fetchLyricsFor(activeSong)
        }}
        onSave={(text) => {
          if (activeSong) onSaveLyrics(activeSong.id, text)
        }}
        onUpload={(file) => {
          if (activeSong) void onUploadLyrics(activeSong.id, file)
        }}
        onRemove={() => {
          if (activeSong) onRemoveLyrics(activeSong.id)
        }}
      />
    </div>
  )
}
