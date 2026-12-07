/** Ekstrak video ID dari berbagai bentuk link YouTube. */
export function parseVideoId(input: string): string | null {
  const value = input.trim()
  if (!value) return null
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value

  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return null
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  const isYoutube =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be'
  if (!isYoutube) return null

  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] ?? ''
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
  }

  const vParam = url.searchParams.get('v')
  if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) return vParam

  const segments = url.pathname.split('/').filter(Boolean)
  const keyed = ['shorts', 'embed', 'live', 'v']
  if (segments.length >= 2 && keyed.includes(segments[0].toLowerCase())) {
    const id = segments[1]
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
  }

  return null
}

export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`
}

export function ytMusicUrl(videoId: string): string {
  return `https://music.youtube.com/watch?v=${videoId}`
}

export function embedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`
}

export function oembedUrl(videoId: string): string {
  return `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl(videoId))}&format=json`
}

export type OembedInfo = {
  title: string
  author: string
  thumbnailUrl: string
}

type OembedResponse = {
  title?: unknown
  author_name?: unknown
  thumbnail_url?: unknown
}

/** Metadata judul via oEmbed publik, tanpa API key. Null bila gagal (offline/CORS). */
export async function fetchOembed(
  videoId: string,
  fetchFn: typeof fetch = fetch,
): Promise<OembedInfo | null> {
  try {
    const response = await fetchFn(oembedUrl(videoId))
    if (!response.ok) return null
    const data = (await response.json()) as OembedResponse
    if (typeof data.title !== 'string' || !data.title.trim()) return null
    return {
      title: data.title.trim().slice(0, 200),
      author: typeof data.author_name === 'string' ? data.author_name.trim().slice(0, 120) : '',
      thumbnailUrl:
        typeof data.thumbnail_url === 'string'
          ? data.thumbnail_url
          : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    }
  } catch {
    return null
  }
}
