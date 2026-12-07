/** Durasi ISO 8601 ("PT3M25S", "PT1H2M3S") → detik. Null bila tidak valid. */
export function parseIsoDuration(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const match = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(value)
  if (!match) return null
  const [, days, hours, minutes, seconds] = match
  if (!days && !hours && !minutes && !seconds) return null
  const total =
    Number(days ?? 0) * 86_400 +
    Number(hours ?? 0) * 3_600 +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0)
  return Number.isFinite(total) ? Math.round(total) : null
}

/**
 * Playlist ID dari link: /playlist?list=, watch?v=&list=, music.youtube.
 * Mix/radio (RD, UL, LM) tidak bisa dibaca via API — dikembalikan dengan alasan.
 */
export function parsePlaylistId(input: string): { id: string } | { error: string } {
  const value = input.trim()
  if (!value) return { error: 'Empty playlist link.' }
  if (/^[A-Za-z0-9_-]{12,}$/.test(value) && !value.includes('/')) return checkPlaylistId(value)

  let url: URL
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return { error: 'Could not read the link.' }
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase()
  const isYoutube =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be'
  if (!isYoutube) return { error: 'Link is not from YouTube.' }

  const list = url.searchParams.get('list')
  if (!list)
    return { error: 'This link has no list= parameter. Copy it from the playlist share menu.' }

  return checkPlaylistId(list)
}

export function checkPlaylistId(list: string): { id: string } | { error: string } {
  if (/^(RD|UL|LM|WL|LL|FL|GG)/.test(list)) {
    return {
      error:
        'This is an automatic YouTube mix or radio, not a regular playlist. YouTube does not allow API access. Find the original playlist or use an export file.',
    }
  }
  if (!/^[A-Za-z0-9_-]{12,150}$/.test(list)) return { error: 'Invalid playlist ID.' }
  return { id: list }
}

export type PlaylistVideo = {
  videoId: string
  title: string
  channel: string
  durationSec: number | null
}

export type PlaylistFetchResult = {
  title: string
  channel: string
  items: PlaylistVideo[]
  truncated: boolean
}

const API_BASE = 'https://www.googleapis.com/youtube/v3'
const MAX_ITEMS = 500

/** "X - Topic" → "X" (kanal musik otomatis YouTube Music). */
export function channelToArtist(channel: string): string {
  return channel.replace(/ - Topic$/i, '').trim()
}

function playlistErrorMessage(status: number): string {
  if (status === 400) return 'The API key is invalid or malformed.'
  if (status === 403)
    return 'The API key was rejected: quota exhausted, key restricted, or private playlist.'
  if (status === 404) return 'Playlist not found. It may be private or deleted.'
  return `YouTube Data API rejected the request (HTTP ${status}).`
}

type PlaylistItemResponse = {
  nextPageToken?: unknown
  items?: Array<{
    snippet?: {
      title?: unknown
      videoOwnerChannelTitle?: unknown
      resourceId?: { videoId?: unknown }
    }
    contentDetails?: { videoId?: unknown }
  }>
}

function readItems(data: PlaylistItemResponse): PlaylistVideo[] {
  const items: PlaylistVideo[] = []
  for (const entry of data.items ?? []) {
    const videoId =
      (typeof entry.contentDetails?.videoId === 'string' && entry.contentDetails.videoId) ||
      (typeof entry.snippet?.resourceId?.videoId === 'string' && entry.snippet.resourceId.videoId)
    if (!videoId) continue
    const title = typeof entry.snippet?.title === 'string' ? entry.snippet.title : ''
    if (!title || title === 'Private video' || title === 'Deleted video') continue
    const channel =
      typeof entry.snippet?.videoOwnerChannelTitle === 'string'
        ? entry.snippet.videoOwnerChannelTitle
        : typeof entry.snippet === 'object' &&
            entry.snippet !== null &&
            'channelTitle' in entry.snippet
          ? String((entry.snippet as { channelTitle?: unknown }).channelTitle ?? '')
          : ''
    items.push({
      videoId,
      title: title.slice(0, 200),
      channel: channel.slice(0, 120),
      durationSec: null,
    })
  }
  return items
}

async function getJson(
  url: string,
  fetchFn: typeof fetch,
): Promise<{ status: number; data: unknown }> {
  const response = await fetchFn(url)
  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    // Respons bukan JSON; biarkan data null.
  }
  return { status: response.status, data }
}

/**
 * Durasi video via videos.list, 50 ID per permintaan. Video tanpa durasi
 * (live, error, atau diblokir) tetap ada di map dengan nilai null.
 */
export async function fetchVideoDurations(
  videoIds: string[],
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<Map<string, number | null>> {
  const byId = new Map<string, number | null>()
  for (let start = 0; start < videoIds.length; start += 50) {
    const batch = videoIds.slice(start, start + 50)
    const params = new URLSearchParams({
      part: 'contentDetails',
      id: batch.join(','),
      key: apiKey,
    })
    const { status, data } = await getJson(`${API_BASE}/videos?${params.toString()}`, fetchFn)
    if (status !== 200) continue
    const payload = data as {
      items?: Array<{ id?: unknown; contentDetails?: { duration?: unknown } }>
    }
    for (const entry of payload.items ?? []) {
      if (typeof entry.id === 'string')
        byId.set(entry.id, parseIsoDuration(entry.contentDetails?.duration))
    }
  }
  return byId
}

/**
 * Ambil isi playlist terpagi (maks 500 entri), lalu durasi per batch 50 via
 * videos.list. Melempar Error dengan pesan siap tampilkan.
 */
export async function fetchPlaylist(
  playlistId: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<PlaylistFetchResult> {
  const items: PlaylistVideo[] = []
  let pageToken = ''
  const title = await fetchPlaylistTitle(playlistId, apiKey, fetchFn)

  for (let page = 0; page < 10; page++) {
    const params = new URLSearchParams({
      part: 'snippet,contentDetails',
      maxResults: '50',
      playlistId,
      key: apiKey,
    })
    if (pageToken) params.set('pageToken', pageToken)
    const { status, data } = await getJson(
      `${API_BASE}/playlistItems?${params.toString()}`,
      fetchFn,
    )
    if (status !== 200) throw new Error(playlistErrorMessage(status))

    const payload = data as PlaylistItemResponse
    items.push(...readItems(payload))
    if (
      typeof payload.nextPageToken === 'string' &&
      payload.nextPageToken &&
      items.length < MAX_ITEMS
    ) {
      pageToken = payload.nextPageToken
      continue
    }
    break
  }

  if (items.length === 0) return { title: title ?? '', channel: '', items, truncated: false }

  // Durasi: videos.list per batch 50.
  const durations = await fetchVideoDurations(
    items.map((item) => item.videoId),
    apiKey,
    fetchFn,
  )
  for (const item of items) {
    if (durations.has(item.videoId)) item.durationSec = durations.get(item.videoId) ?? null
  }

  return {
    title: title ?? '',
    channel: '',
    items: items.slice(0, MAX_ITEMS),
    truncated: items.length >= MAX_ITEMS,
  }
}

/** Judul playlist terpisah supaya nama playlist import otomatis. */
export async function fetchPlaylistTitle(
  playlistId: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  const params = new URLSearchParams({ part: 'snippet', id: playlistId, key: apiKey })
  const { status, data } = await getJson(`${API_BASE}/playlists?${params.toString()}`, fetchFn)
  if (status !== 200) return null
  const payload = data as { items?: Array<{ snippet?: { title?: unknown } }> }
  const title = payload.items?.[0]?.snippet?.title
  return typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : null
}
