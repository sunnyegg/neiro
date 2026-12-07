import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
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
  options?: { onEnded?: () => void; initialVolume?: number; initialMuted?: boolean },
) {
  const onEndedRef = useRef<(() => void) | undefined>(options?.onEnded)

  useEffect(() => {
    onEndedRef.current = options?.onEnded
  })

  const [playing, setPlaying] = useState(false)
  const [timeMs, setTimeMs] = useState(0)
  const [durationMs, setDurationMs] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [activeSongId, setActiveSongId] = useState<string | null>(null)
  const [activeSource, setActiveSource] = useState<ActiveSource | null>(null)
  const [volume, setVolumeState] = useState(() => clampVolume(options?.initialVolume ?? 0.9))
  const [muted, setMuted] = useState(() => options?.initialMuted ?? false)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const blobUrlRef = useRef<string | null>(null)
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
    audio.addEventListener('pause', () => setPlaying(false))
    audio.addEventListener('ended', () => {
      setPlaying(false)
      onEndedRef.current?.()
    })
    audio.addEventListener('error', () => setError('This audio file cannot be played.'))
    audioRef.current = audio
    return () => {
      audio.pause()
      audio.src = ''
      audioRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      ytRef.current?.destroy()
      ytRef.current = null
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current)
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
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current)
      blobUrlRef.current = null
    }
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

  const playFile = useCallback(
    (song: Song, sourceIndex: number, blob: Blob) => {
      stopYoutube()
      const source = song.sources[sourceIndex]
      if (!source || source.type !== 'file') return
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current)
      blobUrlRef.current = URL.createObjectURL(blob)
      const audio = audioRef.current
      if (!audio) return
      setError(null)
      setTimeMs(0)
      setDurationMs(0)
      audio.src = blobUrlRef.current
      setActiveSongId(song.id)
      setActiveSource({ kind: 'file', sourceIndex })
      audio.play().catch(() => setError('The browser blocked playback. Press Play again.'))
    },
    [stopYoutube],
  )

  const playYoutube = useCallback(
    (song: Song, sourceIndex: number) => {
      stopFile()
      const source = song.sources[sourceIndex]
      if (!source || source.type !== 'youtube') return
      setError(null)
      setTimeMs(0)
      setDurationMs(0)
      setActiveSongId(song.id)
      setActiveSource({ kind: 'youtube', sourceIndex })

      loadYoutubeApi()
        .then((YT) => {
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
            playerVars: { autoplay: 1, rel: 0 },
            events: {
              onReady: (event) => {
                setDurationMs(event.target.getDuration() * 1000)
                applyYtVolume(event.target, volumeRef.current, mutedRef.current)
                // autoplay bisa kedaluwarsa karena jeda loading API; paksa putar.
                event.target.playVideo()
              },
              onStateChange: (event) => {
                setPlaying(event.data === 1)
                if (event.data === 0) onEndedRef.current?.()
                if (event.data === 1) {
                  const timer = window.setInterval(() => {
                    if (ytRef.current && ytVideoIdRef.current === source.videoId) {
                      setTimeMs(ytRef.current.getCurrentTime() * 1000)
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
    [stopFile, youtubeHostRef],
  )

  const stop = useCallback(() => {
    stopFile()
    stopYoutube()
    setPlaying(false)
    setActiveSource(null)
    setActiveSongId(null)
    setTimeMs(0)
  }, [stopFile, stopYoutube])

  const toggle = useCallback(() => {
    if (activeSource?.kind === 'file') {
      const audio = audioRef.current
      if (!audio) return
      if (audio.paused) audio.play().catch(() => setError('The browser blocked playback.'))
      else audio.pause()
      return
    }
    if (activeSource?.kind === 'youtube') {
      const player = ytRef.current
      if (!player) return
      if (playing) player.pauseVideo()
      else player.playVideo()
    }
  }, [activeSource, playing])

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
      if (activeSource?.kind === 'youtube') ytRef.current?.seekTo(seconds, true)
    },
    [activeSource],
  )

  const state: PlayerCore = { playing, timeMs, durationMs, error }

  return {
    ...state,
    activeSongId,
    activeSource,
    volume,
    muted,
    setVolume,
    toggleMute,
    playFile,
    playYoutube,
    stop,
    toggle,
    seekTo,
  }
}

export type Player = ReturnType<typeof usePlayer>
