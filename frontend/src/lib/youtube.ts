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

/**
 * The link to resolve for what the user pasted. A bare video ID becomes a link,
 * and a song opened from an automatic mix (list=RD…) means that one song, not
 * the endless mix around it.
 */
export function importTargetUrl(input: string): string {
  const value = input.trim()
  const videoId = parseVideoId(value)
  const isMix = /[?&]list=RD/.test(value)
  if (videoId && (value === videoId || isMix)) return `https://www.youtube.com/watch?v=${videoId}`
  return value
}
