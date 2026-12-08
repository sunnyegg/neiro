import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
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
    <Dialog
      title="Edit metadata"
      description="Update the title, artist, and album for this song."
      size="md"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="edit-metadata" variant="primary">
            Save
          </Button>
        </>
      }
    >
      <form
        id="edit-metadata"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          onSave({
            title: title.trim().slice(0, 200) || song.title,
            artist: artist.trim().slice(0, 120),
            album: album.trim().slice(0, 120),
          })
        }}
      >
        <Field label="Title">
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={200}
            autoFocus
          />
        </Field>

        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <Field label="Artist">
            <Input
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
          </Field>
          <Field label="Album">
            <Input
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
          </Field>
        </div>
      </form>
    </Dialog>
  )
}
