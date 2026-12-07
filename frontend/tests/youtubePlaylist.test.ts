import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  channelToArtist,
  fetchPlaylist,
  parseIsoDuration,
  parsePlaylistId,
  rowsFromPlaylist,
} from '../src/lib/youtubePlaylist'

describe('parseIsoDuration', () => {
  it('membaca menit, detik, dan jam', () => {
    assert.equal(parseIsoDuration('PT3M25S'), 205)
    assert.equal(parseIsoDuration('PT1H2M3S'), 3723)
    assert.equal(parseIsoDuration('PT58S'), 58)
    assert.equal(parseIsoDuration('P1DT2H'), 93_600)
  })

  it('menolak bentuk aneh', () => {
    assert.equal(parseIsoDuration('PT'), null)
    assert.equal(parseIsoDuration('3:25'), null)
    assert.equal(parseIsoDuration(123), null)
  })
})

describe('parsePlaylistId', () => {
  it('menerima link watch dengan list, /playlist, dan ID langsung', () => {
    assert.deepEqual(parsePlaylistId('https://www.youtube.com/playlist?list=PLabcdefgh1234'), {
      id: 'PLabcdefgh1234',
    })
    assert.deepEqual(
      parsePlaylistId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabcdefgh1234'),
      {
        id: 'PLabcdefgh1234',
      },
    )
    assert.deepEqual(
      parsePlaylistId(
        'https://music.youtube.com/playlist?list=OLAK5uy_kFKKHafrgY3wO1rwmDmY_XQ9lHG1-v4i0',
      ),
      {
        id: 'OLAK5uy_kFKKHafrgY3wO1rwmDmY_XQ9lHG1-v4i0',
      },
    )
    assert.deepEqual(parsePlaylistId('PLabcdefgh1234'), { id: 'PLabcdefgh1234' })
  })

  it('menolak mix/radio dengan alasan jelas', () => {
    const result = parsePlaylistId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ')
    assert.ok('error' in result)
    assert.ok(result.error.includes('mix'))
  })

  it('menolak link tanpa list dan bukan YouTube', () => {
    assert.ok('error' in parsePlaylistId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
    assert.ok('error' in parsePlaylistId('https://vimeo.com/1'))
    assert.ok('error' in parsePlaylistId(''))
  })
})

describe('channelToArtist', () => {
  it('menghapus akhiran Topic', () => {
    assert.equal(channelToArtist('Aimer - Topic'), 'Aimer')
    assert.equal(channelToArtist('Rick Astley'), 'Rick Astley')
  })
})

type Page = { data: unknown }

function fakeFetch(pages: Page[], calls: string[]) {
  return (async (url: string | URL | Request) => {
    calls.push(String(url))
    const page = pages[Math.min(calls.length - 1, pages.length - 1)]
    return new Response(JSON.stringify(page.data), { status: page.status ?? 200 })
  }) as typeof fetch
}

describe('fetchPlaylist', () => {
  it('menggabungkan halaman dan mengisi durasi per batch', async () => {
    const calls: string[] = []
    const fetchFn = fakeFetch(
      [
        // Call pertama: fetchPlaylistTitle (playlists.list)
        { data: { items: [{ snippet: { title: 'Playlist Uji' } }] } },
        {
          data: {
            nextPageToken: 'PAGE2',
            items: [
              {
                snippet: {
                  title: 'Lagu Satu',
                  videoOwnerChannelTitle: 'Aimer - Topic',
                  resourceId: { videoId: 'videoid1111' },
                },
                contentDetails: { videoId: 'videoid1111' },
              },
              { snippet: { title: 'Private video' }, contentDetails: { videoId: 'videoid2222' } },
            ],
          },
        },
        {
          data: {
            items: [
              {
                snippet: {
                  title: 'Lagu Dua',
                  videoOwnerChannelTitle: 'Gesang',
                  resourceId: { videoId: 'videoid3333' },
                },
                contentDetails: { videoId: 'videoid3333' },
              },
            ],
          },
        },
        { data: { items: [{ id: 'videoid1111', contentDetails: { duration: 'PT4M12S' } }] } },
      ],
      calls,
    )

    const result = await fetchPlaylist('PLabcdefgh1234', 'KEY', fetchFn)
    assert.equal(result.title, 'Playlist Uji')
    assert.equal(result.items.length, 2)
    assert.equal(result.items[0].title, 'Lagu Satu')
    assert.equal(result.items[0].durationSec, 252)
    assert.equal(result.items[0].channel, 'Aimer - Topic')
    assert.equal(result.items[1].videoId, 'videoid3333')
    assert.ok(calls.some((url) => url.includes('pageToken=PAGE2')))
    assert.ok(calls.some((url) => url.includes('/videos?')))
  })

  it('melempar pesan untuk key ditolak', async () => {
    const fetchFn = fakeFetch(
      [{ status: 400, data: { error: { message: 'API key not valid' } } }],
      [],
    )
    await assert.rejects(fetchPlaylist('PLabcdefgh1234', 'BAD', fetchFn), /API key is invalid/)
  })

  it('playlist kosong → items kosong', async () => {
    const fetchFn = fakeFetch([{ data: { items: [] } }, { data: { items: [] } }], [])
    const result = await fetchPlaylist('PLabcdefgh1234', 'KEY', fetchFn)
    assert.equal(result.items.length, 0)
  })
})

describe('rowsFromPlaylist', () => {
  it('mengubah video jadi baris pratinjau dengan dedupe', () => {
    const rows = rowsFromPlaylist(
      {
        title: 'Pagi',
        channel: '',
        truncated: false,
        items: [
          { videoId: 'dQw4w9WgXcQ', title: 'Ada', channel: 'Rick Astley', durationSec: 212 },
          { videoId: 'abcdefghijk', title: 'Baru', channel: 'Aimer - Topic', durationSec: null },
        ],
      },
      new Set(['yt:dqw4w9wgxcq']),
    )
    assert.equal(rows[0].status, 'duplicate')
    assert.equal(rows[1].status, 'recognized')
    assert.equal(rows[1].row.artist, 'Aimer')
  })
})
