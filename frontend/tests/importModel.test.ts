import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  classifyRow,
  existingKeys,
  fileKey,
  parseExportFile,
  rowFromCsv,
  youtubeKey,
} from '../src/lib/importModel'
import type { Song } from '../src/types'

const song: Song = {
  id: 's1',
  title: 'Ada',
  artist: '',
  album: '',
  durationSec: 0,
  sources: [
    { type: 'youtube', videoId: 'dQw4w9WgXcQ', originalUrl: 'https://youtu.be/dQw4w9WgXcQ' },
  ],
  createdAt: 1,
}

describe('classifyRow', () => {
  it('baris YouTube valid → recognized', () => {
    const result = classifyRow(
      {
        title: 'Baru',
        artist: '',
        album: '',
        durationSec: null,
        url: 'https://youtu.be/abcdefghijk',
      },
      existingKeys([song]),
    )
    assert.equal(result.status, 'recognized')
    assert.equal(result.videoId, 'abcdefghijk')
  })

  it('videoId sama → duplicate', () => {
    const result = classifyRow(
      {
        title: 'Ada',
        artist: '',
        album: '',
        durationSec: null,
        url: 'https://youtu.be/dQw4w9WgXcQ',
      },
      existingKeys([song]),
    )
    assert.equal(result.status, 'duplicate')
  })

  it('link rusak → unavailable', () => {
    const result = classifyRow(
      { title: 'X', artist: '', album: '', durationSec: null, url: 'https://vimeo.com/1' },
      new Set(),
    )
    assert.equal(result.status, 'unavailable')
  })

  it('tanpa judul dan tanpa URL → invalid', () => {
    const result = classifyRow(
      { title: '', artist: '', album: '', durationSec: null, url: '' },
      new Set(),
    )
    assert.equal(result.status, 'invalid')
  })

  it('tanpa judul tapi URL valid → invalid (butuh judul)', () => {
    const result = classifyRow(
      { title: '', artist: '', album: '', durationSec: null, url: 'https://youtu.be/abcdefghijk' },
      new Set(),
    )
    assert.equal(result.status, 'invalid')
  })

  it('judul sama tetap recognized (tidak merge dari judul)', () => {
    const result = classifyRow(
      {
        title: 'Ada',
        artist: '',
        album: '',
        durationSec: null,
        url: 'https://youtu.be/zzzzzzzzzzz',
      },
      existingKeys([song]),
    )
    assert.equal(result.status, 'recognized')
  })

  it('durasi di atas batas unduh → tooLong', () => {
    const result = classifyRow(
      {
        title: 'Mix panjang',
        artist: '',
        album: '',
        durationSec: 2_400,
        url: 'https://youtu.be/abcdefghijk',
      },
      new Set(),
      { maxDurationSec: 1_800 },
    )
    assert.equal(result.status, 'tooLong')
    assert.match(result.reason, /30 minutes/)
  })

  it('durasi tepat di batas dan tanpa batas tetap recognized', () => {
    const row = {
      title: 'Mix',
      artist: '',
      album: '',
      durationSec: 1_800,
      url: 'https://youtu.be/abcdefghijk',
    }
    assert.equal(classifyRow(row, new Set(), { maxDurationSec: 1_800 }).status, 'recognized')
    assert.equal(classifyRow(row, new Set()).status, 'recognized')
  })

  it('lagu manual panjang tanpa link tidak kena batas unduh', () => {
    const result = classifyRow(
      { title: 'Catatan', artist: '', album: '', durationSec: 5_400, url: '' },
      new Set(),
      { maxDurationSec: 1_800 },
    )
    assert.equal(result.status, 'recognized')
  })
})

describe('parseExportFile', () => {
  it('menerima format v1', () => {
    const file = parseExportFile(
      JSON.stringify({
        version: 1,
        songs: [
          {
            title: 'Satu',
            artist: 'A',
            durationSec: 100,
            youtubeUrl: 'https://youtu.be/abcdefghijk',
          },
        ],
        playlists: [{ name: 'Pagi', songIndexes: [0] }],
      }),
    )
    assert.ok(file)
    assert.equal(file.songs.length, 1)
    assert.equal(file.playlists?.[0].name, 'Pagi')
  })

  it('menolak JSON rusak dan versi lain', () => {
    assert.equal(parseExportFile('{ tidak json'), null)
    assert.equal(parseExportFile(JSON.stringify({ version: 2, songs: [] })), null)
    assert.equal(parseExportFile('[]'), null)
  })

  it('buang lagu tanpa judul dan index playlist di luar jangkauan', () => {
    const file = parseExportFile(
      JSON.stringify({
        version: 1,
        songs: [{ title: '' }, { title: 'Valid' }],
        playlists: [{ name: 'P', songIndexes: [0, 1, 5] }],
      }),
    )
    assert.ok(file)
    assert.equal(file.songs.length, 1)
    // Index mengikuti daftar lagu valid hasil filter; "Valid" jadi index 0.
    assert.deepEqual(file.playlists?.[0].songIndexes, [0])
  })
})

describe('rowFromCsv + keys', () => {
  it('membaca sel sesuai mapping', () => {
    const row = rowFromCsv(['1', 'Judul', 'Artis', '3:20', 'https://youtu.be/abcdefghijk'], {
      title: 1,
      artist: 2,
      durationSec: 3,
      url: 4,
    })
    assert.equal(row.title, 'Judul')
    assert.equal(row.artist, 'Artis')
    assert.equal(row.durationSec, 200)
  })

  it('key file dan youtube stabil', () => {
    assert.equal(fileKey('Lagu.mp3', 100), fileKey('lagu.MP3', 100))
    assert.notEqual(fileKey('Lagu.mp3', 100), fileKey('Lagu.mp3', 101))
    assert.equal(youtubeKey('AbC'), 'yt:abc')
  })
})
