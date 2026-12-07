import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { fetchLyrics } from '../src/lib/lrclib'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('fetchLyrics', () => {
  it('pakai hasil /get yang persis', async () => {
    const calls: string[] = []
    const fetchFn = (async (url: string | URL | Request) => {
      calls.push(String(url))
      return jsonResponse({ syncedLyrics: '[00:01.00] a', plainLyrics: 'a', instrumental: false })
    }) as typeof fetch

    const result = await fetchLyrics({ trackName: 'A', artistName: 'B', durationSec: 100 }, fetchFn)
    assert.ok(result)
    assert.equal(result.synced, true)
    assert.equal(calls.length, 1)
    assert.ok(calls[0].includes('/api/get'))
  })

  it('fallback ke /search dan pilih durasi terdekat', async () => {
    const fetchFn = (async (url: string | URL | Request) => {
      if (String(url).includes('/api/get')) return jsonResponse({}, 404)
      return jsonResponse([
        { plainLyrics: 'jauh', duration: 300 },
        { syncedLyrics: '[00:01.00] dekat', duration: 101 },
      ])
    }) as typeof fetch

    const result = await fetchLyrics({ trackName: 'A', durationSec: 100 }, fetchFn)
    assert.ok(result)
    assert.equal(result.synced, true)
    assert.ok(result.text.includes('dekat'))
  })

  it('instrumental tanpa teks', async () => {
    const fetchFn = (async () =>
      jsonResponse({ instrumental: true, plainLyrics: null, syncedLyrics: null })) as typeof fetch
    const result = await fetchLyrics({ trackName: 'A' }, fetchFn)
    assert.ok(result)
    assert.equal(result.instrumental, true)
  })

  it('null saat semua gagal', async () => {
    const fetchFn = (async () => jsonResponse({}, 404)) as typeof fetch
    assert.equal(await fetchLyrics({ trackName: 'A' }, fetchFn), null)
  })
})
