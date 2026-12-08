import type { ReactNode } from 'react'
import { PlayIcon } from '@/components/Icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useBlobUrl } from '@/lib/blobUrl'
import { formatTime } from '@/lib/format'
import { thumbnailUrlFor } from '@/lib/ingest'
import { cn } from '@/lib/utils'
import type { Song } from '@/types'

type SongRowProps = {
  song: Song
  number: number
  /** Second line; defaults to the artist. Empty hides it, as on the artist's own page. */
  subtitle?: string
  /** Cover and album columns; off inside an album, where both repeat. */
  showAlbum: boolean
  active: boolean
  selecting?: boolean
  checked?: boolean
  onPlay: () => void
  onToggleSelect?: () => void
  /** Adds the ⋯ button. */
  onDetails?: () => void
  /** Row actions of the screen, in place of ⋯. */
  actions?: ReactNode
}

function Thumb({ song }: { song: Song }) {
  const url = useBlobUrl(song.artworkKey) ?? thumbnailUrlFor(song)
  const box = 'block size-11 shrink-0 border bg-surface'
  if (!url) return <span className={`${box} border-dashed border-rule`} aria-hidden="true" />
  return (
    <img
      className={`${box} border-solid border-rule object-cover`}
      src={url}
      alt=""
      width={44}
      height={44}
      loading="lazy"
    />
  )
}

export function SongRow({
  song,
  number,
  subtitle = song.artist || 'Unknown artist',
  showAlbum,
  active,
  selecting = false,
  checked = false,
  onPlay,
  onToggleSelect,
  onDetails,
  actions,
}: SongRowProps) {
  const linkOnly = !song.sources.some((source) => source.type === 'file')
  return (
    <li
      className={cn(
        'relative flex items-center gap-3 border-0 border-b border-solid border-rule hover:bg-ink/5',
        checked && 'bg-accent/5',
        // The playing song gets a bar in the margin.
        active &&
          'before:absolute before:inset-y-2 before:-left-2.5 before:w-0.5 before:bg-accent-strong',
      )}
    >
      {selecting ? (
        <span className="flex w-7 shrink-0 justify-center">
          <Checkbox
            checked={checked}
            onChange={onToggleSelect}
            aria-label={`Select ${song.title}`}
          />
        </span>
      ) : (
        <span
          className={cn(
            'flex w-7 shrink-0 justify-end font-mono text-xs tabular-nums max-sm:hidden',
            active ? 'text-accent-strong' : 'text-muted',
          )}
          aria-hidden="true"
        >
          {active ? <PlayIcon size={14} /> : String(number).padStart(2, '0')}
        </span>
      )}
      <button
        type="button"
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer appearance-none items-center gap-4 border-0 bg-transparent px-0 py-2 text-left font-sans text-base text-ink"
        onClick={selecting ? onToggleSelect : onPlay}
        aria-current={active ? 'true' : undefined}
        aria-pressed={selecting ? checked : undefined}
      >
        <span className="flex min-w-0 flex-2 items-center gap-3">
          {showAlbum ? <Thumb song={song} /> : null}
          <span className="flex min-w-0 flex-col gap-0.5">
            <span
              className={cn(
                'truncate font-semibold tracking-tight',
                (active || checked) && 'text-accent-strong',
              )}
            >
              {song.title}
            </span>
            {subtitle ? (
              <span className="truncate font-mono text-xs tracking-wide text-muted uppercase">
                {subtitle}
              </span>
            ) : null}
          </span>
        </span>
        {showAlbum ? (
          <span className="min-w-0 flex-1 truncate text-sm text-muted max-sm:hidden">
            {song.album}
          </span>
        ) : null}
        {/* Fixed width beside the album column, so it lines up with or without the badge. */}
        <span
          className={cn(
            'flex shrink-0 items-center justify-end gap-3',
            showAlbum && 'w-36 max-sm:w-auto',
          )}
        >
          {/* Row actions need the room more than the badge does. */}
          {linkOnly && !actions ? <Badge className="max-sm:hidden">YouTube</Badge> : null}
          <span className="min-w-12 text-right font-mono text-xs text-muted tabular-nums">
            {song.durationSec > 0 ? formatTime(song.durationSec) : '—'}
          </span>
        </span>
      </button>
      {actions}
      {onDetails ? (
        <Button
          variant="subtle"
          size="icon"
          onClick={onDetails}
          aria-label={`Details for ${song.title}`}
          title="Details"
        >
          ⋯
        </Button>
      ) : null}
    </li>
  )
}
