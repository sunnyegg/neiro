import { formatTime } from '@/lib/format'
import { useBlobUrl } from '@/lib/blobUrl'
import { thumbnailUrlFor } from '@/lib/ingest'
import {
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
      shell.style.setProperty(
        '--player-bar-height',
        `${Math.ceil(bar.getBoundingClientRect().height)}px`,
      )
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

  // Host embed harus selalu ada di DOM: lagu YouTube pertama bisa saja lagu
  // pertama yang diputar, sebelum panel pemutar punya isi.
  if (!song) {
    return (
      <footer ref={playerBarRef} className="player-bar player-idle" aria-hidden="true">
        <div ref={youtubeHostRef} className="player-embed" />
      </footer>
    )
  }

  const source = player.activeSource ? song.sources[player.activeSource.sourceIndex] : null
  const sourceLabel =
    source?.type === 'file' ? source.fileName : source?.type === 'youtube' ? 'YouTube' : ''

  return (
    <footer
      ref={playerBarRef}
      className={`player-bar${isYoutube ? ' player-youtube' : ''}`}
      aria-label="Player"
    >
      <div ref={youtubeHostRef} className="player-embed" aria-hidden={!isYoutube} />

      <div className="player-main">
        <div className="player-track row">
          {artworkUrl ? (
            <img className="song-thumb" src={artworkUrl} alt="" width={40} height={40} />
          ) : (
            <span className="song-thumb song-thumb-empty" aria-hidden="true" />
          )}
          <div className="player-track-text">
            <span className="song-title">{song.title}</span>
            <span className="song-sub">{sourceLabel}</span>
          </div>
        </div>

        <div className="player-controls stack">
          <div className="player-times row">
            <span className="song-duration">{formatTime(timeSec)}</span>
            <input
              className="player-seek"
              type="range"
              min={0}
              max={Math.max(1, Math.floor(durationSec))}
              value={Math.min(timeSec, durationSec || 0)}
              onChange={(event) => player.seekTo(Number(event.target.value))}
              aria-label="Seek position"
              disabled={durationSec <= 0}
            />
            <span className="song-duration">{formatTime(durationSec)}</span>
          </div>
          <div className="player-buttons row">
            <Button
              type="button"
              variant="ghost"
              onClick={onToggleShuffle}
              aria-pressed={shuffle}
              aria-label={shuffle ? 'Shuffle on' : 'Shuffle off'}
              className={shuffle ? 'is-engaged' : undefined}
              title="Shuffle"
            >
              <ShuffleIcon size={16} aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onPrev}
              disabled={!hasPrev}
              aria-label="Previous track"
            >
              <SkipBackIcon size={18} aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="primary"
              className="player-toggle"
              onClick={() => player.toggle()}
              aria-label={player.playing ? 'Pause' : 'Play'}
            >
              {player.playing ? (
                <PauseIcon size={18} aria-hidden="true" />
              ) : (
                <PlayIcon size={18} aria-hidden="true" />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onNext}
              disabled={!hasNext}
              aria-label="Next track"
            >
              <SkipForwardIcon size={18} aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onCycleRepeat}
              aria-pressed={repeat !== 'off'}
              aria-label={
                repeat === 'one' ? 'Repeat one' : repeat === 'all' ? 'Repeat all' : 'Repeat off'
              }
              className={repeat !== 'off' ? 'is-engaged' : undefined}
              title={
                repeat === 'one' ? 'Repeat one' : repeat === 'all' ? 'Repeat all' : 'Repeat off'
              }
            >
              {repeat === 'one' ? (
                <RepeatOneIcon size={16} aria-hidden="true" />
              ) : (
                <RepeatIcon size={16} aria-hidden="true" />
              )}
            </Button>
            <Button
              id="player-lyrics"
              type="button"
              variant="ghost"
              onClick={onToggleLyrics}
              aria-pressed={lyricsOpen}
              aria-label="Lyrics"
              title="Lyrics (L)"
              className={lyricsOpen ? 'is-engaged' : undefined}
            >
              <CaptionsIcon size={16} aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className={`player-volume row${volumeOpen ? ' is-volume-open' : ''}`}>
          <input
            id="player-volume-slider"
            ref={volumeSliderRef}
            className="volume-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={player.muted ? 0 : player.volume}
            onChange={(event) => player.setVolume(Number(event.target.value))}
            aria-label="Volume"
          />
          <Button
            type="button"
            variant="ghost"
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
            className="volume-mute"
          >
            {player.muted || player.volume === 0 ? (
              <VolumeOffIcon size={16} aria-hidden="true" />
            ) : (
              <VolumeIcon size={16} aria-hidden="true" />
            )}
          </Button>
        </div>

        {player.error ? <p className="player-error">{player.error}</p> : null}
      </div>
    </footer>
  )
}
