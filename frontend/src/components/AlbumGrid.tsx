import type { AlbumGroup } from '@/lib/albums'
import { useBlobUrl } from '@/lib/blobUrl'
import { thumbnailUrlFor } from '@/lib/ingest'

export function AlbumCover({ album }: { album: AlbumGroup }) {
  const song = album.songs.find((item) => item.artworkKey) ?? album.songs[0]
  const url = useBlobUrl(song.artworkKey) ?? thumbnailUrlFor(song)
  const box = 'block aspect-square w-full border bg-surface group-hover:border-accent-strong'
  if (!url || !album.key) {
    return <span className={`${box} border-dashed border-rule`} aria-hidden="true" />
  }
  return (
    <img className={`${box} border-solid border-rule object-cover`} src={url} alt="" loading="lazy" />
  )
}

export function AlbumGrid({
  albums,
  onOpen,
}: {
  albums: AlbumGroup[]
  onOpen: (key: string) => void
}) {
  return (
    <ul className="m-0 grid list-none grid-covers gap-x-4 gap-y-8 p-0">
      {albums.map((album) => (
        <li key={album.key} className="min-w-0">
          <button
            type="button"
            className="group flex w-full cursor-pointer appearance-none flex-col gap-1 border-0 bg-transparent p-0 text-left font-sans text-base text-ink"
            onClick={() => onOpen(album.key)}
          >
            <span className="mb-1 block">
              <AlbumCover album={album} />
            </span>
            <span className="truncate font-semibold tracking-tight">{album.title}</span>
            <span className="truncate font-mono text-xs tracking-wide text-muted uppercase">
              {album.artist ||
                `${album.songs.length} ${album.songs.length === 1 ? 'song' : 'songs'}`}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
