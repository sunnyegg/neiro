import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { loadJSON } from '../src/lib/storage'

describe('template storage', () => {
  it('fallback saat tidak ada data', () => {
    assert.deepEqual(loadJSON('__missing__', { items: [] as string[] }), { items: [] })
  })
})
