import * as db from '@/lib/db'
import type { Album, Artist, Lyrics, Playlist, Settings, Song } from '@/types'

/**
 * One-time move of a library that earlier desktop builds kept in the
 * webview's IndexedDB (database `rak-lagu`) into the on-disk library.
 *
 * The old database is only read, never changed or deleted, so a failed or
 * interrupted move can simply run again on the next start.
 */
const LEGACY_DB = 'rak-lagu'
const MARKER = 'legacyIndexedDbMigration'

type Marker = { done: true; songs: number; at: number }

/** Opens the old database if it exists; never creates an empty one. */
function openExisting(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null)
      return
    }
    let created = false
    const request = indexedDB.open(LEGACY_DB)
    request.onupgradeneeded = () => {
      // Version 0 → the database did not exist. Abort so nothing is created.
      created = true
      request.transaction?.abort()
    }
    request.onsuccess = () => {
      if (created) {
        request.result.close()
        resolve(null)
      } else {
        resolve(request.result)
      }
    }
    request.onerror = () => resolve(null)
    request.onblocked = () => resolve(null)
  })
}

function readAll<T>(database: IDBDatabase, store: string): Promise<T[]> {
  if (!database.objectStoreNames.contains(store)) return Promise.resolve([])
  return new Promise((resolve, reject) => {
    const request = database.transaction(store, 'readonly').objectStore(store).getAll()
    request.onsuccess = () => resolve(request.result as T[])
    request.onerror = () => reject(request.error)
  })
}

function readKeyed<T>(database: IDBDatabase, store: string): Promise<[string, T][]> {
  if (!database.objectStoreNames.contains(store)) return Promise.resolve([])
  return new Promise((resolve, reject) => {
    const out: [string, T][] = []
    const request = database.transaction(store, 'readonly').objectStore(store).openCursor()
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) {
        resolve(out)
        return
      }
      out.push([String(cursor.key), cursor.value as T])
      cursor.continue()
    }
    request.onerror = () => reject(request.error)
  })
}

async function migrate(): Promise<void> {
  const marker = await db.getMeta<Marker>(MARKER)
  if (marker?.done) return

  const legacy = await openExisting()
  if (!legacy) {
    await db.putMeta(MARKER, { done: true, songs: 0, at: Date.now() })
    return
  }

  try {
    const [songs, artists, albums, playlists, lyrics, blobs, settings] = await Promise.all([
      readAll<Song>(legacy, 'songs'),
      readAll<Artist>(legacy, 'artists'),
      readAll<Album>(legacy, 'albums'),
      readAll<Playlist>(legacy, 'playlists'),
      readAll<Lyrics>(legacy, 'lyrics'),
      readKeyed<unknown>(legacy, 'blobs'),
      readKeyed<Settings>(legacy, 'settings'),
    ])

    // Blobs first, so a song never points at a file that is not there yet.
    for (const [key, value] of blobs) {
      // Builds stored Blobs; test seeds stored ArrayBuffers, because a private
      // WebKit profile cannot hold Blobs. Both played the same way.
      if (value instanceof Blob) await db.putBlob(key, value)
      else if (value instanceof ArrayBuffer) await db.putBlob(key, new Blob([value]))
    }
    for (const artist of artists) await db.putArtist(artist).catch(() => undefined)
    for (const album of albums) await db.putAlbum(album).catch(() => undefined)
    for (const song of songs) await db.putSong(song)
    for (const entry of lyrics) await db.putLyrics(entry)
    for (const playlist of playlists) await db.putPlaylist(playlist)
    const appSettings = settings.find(([key]) => key === 'app')?.[1]
    if (appSettings && !(await db.getSettings())) await db.putSettings(appSettings)

    await db.putMeta(MARKER, { done: true, songs: songs.length, at: Date.now() })
  } finally {
    legacy.close()
  }
}

let running: Promise<void> | null = null

/** Runs the move at most once per app start; later callers share it. */
export function migrateLegacyLibrary(): Promise<void> {
  running ??= migrate()
  return running
}
