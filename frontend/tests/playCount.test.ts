import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { startListen, trackListen, type Listen } from '../src/lib/playCount'

/** Plays from one position to another in 250 ms steps and returns how often it counted. */
function play(listen: Listen, fromMs: number, toMs: number, durationMs: number): number {
  let counts = 0
  for (let at = fromMs; at <= toMs; at += 250) {
    if (trackListen(listen, at, durationMs)) counts += 1
  }
  return counts
}

describe('trackListen', () => {
  it('counts once, after 30 seconds', () => {
    const listen = startListen('a')
    assert.equal(play(listen, 0, 29_750, 200_000), 0)
    assert.equal(play(listen, 30_000, 200_000, 200_000), 1)
  })

  it('counts a short song at its half', () => {
    const listen = startListen('a')
    assert.equal(play(listen, 0, 9_750, 20_000), 0)
    assert.equal(play(listen, 10_000, 10_000, 20_000), 1)
  })

  it('ignores the time a seek jumps over', () => {
    const listen = startListen('a')
    assert.equal(play(listen, 0, 5_000, 200_000), 0)
    assert.equal(play(listen, 190_000, 200_000, 200_000), 0)
  })

  it('adds up what was heard before and after seeking back', () => {
    const listen = startListen('a')
    assert.equal(play(listen, 0, 20_000, 200_000), 0)
    assert.equal(play(listen, 0, 10_250, 200_000), 1)
  })

  it('still counts with one-second steps and an unknown duration', () => {
    const listen = startListen('a')
    let counts = 0
    for (let at = 0; at <= 40_000; at += 1_000) if (trackListen(listen, at, 0)) counts += 1
    assert.equal(counts, 1)
  })
})
