import { useSyncExternalStore } from 'react'

/**
 * A timeline of what the player did after each play request, to find where time
 * goes when a song starts late. Development builds only; in a release build every
 * call returns at once.
 */

export type LogEntry = {
  /** Milliseconds since the play request. */
  t: number
  event: string
  detail?: string
  /** Playback position at that moment, for samples. */
  position?: number
}

export type LogSession = {
  id: number
  title: string
  kind: 'file' | 'youtube'
  /** Wall-clock time of the request, to line up with other logs (e.g. `pactl subscribe`). */
  startedAt: number
  entries: LogEntry[]
}

export type Summary = {
  /** Request until the file was read from the library. */
  loadedMs: number | null
  /** Request until the browser says it is playing. */
  playingMs: number | null
  /** Request until the playback position first moved. */
  movingMs: number | null
  /** How many times playback ran dry after it had started (`waiting` or `stalled`). */
  stalls: number
  /** Seconds of song per second of clock while playing, jumps left out; 1 is normal. */
  speed: number | null
  /** Times the position ran ahead of the clock, and the seconds of song that skipped. */
  jumps: number
  skippedSec: number
}

/** A sample where the position moved further than the clock did, so audio went by unheard. */
export type Jump = { index: number; skippedSec: number }

const MAX_SESSIONS = 5
const MAX_ENTRIES = 400
const MIN_SPAN_MS = 2000
// The position may run this far ahead of the clock between two samples before it counts as a jump.
const JUMP_SLACK_SEC = 0.5

/** Samples taken while playing; the position stands still while paused, which is not a speed. */
function isRunning(entry: LogEntry): boolean {
  return (
    entry.event === 'sample' && entry.position !== undefined && !entry.detail?.includes('paused')
  )
}

/**
 * Where the position ran ahead of the clock. A seek forward looks the same, which is fine
 * for a log of the first seconds after a request.
 */
export function findJumps(entries: LogEntry[]): Jump[] {
  const jumps: Jump[] = []
  let previous: LogEntry | null = null
  entries.forEach((entry, index) => {
    if (!isRunning(entry)) {
      // Once paused, the next sample starts a new stretch.
      if (entry.event === 'sample') previous = null
      return
    }
    if (previous) {
      const ahead = entry.position! - previous.position! - (entry.t - previous.t) / 1000
      if (ahead > JUMP_SLACK_SEC) jumps.push({ index, skippedSec: ahead })
    }
    previous = entry
  })
  return jumps
}

function firstTime(entries: LogEntry[], match: (entry: LogEntry) => boolean): number | null {
  const found = entries.find(match)
  return found ? found.t : null
}

export function summarize(entries: LogEntry[]): Summary {
  const playingMs = firstTime(entries, (entry) => entry.event === 'playing')
  const jumps = findJumps(entries)
  const jumped = new Set(jumps.map((jump) => jump.index))
  const first = entries.find((entry) => isRunning(entry) && entry.position! > 0.05)

  // Speed over the stretches between samples that did not jump.
  let clockMs = 0
  let songSec = 0
  let previous: LogEntry | null = null
  entries.forEach((entry, index) => {
    if (!isRunning(entry)) {
      if (entry.event === 'sample') previous = null
      return
    }
    if (previous && previous.t >= (first?.t ?? Infinity) && !jumped.has(index)) {
      clockMs += entry.t - previous.t
      songSec += entry.position! - previous.position!
    }
    previous = entry
  })

  return {
    loadedMs: firstTime(entries, (entry) => entry.event === 'file-loaded'),
    playingMs,
    movingMs: first ? first.t : null,
    // Waiting before the first sound is just loading; the start time already shows it.
    stalls:
      playingMs === null
        ? 0
        : entries.filter(
            (entry) =>
              entry.t > playingMs && (entry.event === 'waiting' || entry.event === 'stalled'),
          ).length,
    speed: clockMs >= MIN_SPAN_MS ? Number((songSec / (clockMs / 1000)).toFixed(2)) : null,
    jumps: jumps.length,
    skippedSec: Number(jumps.reduce((total, jump) => total + jump.skippedSec, 0).toFixed(1)),
  }
}

