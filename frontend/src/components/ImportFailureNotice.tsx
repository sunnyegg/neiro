import { Button } from '@/components/legacy-button'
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
      className="import-failures"
      role="status"
      aria-live="polite"
      aria-label="Songs that failed to import"
    >
      <div className="import-failures-head">
        <p>
          {failures.length} {failures.length === 1 ? 'song was' : 'songs were'} not imported.
        </p>
        {onDismiss ? (
          <Button type="button" variant="text" onClick={onDismiss}>
            Dismiss
          </Button>
        ) : null}
      </div>
      <ul>
        {failures.map((failure) => (
          <li key={failure.videoId || failure.title}>
            <span className="import-failure-title">{failure.title}</span>
            <small>{failure.reason}</small>
            {failure.url ? (
              <a href={failure.url} target="_blank" rel="noreferrer noopener">
                Open on YouTube
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
