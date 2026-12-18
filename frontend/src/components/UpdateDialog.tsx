import { LoaderIcon } from '@/components/Icons'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { isBusy, releaseChanges, type UpdateStatus } from '@/lib/update'

type UpdateDialogProps = {
  status: UpdateStatus
  onClose: () => void
  onInstall: () => void
  onRestart: () => void
  onOpenPage: () => void
}

function progress(status: UpdateStatus): string | null {
  if (status.state === 'downloading') return `Downloading… ${status.percent}%`
  if (status.state === 'installing') return 'Installing. Your system may ask for your password.'
  if (status.state === 'installed') return 'Installed. Restart Neiro to use it.'
  return null
}

/** What a new release changes, and the one next step towards having it. */
export function UpdateDialog({
  status,
  onClose,
  onInstall,
  onRestart,
  onOpenPage,
}: UpdateDialogProps) {
  const changes = releaseChanges(status.notes ?? '')
  const busy = isBusy(status.state)
  const message = progress(status)

  let action
  if (status.state === 'installed') {
    action = (
      <Button variant="primary" onClick={onRestart}>
        Restart now
      </Button>
    )
  } else if (!status.canInstall) {
    action = (
      <Button variant="primary" onClick={onOpenPage}>
        Open download page
      </Button>
    )
  } else {
    action = (
      <Button variant="primary" onClick={onInstall} disabled={busy} aria-busy={busy}>
        {busy ? <LoaderIcon size={14} className="animate-spin" aria-hidden="true" /> : null}
        {status.state === 'failed' ? 'Try again' : 'Update'}
      </Button>
    )
  }

  return (
    <Dialog
      title={`Neiro ${status.latest} is available`}
      description={`You have ${status.current}.`}
      size="md"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{busy ? 'Hide' : 'Later'}</Button>
          {action}
        </>
      }
    >
      {changes.length > 0 ? (
        <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-sm">
          {changes.map((change) => (
            <li key={change}>{change}</li>
          ))}
        </ul>
      ) : null}
      {message ? (
        <p role="status" className="m-0 text-sm text-muted tabular-nums">
          {message}
        </p>
      ) : null}
      {status.state === 'failed' ? (
        <p role="alert" className="m-0 text-sm text-danger wrap-anywhere">
          {status.error}
        </p>
      ) : null}
    </Dialog>
  )
}
