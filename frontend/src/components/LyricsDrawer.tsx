import * as Dialog from '@radix-ui/react-dialog'
import { Button } from '@/components/ui/button'
import { CloseIcon } from '@/components/Icons'
import { LyricsPanel, type LyricsLookup } from '@/components/LyricsPanel'
import type { Lyrics, Song } from '@/types'

type LyricsDrawerProps = {
  open: boolean
  song: Song | null
  lyrics: Lyrics | undefined
  lookup: LyricsLookup
  currentTimeMs: number
  syncEnabled: boolean
  onClose: () => void
  onFetch: () => void
  onSave: (text: string) => void
  onUpload: (file: File) => void
  onRemove: () => void
}

/** Panel lirik yang menempel di atas deck, bisa dibuka dari layar mana pun. */
export function LyricsDrawer({
  open,
  song,
  lyrics,
  lookup,
  currentTimeMs,
  syncEnabled,
  onClose,
  onFetch,
  onSave,
  onUpload,
  onRemove,
}: LyricsDrawerProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      modal={false}
    >
      <Dialog.Content
        className="fixed top-0 right-0 bottom-deck z-25 flex w-100 max-w-full flex-col gap-4 overflow-y-auto overscroll-contain border-0 border-l border-solid border-rule-strong bg-surface p-6 motion-safe:animate-drawer max-lg:w-full max-lg:border-l-0 max-sm:p-4"
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          document.getElementById('player-lyrics')?.focus()
        }}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-0 border-b border-solid border-rule pb-3">
          <div className="min-w-0">
            <p className="m-0 mb-2 font-mono text-xs tracking-wide text-lilac uppercase">Lyrics</p>
            <Dialog.Title className="m-0 text-lg leading-tight font-semibold tracking-tight wrap-anywhere">
              {song?.title ?? 'No track playing'}
            </Dialog.Title>
            <p className="m-0 mt-1 font-mono text-xs text-muted wrap-anywhere">
              {song ? song.artist || 'Unknown artist' : 'Play a track to see its lyrics.'}
            </p>
          </div>
          <Dialog.Close asChild>
            <Button variant="subtle" size="icon" aria-label="Close lyrics">
              <CloseIcon size={16} aria-hidden="true" />
            </Button>
          </Dialog.Close>
        </div>

        <Dialog.Description className="sr-only">
          Lyrics and controls for the current track.
        </Dialog.Description>

        {song ? (
          <LyricsPanel
            key={song.id}
            lyrics={lyrics}
            lookup={lookup}
            currentTimeMs={currentTimeMs}
            syncEnabled={syncEnabled}
            onFetch={onFetch}
            onSave={onSave}
            onUpload={onUpload}
            onRemove={onRemove}
          />
        ) : (
          <p className="m-0 text-sm text-muted">Play a track to open the lyrics.</p>
        )}
      </Dialog.Content>
    </Dialog.Root>
  )
}
