import { formatTime } from '@/lib/format'
import { PlayIcon } from '@/components/Icons'
import { SourceBadge } from '@/components/SourceBadge'

type SongRowProps = {
  index: number
  title: string
  artist: string
  durationSec: number
  sourceTypes: ('youtube' | 'file')[]
  imageUrl: string | null
  active: boolean
  selecting: boolean
  checked: boolean
  onOpen: () => void
  onToggleSelect: () => void
  onPlay: () => void
}

export function SongRow({
  index,
  title,
  artist,
  durationSec,
  sourceTypes,
  imageUrl,
  active,
  selecting,
  checked,
  onOpen,
  onToggleSelect,
  onPlay,
}: SongRowProps) {
  return (
    <div
      className={`song-row${active ? ' is-active' : ''}${selecting ? ' is-selecting' : ''}${checked ? ' is-checked' : ''}`}
    >
      {selecting ? (
        <span className="row-select">
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggleSelect}
            aria-label={`Select ${title}`}
          />
        </span>
      ) : (
        <span className="row-no" aria-hidden="true">
          {String(index + 1).padStart(2, '0')}
        </span>
      )}
      <button
        type="button"
        className="song-main"
        onClick={selecting ? onToggleSelect : onOpen}
        aria-label={selecting ? `Select ${title}` : `Open ${title}`}
        aria-pressed={selecting ? checked : undefined}
      >
        {imageUrl ? (
          <img className="song-thumb" src={imageUrl} alt="" width={44} height={44} loading="lazy" />
        ) : (
          <span className="song-thumb song-thumb-empty" aria-hidden="true" />
        )}
        <span className="song-text">
          <span className="song-title">{title}</span>
          <span className="song-sub">{artist || 'Unknown artist'}</span>
        </span>
      </button>
      <span className="song-side">
        <span className="song-badges">
          {sourceTypes.map((type, sourceIndex) => (
            <SourceBadge key={`${type}-${sourceIndex}`} type={type} />
          ))}
        </span>
        <span className="song-duration">{durationSec > 0 ? formatTime(durationSec) : '—'}</span>
        <button type="button" className="icon-button" onClick={onPlay} aria-label={`Play ${title}`}>
          <PlayIcon size={18} aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}
