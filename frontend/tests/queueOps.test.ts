import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { nextQueueIndex, restoreQueue } from '../src/lib/queueOps'

const base = { index: 1, length: 3, delta: 1, repeat: 'off', shuffle: false }

function withRandom(seed: number): () => number {
  return () => seed
}

describe('nextQueueIndex', () => {
  it('manual next/prev wrap', () => {
    assert.equal(nextQueueIndex({ ...base, index: 2 }), 0)
    assert.equal(nextQueueIndex({ ...base, index: 0, delta: -1 }), 2)
  })

  it('auto berhenti di ujung bila repeat off', () => {
    assert.equal(nextQueueIndex({ ...base, index: 2, auto: true }), null)
    assert.equal(nextQueueIndex({ ...base, index: 1, auto: true }), 2)
  })

  it('auto wrap bila repeat all', () => {
    assert.equal(nextQueueIndex({ ...base, index: 2, repeat: 'all', auto: true }), 0)
  })

  it('repeat one mengulang lagu yang sama saat auto', () => {
    assert.equal(nextQueueIndex({ ...base, index: 1, repeat: 'one', auto: true }), 1)
  })

  it('repeat one tetap pindah saat manual next', () => {
    assert.equal(nextQueueIndex({ ...base, index: 1, repeat: 'one' }), 2)
  })

  it('shuffle memilih index acak yang berbeda', () => {
    assert.equal(nextQueueIndex({ ...base, shuffle: true, random: withRandom(0) }), 0)
    assert.equal(nextQueueIndex({ ...base, shuffle: true, random: withRandom(0.8) }), 2)
    // random yang selalu jatuh di index sama tetap berpindah (guard loop).
    assert.equal(nextQueueIndex({ ...base, shuffle: true, random: withRandom(0.5) }), 2)
  })

  it('shuffle dengan satu lagu tetap index 0', () => {
    assert.equal(nextQueueIndex({ ...base, index: 0, length: 1, shuffle: true }), 0)
  })

  it('queue kosong → null', () => {
    assert.equal(nextQueueIndex({ ...base, length: 0 }), null)
  })
})

describe('restoreQueue', () => {
  const saved = { songIds: ['a', 'b', 'c'], index: 1 }

  it('keeps the current song and drops deleted ones around it', () => {
    assert.deepEqual(restoreQueue(saved, new Set(['b', 'c'])), { songIds: ['b', 'c'], index: 0 })
  })

  it('gives nothing when the current song is gone or nothing was saved', () => {
    assert.equal(restoreQueue(saved, new Set(['a', 'c'])), null)
    assert.equal(restoreQueue(undefined, new Set(['a'])), null)
  })
})
