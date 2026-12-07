import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { PencilIcon, PlayIcon, TrashIcon } from '@/components/Icons'
import { formatTime } from '@/lib/format'
import { preferredSourceIndex } from '@/lib/song'
import type { Album, Artist, LoadStatus, Song } from '@/types'

type ArtistsScreenProps = {
  artists: Artist[]
  albums: Album[]
  songs: Song[]
  status: LoadStatus
  onRenameArtist: (artistId: string, name: string) => string | null
  onMergeArtists: (sourceId: string, targetId: string) => string | null
  onDeleteArtist: (artistId: string) => string | null
  onRenameAlbum: (albumId: string, title: string) => string | null
  onPlay: (song: Song, sourceIndex: number) => void
}

function ArtistTrack({
  song,
  caption,
  onPlay,
}: {
  song: Song
  caption?: string
  onPlay: (song: Song, sourceIndex: number) => void
}) {
  return (
    <div className="artist-track">
      <span className="artist-track-text">
        <span className="song-title">{song.title}</span>
        {caption ? <span className="song-sub">{caption}</span> : null}
      </span>
      <span className="song-duration">
        {song.durationSec > 0 ? formatTime(song.durationSec) : '—'}
      </span>
      <Button
        type="button"
        variant="ghost"
        onClick={() => onPlay(song, preferredSourceIndex(song))}
        disabled={song.sources.length === 0}
        aria-label={`Play ${song.title}`}
      >
        <PlayIcon size={16} aria-hidden="true" />
      </Button>
    </div>
  )
}

type ArtistDetailProps = {
  artist: Artist
  artists: Artist[]
  albums: Album[]
  songs: Song[]
  onRename: (artistId: string, name: string) => string | null
  onMerge: (sourceId: string, targetId: string) => string | null
  onDelete: (artistId: string) => string | null
  onRenameAlbum: (albumId: string, title: string) => string | null
  onPlay: (song: Song, sourceIndex: number) => void
  onMerged: (artistId: string) => void
  onDeleted: () => void
}

