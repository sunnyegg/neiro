import { parseId3 } from '@/lib/id3'
import { uid } from '@/lib/id'
import { fetchOembed, parseVideoId, watchUrl } from '@/lib/youtube'
import type { Song } from '@/types'

export type SongDraft = {
  song: Song
  audioBlob?: Blob
  artworkBlob?: Blob
}

export type IngestResult = { ok: true; draft: SongDraft } | { ok: false; error: string }

const MAX_AUDIO_BYTES = 80 * 1024 * 1024

const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav', 'flac', 'webm']

function hasAudioExtension(name: string): boolean {
  const extension = name.split('.').pop()?.toLowerCase() ?? ''
  return AUDIO_EXTENSIONS.includes(extension)
}

export function isSupportedAudio(file: File): boolean {
  return file.type.startsWith('audio/') || hasAudioExtension(file.name)
}

/** Tambah lagu dari link YouTube. Judul dari oEmbed; gagal → pakai video ID. */
export async function ingestYoutubeLink(input: string): Promise<IngestResult> {
  const value = input.trim()
  const videoId = parseVideoId(value)
  if (!videoId) return { ok: false, error: 'That link is not a YouTube video.' }

  const oembed = await fetchOembed(videoId)
  const song: Song = {
    id: uid(),
    title: oembed?.title || `Video ${videoId}`,
    artist: oembed?.author ?? '',
    album: '',
    durationSec: 0,
    sources: [{ type: 'youtube', videoId, originalUrl: value.slice(0, 400) }],
    createdAt: Date.now(),
  }
  return { ok: true, draft: { song } }
}

function readDuration(blobUrl: string, timeoutMs = 5_000): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio()
    const done = (seconds: number) => {
      audio.removeEventListener('loadedmetadata', onSuccess)
      audio.removeEventListener('error', onError)
      window.clearTimeout(timer)
      audio.removeAttribute('src')
      resolve(seconds)
    }
    const onSuccess = () => done(Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0)
    const onError = () => done(0)
    const timer = window.setTimeout(() => done(0), timeoutMs)
    audio.addEventListener('loadedmetadata', onSuccess)
    audio.addEventListener('error', onError)
    audio.src = blobUrl
  })
}

/** Durasi audio dari blob (mis. hasil unduhan server); 0 bila metadata gagal dibaca. */
export async function audioDurationSec(blob: Blob, timeoutMs = 5_000): Promise<number> {
  const blobUrl = URL.createObjectURL(blob)
  try {
    return await readDuration(blobUrl, timeoutMs)
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
}

/** Tambah lagu dari file audio lokal: tag ID3, durasi, audio + cover ke blob. */
export async function ingestAudioFile(file: File): Promise<IngestResult> {
  if (!isSupportedAudio(file)) {
    return { ok: false, error: `${file.name}: unsupported audio format.` }
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return { ok: false, error: `${file.name}: too large (max 80 MB).` }
  }

  const buffer = await file.arrayBuffer()
  const tags = parseId3(buffer)

  const blobUrl = URL.createObjectURL(file)
  const durationSec = await readDuration(blobUrl)
  URL.revokeObjectURL(blobUrl)

  const blobKey = uid()
  const draft: SongDraft = {
    song: {
      id: uid(),
      title: tags.title?.trim() || file.name.replace(/\.[^.]+$/, ''),
      artist: tags.artist?.trim() ?? '',
      album: tags.album?.trim() ?? '',
      durationSec,
      sources: [{ type: 'file', fileName: file.name, sizeBytes: file.size, blobKey }],
      createdAt: Date.now(),
    },
    audioBlob: file,
  }

  if (tags.picture) {
    draft.artworkBlob = new Blob([tags.picture.bytes], { type: tags.picture.mimeType })
    draft.song.artworkKey = uid()
  }

  return { ok: true, draft }
}

/** Thumbnail YouTube langsung dari CDN, tanpa simpan blob. */
export function thumbnailUrlFor(song: Song): string | null {
  const youtube = song.sources.find(
    (source): source is Extract<typeof source, { type: 'youtube' }> => source.type === 'youtube',
  )
  return youtube ? `https://i.ytimg.com/vi/${youtube.videoId}/mqdefault.jpg` : null
}

export function youtubeSourceUrl(song: Song): string | null {
  const youtube = song.sources.find(
    (source): source is Extract<typeof source, { type: 'youtube' }> => source.type === 'youtube',
  )
  return youtube ? watchUrl(youtube.videoId) : null
}
