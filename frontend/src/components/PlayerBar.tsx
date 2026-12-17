import { formatTime } from '@/lib/format'
import { useBlobUrl } from '@/lib/blobUrl'
import { thumbnailUrlFor } from '@/lib/ingest'
import {
  BugIcon,
  CaptionsIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  RepeatOneIcon,
  ShuffleIcon,
  SkipBackIcon,
  SkipForwardIcon,
  VolumeIcon,
  VolumeOffIcon,
} from '@/components/Icons'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'
import type { Player } from '@/lib/player'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { RepeatMode, Song } from '@/types'

type PlayerBarProps = {
  player: Player
  youtubeHostRef: RefObject<HTMLDivElement | null>
  song: Song | null
  hasNext: boolean
  hasPrev: boolean
  repeat: RepeatMode
  shuffle: boolean
  lyricsOpen: boolean
  onToggleLyrics: () => void
  /** Development builds only: shows a button that opens the audio log. */
  audioLog?: { open: boolean; onToggle: () => void }
  onToggleShuffle: () => void
  onCycleRepeat: () => void
  onNext: () => void
  onPrev: () => void
}

export function PlayerBar({
  player,
  youtubeHostRef,
  song,
  hasNext,
  hasPrev,
  repeat,
  shuffle,
  lyricsOpen,
  onToggleLyrics,
  audioLog,
  onToggleShuffle,
  onCycleRepeat,
  onNext,
  onPrev,
}: PlayerBarProps) {
  const [volumeOpen, setVolumeOpen] = useState(false)
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => window.matchMedia('(max-width: 640px)').matches,
  )
  const playerBarRef = useRef<HTMLElement>(null)
  const volumeSliderRef = useRef<HTMLInputElement>(null)
  const storedArtworkUrl = useBlobUrl(song?.artworkKey)
  const artworkUrl = storedArtworkUrl ?? (song ? thumbnailUrlFor(song) : null)
  const isYoutube = player.activeSource?.kind === 'youtube'
  const durationSec = player.durationMs / 1000
  const timeSec = player.timeMs / 1000

  useLayoutEffect(() => {
    const bar = playerBarRef.current
    const shell = bar?.parentElement
    if (!bar || !shell) return

    const updateHeight = () => {
      // From the top of the floating bar to the window edge, plus a 12px gap, so
      // whatever sits "above the deck" clears the bar and its margin.
      const reserved = window.innerHeight - bar.getBoundingClientRect().top + 12
      shell.style.setProperty('--player-bar-height', `${Math.ceil(reserved)}px`)
    }
    updateHeight()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateHeight)
    if (observer) {
      try {
        observer.observe(bar, { box: 'border-box' })
      } catch {
        observer.observe(bar)
      }
    }
    window.addEventListener('resize', updateHeight)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', updateHeight)
      shell.style.removeProperty('--player-bar-height')
    }
  }, [song, isYoutube, volumeOpen, player.error])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 640px)')
    const onChange = (event: MediaQueryListEvent) => setIsMobileViewport(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (isMobileViewport && volumeOpen) volumeSliderRef.current?.focus()
  }, [isMobileViewport, volumeOpen])

  const repeatLabel =
    repeat === 'one' ? 'Repeat one' : repeat === 'all' ? 'Repeat all' : 'Repeat off'
  const timeClass = 'min-w-10 text-center text-sm text-muted tabular-nums'

  // Host embed harus selalu ada di DOM: lagu YouTube pertama bisa saja lagu
  // pertama yang diputar, sebelum panel pemutar punya isi.
  if (!song) {
    return (
      <footer ref={playerBarRef} className="fixed inset-x-3 bottom-3 z-30" aria-hidden="true">
        <div ref={youtubeHostRef} className="size-0 overflow-hidden" />
      </footer>
    )
  }

  return (
    <footer
      ref={playerBarRef}
      className="glass-strong fixed inset-x-3 bottom-3 z-30 rounded-panel motion-safe:animate-rise lg:left-64"
      aria-label="Player"
    >
      <div
        ref={youtubeHostRef}
        className={cn(
          'overflow-hidden [&_iframe]:block [&_iframe]:size-full [&_iframe]:border-0',
          isYoutube ? 'mx-auto mt-2 aspect-video w-70 max-w-full' : 'size-0',
        )}
        aria-hidden={!isYoutube}
      />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-6 py-3 max-deck:gap-x-4 max-deck:px-4 max-deck:py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {artworkUrl ? (
            <img
              className="block size-11 shrink-0 rounded-control object-cover"
              src={artworkUrl}
              alt=""
              width={44}
              height={44}
            />
          ) : (
            <span
              className="block size-11 shrink-0 rounded-control border border-dashed border-glass-edge"
              aria-hidden="true"
            />
          )}
          <div data-testid="player-track" className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate font-semibold tracking-tight">{song.title}</span>
            <span className="truncate text-sm text-muted">{song.artist || 'Unknown artist'}</span>
          </div>
        </div>

        <div className="flex w-transport flex-col items-center gap-1 max-deck:order-last max-deck:w-full">
          <div className="flex w-full items-center gap-3">
            <span className={timeClass}>{formatTime(timeSec)}</span>
            <Slider
              className="flex-1"
              filled
              min={0}
              max={Math.max(1, Math.floor(durationSec))}
              value={Math.min(timeSec, durationSec || 0)}
              onChange={(event) => player.seekTo(Number(event.target.value))}
              aria-label="Seek position"
              disabled={durationSec <= 0}
            />
            <span className={timeClass}>{formatTime(durationSec)}</span>
          </div>
          {/* Equal sides keep Play in the middle, however many buttons each holds. */}
          <div className="flex w-full items-center gap-1.5">
            <div className="flex flex-1 justify-end gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleShuffle}
                aria-pressed={shuffle}
                aria-label={shuffle ? 'Shuffle on' : 'Shuffle off'}
                title="Shuffle"
              >
                <ShuffleIcon size={16} aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={onPrev}
                disabled={!hasPrev}
                aria-label="Previous track"
              >
                <SkipBackIcon size={18} aria-hidden="true" />
              </Button>
            </div>
            <Button
              variant="primary"
              size="icon-lg"
              onClick={() => player.toggle()}
              aria-label={player.playing ? 'Pause' : 'Play'}
            >
              {player.playing ? (
                <PauseIcon size={18} aria-hidden="true" />
              ) : (
                <PlayIcon size={18} aria-hidden="true" />
              )}
            </Button>
            <div className="flex flex-1 gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={onNext}
                disabled={!hasNext}
                aria-label="Next track"
              >
                <SkipForwardIcon size={18} aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={onCycleRepeat}
                aria-pressed={repeat !== 'off'}
                aria-label={repeatLabel}
                title={repeatLabel}
              >
                {repeat === 'one' ? (
                  <RepeatOneIcon size={16} aria-hidden="true" />
                ) : (
                  <RepeatIcon size={16} aria-hidden="true" />
                )}
              </Button>
              <Button
                id="player-lyrics"
                variant="ghost"
                size="icon"
                onClick={onToggleLyrics}
                aria-pressed={lyricsOpen}
                aria-label="Lyrics"
                title="Lyrics (L)"
              >
                <CaptionsIcon size={16} aria-hidden="true" />
              </Button>
              {audioLog ? (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={audioLog.onToggle}
                  aria-pressed={audioLog.open}
                  aria-label="Audio log"
                  title="Audio log (D)"
                >
                  <BugIcon size={16} aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2 max-deck:flex-none">
          {/* On phones the slider appears only after tapping the speaker. */}
          <Slider
            id="player-volume-slider"
            ref={volumeSliderRef}
            className={cn('w-24', !volumeOpen && 'max-sm:hidden')}
            min={0}
            max={1}
            step={0.05}
            value={player.muted ? 0 : player.volume}
            onChange={(event) => player.setVolume(Number(event.target.value))}
            aria-label="Volume"
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              if (isMobileViewport) setVolumeOpen((open) => !open)
              else player.toggleMute()
            }}
            aria-label={
              isMobileViewport
                ? volumeOpen
                  ? 'Hide volume slider'
                  : 'Show volume slider'
                : player.muted
                  ? 'Unmute'
                  : 'Mute'
            }
            aria-expanded={isMobileViewport ? volumeOpen : undefined}
            aria-controls="player-volume-slider"
          >
            {player.muted || player.volume === 0 ? (
              <VolumeOffIcon size={16} aria-hidden="true" />
            ) : (
              <VolumeIcon size={16} aria-hidden="true" />
            )}
          </Button>
        </div>

        {player.error ? <p className="m-0 w-full text-sm text-danger">{player.error}</p> : null}
      </div>
    </footer>
  )
}
