/**
 * When a song counts as played: after it has been heard for 30 seconds, or for
 * half of it when it is shorter than a minute. Heard time is what the position
 * moved while playing, so skipping or seeking past a song does not count it.
 */

const COUNT_AFTER_MS = 30_000
// Positions arrive about four times a second, once a second when the window is
// hidden. A bigger step is a seek.
const MAX_STEP_MS = 2_000

export type Listen = {
  songId: string
  lastMs: number
  heardMs: number
  counted: boolean
}

export function startListen(songId: string): Listen {
  return { songId, lastMs: 0, heardMs: 0, counted: false }
}

/** Takes the next position; true only for the one that makes this listen count. */
export function trackListen(listen: Listen, positionMs: number, durationMs: number): boolean {
  const step = positionMs - listen.lastMs
  listen.lastMs = positionMs
  if (listen.counted || step <= 0 || step > MAX_STEP_MS) return false
  listen.heardMs += step
  const needed = durationMs > 0 ? Math.min(COUNT_AFTER_MS, durationMs / 2) : COUNT_AFTER_MS
  listen.counted = listen.heardMs >= needed
  return listen.counted
}
