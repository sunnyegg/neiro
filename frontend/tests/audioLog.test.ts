import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { AudioLog, findJumps, formatSession, summarize, type LogEntry } from '../src/lib/audioLog'

function clock() {
  let value = 1000
  return { now: () => value, advance: (by: number) => (value += by) }
}

describe('summarize', () => {
  it('finds when the file loaded, when it played and when the position moved', () => {
    const entries: LogEntry[] = [
      { t: 0, event: 'requested' },
      { t: 40, event: 'file-loaded' },
      { t: 300, event: 'playing' },
      { t: 250, event: 'sample', position: 0 },
      { t: 750, event: 'sample', position: 0.4 },
      { t: 3250, event: 'sample', position: 2.9 },
    ]
    const summary = summarize(entries)
    assert.equal(summary.loadedMs, 40)
    assert.equal(summary.playingMs, 300)
    assert.equal(summary.movingMs, 750)
    assert.equal(summary.stalls, 0)
    assert.equal(summary.speed, 1)
  })

  it('reports a late start without counting the wait for it as a stall', () => {
    const summary = summarize([
      { t: 0, event: 'requested' },
      { t: 100, event: 'waiting' },
      { t: 900, event: 'stalled' },
      { t: 3000, event: 'playing' },
    ])
    assert.equal(summary.playingMs, 3000)
    assert.equal(summary.movingMs, null)
    assert.equal(summary.stalls, 0)
    assert.equal(summary.speed, null)
  })

  it('counts playback that ran dry after it had started', () => {
    const summary = summarize([
      { t: 300, event: 'playing' },
      { t: 4000, event: 'waiting' },
      { t: 4800, event: 'playing' },
      { t: 9000, event: 'stalled' },
    ])
    assert.equal(summary.stalls, 2)
  })

  it('does not guess a speed from a short stretch', () => {
    const summary = summarize([
      { t: 500, event: 'sample', position: 0.5 },
      { t: 900, event: 'sample', position: 0.9 },
    ])
    assert.equal(summary.speed, null)
  })

  it('shows a song that runs slower than the clock', () => {
    const summary = summarize([
      { t: 1000, event: 'sample', position: 0.5 },
      { t: 5000, event: 'sample', position: 2.5 },
    ])
    assert.equal(summary.speed, 0.5)
  })
})

describe('jumps', () => {
  const sample = (t: number, position: number, detail?: string): LogEntry => ({
    t,
    event: 'sample',
    position,
    ...(detail ? { detail } : {}),
  })

  // Taken from a real log: the position went from 0.01 s to 5.20 s in one 250 ms step,
  // then the song was paused at 10.30 s.
  const skippedStart: LogEntry[] = [
    { t: 375, event: 'playing' },
    sample(387, 0.01),
    sample(635, 5.2),
    sample(885, 5.44),
    sample(1135, 5.69),
    sample(1385, 5.93),
    sample(1635, 6.18),
    sample(1888, 6.42),
    sample(2140, 6.66),
    sample(5676, 10.14),
    sample(5928, 10.3, 'paused'),
    sample(6182, 10.3, 'paused'),
    sample(11977, 10.3, 'paused'),
  ]

  it('finds audio that went by unheard at the start', () => {
    const jumps = findJumps(skippedStart)
    assert.equal(jumps.length, 1)
    assert.equal(jumps[0].index, 2)
    assert.ok(Math.abs(jumps[0].skippedSec - 4.94) < 0.01)
  })

  it('does not take a pause or normal playback for a jump', () => {
    assert.deepEqual(findJumps(skippedStart.slice(3)), [])
  })

  it('does not call a song slow because it was paused, nor fast because it jumped', () => {
    const summary = summarize(skippedStart)
    assert.equal(summary.jumps, 1)
    assert.equal(summary.skippedSec, 4.9)
    assert.ok(summary.speed !== null && summary.speed > 0.9 && summary.speed < 1.1)
  })

  it('leaves a small drift alone', () => {
    const summary = summarize([sample(1000, 1), sample(1250, 1.4), sample(1500, 1.8)])
    assert.equal(summary.jumps, 0)
  })

  it('marks the jump in the copied text', () => {
    const text = formatSession({
      id: 1,
      title: 'Song',
      kind: 'file',
      startedAt: 0,
      entries: skippedStart,
    })
    assert.match(text, /jumps: 1 \(4\.9s skipped\)/)
    assert.match(text, /pos=5\.20s {2}<-- jumped 4\.9s ahead/)
  })
})

describe('AudioLog', () => {
  it('times entries from the latest request', () => {
    const time = clock()
    const log = new AudioLog(true, time.now, () => 0)
    log.start('First', 'file')
    time.advance(500)
    log.start('Second', 'file')
    time.advance(120)
    log.add('playing')
    const [latest, previous] = log.sessions()
    assert.equal(latest.title, 'Second')
    assert.deepEqual(
      latest.entries.map((entry) => [entry.event, entry.t]),
      [
        ['requested', 0],
        ['playing', 120],
      ],
    )
    assert.equal(previous.entries.length, 1)
  })

  it('keeps only the last few sessions', () => {
    const log = new AudioLog(
      true,
      () => 0,
      () => 0,
    )
    for (let index = 0; index < 8; index++) log.start(`Song ${index}`, 'file')
    assert.equal(log.sessions().length, 5)
    assert.equal(log.sessions()[0].title, 'Song 7')
  })

  it('records nothing when disabled', () => {
    const log = new AudioLog(false)
    log.start('Song', 'file')
    log.add('playing')
    assert.equal(log.sessions().length, 0)
  })

  it('ignores entries before any request', () => {
    const log = new AudioLog(true)
    log.add('pause')
    assert.equal(log.sessions().length, 0)
  })

  it('hands React a new snapshot after each entry', () => {
    const log = new AudioLog(
      true,
      () => 0,
      () => 0,
    )
    log.start('Song', 'file')
    const before = log.sessions()
    let notified = 0
    log.subscribe(() => notified++)
    log.add('playing')
    assert.notEqual(log.sessions(), before)
    assert.equal(notified, 1)
  })
})

describe('formatSession', () => {
  it('prints a summary and one line per entry', () => {
    const log = new AudioLog(
      true,
      () => 0,
      () => Date.UTC(2026, 11, 10, 8, 0, 0),
    )
    log.start('Tone', 'file')
    log.add('playing', 'readyState=4', 0.12)
    const text = formatSession(log.sessions()[0])
    assert.match(text, /^Tone \(file\) requested at 2026-12-10T08:00:00\.000Z/)
    assert.match(text, /playing: 0 ms/)
    assert.match(text, /playing {2}readyState=4 {2}pos=0\.12s/)
  })
})
