import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { formatSize, formatTime } from '../src/lib/format'

describe('formatTime', () => {
  it('menit:detik', () => {
    assert.equal(formatTime(0), '0:00')
    assert.equal(formatTime(65), '1:05')
    assert.equal(formatTime(600), '10:00')
  })

  it('jam muncul bila perlu', () => {
    assert.equal(formatTime(3723), '1:02:03')
  })

  it('nilai jelek → 0:00', () => {
    assert.equal(formatTime(Number.NaN), '0:00')
    assert.equal(formatTime(-3), '0:00')
  })
})

describe('formatSize', () => {
  it('byte, KB, dan MB', () => {
    assert.equal(formatSize(500), '500 B')
    assert.equal(formatSize(2048), '2.0 KB')
    assert.equal(formatSize(5 * 1024 * 1024), '5.0 MB')
    assert.equal(formatSize(0), '0 B')
  })
})