function ms(value: number | null): string {
  return value === null ? 'never' : `${Math.round(value)} ms`
}

/** Plain text of a session, for reading and for pasting into a bug report. */
export function formatSession(session: LogSession): string {
  const summary = summarize(session.entries)
  const lines = [
    `${session.title} (${session.kind}) requested at ${new Date(session.startedAt).toISOString()}`,
    `file loaded: ${ms(summary.loadedMs)}, playing: ${ms(summary.playingMs)}, position moving: ${ms(summary.movingMs)}`,
    `stalls: ${summary.stalls}, speed: ${summary.speed === null ? 'n/a' : `${summary.speed}x`}, jumps: ${summary.jumps} (${summary.skippedSec}s skipped)`,
    '',
  ]
  const jumps = new Map(findJumps(session.entries).map((jump) => [jump.index, jump.skippedSec]))
  for (const [index, entry] of session.entries.entries()) {
    const time = `+${Math.round(entry.t)}`.padStart(7)
    const position = entry.position === undefined ? '' : `  pos=${entry.position.toFixed(2)}s`
    const jump = jumps.has(index) ? `  <-- jumped ${jumps.get(index)!.toFixed(1)}s ahead` : ''
    lines.push(
      `${time} ms  ${entry.event}${entry.detail ? `  ${entry.detail}` : ''}${position}${jump}`,
    )
  }
  return lines.join('\n')
}

export class AudioLog {
  readonly enabled: boolean
  private readonly now: () => number
  private readonly wallClock: () => number
  private current: LogSession | null = null
  private started = 0
  private nextId = 1
  private snapshot: readonly LogSession[] = []
  private listeners = new Set<() => void>()

  constructor(
    enabled: boolean,
    now: () => number = () => performance.now(),
    wallClock: () => number = () => Date.now(),
  ) {
    this.enabled = enabled
    this.now = now
    this.wallClock = wallClock
  }

  /** Milliseconds since the latest request, so a sampler knows when to stop. */
  elapsed(): number {
    return this.current ? this.now() - this.started : Infinity
  }

  /** A new play request; later entries are timed from here. */
  start(title: string, kind: LogSession['kind']): void {
    if (!this.enabled) return
    this.started = this.now()
    this.current = { id: this.nextId++, title, kind, startedAt: this.wallClock(), entries: [] }
    this.snapshot = [this.current, ...this.snapshot].slice(0, MAX_SESSIONS)
    this.add('requested')
  }

  add(event: string, detail?: string, position?: number): void {
    if (!this.enabled || !this.current || this.current.entries.length >= MAX_ENTRIES) return
    const entry: LogEntry = { t: this.now() - this.started, event }
    if (detail !== undefined) entry.detail = detail
    if (position !== undefined && Number.isFinite(position)) entry.position = position
    this.current.entries.push(entry)
    // A new array each time, because useSyncExternalStore compares snapshots by identity.
    this.snapshot = [...this.snapshot]
    for (const listener of this.listeners) listener()
  }

  /** Newest session first. */
  sessions(): readonly LogSession[] {
    return this.snapshot
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
}

// The player's event listeners keep the instance they were created with. After a hot update
// the rest of the app would get a new one and the log would silently lose those events, so
// the instance survives the update and only takes the new methods.
const kept: AudioLog | undefined = import.meta.hot?.data.audioLog
if (kept) Object.setPrototypeOf(kept, AudioLog.prototype)
export const audioLog = kept ?? new AudioLog(import.meta.env?.DEV === true)
if (import.meta.hot) import.meta.hot.data.audioLog = audioLog

export function useAudioLog(): readonly LogSession[] {
  return useSyncExternalStore(audioLog.subscribe, () => audioLog.sessions())
}
