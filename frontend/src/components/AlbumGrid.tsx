import { useBlobUrl } from '@/lib/blobUrl'
import { thumbnailUrlFor } from '@/lib/ingest'
import type { AlbumGroup } from '@/lib/albums'

export function AlbumCover({ album }: { album: AlbumGroup }) {
  const song = album.songs.find((item) => item.artworkKey) ?? album.songs[0]
  const url = useBlobUrl(song.artworkKey) ?? thumbnailUrlFor(song)
  if (!url || !album.key) return <span className="album-cover song-art-empty" aria-hidden="true" />
  return <img className="album-cover" src={url} alt="" loading="lazy" />
}

export function AlbumGrid({
  albums,
  onOpen,
}: {
  albums: AlbumGroup[]
  onOpen: (key: string) => void
}) {
  return (
    <ul className="album-grid">
      {albums.map((album) => (
        <li key={album.key}>
          <button type="button" className="album-tile" onClick={() => onOpen(album.key)}>
            <AlbumCover album={album} />
            <span className="song-title">{album.title}</span>
            <span className="song-sub">
              {album.artist || `${album.songs.length} ${album.songs.length === 1 ? 'song' : 'songs'}`}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
