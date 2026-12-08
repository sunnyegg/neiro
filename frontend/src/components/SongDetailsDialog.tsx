import { useState } from 'react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EditMetadataDialog } from '@/components/EditMetadataDialog'
import { TrashIcon } from '@/components/Icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { FileButton } from '@/components/ui/file-button'
import { Input } from '@/components/ui/input'
import { useBlobUrl } from '@/lib/blobUrl'
import { thumbnailUrlFor } from '@/lib/ingest'
import { preferredSourceIndex } from '@/lib/song'
import type { Album, Artist, Song } from '@/types'

export type SongDetailsActions = {
  onAttachYoutube: (song: Song, url: string) => Promise<string | null>
  onAttachFile: (song: Song, file: File) => Promise<string | null>
  onPlay: (song: Song, sourceIndex: number) => void
  onUpdateMeta: (songId: string, patch: { title: string; artist: string; album: string }) => void
  onDeleteSongs: (songIds: string[]) => void
}

type SongDetailsDialogProps = SongDetailsActions & {
  song: Song
  artists: Artist[]
  albums: Album[]
  onClose: () => void
}

function SongArtwork({ song }: { song: Song }) {
  const url = useBlobUrl(song.artworkKey) ?? thumbnailUrlFor(song)
  const box = 'block size-24 shrink-0 border bg-surface'
  if (!url) return <span className={`${box} border-dashed border-rule`} aria-hidden="true" />
  return <img className={`${box} border-solid border-rule object-cover`} src={url} alt="" />
}

/** Everything about one song that is not playing it: metadata, sources, delete. */
export function SongDetailsDialog(props: SongDetailsDialogProps) {
  const { song } = props
  const [editingMeta, setEditingMeta] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(false)
  const [attachLink, setAttachLink] = useState('')
  const [attachBusy, setAttachBusy] = useState(false)
  const [attachError, setAttachError] = useState<string | null>(null)

  async function attachLinkSource() {
    setAttachBusy(true)
    setAttachError(null)
    const error = await props.onAttachYoutube(song, attachLink)
    setAttachBusy(false)
    if (error) setAttachError(error)
    else setAttachLink('')
  }

  async function attachFileSource(files: File[]) {
    if (files.length === 0) return
    setAttachBusy(true)
    setAttachError(null)
    const error = await props.onAttachFile(song, files[0])
    setAttachBusy(false)
    if (error) setAttachError(error)
  }

  function saveMeta(patch: { title: string; artist: string; album: string }) {
    props.onUpdateMeta(song.id, patch)
    setEditingMeta(false)
  }

  return (
    <Dialog
      title={song.title}
      description={`${song.artist || 'Unknown artist'}${song.album ? `, ${song.album}` : ''}`}
      size="md"
      media={<SongArtwork song={song} />}
      onClose={props.onClose}
      footer={
        <>
          <Button variant="quiet" className="mr-auto" onClick={() => setPendingDelete(true)}>
            <TrashIcon size={14} aria-hidden="true" /> Delete song
          </Button>
          <Button onClick={props.onClose}>Close</Button>
        </>
      }
    >
      <div className="flex gap-2">
        <Button
          variant="primary"
          onClick={() => props.onPlay(song, preferredSourceIndex(song))}
          disabled={song.sources.length === 0}
        >
          Play
        </Button>
        <Button onClick={() => setEditingMeta(true)}>Edit metadata</Button>
      </div>

      <ul className="m-0 list-none border-0 border-t border-solid border-rule p-0">
        {song.sources.map((source, index) => (
          <li
            className="flex items-center justify-between gap-3 border-0 border-b border-solid border-rule py-2.5"
            key={source.type === 'youtube' ? source.videoId + index : source.blobKey}
          >
            <Badge tone={source.type === 'file' ? 'accent' : 'neutral'} className="min-w-0 truncate">
              {source.type === 'youtube' ? 'YouTube' : `File: ${source.fileName}`}
            </Badge>
            <Button onClick={() => props.onPlay(song, index)}>Play this source</Button>
          </li>
        ))}
      </ul>
      {song.sources.length === 0 ? (
        <p className="m-0 text-sm text-muted">No sources yet. Add a link or a file.</p>
      ) : null}

      <div className="flex flex-col gap-2">
        <p className="m-0 text-sm text-muted">Add another source for this song:</p>
        <div className="flex gap-2 max-sm:flex-wrap">
          <Input
            value={attachLink}
            onChange={(event) => setAttachLink(event.target.value)}
            placeholder="YouTube link"
            aria-label="Additional YouTube link"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && attachLink.trim() && !attachBusy) {
                void attachLinkSource()
              }
            }}
          />
          <Button
            size="lg"
            onClick={() => void attachLinkSource()}
            disabled={!attachLink.trim() || attachBusy}
          >
            Attach
          </Button>
          <FileButton
            label="Audio file"
            accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav,.flac"
            size="lg"
            onFiles={(files) => void attachFileSource(files)}
          >
            Audio file
          </FileButton>
        </div>
        {attachError ? <p className="m-0 text-sm text-danger">{attachError}</p> : null}
      </div>

      {editingMeta ? (
        <EditMetadataDialog
          song={song}
          artists={props.artists}
          albums={props.albums}
          onClose={() => setEditingMeta(false)}
          onSave={saveMeta}
        />
      ) : null}

      <ConfirmDialog
        open={pendingDelete}
        title="Delete this song?"
        description={`“${song.title}” will be removed from your library and every playlist.`}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(false)}
        onConfirm={() => {
          setPendingDelete(false)
          props.onDeleteSongs([song.id])
        }}
      />
    </Dialog>
  )
}
