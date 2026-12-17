import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { audioLog } from '@/lib/audioLog'
import { toDataUrl } from '@/lib/audioSource'
import { startListen, trackListen, type Listen } from '@/lib/playCount'
import { loadYoutubeApi, type YtPlayer } from '@/lib/youtubeApi'
import type { Song } from '@/types'

export type ActiveSource = { kind: 'file' | 'youtube'; sourceIndex: number }

type PlayerCore = {
  playing: boolean
  timeMs: number
  durationMs: number
  error: string | null
}

const YT_POLL_MS = 250
// The audio log samples the position this often, for this long after a request.
const SAMPLE_MS = 250
const SAMPLE_FOR_MS = 12_000

const LOGGED_EVENTS = [
  'loadstart',
  'loadedmetadata',
  'loadeddata',
  'canplay',
  'canplaythrough',
  'play',
  'playing',
  'waiting',
  'stalled',
  'seeking',
  'seeked',
  'pause',
  'ended',
  'error',
] as const

const YT_STATES: Record<number, string> = {
  [-1]: 'unstarted',
  0: 'ended',
  1: 'playing',
  2: 'paused',
  3: 'buffering',
  5: 'cued',
}

function describeAudio(audio: HTMLAudioElement): string {
  const buffered = audio.buffered.length > 0 ? audio.buffered.end(audio.buffered.length - 1) : 0
  const failure = audio.error ? ` error=${audio.error.code} "${audio.error.message}"` : ''
  return `ready=${audio.readyState} net=${audio.networkState} buffered=${buffered.toFixed(1)}s${
    audio.paused ? ' paused' : ''
  }${failure}`
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0.9
  return Math.min(1, Math.max(0, value))
}

function applyYtVolume(player: YtPlayer | null, volume: number, muted: boolean): void {
  if (!player) return
  try {
    player.setVolume(Math.round(volume * 100))
    if (muted) player.mute()
    else player.unMute()
  } catch {
    // Player mungkin sedang dihancurkan.
  }
}

/**
 * Satu pemain aktif: audio lokal atau embed YouTube. Ganti sumber selalu
 * menghentikan pemain sebelumnya supaya tidak ada dua audio bersamaan.
 * Elemen host embed YouTube disiapkan pemanggil lewat `youtubeHostRef`.
 */
