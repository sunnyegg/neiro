import type { Album, Artist, Lyrics, Playlist, Settings, Song } from '@/types'

/**
 * Library storage for the desktop app. Records live in SQLite and audio/cover
 * blobs live as files on this computer; the Go side (internal/library) serves
 * them over /api/library through the Wails asset server.
 */
const BASE = '/api/library'

type Collection = 'songs' | 'artists' | 'albums' | 'playlists'

const SAVE_FAILED = 'Could not save to the library on this computer.'

async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`${BASE}${path}`, init)
  if (!response.ok && response.status !== 404) {
    let message = SAVE_FAILED
    try {
      const data = (await response.json()) as { error?: unknown }
      if (typeof data.error === 'string' && data.error.trim()) message = data.error.trim()
    } catch {
      // Not JSON; keep the generic message.
    }
    throw new Error(message)
  }
  return response
}

async function getJson<T>(path: string): Promise<T | undefined> {
  const response = await request(path)
  if (response.status === 404) return undefined
  return (await response.json()) as T
}

async function putJson(path: string, value: unknown): Promise<void> {
  const response = await request(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  })
  if (response.status === 404) throw new Error(SAVE_FAILED)
}

async function remove(path: string): Promise<void> {
  await request(path, { method: 'DELETE' })
}

async function list<T>(collection: Collection): Promise<T[]> {
  return (await getJson<T[]>(`/${collection}`)) ?? []
}

const item = (collection: Collection, id: string) =>
  `/${collection}/${encodeURIComponent(id)}`

export async function getAllSongs(): Promise<Song[]> {
  const songs = await list<Song>('songs')
  return songs.sort((a, b) => b.createdAt - a.createdAt)
}

export async function putSong(song: Song): Promise<void> {
  await putJson(item('songs', song.id), song)
}

export async function deleteSong(id: string): Promise<void> {
  await remove(item('songs', id))
}

export async function getAllArtists(): Promise<Artist[]> {
  const artists = await list<Artist>('artists')
  return artists.sort((a, b) => a.name.localeCompare(b.name))
}

export async function putArtist(artist: Artist): Promise<void> {
  await putJson(item('artists', artist.id), artist)
}

export async function deleteArtist(id: string): Promise<void> {
  await remove(item('artists', id))
}

export async function getAllAlbums(): Promise<Album[]> {
  const albums = await list<Album>('albums')
  return albums.sort((a, b) => a.title.localeCompare(b.title))
}

export async function putAlbum(album: Album): Promise<void> {
  await putJson(item('albums', album.id), album)
}

export async function deleteAlbum(id: string): Promise<void> {
  await remove(item('albums', id))
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  const playlists = await list<Playlist>('playlists')
  return playlists.sort((a, b) => a.createdAt - b.createdAt)
}

export async function putPlaylist(playlist: Playlist): Promise<void> {
  await putJson(item('playlists', playlist.id), playlist)
}

export async function deletePlaylist(id: string): Promise<void> {
  await remove(item('playlists', id))
}

export async function getLyrics(songId: string): Promise<Lyrics | undefined> {
  return getJson<Lyrics>(`/lyrics/${encodeURIComponent(songId)}`)
}

export async function putLyrics(lyrics: Lyrics): Promise<void> {
  await putJson(`/lyrics/${encodeURIComponent(lyrics.songId)}`, lyrics)
}

export async function deleteLyrics(songId: string): Promise<void> {
  await remove(`/lyrics/${encodeURIComponent(songId)}`)
}

export async function getBlob(key: string): Promise<Blob | undefined> {
  const response = await request(`/blobs/${encodeURIComponent(key)}`)
  if (response.status === 404) return undefined
  return response.blob()
}

export async function putBlob(key: string, blob: Blob): Promise<void> {
  const response = await request(`/blobs/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': blob.type || 'application/octet-stream' },
    body: blob,
  })
  if (response.status === 404) throw new Error(SAVE_FAILED)
}

export async function deleteBlob(key: string): Promise<void> {
  await remove(`/blobs/${encodeURIComponent(key)}`)
}

export async function getSettings(): Promise<Settings | undefined> {
  return getJson<Settings>('/settings/app')
}

export async function putSettings(settings: Settings): Promise<void> {
  await putJson('/settings/app', settings)
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return getJson<T>(`/settings/${encodeURIComponent(key)}`)
}

export async function putMeta(key: string, value: unknown): Promise<void> {
  await putJson(`/settings/${encodeURIComponent(key)}`, value)
}
