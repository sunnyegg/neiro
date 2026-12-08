import * as Dialog from '@radix-ui/react-dialog'
import { useState } from 'react'
import { Button } from '@/components/legacy-button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EditMetadataDialog } from '@/components/EditMetadataDialog'
import { TrashIcon } from '@/components/Icons'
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
  const blobUrl = useBlobUrl(song.artworkKey)
  const thumb = thumbnailUrlFor(song)
  const url = blobUrl ?? thumb
  if (!url) return <span className="song-art song-art-empty" aria-hidden="true" />
  return <img className="song-art" src={url} alt="" loading="lazy" />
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
    <Dialog.Root
      open
      onOpenChange={(next) => {
        if (!next) props.onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="confirm-overlay" />
        <Dialog.Content className="confirm-dialog song-dialog">
          <div className="song-dialog-head">
            <SongArtwork song={song} />
            <div className="detail-title">
              <Dialog.Title asChild>
                <h2>{song.title}</h2>
              </Dialog.Title>
              <Dialog.Description asChild>
                <p>
                  {song.artist || 'Unknown artist'}
                  {song.album ? `, ${song.album}` : ''}
                </p>
              </Dialog.Description>
            </div>
          </div>

          <div className="detail-actions">
            <Button
              type="button"
              variant="primary"
              onClick={() => props.onPlay(song, preferredSourceIndex(song))}
              disabled={song.sources.length === 0}
            >
              Play
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditingMeta(true)}>
              Edit metadata
            </Button>
          </div>

          <div className="detail-sources">
            {song.sources.map((source, index) => (
              <div
                className="source-row"
                key={source.type === 'youtube' ? source.videoId + index : source.blobKey}
              >
                <span className={`source-badge source-${source.type}`}>
                  {source.type === 'youtube' ? 'YouTube' : `File: ${source.fileName}`}
                </span>
                <Button type="button" variant="secondary" onClick={() => props.onPlay(song, index)}>
                  Play this source
                </Button>
              </div>
            ))}
            {song.sources.length === 0 ? (
              <p className="lyrics-note">No sources yet. Add a link or a file.</p>
            ) : null}
          </div>

          <div className="attach-source">
            <p className="lyrics-note">Add another source for this song:</p>
            <div className="row">
              <input
                className="input"
                value={attachLink}
                onChange={(event) => setAttachLink(event.target.value)}
                placeholder="YouTube link"
                aria-label="Additional YouTube link"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && attachLink.trim() && !attachBusy) void attachLinkSource()
                }}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => void attachLinkSource()}
                disabled={!attachLink.trim() || attachBusy}
              >
                Attach
              </Button>
              <label className="secondary-button file-button">
                Audio file
                <input
                  type="file"
                  accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav,.flac"
                  onChange={(event) => {
                    void attachFileSource(Array.from(event.target.files ?? []))
                    event.target.value = ''
                  }}
                />
              </label>
            </div>
            {attachError ? <p className="form-error">{attachError}</p> : null}
          </div>

          <div className="detail-meta">
            <div className="row">
              <Button type="button" variant="quiet" onClick={() => setPendingDelete(true)}>
                <TrashIcon size={14} aria-hidden="true" /> Delete song
              </Button>
            </div>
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

          <div className="confirm-actions">
            <Button type="button" variant="secondary" onClick={props.onClose}>
              Close
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
