/** Where the last song was, so the next start can go on from there. */
export type Position = { songId: string; seconds: number }

const SAVE_EVERY_SEC = 5
// Resuming this close to the end would finish the song at once.
const END_MARGIN_SEC = 5

/** The second to resume the song at; 0 when nothing usable was saved for it. */
export function resumeAt(saved: Position | undefined, songId: string, durationSec: number): number {
  if (!saved || saved.songId !== songId || !(saved.seconds > 0)) return 0
  if (durationSec > 0 && saved.seconds >= durationSec - END_MARGIN_SEC) return 0
  return saved.seconds
}

/**
 * Positions arrive several times a second, so a playing song is saved only now
 * and then. A paused one is saved at once: the app may be closed next.
 */
export function positionNeedsSave(
  saved: Position | null,
  next: Position,
  playing: boolean,
): boolean {
  if (!saved || saved.songId !== next.songId) return true
  const moved = Math.abs(next.seconds - saved.seconds)
  return playing ? moved >= SAVE_EVERY_SEC : moved > 0
}
