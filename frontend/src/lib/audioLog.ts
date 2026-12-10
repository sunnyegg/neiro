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
  /** Seconds of song per second of clock, once playing; 1 is normal. */
  speed: number | null
}

const MAX_SESSIONS = 5
const MAX_ENTRIES = 400
const MIN_SPAN_MS = 2000

function firstTime(entries: LogEntry[], match: (entry: LogEntry) => boolean): number | null {
  const found = entries.find(match)
  return found ? found.t : null
}

export function summarize(entries: LogEntry[]): Summary {
  const moving = (entry: LogEntry) => entry.position !== undefined && entry.position > 0.05
  const playingMs = firstTime(entries, (entry) => entry.event === 'playing')
  const samples = entries.filter(moving)
  const first = samples[0]
  const last = samples[samples.length - 1]
  const span = first && last ? last.t - first.t : 0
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
    speed:
      first && last && span >= MIN_SPAN_MS
        ? Number(((last.position! - first.position!) / (span / 1000)).toFixed(2))
        : null,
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
    `stalls: ${summary.stalls}, speed: ${summary.speed === null ? 'n/a' : `${summary.speed}x`}`,
    '',
  ]
  for (const entry of session.entries) {
    const time = `+${Math.round(entry.t)}`.padStart(7)
    const position = entry.position === undefined ? '' : `  pos=${entry.position.toFixed(2)}s`
    lines.push(`${time} ms  ${entry.event}${entry.detail ? `  ${entry.detail}` : ''}${position}`)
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

export const audioLog = new AudioLog(import.meta.env?.DEV === true)

export function useAudioLog(): readonly LogSession[] {
  return useSyncExternalStore(audioLog.subscribe, () => audioLog.sessions())
}
