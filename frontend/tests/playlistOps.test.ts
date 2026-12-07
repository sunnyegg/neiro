import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { appendEntry, moveEntry, removeEntry, reorderEntries } from '../src/lib/playlistOps'
import type { PlaylistEntry } from '../src/types'

const entries: PlaylistEntry[] = [
  { entryId: 'e1', songId: 'a' },
  { entryId: 'e2', songId: 'a' },
  { entryId: 'e3', songId: 'b' },
]

describe('moveEntry', () => {
  it('naik/turun berdasarkan entryId, bukan songId', () => {
    assert.deepEqual(
      moveEntry(entries, 'e2', 1).map((entry) => entry.entryId),
      ['e1', 'e3', 'e2'],
    )
    assert.deepEqual(
      moveEntry(entries, 'e3', -1).map((entry) => entry.entryId),
      ['e1', 'e3', 'e2'],
    )
  })

  it('di tepi tidak berubah', () => {
    assert.deepEqual(moveEntry(entries, 'e1', -1), entries)
    assert.deepEqual(moveEntry(entries, 'e3', 1), entries)
  })

  it('entryId asing tidak berubah', () => {
    assert.deepEqual(moveEntry(entries, 'gak-ada', 1), entries)
  })
})

describe('removeEntry', () => {
  it('hapus satu entri saja walau songId duplikat', () => {
    const next = removeEntry(entries, 'e1')
    assert.equal(next.length, 2)
    assert.equal(next[0].entryId, 'e2')
  })
})

describe('reorderEntries', () => {
  it('susun ulang penuh dan jaga sisa', () => {
    assert.deepEqual(
      reorderEntries(entries, ['e3', 'e1', 'e2']).map((entry) => entry.entryId),
      ['e3', 'e1', 'e2'],
    )
    assert.deepEqual(
      reorderEntries(entries, ['e2']).map((entry) => entry.entryId),
      ['e2', 'e1', 'e3'],
    )
  })
})

describe('appendEntry', () => {
  it('tambah di akhir dengan entryId baru', () => {
    const next = appendEntry(entries, 'c', 'e4')
    assert.equal(next.length, 4)
    assert.deepEqual(next[3], { entryId: 'e4', songId: 'c' })
  })
})
