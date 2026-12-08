const apiUrl = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`

export type YtdlpTrack = {
  videoId: string
  title: string
  artist: string
  album: string
  durationSec: number | null
}

export type YtdlpResolveResult = {
  title: string
  kind: 'track' | 'playlist'
  truncated: boolean
  items: YtdlpTrack[]
}

const BACKEND_OFFLINE = 'The import service is unreachable. Check your connection and try again.'

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown }
    if (typeof data.error === 'string' && data.error.trim()) return data.error.trim()
  } catch {
    // Not JSON; fall through to the generic message below.
  }
  return `The import server rejected the request (HTTP ${response.status}).`
}

/** Lagu yang ditolak server, lengkap dengan identitasnya. */
export type TrackFailure = {
  videoId: string
  url: string
  title: string
  reason: string
}

/** Kegagalan satu lagu (bukan seluruh impor), mis. video tidak tersedia. */
export class TrackUnavailableError extends Error {
  readonly track: TrackFailure

  constructor(track: TrackFailure) {
    super(track.reason)
    this.name = 'TrackUnavailableError'
    this.track = track
  }
}

function cleanFailureText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** Pesan bahasa Inggris untuk kode yang dikenal; UI aplikasi memakai bahasa Inggris. */
const FAILURE_REASONS: Record<string, string> = {
  VIDEO_UNAVAILABLE: 'This video is unavailable or blocked by YouTube.',
}

/** Detail `422` dari server: satu lagu gagal, lagu lain tetap bisa diimpor. */
async function readTrackFailure(
  response: Response,
  fallback: TrackFailure,
): Promise<TrackUnavailableError | null> {
  try {
    const data = (await response.json()) as {
      code?: unknown
      error?: unknown
      track?: { videoId?: unknown; url?: unknown; title?: unknown }
    }
    const videoId = cleanFailureText(data.track?.videoId, 11)
    if (videoId !== fallback.videoId) return null
    const code = cleanFailureText(data.code, 40)
    return new TrackUnavailableError({
      videoId,
      url: cleanFailureText(data.track?.url, 400) || fallback.url,
      title: cleanFailureText(data.track?.title, 200) || fallback.title,
      reason:
        FAILURE_REASONS[code] ??
        (cleanFailureText(data.error, 220) || 'This song cannot be imported.'),
    })
  } catch {
    return null
  }
}

function toNetworkError(cause: unknown): Error {
  if (cause instanceof DOMException && cause.name === 'AbortError') return cause
  return new Error(BACKEND_OFFLINE)
}

export type BackendHealth = { online: boolean; ytdlp: string | null }

/** Status server impor: online/off dan ada tidaknya binary yt-dlp. */
export async function probeBackend(timeoutMs = 2_500): Promise<BackendHealth> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(apiUrl('/api/health'), { signal: controller.signal })
    if (!response.ok) return { online: false, ytdlp: null }
    const data = (await response.json()) as { ok?: unknown; ytdlp?: unknown; audioImport?: boolean }
    if (data.ok !== true) return { online: false, ytdlp: null }
    return {
      online: true,
      ytdlp: data.audioImport ? 'remote-api' : typeof data.ytdlp === 'string' ? data.ytdlp : null,
    }
  } catch {
    return { online: false, ytdlp: null }
  } finally {
    window.clearTimeout(timer)
  }
}

export async function resolveYoutube(input: string): Promise<YtdlpResolveResult> {
  let response: Response
  try {
    response = await fetch(apiUrl('/api/youtube/resolve'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: input }),
    })
  } catch (cause) {
    throw toNetworkError(cause)
  }
  if (!response.ok) throw new Error(await readError(response))
  return (await response.json()) as YtdlpResolveResult
}

export type DownloadProgress = { receivedBytes: number; totalBytes: number }

export type DownloadedAudio = { blob: Blob; extension: string }

function extensionForMime(mimeType: string): string {
  if (mimeType.includes('webm')) return 'webm'
  if (mimeType.includes('ogg') || mimeType.includes('opus')) return 'opus'
  if (mimeType.includes('mpeg')) return 'mp3'
  if (mimeType.includes('flac')) return 'flac'
  if (mimeType.includes('wav')) return 'wav'
  return 'm4a'
}

/** Ambil audio hasil yt-dlp dari server sebagai blob siap disimpan ke IndexedDB. */
export async function downloadYoutubeAudio(
  videoId: string,
  options: {
    title?: string
    signal?: AbortSignal
    onProgress?: (progress: DownloadProgress) => void
  } = {},
): Promise<DownloadedAudio> {
  const title = options.title?.trim().slice(0, 200) ?? ''
  const fallback: TrackFailure = {
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    title: title || videoId,
    reason: 'This song cannot be imported.',
  }
  let response: Response
  try {
    response = await fetch(apiUrl('/api/audio/import'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(title ? { url: fallback.url, title } : { url: fallback.url }),
      signal: options.signal,
    })
  } catch (cause) {
    throw toNetworkError(cause)
  }
  if (!response.ok) {
    if (response.status === 422) {
      const failure = await readTrackFailure(response, fallback)
      if (failure) throw failure
    }
    throw new Error(await readError(response))
  }

  const mimeType = response.headers.get('content-type') || 'audio/mp4'
  const totalBytes = Number(response.headers.get('content-length') ?? 0)

  if (!response.body) {
    const blob = await response.blob()
    return { blob, extension: extensionForMime(mimeType) }
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    if (received + value.byteLength > 100 * 1024 * 1024) {
      await reader.cancel()
      throw new Error('Audio exceeds the 100 MiB import limit.')
    }
    chunks.push(value)
    received += value.byteLength
    options.onProgress?.({ receivedBytes: received, totalBytes })
  }

  const bytes = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }

  return { blob: new Blob([bytes], { type: mimeType }), extension: extensionForMime(mimeType) }
}

/** Cover dari server (diproksi ke CDN YouTube). Null bila tidak ada. */
export async function downloadYoutubeArtwork(
  videoId: string,
  signal?: AbortSignal,
): Promise<Blob | null> {
  let response: Response
  try {
    response = await fetch(apiUrl(`/api/youtube/artwork/${encodeURIComponent(videoId)}`), {
      signal,
    })
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    return null
  }
  if (!response.ok) return null

  const type = response.headers.get('content-type') ?? ''
  if (!type.startsWith('image/')) return null

  try {
    const blob = await response.blob()
    return blob.size > 0 ? blob : null
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    return null
  }
}

/** Nama file aman untuk ditampilkan dan dipakai sebagai identitas dedupe. */
export function fileNameFor(title: string, extension: string): string {
  const base = title
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return `${base || 'song'}.${extension}`
}

export type YoutubeLyrics = {
  text: string
  synced: boolean
  source: 'youtube-music' | 'youtube'
}

/** YouTube Music lyrics, else the video's subtitles. Null when neither works. */
export async function fetchYoutubeLyrics(videoId: string): Promise<YoutubeLyrics | null> {
  try {
    const response = await fetch(apiUrl(`/api/youtube/lyrics/${encodeURIComponent(videoId)}`))
    if (!response.ok) return null
    const body = (await response.json()) as { lyrics?: unknown; synced?: unknown; source?: unknown }
    if (typeof body.lyrics !== 'string' || !body.lyrics) return null
    return {
      text: body.lyrics,
      synced: body.synced === true,
      source: body.source === 'youtube-music' ? 'youtube-music' : 'youtube',
    }
  } catch {
    return null
  }
}
