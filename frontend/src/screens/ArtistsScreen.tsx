import { useState, type ReactNode } from 'react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { PencilIcon, TrashIcon } from '@/components/Icons'
import { SongRow } from '@/components/SongRow'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ListItem } from '@/components/ui/list-item'
import { MasterDetail } from '@/components/ui/master-detail'
import { PageHeader } from '@/components/ui/page-header'
import { Select } from '@/components/ui/select'
import { preferredSourceIndex } from '@/lib/song'
import type { Album, Artist, LoadStatus, Song } from '@/types'

type ArtistsScreenProps = {
  artists: Artist[]
  albums: Album[]
  songs: Song[]
  status: LoadStatus
  activeSongId: string | null
  onRenameArtist: (artistId: string, name: string) => string | null
  onMergeArtists: (sourceId: string, targetId: string) => string | null
  onDeleteArtist: (artistId: string) => string | null
  onRenameAlbum: (albumId: string, title: string) => string | null
  onPlay: (song: Song, sourceIndex: number) => void
}

const countOf = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

type AlbumTracksProps = {
  title: string
  tracks: Song[]
  activeSongId: string | null
  /** Show each song's album under its title, for the songs outside any album. */
  showAlbumName?: boolean
  onPlay: (song: Song, sourceIndex: number) => void
  /** The rename button or form of an album. */
  heading?: ReactNode
  action?: ReactNode
}

function AlbumTracks({
  title,
  tracks,
  activeSongId,
  showAlbumName = false,
  onPlay,
  heading,
  action,
}: AlbumTracksProps) {
  return (
    <section className="flex flex-col">
      <div className="flex items-center justify-between gap-3 pb-2">
        {heading ?? (
          <>
            <div className="flex min-w-0 flex-col gap-0.5">
              <h3 className="m-0 truncate text-base font-semibold tracking-tight">{title}</h3>
              <span className="font-mono text-xs tracking-wide text-muted uppercase">
                {countOf(tracks.length, 'song')}
              </span>
            </div>
            {action}
          </>
        )}
      </div>
      <ol className="m-0 list-none border-0 border-t border-solid border-rule p-0">
        {tracks.map((song, index) => (
          <SongRow
            key={song.id}
            song={song}
            number={index + 1}
            subtitle={showAlbumName ? song.album : ''}
            showAlbum={false}
            active={activeSongId === song.id}
            onPlay={() => onPlay(song, preferredSourceIndex(song))}
          />
        ))}
      </ol>
    </section>
  )
}

