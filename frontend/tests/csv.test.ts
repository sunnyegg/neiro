import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { autoMap, detectDelimiter, parseCsv, parseDuration } from '../src/lib/csv'

describe('parseCsv', () => {
  it('memecah baris dan kolom biasa', () => {
    assert.deepEqual(parseCsv('a,b,c\n1,2,3'), [
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ])
  })

  it('mendukung quote dengan koma dan quote ganda di dalam', () => {
    assert.deepEqual(parseCsv('"judul, bagian 1","Bila """kedua"""",3'), [
      ['judul, bagian 1', 'Bila "kedua"', '3'],
    ])
  })

  it('delimiter titik-koma didukung', () => {
    assert.deepEqual(parseCsv('a;b\n1;2'), [
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('membuang baris kosong', () => {
    assert.deepEqual(parseCsv('a,b\n\n\n1,2'), [
      ['a', 'b'],
      ['1', '2'],
    ])
  })
})

describe('detectDelimiter', () => {
  it('memilih delimiter dominan di header', () => {
    assert.equal(detectDelimiter('title,artist,album'), ',')
    assert.equal(detectDelimiter('title;artist;album'), ';')
  })
})

describe('autoMap', () => {
  it('mendeteksi header umum', () => {
    const map = autoMap(['No', 'Judul', 'Penyanyi', 'Durasi', 'Link'])
    assert.ok(map)
    assert.equal(map.title, 1)
    assert.equal(map.artist, 2)
    assert.equal(map.durationSec, 3)
    assert.equal(map.url, 4)
  })

  it('null tanpa kolom judul', () => {
    assert.equal(autoMap(['No', 'Nama file']), null)
  })
})

describe('parseDuration', () => {
  it('menerima detik dan menit:detik', () => {
    assert.equal(parseDuration('225'), 225)
    assert.equal(parseDuration('3:45'), 225)
    assert.equal(parseDuration('1:02:03'), 3723)
    assert.equal(parseDuration('3:45.5'), 226)
  })

  it('menolak bentuk aneh', () => {
    assert.equal(parseDuration('abc'), null)
    assert.equal(parseDuration(''), null)
    assert.equal(parseDuration('-5'), null)
    assert.equal(parseDuration('3:75'), null)
  })
})
