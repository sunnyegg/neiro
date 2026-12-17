import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { positionNeedsSave, resumeAt } from '../src/lib/resume'

describe('resumeAt', () => {
  const saved = { songId: 'a', seconds: 90 }

  it('goes on where the same song stopped', () => {
    assert.equal(resumeAt(saved, 'a', 200), 90)
    assert.equal(resumeAt(saved, 'a', 0), 90)
  })

  it('starts over for another song or with nothing saved', () => {
    assert.equal(resumeAt(saved, 'b', 200), 0)
    assert.equal(resumeAt(undefined, 'a', 200), 0)
  })

  it('starts over in the last seconds', () => {
    assert.equal(resumeAt(saved, 'a', 94), 0)
    assert.equal(resumeAt(saved, 'a', 96), 90)
  })
})

describe('positionNeedsSave', () => {
  const saved = { songId: 'a', seconds: 10 }

  it('saves a playing song only every few seconds', () => {
    assert.equal(positionNeedsSave(saved, { songId: 'a', seconds: 14 }, true), false)
    assert.equal(positionNeedsSave(saved, { songId: 'a', seconds: 15 }, true), true)
  })

  it('saves at once when paused, sought back or on another song', () => {
    assert.equal(positionNeedsSave(saved, { songId: 'a', seconds: 11 }, false), true)
    assert.equal(positionNeedsSave(saved, { songId: 'a', seconds: 2 }, true), true)
    assert.equal(positionNeedsSave(saved, { songId: 'b', seconds: 10 }, true), true)
    assert.equal(positionNeedsSave(saved, saved, false), false)
  })
})