function ArtistDetail({
  artist,
  artists,
  albums,
  songs,
  onRename,
  onMerge,
  onDelete,
  onRenameAlbum,
  onPlay,
  onMerged,
  onDeleted,
}: ArtistDetailProps) {
  const [renaming, setRenaming] = useState(false)
  const [nameDraft, setNameDraft] = useState(artist.name)
  const [nameError, setNameError] = useState<string | null>(null)
  const [mergeOpen, setMergeOpen] = useState(false)
  const [mergeTargetId, setMergeTargetId] = useState('')
  const [mergeError, setMergeError] = useState<string | null>(null)
  const [pendingMerge, setPendingMerge] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null)
  const [albumDraft, setAlbumDraft] = useState('')
  const [albumError, setAlbumError] = useState<string | null>(null)

  const artistSongs = songs.filter((song) => song.artistId === artist.id)
  const artistAlbums = albums
    .filter((album) => album.artistId === artist.id)
    .sort((a, b) => a.title.localeCompare(b.title))
  const albumIds = new Set(artistAlbums.map((album) => album.id))
  const unassigned = artistSongs
    .filter((song) => !song.albumId || !albumIds.has(song.albumId))
    .sort((a, b) => a.createdAt - b.createdAt)
  const otherArtists = artists.filter((item) => item.id !== artist.id)
  const mergeTarget = otherArtists.find((item) => item.id === mergeTargetId) ?? null

  function submitRename() {
    const error = onRename(artist.id, nameDraft)
    if (error) {
      setNameError(error)
      return
    }
    setNameError(null)
    setRenaming(false)
  }

  function submitMerge() {
    if (!mergeTarget) return
    const error = onMerge(artist.id, mergeTarget.id)
    setPendingMerge(false)
    if (error) {
      setMergeError(error)
      return
    }
    setMergeOpen(false)
    setMergeTargetId('')
    onMerged(mergeTarget.id)
  }

  function submitAlbumRename() {
    if (!editingAlbumId) return
    const error = onRenameAlbum(editingAlbumId, albumDraft)
    if (error) {
      setAlbumError(error)
      return
    }
    setAlbumError(null)
    setEditingAlbumId(null)
  }

  function submitDelete() {
    const error = onDelete(artist.id)
    setPendingDelete(false)
    if (error) {
      setDeleteError(error)
      return
    }
    onDeleted()
  }

  return (
    <section className="artist-detail" aria-label={`Artist ${artist.name}`}>
      <div className="detail-title">
        {renaming ? (
          <div className="stack">
            <input
              className="input"
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
              aria-label="Artist name"
              maxLength={120}
            />
            <div className="row">
              <Button type="button" variant="primary" onClick={submitRename}>
                Save
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setRenaming(false)
                  setNameError(null)
                  setNameDraft(artist.name)
                }}
              >
                Cancel
              </Button>
            </div>
            {nameError ? <p className="form-error">{nameError}</p> : null}
          </div>
        ) : (
          <>
            <h2>{artist.name}</h2>
            <p>
              {artistSongs.length} {artistSongs.length === 1 ? 'song' : 'songs'} ·{' '}
              {artistAlbums.length} {artistAlbums.length === 1 ? 'album' : 'albums'}
            </p>
          </>
        )}
      </div>

      <div className="detail-actions">
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setNameDraft(artist.name)
            setNameError(null)
            setRenaming(true)
          }}
        >
          Rename
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setMergeError(null)
            setMergeOpen((previous) => !previous)
          }}
          aria-pressed={mergeOpen}
          disabled={otherArtists.length === 0}
        >
          Merge
        </Button>
        <Button
          type="button"
          variant="quiet"
          onClick={() => {
            setDeleteError(null)
            setPendingDelete(true)
          }}
          disabled={artistSongs.length > 0}
          title={artistSongs.length > 0 ? 'Move or merge its songs first' : 'Delete artist'}
        >
          <TrashIcon size={14} aria-hidden="true" /> Delete
        </Button>
      </div>

      {mergeOpen ? (
        <div className="stack merge-form">
          <p className="lyrics-note">
            Move every song and album from {artist.name} into another artist. The source entry is
            removed.
          </p>
          <select
            className="input"
            value={mergeTargetId}
            onChange={(event) => setMergeTargetId(event.target.value)}
            aria-label="Merge target artist"
          >
            <option value="">Merge into…</option>
            {otherArtists.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <div className="row">
            <Button
              type="button"
              variant="primary"
              disabled={!mergeTargetId}
              onClick={() => {
                setMergeError(null)
                setPendingMerge(true)
              }}
            >
              Merge
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setMergeOpen(false)
                setMergeError(null)
                setMergeTargetId('')
              }}
            >
              Cancel
            </Button>
          </div>
          {mergeError ? <p className="form-error">{mergeError}</p> : null}
        </div>
      ) : null}

      {deleteError ? <p className="form-error">{deleteError}</p> : null}
      {albumError ? <p className="form-error">{albumError}</p> : null}

      {artistSongs.length === 0 ? (
        <EmptyState
          title="No songs"
          description="This artist has no songs. Delete it or merge it into another artist."
        />
      ) : (
        <div className="album-groups">
          {artistAlbums.map((album) => {
            const tracks = artistSongs
              .filter((song) => song.albumId === album.id)
              .sort((a, b) => a.createdAt - b.createdAt)
            return (
              <section className="album-group" key={album.id}>
                <div className="album-head">
                  {editingAlbumId === album.id ? (
                    <div className="row album-rename">
                      <input
                        className="input"
                        value={albumDraft}
                        onChange={(event) => setAlbumDraft(event.target.value)}
                        aria-label={`Rename album ${album.title}`}
                        maxLength={120}
                      />
                      <Button type="button" variant="primary" onClick={submitAlbumRename}>
                        Save
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setEditingAlbumId(null)
                          setAlbumError(null)
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="album-titleblock">
                        <span className="album-title">{album.title}</span>
                        <span className="album-meta">
                          {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={`Rename album ${album.title}`}
                        onClick={() => {
                          setEditingAlbumId(album.id)
                          setAlbumDraft(album.title)
                          setAlbumError(null)
                        }}
                      >
                        <PencilIcon size={14} aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </div>
                {tracks.map((song) => (
                  <ArtistTrack key={song.id} song={song} onPlay={onPlay} />
                ))}
              </section>
            )
          })}

          {unassigned.length > 0 ? (
            <section className="album-group">
              <div className="album-head">
                <div className="album-titleblock">
                  <span className="album-title">No album</span>
                  <span className="album-meta">
                    {unassigned.length} {unassigned.length === 1 ? 'song' : 'songs'}
                  </span>
                </div>
              </div>
              {unassigned.map((song) => (
                <ArtistTrack
                  key={song.id}
                  song={song}
                  caption={song.album || undefined}
                  onPlay={onPlay}
                />
              ))}
            </section>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={pendingMerge}
        title={`Merge ${artist.name} into ${mergeTarget?.name ?? 'another artist'}?`}
        description={`${artistSongs.length} songs and ${artistAlbums.length} albums will move to ${
          mergeTarget?.name ?? 'the target artist'
        }. ${artist.name} will be deleted.`}
        confirmLabel="Merge"
        onCancel={() => setPendingMerge(false)}
        onConfirm={submitMerge}
      />

      <ConfirmDialog
        open={pendingDelete}
        title="Delete this artist?"
        description={`“${artist.name}” has no songs. Its empty albums will be removed too.`}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(false)}
        onConfirm={submitDelete}
      />
    </section>
  )
}

export function ArtistsScreen({
  artists,
  albums,
  songs,
  status,
  onRenameArtist,
  onMergeArtists,
  onDeleteArtist,
  onRenameAlbum,
  onPlay,
}: ArtistsScreenProps) {
  const [selectedArtistId, setSelectedArtistId] = useState<string | null>(null)
  const sortedArtists = [...artists].sort((a, b) => a.name.localeCompare(b.name))
  const selectedArtist = artists.find((artist) => artist.id === selectedArtistId) ?? null

  const songCount = new Map<string, number>()
  for (const song of songs) {
    if (song.artistId) songCount.set(song.artistId, (songCount.get(song.artistId) ?? 0) + 1)
  }
  const albumCount = new Map<string, number>()
  for (const album of albums) {
    albumCount.set(album.artistId, (albumCount.get(album.artistId) ?? 0) + 1)
  }

  if (status === 'loading') {
    return (
      <div className="artists-screen">
        <header className="screen-head">
          <div>
            <p className="kicker">Artists</p>
            <h1>Artists</h1>
          </div>
        </header>
        <p className="lyrics-note">Loading artists…</p>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="artists-screen">
        <header className="screen-head">
          <div>
            <p className="kicker">Artists</p>
            <h1>Artists</h1>
          </div>
        </header>
        <EmptyState
          title="Could not open your library"
          description="Browser storage is unavailable. Reload the page; if it keeps failing, check site settings."
        />
      </div>
    )
  }

  return (
    <div className="artists-screen">
      <header className="screen-head">
        <div>
          <p className="kicker">Artists</p>
          <h1>Artists</h1>
          <p className="screen-sub">
            {artists.length} {artists.length === 1 ? 'artist' : 'artists'} · {albums.length}{' '}
            {albums.length === 1 ? 'album' : 'albums'} built from your songs.
          </p>
        </div>
      </header>

      <div className={`artists-layout${selectedArtist ? ' has-detail' : ''}`}>
        <section className="stack" aria-label="Artist list">
          {sortedArtists.length === 0 ? (
            <EmptyState
              title="No artists yet"
              description="Add or import songs to build the artist catalogue."
            />
          ) : (
            <div className="artist-list">
              {sortedArtists.map((artist) => (
                <div
                  className={`artist-card${selectedArtist?.id === artist.id ? ' is-active' : ''}`}
                  key={artist.id}
                >
                  <button
                    type="button"
                    className="artist-open"
                    onClick={() => setSelectedArtistId(artist.id)}
                  >
                    <span className="song-title">{artist.name}</span>
                    <span className="song-sub">
                      {songCount.get(artist.id) ?? 0} songs · {albumCount.get(artist.id) ?? 0}{' '}
                      albums
                    </span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {selectedArtist ? (
          <ArtistDetail
            key={selectedArtist.id}
            artist={selectedArtist}
            artists={sortedArtists}
            albums={albums}
            songs={songs}
            onRename={onRenameArtist}
            onMerge={onMergeArtists}
            onDelete={onDeleteArtist}
            onRenameAlbum={onRenameAlbum}
            onPlay={onPlay}
            onMerged={setSelectedArtistId}
            onDeleted={() => setSelectedArtistId(null)}
          />
        ) : sortedArtists.length > 0 ? (
          <aside className="detail-placeholder">
            <p>Select an artist to manage albums and songs.</p>
          </aside>
        ) : null}
      </div>
    </div>
  )
}
