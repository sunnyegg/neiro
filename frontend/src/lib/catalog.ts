import type { Album, Artist, Song } from '@/types'

/** Kunci pencocokan nama: tanpa diakritik, huruf kecil, spasi dirapikan. */
export function normalizeName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

export function findArtistByName(artists: Artist[], name: string): Artist | undefined {
  const key = normalizeName(name)
  if (!key) return undefined
  return artists.find((artist) => artist.nameKey === key)
}

export function findAlbumByTitle(
  albums: Album[],
  artistId: string,
  title: string,
): Album | undefined {
  const key = normalizeName(title)
  if (!key) return undefined
  return albums.find((album) => album.artistId === artistId && album.titleKey === key)
}

export type CatalogMerge = {
  artists: Artist[]
  albums: Album[]
  songs: Song[]
  deletedArtistIds: string[]
  deletedAlbumIds: string[]
  updatedAlbums: Album[]
  updatedSongs: Song[]
}

/**
 * Pindahkan semua lagu dan album dari `sourceId` ke `targetId`, lalu hapus
 * artis sumber. Album dengan judul yang sama di target digabung.
 */
export function mergeArtists(
  sourceId: string,
  targetId: string,
  artists: Artist[],
  albums: Album[],
  songs: Song[],
): CatalogMerge | null {
  const source = artists.find((artist) => artist.id === sourceId)
  const target = artists.find((artist) => artist.id === targetId)
  if (!source || !target || source.id === target.id) return null

  const nextAlbums = albums.map((album) => ({ ...album }))
  const albumMap = new Map<string, string>()
  const deletedAlbumIds: string[] = []
  const updatedAlbums: Album[] = []

  for (const album of nextAlbums.filter((item) => item.artistId === sourceId)) {
    const clash = nextAlbums.find(
      (item) =>
        item.id !== album.id && item.artistId === targetId && item.titleKey === album.titleKey,
    )

    if (clash) {
      albumMap.set(album.id, clash.id)
      deletedAlbumIds.push(album.id)
      const index = nextAlbums.findIndex((item) => item.id === album.id)
      if (index >= 0) nextAlbums.splice(index, 1)
    } else {
      album.artistId = targetId
      albumMap.set(album.id, album.id)
      updatedAlbums.push(album)
    }
  }

  const updatedSongs: Song[] = []
  const nextSongs = songs.map((song) => {
    if (song.artistId !== sourceId) return song

    const mappedAlbumId = song.albumId ? (albumMap.get(song.albumId) ?? song.albumId) : undefined
    const mappedAlbum = mappedAlbumId
      ? nextAlbums.find((album) => album.id === mappedAlbumId)
      : undefined

    const updated: Song = {
      ...song,
      artistId: targetId,
      artist: target.name,
      albumId: mappedAlbumId,
      album: mappedAlbum ? mappedAlbum.title : song.album,
    }
    updatedSongs.push(updated)
    return updated
  })

  return {
    artists: artists.filter((artist) => artist.id !== sourceId),
    albums: nextAlbums,
    songs: nextSongs,
    deletedArtistIds: [sourceId],
    deletedAlbumIds,
    updatedAlbums,
    updatedSongs,
  }
}