export function usePlayer(
  youtubeHostRef: RefObject<HTMLDivElement | null>,
  options?: {
    onEnded?: () => void
    /** The song has been heard long enough to count as played. */
    onPlayed?: (songId: string) => void
    /** Play was pressed on a cued song, which has no audio loaded yet. */
    onResume?: (startSec: number) => void
    initialVolume?: number
    initialMuted?: boolean
  },
) {
  const onEndedRef = useRef<(() => void) | undefined>(options?.onEnded)
  const onPlayedRef = useRef(options?.onPlayed)
  const onResumeRef = useRef(options?.onResume)
  const listenRef = useRef<Listen | null>(null)

  useEffect(() => {
    onEndedRef.current = options?.onEnded
    onPlayedRef.current = options?.onPlayed
    onResumeRef.current = options?.onResume
  })

  // Playing again after the end, without a new request, is a new listen.
  const finish = useCallback(() => {
    if (listenRef.current) listenRef.current = startListen(listenRef.current.songId)
    onEndedRef.current?.()
  }, [])

  const [playing, setPlaying] = useState(false)
  const [timeMs, setTimeMs] = useState(0)
  const [durationMs, setDurationMs] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [activeSongId, setActiveSongId] = useState<string | null>(null)
  const [activeSource, setActiveSource] = useState<ActiveSource | null>(null)
  const [volume, setVolumeState] = useState(() => clampVolume(options?.initialVolume ?? 0.9))
  const [muted, setMuted] = useState(() => options?.initialMuted ?? false)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const samplerRef = useRef<number | undefined>(undefined)
  // Counts play requests, so a file still being prepared is dropped if another one came after it.
  const requestRef = useRef(0)
  const ytRef = useRef<YtPlayer | null>(null)
  const ytVideoIdRef = useRef<string | null>(null)

  useEffect(() => {
    const audio = new Audio()
    audio.preload = 'metadata'
    audio.addEventListener('timeupdate', () => setTimeMs(audio.currentTime * 1000))
    audio.addEventListener('durationchange', () => {
      if (Number.isFinite(audio.duration)) setDurationMs(audio.duration * 1000)
    })
    audio.addEventListener('play', () => setPlaying(true))
    // A second press can succeed after a failed one; the message must not stay.
    audio.addEventListener('playing', () => setError(null))
    audio.addEventListener('pause', () => setPlaying(false))
    audio.addEventListener('ended', () => {
      setPlaying(false)
      finish()
    })
    audio.addEventListener('error', () => setError('This audio file cannot be played.'))
    if (audioLog.enabled) {
      for (const name of LOGGED_EVENTS) {
        audio.addEventListener(name, () => {
          const detail = describeAudio(audio)
          audioLog.add(name, detail, audio.currentTime)
        })
      }
    }
    audioRef.current = audio
    return () => {
      window.clearInterval(samplerRef.current)
      audio.pause()
      audio.src = ''
      audioRef.current = null
    }
  }, [finish])

  useEffect(() => {
    return () => {
      ytRef.current?.destroy()
      ytRef.current = null
    }
  }, [])

  const volumeRef = useRef(volume)
  const mutedRef = useRef(muted)
  useEffect(() => {
    volumeRef.current = volume
    mutedRef.current = muted
  }, [volume, muted])

  useEffect(() => {
    const audio = audioRef.current
    if (audio) {
      audio.volume = volume
      audio.muted = muted
    }
    applyYtVolume(ytRef.current, volume, muted)
  }, [volume, muted])

  const setVolume = useCallback((value: number) => {
    const next = clampVolume(value)
    setVolumeState(next)
    if (next > 0) setMuted(false)
  }, [])

  const toggleMute = useCallback(() => {
    setMuted((previous) => !previous)
  }, [])

  const stopFile = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    requestRef.current += 1
    window.clearInterval(samplerRef.current)
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }, [])

  const stopYoutube = useCallback(() => {
    const player = ytRef.current
    if (!player) return
    try {
      player.stopVideo()
      player.destroy()
    } catch {
      // Player mungkin sudah mati sendiri.
    }
    ytRef.current = null
    ytVideoIdRef.current = null
  }, [])

  /**
   * Call from the click or key press that asks for a file, before anything
   * async. WebKit lets an element play sound only after it was used during a
   * user gesture, and loading the file can outlast that gesture.
   */
  const unlock = useCallback(() => {
    const audio = audioRef.current
    if (audio && !audio.getAttribute('src')) audio.load()
  }, [])

  const playFile = useCallback(
    (song: Song, sourceIndex: number, blob: Blob, startSec = 0) => {
      stopYoutube()
      const source = song.sources[sourceIndex]
      if (!source || source.type !== 'file') return
      const audio = audioRef.current
      if (!audio) return
      const request = ++requestRef.current
      setError(null)
      setTimeMs(startSec * 1000)
      setDurationMs(0)
      setActiveSongId(song.id)
      setActiveSource({ kind: 'file', sourceIndex })
      listenRef.current = startListen(song.id)
      audio.pause()
      toDataUrl(blob)
        .then((url) => {
          if (request !== requestRef.current) return
          audioLog.add('data-url', `${Math.round(url.length / 1024)} KiB`)
          audio.src = url
          // Before the metadata is in, this sets where playback will start.
          if (startSec > 0) audio.currentTime = startSec
          audioLog.add('src-set')
          if (audioLog.enabled) {
            window.clearInterval(samplerRef.current)
            samplerRef.current = window.setInterval(() => {
              if (audioLog.elapsed() > SAMPLE_FOR_MS) window.clearInterval(samplerRef.current)
              else audioLog.add('sample', describeAudio(audio), audio.currentTime)
            }, SAMPLE_MS)
          }
          return audio
            .play()
            .then(() => audioLog.add('play-resolved'))
            .catch(() => {
              audioLog.add('play-rejected')
              setError('The browser blocked playback. Press Play again.')
            })
        })
        .catch(() => setError('This audio file cannot be played.'))
    },
    [stopYoutube],
  )

  const playYoutube = useCallback(
    (song: Song, sourceIndex: number, startSec = 0) => {
      stopFile()
      const source = song.sources[sourceIndex]
      if (!source || source.type !== 'youtube') return
      setError(null)
      setTimeMs(startSec * 1000)
      setDurationMs(0)
      setActiveSongId(song.id)
      setActiveSource({ kind: 'youtube', sourceIndex })
      listenRef.current = startListen(song.id)

      loadYoutubeApi()
        .then((YT) => {
          audioLog.add('youtube-api-ready')
          const host = youtubeHostRef.current
          if (!host) {
            setError('The player is not ready. Press Play again.')
            return
          }
          ytVideoIdRef.current = source.videoId
          // API mengganti elemen yang diberi dengan iframe; pakai node segar
          // supaya pemain berikutnya tetap punya tempat.
          host.replaceChildren()
          const mount = document.createElement('div')
          host.appendChild(mount)
          const player = new YT.Player(mount, {
            videoId: source.videoId,
            playerVars: { autoplay: 1, rel: 0, start: Math.floor(startSec) },
            events: {
              onReady: (event) => {
                audioLog.add('youtube-ready')
                setDurationMs(event.target.getDuration() * 1000)
                applyYtVolume(event.target, volumeRef.current, mutedRef.current)
                // autoplay bisa kedaluwarsa karena jeda loading API; paksa putar.
                event.target.playVideo()
              },
              onStateChange: (event) => {
                setPlaying(event.data === 1)
                // Named like the file events, so the summary reads both the same way.
                const name =
                  event.data === 1 ? 'playing' : event.data === 3 ? 'waiting' : 'youtube-state'
                audioLog.add(name, YT_STATES[event.data] ?? String(event.data))
                if (event.data === 0) finish()
                if (event.data === 1) {
                  const timer = window.setInterval(() => {
                    if (ytRef.current && ytVideoIdRef.current === source.videoId) {
                      setTimeMs(ytRef.current.getCurrentTime() * 1000)
                      if (audioLog.elapsed() < SAMPLE_FOR_MS) {
                        audioLog.add('sample', undefined, ytRef.current.getCurrentTime())
                      }
                    } else {
                      window.clearInterval(timer)
                    }
                  }, YT_POLL_MS)
                }
              },
              onError: (event) => {
                if (event.data === 101 || event.data === 150) {
                  setError('The owner disabled embedded playback. Open it on YouTube.')
                } else if (event.data === 100) {
                  setError('This video was not found or was removed.')
                } else {
                  setError('This video cannot play here. Open it on YouTube.')
                }
              },
            },
          })
          if (ytVideoIdRef.current !== source.videoId) {
            player.destroy()
            return
          }
          ytRef.current = player
        })
        .catch(() => setError('Could not load the YouTube player. Check your connection.'))
    },
    [stopFile, youtubeHostRef, finish],
  )

  const stop = useCallback(() => {
    stopFile()
    stopYoutube()
    listenRef.current = null
    setPlaying(false)
    setActiveSource(null)
    setActiveSongId(null)
    setTimeMs(0)
  }, [stopFile, stopYoutube])

  /** Shows a song in the player without loading or playing it. */
  const cue = useCallback((songId: string, startSec: number, durationSec: number) => {
    setActiveSongId(songId)
    setTimeMs(startSec * 1000)
    setDurationMs(durationSec * 1000)
  }, [])

  const toggle = useCallback(() => {
    if (!activeSource) {
      if (activeSongId) onResumeRef.current?.(timeMs / 1000)
      return
    }
    if (activeSource.kind === 'file') {
      const audio = audioRef.current
      if (!audio) return
      if (audio.paused) audio.play().catch(() => setError('The browser blocked playback.'))
      else audio.pause()
      return
    }
    if (activeSource.kind === 'youtube') {
      const player = ytRef.current
      if (!player) return
      if (playing) player.pauseVideo()
      else player.playVideo()
    }
  }, [activeSource, activeSongId, playing, timeMs])

  const seekTo = useCallback(
    (seconds: number) => {
      if (activeSource?.kind === 'file') {
        const audio = audioRef.current
        if (audio && Number.isFinite(audio.duration)) {
          audio.currentTime = Math.min(Math.max(0, seconds), audio.duration)
          setTimeMs(audio.currentTime * 1000)
        }
        return
      }
      if (activeSource?.kind === 'youtube') {
        ytRef.current?.seekTo(seconds, true)
        return
      }
      // A cued song: move the position Play will start from.
      setTimeMs(Math.min(Math.max(0, seconds * 1000), durationMs))
    },
    [activeSource, durationMs],
  )

  useEffect(() => {
    const listen = listenRef.current
    if (listen && trackListen(listen, timeMs, durationMs)) onPlayedRef.current?.(listen.songId)
  }, [timeMs, durationMs])

  const state: PlayerCore = { playing, timeMs, durationMs, error }

  return {
    ...state,
    activeSongId,
    activeSource,
    volume,
    muted,
    setVolume,
    toggleMute,
    unlock,
    playFile,
    playYoutube,
    stop,
    cue,
    toggle,
    seekTo,
  }
}

export type Player = ReturnType<typeof usePlayer>
