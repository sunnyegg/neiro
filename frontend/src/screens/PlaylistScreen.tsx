import { useState } from 'react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { DownIcon, PencilIcon, PlayIcon, TrashIcon, UpIcon } from '@/components/Icons'
import { SongRow } from '@/components/SongRow'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ListItem } from '@/components/ui/list-item'
import { MasterDetail } from '@/components/ui/master-detail'
import { PageHeader } from '@/components/ui/page-header'
import { Select } from '@/components/ui/select'
import type { LoadStatus, Playlist, PlaylistEntry, Song } from '@/types'

type PlaylistScreenProps = {
  playlists: Playlist[]
  songs: Song[]
  status: LoadStatus
  selectedPlaylist: Playlist | null
  activeSongId: string | null
  onCreate: (name: string) => void
  onRename: (playlistId: string, name: string) => void
  onDelete: (playlistId: string) => void
  onSelect: (playlistId: string) => void
  onAddSong: (playlistId: string, songId: string) => void
  onMoveEntry: (playlistId: string, entryId: string, delta: number) => void
  onRemoveEntry: (playlistId: string, entryId: string) => void
  onPlayQueue: (songIds: string[], startIndex: number) => void
}

export function PlaylistScreen(props: PlaylistScreenProps) {
  const { playlists, songs, status, selectedPlaylist, activeSongId } = props
  const [newName, setNewName] = useState('')
  const [songToAdd, setSongToAdd] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [renameDraft, setRenameDraft] = useState('')
  const [pendingDelete, setPendingDelete] = useState(false)
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null)

  if (status === 'loading') {
    return (
      <div>
        <PageHeader title="Playlists" />
        <p className="m-0 text-sm text-muted">Loading playlists…</p>
      </div>
    )
  }

  const entrySongs = (selectedPlaylist?.entries ?? [])
    .map((entry) => ({ entry, song: songs.find((song) => song.id === entry.songId) }))
    .filter((item): item is { entry: PlaylistEntry; song: Song } => Boolean(item.song))

  const editingEntries = selectedPlaylist?.id === editingPlaylistId
  const countLabel = (count: number) => `${count} ${count === 1 ? 'song' : 'songs'}`

  function create() {
    if (!newName.trim()) return
    props.onCreate(newName.trim().slice(0, 80))
    setNewName('')
  }

  function playFrom(index: number) {
    if (!selectedPlaylist) return
    props.onPlayQueue(
      selectedPlaylist.entries.map((entry) => entry.songId),
      index,
    )
  }

  const list = (
    <section className="flex flex-col gap-4" aria-label="Playlist list">
      <div className="flex gap-2">
        <Input
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="New playlist name"
          aria-label="New playlist name"
          maxLength={80}
          onKeyDown={(event) => {
            if (event.key === 'Enter') create()
          }}
        />
        <Button size="lg" disabled={!newName.trim()} onClick={create}>
          Create
        </Button>
      </div>

      {playlists.length === 0 ? (
        <EmptyState
          title="No playlists yet"
          description="Create your first playlist above, then fill it with songs from your library."
        />
      ) : (
        <ul className="m-0 list-none border-0 border-t border-solid border-rule p-0">
          {playlists.map((playlist) => (
            <ListItem
              key={playlist.id}
              title={playlist.name}
              meta={countLabel(playlist.entries.length)}
              active={selectedPlaylist?.id === playlist.id}
              onClick={() => props.onSelect(playlist.id)}
            />
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <div>
      <PageHeader
        title="Playlists"
        meta={`${playlists.length} ${playlists.length === 1 ? 'playlist' : 'playlists'}`}
      />

      <MasterDetail
        list={list}
        placeholder={playlists.length > 0 ? 'Select a playlist to manage it.' : undefined}
      >
        {selectedPlaylist ? (
          <section className="flex flex-col gap-4" aria-label={`Playlist ${selectedPlaylist.name}`}>
            {renaming ? (
              <div className="flex gap-2">
                <Input
                  value={renameDraft}
                  onChange={(event) => setRenameDraft(event.target.value)}
                  maxLength={80}
                  aria-label="Playlist name"
                />
                <Button
                  size="lg"
                  onClick={() => {
                    if (renameDraft.trim())
                      props.onRename(selectedPlaylist.id, renameDraft.trim().slice(0, 80))
                    setRenaming(false)
                  }}
                >
                  Save
                </Button>
                <Button size="lg" variant="quiet" onClick={() => setRenaming(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <h2 className="m-0 text-xl leading-tight font-semibold tracking-tight wrap-anywhere">
                  {selectedPlaylist.name}
                </h2>
                <p className="m-0 font-mono text-xs text-muted">
                  {countLabel(selectedPlaylist.entries.length)}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => playFrom(0)} disabled={entrySongs.length === 0}>
                <PlayIcon size={14} aria-hidden="true" /> Play all
              </Button>
              <Button
                size="icon"
                onClick={() => {
                  setRenameDraft(selectedPlaylist.name)
                  setRenaming(true)
                }}
                aria-label="Rename playlist"
                title="Rename"
              >
                <PencilIcon size={16} aria-hidden="true" />
              </Button>
              <Button
                onClick={() => setEditingPlaylistId(editingEntries ? null : selectedPlaylist.id)}
                aria-pressed={editingEntries}
                disabled={entrySongs.length === 0}
              >
                {editingEntries ? 'Done' : 'Reorder'}
              </Button>
              <Button
                variant="quiet"
                size="icon"
                className="ml-auto"
                onClick={() => setPendingDelete(true)}
                aria-label="Delete playlist"
                title="Delete"
              >
                <TrashIcon size={16} aria-hidden="true" />
              </Button>
            </div>

            <div className="flex gap-2">
              <Select
                className="flex-1"
                selectSize="lg"
                value={songToAdd}
                onChange={(event) => setSongToAdd(event.target.value)}
                aria-label="Pick a song to add"
              >
                <option value="">Add a song from your library…</option>
                {songs.map((song) => (
                  <option key={song.id} value={song.id}>
                    {song.title}
                    {song.artist ? ` · ${song.artist}` : ''}
                  </option>
                ))}
              </Select>
              <Button
                size="lg"
                disabled={!songToAdd}
                onClick={() => {
                  if (songToAdd) props.onAddSong(selectedPlaylist.id, songToAdd)
                  setSongToAdd('')
                }}
              >
                Add
              </Button>
            </div>

            {entrySongs.length === 0 ? (
              <EmptyState
                title="This playlist is empty"
                description="Pick a song from your library above to fill it."
              />
            ) : (
              <ol className="m-0 list-none border-0 border-t border-solid border-rule p-0">
                {entrySongs.map(({ entry, song }, index) => (
                  <SongRow
                    key={entry.entryId}
                    song={song}
                    number={index + 1}
                    showAlbum={false}
                    active={activeSongId === song.id}
                    onPlay={() => playFrom(index)}
                    actions={
                      editingEntries ? (
                        <span className="flex shrink-0 gap-1">
                          <Button
                            variant="subtle"
                            size="icon"
                            onClick={() => props.onMoveEntry(selectedPlaylist.id, entry.entryId, -1)}
                            disabled={index === 0}
                            aria-label={`Move up ${song.title}`}
                          >
                            <UpIcon size={16} aria-hidden="true" />
                          </Button>
                          <Button
                            variant="subtle"
                            size="icon"
                            onClick={() => props.onMoveEntry(selectedPlaylist.id, entry.entryId, 1)}
                            disabled={index === entrySongs.length - 1}
                            aria-label={`Move down ${song.title}`}
                          >
                            <DownIcon size={16} aria-hidden="true" />
                          </Button>
                          <Button
                            variant="subtle"
                            size="icon"
                            onClick={() => props.onRemoveEntry(selectedPlaylist.id, entry.entryId)}
                            aria-label={`Remove ${song.title}`}
                          >
                            <TrashIcon size={16} aria-hidden="true" />
                          </Button>
                        </span>
                      ) : null
                    }
                  />
                ))}
              </ol>
            )}

            <ConfirmDialog
              open={pendingDelete}
              title="Delete this playlist?"
              description={`“${selectedPlaylist.name}” will be deleted. Songs in your library stay.`}
              confirmLabel="Delete"
              onCancel={() => setPendingDelete(false)}
              onConfirm={() => {
                setPendingDelete(false)
                props.onDelete(selectedPlaylist.id)
              }}
            />
          </section>
        ) : null}
      </MasterDetail>
    </div>
  )
}
