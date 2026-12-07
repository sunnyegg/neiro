import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import {
  ChevronDownIcon,
  DownIcon,
  PencilIcon,
  PlayIcon,
  TrashIcon,
  UpIcon,
} from '@/components/Icons'
import { formatTime } from '@/lib/format'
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
      <div className="playlist-screen">
        <header className="screen-head">
          <div>
            <p className="kicker">Playlists</p>
            <h1>Playlists</h1>
          </div>
        </header>
        <p className="lyrics-note">Loading playlists…</p>
      </div>
    )
  }

  const entrySongs = (selectedPlaylist?.entries ?? [])
    .map((entry) => ({ entry, song: songs.find((song) => song.id === entry.songId) }))
    .filter((item): item is { entry: PlaylistEntry; song: Song } => Boolean(item.song))

  const editingEntries = selectedPlaylist?.id === editingPlaylistId

  return (
    <div className="playlist-screen">
      <header className="screen-head">
        <div>
          <p className="kicker">Playlists</p>
          <h1>Playlists</h1>
          <p className="screen-sub">
            {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'} built from your
            library.
          </p>
        </div>
      </header>

      <div className={`playlist-layout${selectedPlaylist ? ' has-detail' : ''}`}>
        <section className="stack" aria-label="Playlist list">
          <div className="intake">
            <div className="row">
              <input
                className="input"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="New playlist name"
                aria-label="New playlist name"
                maxLength={80}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && newName.trim()) {
                    props.onCreate(newName.trim().slice(0, 80))
                    setNewName('')
                  }
                }}
              />
              <Button
                type="button"
                variant="primary"
                disabled={!newName.trim()}
                onClick={() => {
                  props.onCreate(newName.trim().slice(0, 80))
                  setNewName('')
                }}
              >
                Create
              </Button>
            </div>
          </div>

          {playlists.length === 0 ? (
            <EmptyState
              title="No playlists yet"
              description="Create your first playlist above, then fill it with songs from your library."
            />
          ) : (
            <div className="playlist-list">
              {playlists.map((playlist) => (
                <div
                  className={`playlist-card${selectedPlaylist?.id === playlist.id ? ' is-active' : ''}`}
                  key={playlist.id}
                >
                  <button
                    type="button"
                    className="playlist-open"
                    onClick={() => props.onSelect(playlist.id)}
                  >
                    <span className="song-title">{playlist.name}</span>
                    <span className="song-sub">
                      {playlist.entries.length} {playlist.entries.length === 1 ? 'song' : 'songs'}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {selectedPlaylist ? (
          <section className="detail" aria-label={`Playlist ${selectedPlaylist.name}`}>
            <div className="detail-title">
              {renaming ? (
                <div className="row">
                  <input
                    className="input"
                    value={renameDraft}
                    onChange={(event) => setRenameDraft(event.target.value)}
                    maxLength={80}
                    aria-label="Playlist name"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      if (renameDraft.trim())
                        props.onRename(selectedPlaylist.id, renameDraft.trim().slice(0, 80))
                      setRenaming(false)
                    }}
                  >
                    Save
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setRenaming(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <>
                  <h2>{selectedPlaylist.name}</h2>
                  <p>
                    {selectedPlaylist.entries.length}{' '}
                    {selectedPlaylist.entries.length === 1 ? 'song' : 'songs'}
                  </p>
                </>
              )}
            </div>

            <div className="detail-actions">
              <Button
                type="button"
                variant="primary"
                onClick={() =>
                  props.onPlayQueue(
                    selectedPlaylist.entries.map((entry) => entry.songId),
                    0,
                  )
                }
                disabled={entrySongs.length === 0}
              >
                <PlayIcon size={14} aria-hidden="true" /> Play all
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="icon-button"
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
                type="button"
                variant={editingEntries ? 'primary' : 'secondary'}
                onClick={() => setEditingPlaylistId(editingEntries ? null : selectedPlaylist.id)}
                aria-pressed={editingEntries}
                disabled={entrySongs.length === 0}
              >
                {editingEntries ? 'Done' : 'Reorder'}
              </Button>
              <Button
                type="button"
                variant="quiet"
                className="icon-button playlist-delete"
                onClick={() => setPendingDelete(true)}
                aria-label="Delete playlist"
                title="Delete"
              >
                <TrashIcon size={16} aria-hidden="true" />
              </Button>
            </div>

            <div className="row">
              <div className="playlist-select-wrap">
                <select
                  className="input"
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
                </select>
                <ChevronDownIcon className="playlist-select-chevron" size={16} aria-hidden="true" />
              </div>
              <Button
                type="button"
                variant="secondary"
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
              <ol className="entry-list">
                {entrySongs.map(({ entry, song }, index) => (
                  <li
                    className={`entry-row${activeSongId === song.id ? ' is-playing' : ''}${editingEntries ? ' is-editing' : ''}`}
                    key={entry.entryId}
                    aria-current={activeSongId === song.id ? 'true' : undefined}
                  >
                    <span className="entry-index">{index + 1}</span>
                    {activeSongId === song.id ? <span className="sr-only">Now playing</span> : null}
                    <button
                      type="button"
                      className="song-main entry-main"
                      onClick={() =>
                        props.onPlayQueue(
                          selectedPlaylist.entries.map((item) => item.songId),
                          index,
                        )
                      }
                      aria-label={`Play ${song.title}`}
                    >
                      <span className="song-text">
                        <span className="song-title">{song.title}</span>
                        <span className="song-sub">{song.artist || 'Unknown artist'}</span>
                      </span>
                    </button>
                    <span className="song-duration">
                      {song.durationSec > 0 ? formatTime(song.durationSec) : '—'}
                    </span>
                    {editingEntries ? (
                      <span className="entry-actions row">
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => props.onMoveEntry(selectedPlaylist.id, entry.entryId, -1)}
                          disabled={index === 0}
                          aria-label={`Move up ${song.title}`}
                        >
                          <UpIcon size={16} aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => props.onMoveEntry(selectedPlaylist.id, entry.entryId, 1)}
                          disabled={index === entrySongs.length - 1}
                          aria-label={`Move down ${song.title}`}
                        >
                          <DownIcon size={16} aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => props.onRemoveEntry(selectedPlaylist.id, entry.entryId)}
                          aria-label={`Remove ${song.title}`}
                        >
                          <TrashIcon size={16} aria-hidden="true" />
                        </Button>
                      </span>
                    ) : null}
                  </li>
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
        ) : playlists.length > 0 ? (
          <aside className="detail-placeholder">
            <p>Select a playlist to manage it.</p>
          </aside>
        ) : null}
      </div>
    </div>
  )
}
