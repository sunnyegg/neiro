import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { parseId3 } from '../src/lib/id3'

function synchsafe(value: number): number[] {
  return [(value >>> 21) & 0x7f, (value >>> 14) & 0x7f, (value >>> 7) & 0x7f, value & 0x7f]
}

function frame(id: string, content: number[]): number[] {
  const header = [...id].map((char) => char.charCodeAt(0))
  const size = content.length
  return [
    ...header,
    (size >>> 24) & 0xff,
    (size >>> 16) & 0xff,
    (size >>> 8) & 0xff,
    size & 0xff,
    0,
    0,
    ...content,
  ]
}

function utf8(text: string): number[] {
  return [...new TextEncoder().encode(text)]
}

function buildTag(frames: number[][]): ArrayBuffer {
  const body = frames.flat()
  const bytes = [0x49, 0x44, 0x33, 0x03, 0x00, 0x00, ...synchsafe(body.length), ...body]
  return new Uint8Array(bytes).buffer
}

describe('parseId3', () => {
  it('membaca judul, artis, album (UTF-8)', () => {
    const tag = buildTag([
      frame('TIT2', [0x03, ...utf8('Bengawan Solo')]),
      frame('TPE1', [0x03, ...utf8('Gesang')]),
      frame('TALB', [0x03, ...utf8('Kroncong')]),
    ])
    const tags = parseId3(tag)
    assert.equal(tags.title, 'Bengawan Solo')
    assert.equal(tags.artist, 'Gesang')
    assert.equal(tags.album, 'Kroncong')
  })

  it('membaca UTF-16 dengan BOM', () => {
    const text: number[] = [0xff, 0xfe]
    for (const char of 'Lagu Dua') text.push(char.charCodeAt(0) & 0xff, char.charCodeAt(0) >> 8)
    const tag = buildTag([frame('TIT2', [0x01, ...text])])
    assert.equal(parseId3(tag).title, 'Lagu Dua')
  })

  it('membaca cover APIC', () => {
    const cover = [0xff, 0xd8, 0xff, 0xaa]
    const tag = buildTag([frame('APIC', [0x00, ...utf8('image/jpeg'), 0x00, 0x00, 0x00, ...cover])])
    const tags = parseId3(tag)
    assert.ok(tags.picture)
    assert.equal(tags.picture.mimeType, 'image/jpeg')
    assert.deepEqual([...new Uint8Array(tags.picture.bytes)], cover)
  })

  it('buffer tanpa tag ID3 → kosong', () => {
    const mp3 = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0, 0, 0, 0, 0, 0]).buffer
    assert.deepEqual(parseId3(mp3), {})
  })

  it('buffer pendek → kosong', () => {
    assert.deepEqual(parseId3(new Uint8Array([1, 2]).buffer), {})
  })
})
