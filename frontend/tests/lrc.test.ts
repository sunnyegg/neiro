import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { activeLineIndex, parseLrc } from '../src/lib/lrc'

describe('parseLrc', () => {
  it('membaca timestamp dengan pecahan', () => {
    const parsed = parseLrc('[00:12.50] pertama\n[01:02] kedua')
    assert.equal(parsed.synced, true)
    assert.equal(parsed.lines.length, 2)
    assert.equal(parsed.lines[0].timeMs, 12_500)
    assert.equal(parsed.lines[0].text, 'pertama')
    assert.equal(parsed.lines[1].timeMs, 62_000)
  })

  it('menggabungkan beberapa timestamp dalam satu baris', () => {
    const parsed = parseLrc('[00:10.00][00:20.00] refrein')
    assert.equal(parsed.lines.length, 2)
    assert.deepEqual(
      parsed.lines.map((line) => line.timeMs),
      [10_000, 20_000],
    )
  })

  it('mengurutkan baris dan menerapkan tag offset', () => {
    const parsed = parseLrc('[offset:+500]\n[00:02.00] b\n[00:01.00] a')
    assert.equal(parsed.lines[0].text, 'a')
    assert.equal(parsed.lines[0].timeMs, 500)
    assert.equal(parsed.lines[1].timeMs, 1_500)
  })

  it('deteksi teks polos tanpa tag waktu', () => {
    const parsed = parseLrc('satu\nsatu dua')
    assert.equal(parsed.synced, false)
    assert.equal(parsed.lines.length, 2)
  })

  it('deteksi instrumental', () => {
    assert.equal(parseLrc('[instrumental]').instrumental, true)
    const kosong = parseLrc('[00:01.00]\n[00:05.00]')
    assert.equal(kosong.instrumental, true)
    assert.equal(parseLrc('').instrumental, false)
  })

  it('mengabaikan tag metadata', () => {
    const parsed = parseLrc('[ar:Artis]\n[ti:Judul]\n[00:01.00] isi')
    assert.equal(parsed.lines.length, 1)
    assert.equal(parsed.lines[0].text, 'isi')
  })
})

describe('activeLineIndex', () => {
  const lines = [
    { timeMs: 1_000, text: 'a' },
    { timeMs: 5_000, text: 'b' },
    { timeMs: 9_000, text: 'c' },
  ]

  it('sebelum baris pertama → -1', () => {
    assert.equal(activeLineIndex(lines, 500), -1)
  })

  it('di antara baris → index baris terakhir yang mulai', () => {
    assert.equal(activeLineIndex(lines, 5_500), 1)
    assert.equal(activeLineIndex(lines, 9_500), 2)
  })
})
