export type LrcLibQuery = {
  trackName: string
  artistName?: string
  albumName?: string
  durationSec?: number
}

export type FetchedLyrics = {
  text: string
  synced: boolean
  instrumental: boolean
}

type LrcLibHit = {
  id?: unknown
  trackName?: unknown
  artistName?: unknown
  albumName?: unknown
  duration?: unknown
  instrumental?: unknown
  plainLyrics?: unknown
  syncedLyrics?: unknown
}

const API_BASE = 'https://lrclib.net/api'

function buildGetUrl(query: LrcLibQuery): string {
  const params = new URLSearchParams()
  params.set('track_name', query.trackName)
  if (query.artistName) params.set('artist_name', query.artistName)
  if (query.albumName) params.set('album_name', query.albumName)
  if (query.durationSec !== undefined && query.durationSec > 0) {
    params.set('duration', String(query.durationSec))
  }
  return `${API_BASE}/get?${params.toString()}`
}

function buildSearchUrl(query: LrcLibQuery): string {
  const parts = [query.trackName, query.artistName].filter(Boolean)
  const params = new URLSearchParams({ q: parts.join(' ') })
  return `${API_BASE}/search?${params.toString()}`
}

function toText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null
}

function mapHit(hit: LrcLibHit): FetchedLyrics | null {
  const synced = toText(hit.syncedLyrics)
  const plain = toText(hit.plainLyrics)
  if (synced) return { text: synced, synced: true, instrumental: hit.instrumental === true }
  if (plain) return { text: plain, synced: false, instrumental: hit.instrumental === true }
  if (hit.instrumental === true) return { text: '', synced: false, instrumental: true }
  return null
}

async function getJson(url: string, fetchFn: typeof fetch): Promise<unknown | null> {
  try {
    const response = await fetchFn(url, { headers: { 'Lrclib-Client': 'Neiro (day8)' } })
    if (!response.ok) return null
    return (await response.json()) as unknown
  } catch {
    return null
  }
}

/**
 * Cari lirik: /api/get pakai metadata persis, fallback /api/search lalu pilih
 * hit dengan durasi terdekat. Null bila tidak ketemu / gagal.
 */
export async function fetchLyrics(
  query: LrcLibQuery,
  fetchFn: typeof fetch = fetch,
): Promise<FetchedLyrics | null> {
  const exact = await getJson(buildGetUrl(query), fetchFn)
  if (exact && typeof exact === 'object') {
    const mapped = mapHit(exact as LrcLibHit)
    if (mapped) return mapped
  }

  const results = await getJson(buildSearchUrl(query), fetchFn)
  if (!Array.isArray(results) || results.length === 0) return null

  const hits = results as LrcLibHit[]
  if (query.durationSec !== undefined && query.durationSec > 0) {
    hits.sort(
      (a, b) => durationDistance(a, query.durationSec!) - durationDistance(b, query.durationSec!),
    )
  }

  for (const hit of hits) {
    const mapped = mapHit(hit)
    if (mapped) return mapped
  }
  return null
}

function durationDistance(hit: LrcLibHit, target: number): number {
  const value = typeof hit.duration === 'number' ? hit.duration : Number.POSITIVE_INFINITY
  return Math.abs(value - target)
}
