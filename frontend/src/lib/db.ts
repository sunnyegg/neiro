import type { Album, Artist, Lyrics, Playlist, Settings, Song } from '@/types'
import { normalizeName } from '@/lib/catalog'
import { uid } from '@/lib/id'

// Keep the original name so libraries created before the Neiro rename still open.
const DB_NAME = 'rak-lagu'
const DB_VERSION = 2

export const STORE_SONGS = 'songs'
export const STORE_PLAYLISTS = 'playlists'
export const STORE_LYRICS = 'lyrics'
export const STORE_BLOBS = 'blobs'
export const STORE_SETTINGS = 'settings'
export const STORE_ARTISTS = 'artists'
export const STORE_ALBUMS = 'albums'

const MAX_NAME = 120

function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME)
}

/**
 * Data v1 hanya punya string artis/album di tiap lagu. Saat upgrade, kelompokkan
 * string itu menjadi entitas artist/album dan tautkan lagunya.
 */
function migrateCatalog(tx: IDBTransaction) {
  const artistStore = tx.objectStore(STORE_ARTISTS)
  const albumStore = tx.objectStore(STORE_ALBUMS)
  const songStore = tx.objectStore(STORE_SONGS)
  const artistsByName = new Map<string, Artist>()
  const albumsByKey = new Map<string, Album>()

  songStore.openCursor().onsuccess = (event) => {
    const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result
    if (!cursor) return

    const song = cursor.value as Song
    const artistName = typeof song.artist === 'string' ? cleanName(song.artist) : ''

    if (!song.artistId && artistName) {
      const nameKey = normalizeName(artistName)
      if (nameKey) {
        let artist = artistsByName.get(nameKey)
        if (!artist) {
          artist = { id: uid(), name: artistName, nameKey, createdAt: Date.now() }
          artistsByName.set(nameKey, artist)
          artistStore.put(artist)
        }
        song.artistId = artist.id
        song.artist = artist.name

        const albumTitle = typeof song.album === 'string' ? cleanName(song.album) : ''
        const titleKey = albumTitle ? normalizeName(albumTitle) : ''
        if (!song.albumId && titleKey) {
          const key = `${artist.id}:${titleKey}`
          let album = albumsByKey.get(key)
          if (!album) {
            album = {
              id: uid(),
              artistId: artist.id,
              title: albumTitle,
              titleKey,
              createdAt: Date.now(),
            }
            albumsByKey.set(key, album)
            albumStore.put(album)
          }
          song.albumId = album.id
          song.album = album.title
        }

        cursor.update(song)
      }
    }

    cursor.continue()
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = (event) => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_SONGS))
        db.createObjectStore(STORE_SONGS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORE_PLAYLISTS))
        db.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORE_LYRICS))
        db.createObjectStore(STORE_LYRICS, { keyPath: 'songId' })
      if (!db.objectStoreNames.contains(STORE_BLOBS)) db.createObjectStore(STORE_BLOBS)
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) db.createObjectStore(STORE_SETTINGS)
      if (!db.objectStoreNames.contains(STORE_ARTISTS)) {
        const store = db.createObjectStore(STORE_ARTISTS, { keyPath: 'id' })
        store.createIndex('byNameKey', 'nameKey', { unique: true })
      }
      if (!db.objectStoreNames.contains(STORE_ALBUMS)) {
        const store = db.createObjectStore(STORE_ALBUMS, { keyPath: 'id' })
        store.createIndex('byArtist', 'artistId')
        store.createIndex('byKey', ['artistId', 'titleKey'], { unique: true })
      }
      if (event.oldVersion < 2 && request.transaction) migrateCatalog(request.transaction)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'))
  })
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode)
      const request = run(tx.objectStore(storeName))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('IndexedDB operation failed'))
    })
  } finally {
    db.close()
  }
}

export async function getAllSongs(): Promise<Song[]> {
  const songs = await withStore<Song[]>(
    STORE_SONGS,
    'readonly',
    (store) => store.getAll() as IDBRequest<Song[]>,
  )
  return songs.sort((a, b) => b.createdAt - a.createdAt)
}

export async function putSong(song: Song): Promise<void> {
  await withStore(STORE_SONGS, 'readwrite', (store) => store.put(song))
}

export async function deleteSong(id: string): Promise<void> {
  await withStore(STORE_SONGS, 'readwrite', (store) => store.delete(id))
}

export async function getAllArtists(): Promise<Artist[]> {
  const artists = await withStore<Artist[]>(
    STORE_ARTISTS,
    'readonly',
    (store) => store.getAll() as IDBRequest<Artist[]>,
  )
  return artists.sort((a, b) => a.name.localeCompare(b.name))
}

export async function putArtist(artist: Artist): Promise<void> {
  await withStore(STORE_ARTISTS, 'readwrite', (store) => store.put(artist))
}

export async function deleteArtist(id: string): Promise<void> {
  await withStore(STORE_ARTISTS, 'readwrite', (store) => store.delete(id))
}

export async function getAllAlbums(): Promise<Album[]> {
  const albums = await withStore<Album[]>(
    STORE_ALBUMS,
    'readonly',
    (store) => store.getAll() as IDBRequest<Album[]>,
  )
  return albums.sort((a, b) => a.title.localeCompare(b.title))
}

export async function putAlbum(album: Album): Promise<void> {
  await withStore(STORE_ALBUMS, 'readwrite', (store) => store.put(album))
}

export async function deleteAlbum(id: string): Promise<void> {
  await withStore(STORE_ALBUMS, 'readwrite', (store) => store.delete(id))
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  const playlists = await withStore<Playlist[]>(
    STORE_PLAYLISTS,
    'readonly',
    (store) => store.getAll() as IDBRequest<Playlist[]>,
  )
  return playlists.sort((a, b) => a.createdAt - b.createdAt)
}

export async function putPlaylist(playlist: Playlist): Promise<void> {
  await withStore(STORE_PLAYLISTS, 'readwrite', (store) => store.put(playlist))
}

export async function deletePlaylist(id: string): Promise<void> {
  await withStore(STORE_PLAYLISTS, 'readwrite', (store) => store.delete(id))
}

export async function getLyrics(songId: string): Promise<Lyrics | undefined> {
  return withStore<Lyrics | undefined>(STORE_LYRICS, 'readonly', (store) => store.get(songId))
}

export async function putLyrics(lyrics: Lyrics): Promise<void> {
  await withStore(STORE_LYRICS, 'readwrite', (store) => store.put(lyrics))
}

export async function deleteLyrics(songId: string): Promise<void> {
  await withStore(STORE_LYRICS, 'readwrite', (store) => store.delete(songId))
}

export async function getBlob(key: string): Promise<Blob | undefined> {
  return withStore<Blob | undefined>(STORE_BLOBS, 'readonly', (store) => store.get(key))
}

export async function putBlob(key: string, blob: Blob): Promise<void> {
  await withStore(STORE_BLOBS, 'readwrite', (store) => store.put(blob, key))
}

export async function deleteBlob(key: string): Promise<void> {
  await withStore(STORE_BLOBS, 'readwrite', (store) => store.delete(key))
}

export async function getSettings(): Promise<Settings | undefined> {
  return withStore<Settings | undefined>(STORE_SETTINGS, 'readonly', (store) => store.get('app'))
}

export async function putSettings(settings: Settings): Promise<void> {
  await withStore(STORE_SETTINGS, 'readwrite', (store) => store.put(settings, 'app'))
}
