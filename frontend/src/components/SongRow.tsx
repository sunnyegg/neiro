import { PlayIcon } from '@/components/Icons'
import { useBlobUrl } from '@/lib/blobUrl'
import { formatTime } from '@/lib/format'
import { thumbnailUrlFor } from '@/lib/ingest'
import type { Song } from '@/types'

type SongRowProps = {
  song: Song
  number: number
  /** Cover and album columns; off inside an album, where both repeat. */
  showAlbum: boolean
  active: boolean
  selecting: boolean
  checked: boolean
  onPlay: () => void
  onToggleSelect: () => void
  onDetails: () => void
}

function Thumb({ song }: { song: Song }) {
  const url = useBlobUrl(song.artworkKey) ?? thumbnailUrlFor(song)
  if (!url) return <span className="song-thumb song-thumb-empty" aria-hidden="true" />
  return <img className="song-thumb" src={url} alt="" width={44} height={44} loading="lazy" />
}

export function SongRow({
  song,
  number,
  showAlbum,
  active,
  selecting,
  checked,
  onPlay,
  onToggleSelect,
  onDetails,
}: SongRowProps) {
  const linkOnly = !song.sources.some((source) => source.type === 'file')
  return (
    <li
      className={`song-row${showAlbum ? ' has-album' : ''}${active ? ' is-active' : ''}${checked ? ' is-checked' : ''}`}
    >
      {selecting ? (
        <span className="row-select">
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggleSelect}
            aria-label={`Select ${song.title}`}
          />
        </span>
      ) : (
        <span className="row-no" aria-hidden="true">
          {active ? <PlayIcon size={14} /> : String(number).padStart(2, '0')}
        </span>
      )}
      <button
        type="button"
        className="song-main"
        onClick={selecting ? onToggleSelect : onPlay}
        aria-current={active ? 'true' : undefined}
        aria-pressed={selecting ? checked : undefined}
      >
        <span className="song-lead">
          {showAlbum ? <Thumb song={song} /> : null}
          <span className="song-text">
            <span className="song-title">{song.title}</span>
            <span className="song-sub">{song.artist || 'Unknown artist'}</span>
          </span>
        </span>
        {showAlbum ? <span className="song-album">{song.album}</span> : null}
        <span className="song-side">
          {linkOnly ? <span className="source-badge">YouTube</span> : null}
          <span className="song-duration">
            {song.durationSec > 0 ? formatTime(song.durationSec) : '—'}
          </span>
        </span>
      </button>
      <button
        type="button"
        className="icon-button song-more"
        onClick={onDetails}
        aria-label={`Details for ${song.title}`}
        title="Details"
      >
        ⋯
      </button>
    </li>
  )
}
