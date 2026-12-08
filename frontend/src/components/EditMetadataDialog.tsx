import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Button } from '@/components/legacy-button'
import { normalizeName } from '@/lib/catalog'
import type { Album, Artist, Song } from '@/types'

type EditMetadataDialogProps = {
  song: Song
  artists: Artist[]
  albums: Album[]
  onClose: () => void
  onSave: (patch: { title: string; artist: string; album: string }) => void
}

export function EditMetadataDialog({
  song,
  artists,
  albums,
  onClose,
  onSave,
}: EditMetadataDialogProps) {
  const [title, setTitle] = useState(song.title)
  const [artist, setArtist] = useState(song.artist)
  const [album, setAlbum] = useState(song.album)

  const matchedArtist = artists.find((item) => item.nameKey === normalizeName(artist))
  const albumOptions = matchedArtist
    ? albums.filter((item) => item.artistId === matchedArtist.id)
    : albums

  return (
    <Dialog.Root
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="confirm-overlay" />
        <Dialog.Content
          className="confirm-dialog edit-dialog"
          aria-describedby="edit-metadata-description"
        >
          <Dialog.Title className="confirm-title">Edit metadata</Dialog.Title>
          <Dialog.Description className="confirm-description" id="edit-metadata-description">
            Update the title, artist, and album for this song.
          </Dialog.Description>

          <form
            className="edit-form"
            onSubmit={(event) => {
              event.preventDefault()
              onSave({
                title: title.trim().slice(0, 200) || song.title,
                artist: artist.trim().slice(0, 120),
                album: album.trim().slice(0, 120),
              })
            }}
          >
            <label className="field">
              <span>Title</span>
              <input
                className="input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                autoFocus
              />
            </label>

            <div className="meta-grid">
              <label className="field">
                <span>Artist</span>
                <input
                  className="input"
                  value={artist}
                  onChange={(event) => setArtist(event.target.value)}
                  maxLength={120}
                  list="metadata-artists"
                />
                <datalist id="metadata-artists">
                  {artists.map((item) => (
                    <option key={item.id} value={item.name} />
                  ))}
                </datalist>
              </label>
              <label className="field">
                <span>Album</span>
                <input
                  className="input"
                  value={album}
                  onChange={(event) => setAlbum(event.target.value)}
                  maxLength={120}
                  list="metadata-albums"
                />
                <datalist id="metadata-albums">
                  {albumOptions.map((item) => (
                    <option key={item.id} value={item.title} />
                  ))}
                </datalist>
              </label>
            </div>

            <div className="confirm-actions">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
