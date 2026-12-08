import * as Dialog from '@radix-ui/react-dialog'
import { Button } from '@/components/legacy-button'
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
        className="lyrics-drawer"
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          document.getElementById('player-lyrics')?.focus()
        }}
      >
        <div className="lyrics-drawer-head">
          <div className="lyrics-drawer-titleblock">
            <p className="kicker">Lyrics</p>
            <Dialog.Title className="lyrics-drawer-title">
              {song?.title ?? 'No track playing'}
            </Dialog.Title>
            <p className="lyrics-drawer-sub">
              {song ? song.artist || 'Unknown artist' : 'Play a track to see its lyrics.'}
            </p>
          </div>
          <Dialog.Close asChild>
            <Button type="button" variant="ghost" aria-label="Close lyrics">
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
          <p className="lyrics-note">Play a track to open the lyrics.</p>
        )}
      </Dialog.Content>
    </Dialog.Root>
  )
}