type ArtistDetailProps = {
  artist: Artist
  artists: Artist[]
  albums: Album[]
  songs: Song[]
  activeSongId: string | null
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
  activeSongId,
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
    <section className="flex flex-col gap-4" aria-label={`Artist ${artist.name}`}>
      {renaming ? (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Input
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
              aria-label="Artist name"
              maxLength={120}
            />
            <Button size="lg" onClick={submitRename}>
              Save
            </Button>
            <Button
              size="lg"
              variant="quiet"
              onClick={() => {
                setRenaming(false)
                setNameError(null)
                setNameDraft(artist.name)
              }}
            >
              Cancel
            </Button>
          </div>
          {nameError ? <p className="m-0 text-sm text-danger">{nameError}</p> : null}
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <h2 className="m-0 text-xl leading-tight font-semibold tracking-tight wrap-anywhere">
            {artist.name}
          </h2>
          <p className="m-0 font-mono text-xs text-muted">
            {countOf(artistSongs.length, 'song')}, {countOf(artistAlbums.length, 'album')}
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            setNameDraft(artist.name)
            setNameError(null)
            setRenaming(true)
          }}
        >
          Rename
        </Button>
        <Button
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
          variant="quiet"
          className="ml-auto"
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
        <div className="flex flex-col gap-2 border border-solid border-rule p-4">
          <p className="m-0 text-sm text-muted">
            Move every song and album from {artist.name} into another artist. The source entry is
            removed.
          </p>
          <div className="flex flex-wrap gap-2">
            <Select
              className="min-w-48 flex-1"
              selectSize="lg"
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
            </Select>
            <Button
              size="lg"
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
              size="lg"
              variant="quiet"
              onClick={() => {
                setMergeOpen(false)
                setMergeError(null)
                setMergeTargetId('')
              }}
            >
              Cancel
            </Button>
          </div>
          {mergeError ? <p className="m-0 text-sm text-danger">{mergeError}</p> : null}
        </div>
      ) : null}

      {deleteError ? <p className="m-0 text-sm text-danger">{deleteError}</p> : null}
      {albumError ? <p className="m-0 text-sm text-danger">{albumError}</p> : null}

      {artistSongs.length === 0 ? (
        <EmptyState
          title="No songs"
          description="This artist has no songs. Delete it or merge it into another artist."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {artistAlbums.map((album) => (
            <AlbumTracks
              key={album.id}
              title={album.title}
              tracks={artistSongs
                .filter((song) => song.albumId === album.id)
                .sort((a, b) => a.createdAt - b.createdAt)}
              activeSongId={activeSongId}
              onPlay={onPlay}
              heading={
                editingAlbumId === album.id ? (
                  <div className="flex w-full gap-2">
                    <Input
                      value={albumDraft}
                      onChange={(event) => setAlbumDraft(event.target.value)}
                      aria-label={`Rename album ${album.title}`}
                      maxLength={120}
                    />
                    <Button size="lg" onClick={submitAlbumRename}>
                      Save
                    </Button>
                    <Button
                      size="lg"
                      variant="quiet"
                      onClick={() => {
                        setEditingAlbumId(null)
                        setAlbumError(null)
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : undefined
              }
              action={
                <Button
                  variant="subtle"
                  size="icon"
                  aria-label={`Rename album ${album.title}`}
                  title="Rename album"
                  onClick={() => {
                    setEditingAlbumId(album.id)
                    setAlbumDraft(album.title)
                    setAlbumError(null)
                  }}
                >
                  <PencilIcon size={14} aria-hidden="true" />
                </Button>
              }
            />
          ))}

          {unassigned.length > 0 ? (
            <AlbumTracks
              title="No album"
              tracks={unassigned}
              activeSongId={activeSongId}
              showAlbumName
              onPlay={onPlay}
            />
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
        tone="primary"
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
  activeSongId,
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

  if (status !== 'ready') {
    return (
      <div>
        <PageHeader title="Artists" />
        {status === 'loading' ? (
          <p className="m-0 text-sm text-muted">Loading artists…</p>
        ) : (
          <EmptyState
            title="Could not open your library"
            description="Browser storage is unavailable. Reload the page; if it keeps failing, check site settings."
          />
        )}
      </div>
    )
  }

  const list = (
    <section className="flex flex-col" aria-label="Artist list">
      {sortedArtists.length === 0 ? (
        <EmptyState
          title="No artists yet"
          description="Add or import songs to build the artist catalogue."
        />
      ) : (
        <ul className="m-0 list-none border-0 border-t border-solid border-rule p-0">
          {sortedArtists.map((artist) => (
            <ListItem
              key={artist.id}
              title={artist.name}
              meta={`${countOf(songCount.get(artist.id) ?? 0, 'song')}, ${countOf(albumCount.get(artist.id) ?? 0, 'album')}`}
              active={selectedArtist?.id === artist.id}
              onClick={() => setSelectedArtistId(artist.id)}
            />
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <div>
      <PageHeader
        title="Artists"
        meta={`${countOf(artists.length, 'artist')}, ${countOf(albums.length, 'album')}`}
      />

      <MasterDetail
        list={list}
        placeholder={
          sortedArtists.length > 0 ? 'Select an artist to manage albums and songs.' : undefined
        }
      >
        {selectedArtist ? (
          <ArtistDetail
            key={selectedArtist.id}
            artist={selectedArtist}
            artists={sortedArtists}
            albums={albums}
            songs={songs}
            activeSongId={activeSongId}
            onRename={onRenameArtist}
            onMerge={onMergeArtists}
            onDelete={onDeleteArtist}
            onRenameAlbum={onRenameAlbum}
            onPlay={onPlay}
            onMerged={setSelectedArtistId}
            onDeleted={() => setSelectedArtistId(null)}
          />
        ) : null}
      </MasterDetail>
    </div>
  )
}
