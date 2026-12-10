import { Button } from '@/components/ui/button'
import type { TrackFailure } from '@/lib/ytdlp'

type ImportFailureNoticeProps = {
  failures: TrackFailure[]
  onDismiss?: () => void
}

/** Lagu mana saja yang gagal, supaya satu kegagalan tidak menyembunyikan sisanya. */
export function ImportFailureNotice({ failures, onDismiss }: ImportFailureNoticeProps) {
  if (failures.length === 0) return null

  return (
    <section
      className="mb-4 flex shrink-0 motion-safe:animate-settle flex-col gap-3 rounded-control border border-solid border-danger/50 bg-danger/10 p-4"
      role="status"
      aria-live="polite"
      aria-label="Songs that failed to import"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-sm font-semibold">
          {failures.length} {failures.length === 1 ? 'song was' : 'songs were'} not imported.
        </p>
        {onDismiss ? (
          <Button variant="quiet" onClick={onDismiss}>
            Dismiss
          </Button>
        ) : null}
      </div>
      <ul className="m-0 flex max-h-40 list-none flex-col gap-3 overflow-y-auto p-0">
        {failures.map((failure) => (
          <li className="flex flex-col text-sm" key={failure.videoId || failure.title}>
            <span className="font-semibold">{failure.title}</span>
            <span className="text-muted">{failure.reason}</span>
            {failure.url ? (
              <a
                className="self-start text-accent-strong underline"
                href={failure.url}
                target="_blank"
                rel="noreferrer noopener"
              >
                Open on YouTube
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
