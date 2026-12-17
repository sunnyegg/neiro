import { useState } from 'react'
import { CloseIcon } from '@/components/Icons'
import { Button } from '@/components/ui/button'
import { findJumps, formatSession, summarize, useAudioLog, type LogSession } from '@/lib/audioLog'
import { cn } from '@/lib/utils'

function ms(value: number | null): string {
  return value === null ? 'never' : `${Math.round(value)} ms`
}

function SessionView({ session, open }: { session: LogSession; open: boolean }) {
  const summary = summarize(session.entries)
  const jumps = new Map(findJumps(session.entries).map((jump) => [jump.index, jump.skippedSec]))
  return (
    <details open={open} className="flex flex-col gap-2">
      <summary className="cursor-pointer text-sm font-medium">
        {session.title} ({session.kind})
      </summary>
      <dl className="m-0 flex flex-col text-sm tabular-nums">
        <div className="flex gap-4">
          <dt className="w-36 shrink-0 text-muted">File loaded</dt>
          <dd className="m-0">{ms(summary.loadedMs)}</dd>
        </div>
        <div className="flex gap-4">
          <dt className="w-36 shrink-0 text-muted">Playing</dt>
          <dd className="m-0">{ms(summary.playingMs)}</dd>
        </div>
        <div className="flex gap-4">
          <dt className="w-36 shrink-0 text-muted">Position moving</dt>
          <dd className="m-0">{ms(summary.movingMs)}</dd>
        </div>
        <div className="flex gap-4">
          <dt className="w-36 shrink-0 text-muted">Stalls</dt>
          <dd className="m-0">{summary.stalls}</dd>
        </div>
        <div className="flex gap-4">
          <dt className="w-36 shrink-0 text-muted">Speed</dt>
          <dd className="m-0">{summary.speed === null ? 'n/a' : `${summary.speed}x`}</dd>
        </div>
        <div className="flex gap-4">
          <dt className="w-36 shrink-0 text-muted">Jumps</dt>
          <dd className={cn('m-0', summary.jumps > 0 && 'text-danger')}>
            {summary.jumps === 0 ? '0' : `${summary.jumps} (${summary.skippedSec} s skipped)`}
          </dd>
        </div>
      </dl>
      <ol className="m-0 flex list-none flex-col gap-0.5 p-0 text-xs tabular-nums">
        {session.entries.map((entry, index) => (
          <li
            key={index}
            className={cn(
              'flex gap-2',
              entry.event === 'sample' && 'text-muted',
              jumps.has(index) && 'text-danger',
            )}
          >
            <span className="w-14 shrink-0 text-right">+{Math.round(entry.t)}</span>
            <span className="shrink-0 font-medium">{entry.event}</span>
            <span className="min-w-0 wrap-anywhere">
              {entry.detail}
              {entry.position === undefined ? '' : ` pos=${entry.position.toFixed(2)}s`}
              {jumps.has(index) ? ` jumped ${jumps.get(index)!.toFixed(1)}s ahead` : ''}
            </span>
          </li>
        ))}
      </ol>
    </details>
  )
}

/** Development only (press D): what the player did after each play request. */
export function AudioLogPanel({ onClose }: { onClose: () => void }) {
  const sessions = useAudioLog()
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard
      ?.writeText(sessions.map(formatSession).join('\n\n'))
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1500)
      })
      .catch(() => undefined)
  }

  return (
    <aside
      aria-label="Audio log"
      className="glass-strong fixed top-float right-3 bottom-deck z-40 flex w-100 flex-col gap-3 rounded-panel p-4 motion-safe:animate-settle max-sm:left-3 max-sm:w-auto"
    >
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="m-0 text-base font-semibold tracking-tight">Audio log</h2>
        <div className="flex gap-2">
          <Button onClick={copy} disabled={sessions.length === 0}>
            {copied ? 'Copied' : 'Copy all'}
          </Button>
          <Button variant="subtle" size="icon" aria-label="Close audio log" onClick={onClose}>
            <CloseIcon size={16} aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        {sessions.length === 0 ? (
          <p className="m-0 text-sm text-muted">Play a song to see what the player does.</p>
        ) : (
          sessions.map((session, index) => (
            <SessionView key={session.id} session={session} open={index === 0} />
          ))
        )}
      </div>
    </aside>
  )
}
