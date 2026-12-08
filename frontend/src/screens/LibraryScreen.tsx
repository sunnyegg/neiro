import { useState } from 'react'
import { Button } from '@/components/legacy-button'
import { AlbumCover, AlbumGrid } from '@/components/AlbumGrid'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { ImportDialog, type ImportCommit } from '@/components/ImportDialog'
import {
  ChevronDownIcon,
  LoaderIcon,
  PlayIcon,
  SearchIcon,
  UploadIcon,
} from '@/components/Icons'
import { SongDetailsDialog, type SongDetailsActions } from '@/components/SongDetailsDialog'
import { SongRow } from '@/components/SongRow'
import {
  albumKey,
  albumTitleFromPlaylist,
  groupAlbums,
  sortAlbums,
  sortSongs,
} from '@/lib/albums'
import { formatTime } from '@/lib/format'
import { matchesQuery } from '@/lib/song'
import { importTargetUrl } from '@/lib/youtube'
import { resolveYoutube, type YtdlpResolveResult, type TrackFailure } from '@/lib/ytdlp'
import type { Album, Artist, LibrarySort, LibraryView, LoadStatus, Song } from '@/types'

type LibraryScreenProps = SongDetailsActions & {
  songs: Song[]
  artists: Artist[]
  albums: Album[]
  status: LoadStatus
  selectedSong: Song | null
  activeSongId: string | null
  view: LibraryView
  sort: LibrarySort
  onViewChange: (view: LibraryView) => void
  onSortChange: (sort: LibrarySort) => void
  onPlayQueue: (songIds: string[], startIndex: number) => void
  onCommitImport: (commit: ImportCommit) => Promise<Song[]>
  onImportFailures: (failures: TrackFailure[]) => void
  onAddFiles: (files: File[]) => Promise<string[]>
  onSelect: (songId: string) => void
  onCloseDetail: () => void
}

export function LibraryScreen(props: LibraryScreenProps) {
  const { songs, status, selectedSong, view, sort } = props
  const [query, setQuery] = useState('')
  const [openAlbumKey, setOpenAlbumKey] = useState<string | null>(null)
  const [link, setLink] = useState('')
  const [adding, setAdding] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [pendingImport, setPendingImport] = useState<YtdlpResolveResult | null>(null)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [pendingBulkDelete, setPendingBulkDelete] = useState(false)

  const matching = songs.filter((song) => matchesQuery(song, query))
  const visible = sortSongs(matching, sort)
  const selectedSongs = visible.filter((song) => selectedIds.has(song.id))
  const allAlbums = groupAlbums(songs)
  const matchingKeys = new Set(matching.map(albumKey))
  const visibleAlbums = sortAlbums(
    allAlbums.filter((album) => matchingKeys.has(album.key)),
    sort,
  )
  // Becomes null, closing the album, when its last song is deleted.
  const openAlbum = allAlbums.find((album) => album.key === openAlbumKey) ?? null

  async function readLink() {
    setResolving(true)
    setLinkError(null)
    try {
      setPendingImport(await resolveYoutube(importTargetUrl(link)))
    } catch (cause) {
      setLinkError(cause instanceof Error ? cause.message : 'Could not read the link.')
    } finally {
      setResolving(false)
    }
  }

  async function commitImport(commit: ImportCommit) {
    const added = await props.onCommitImport(commit)
    setLink('')
    if (added.length > 0 && albumTitleFromPlaylist(pendingImport?.title ?? '')) {
      setSelecting(false)
      setSelectedIds(new Set())
      setOpenAlbumKey(albumKey(added[0]))
    }
  }

  async function addFiles(files: File[]) {
    if (files.length === 0) return
    setAdding(true)
    const errors = await props.onAddFiles(files)
    setAdding(false)
    setFileErrors(errors)
  }

  function toggleSelecting() {
    setSelecting((previous) => !previous)
    setSelectedIds(new Set())
  }

  function toggleSelected(songId: string) {
    setSelectedIds((previous) => {
      const next = new Set(previous)
      if (next.has(songId)) next.delete(songId)
      else next.add(songId)
      return next
    })
  }

  function selectAllVisible() {
    setSelectedIds(new Set(visible.map((song) => song.id)))
  }

  function clearSelection() {
    setSelectedIds(new Set())
  }

  function confirmBulkDelete() {
    const ids = selectedSongs.map((song) => song.id)
    setPendingBulkDelete(false)
    setSelecting(false)
    setSelectedIds(new Set())
    props.onDeleteSongs(ids)
  }

  function changeView(next: LibraryView) {
    setOpenAlbumKey(null)
    setSelecting(false)
    setSelectedIds(new Set())
    props.onViewChange(next)
  }

  function songList(list: Song[], showAlbum: boolean) {
    const ids = list.map((song) => song.id)
    return (
      <ul className="song-list">
        {list.map((song, index) => (
          <SongRow
            key={song.id}
            song={song}
            number={index + 1}
            showAlbum={showAlbum}
            active={props.activeSongId === song.id}
            selecting={selecting}
            checked={selectedIds.has(song.id)}
            onPlay={() => props.onPlayQueue(ids, index)}
            onToggleSelect={() => toggleSelected(song.id)}
            onDetails={() => props.onSelect(song.id)}
          />
        ))}
      </ul>
    )
  }

  if (status !== 'ready') {
    return (
      <div className="library-screen">
        <header className="screen-head">
          <h1>Library</h1>
        </header>
        {status === 'loading' ? (
          <p className="lyrics-note row">
            <LoaderIcon size={14} className="spin" aria-hidden="true" /> Loading your library…
          </p>
        ) : (
          <EmptyState
            title="Could not open your library"
            description="Browser storage is unavailable. Reload the page; if it keeps failing, check site settings."
          />
        )}
      </div>
    )
  }

  return (
    <div className="library-screen">
      <header className="screen-head">
        <div>
          <h1>Library</h1>
          <p className="screen-sub">
            {songs.length} {songs.length === 1 ? 'song' : 'songs'}
          </p>
        </div>
        <section className="intake" aria-label="Add a song">
            <div className="row intake-actions">
              <input
                className="input"
                value={link}
                onChange={(event) => setLink(event.target.value)}
                placeholder="Paste a YouTube song or playlist link"
                aria-label="YouTube link"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && link.trim() && !resolving) void readLink()
                }}
              />
              <Button
                type="button"
                variant="primary"
                className="intake-add-button"
                onClick={() => void readLink()}
                disabled={!link.trim() || resolving}
              >
                {resolving ? <LoaderIcon size={14} className="spin" aria-hidden="true" /> : null} Add
              </Button>
              <label
                className="secondary-button icon-button file-button intake-upload-button"
                title="Upload audio files"
              >
                <UploadIcon size={16} aria-hidden="true" />
                <span className="sr-only">Upload audio files</span>
                <input
                  type="file"
                  accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav,.flac"
                  multiple
                  onChange={(event) => {
                    void addFiles(Array.from(event.target.files ?? []))
                    event.target.value = ''
                  }}
                />
              </label>
            </div>
            {resolving || adding ? (
              <p className="lyrics-note" role="status">
                {resolving ? 'Reading the link…' : 'Adding audio…'}
              </p>
            ) : null}
            {linkError ? <p className="form-error">{linkError}</p> : null}
            {fileErrors.length > 0 ? (
              <div className="form-error">
                {fileErrors.map((error) => (
                  <p key={error}>{error}</p>
                ))}
              </div>
            ) : null}
        </section>
      </header>

      <div className="library-list">
        {songs.length === 0 ? (
          <EmptyState
            illustration={`${import.meta.env.BASE_URL}assets/neiro-mascot.png`}
            title="Your library is empty"
            description="Add your first song from a YouTube link or upload an audio file. Everything stays on this device."
          />
        ) : openAlbum ? (
          <section className="catalogue" aria-label={openAlbum.title}>
            <div>
              <Button type="button" variant="secondary" onClick={() => setOpenAlbumKey(null)}>
                {view === 'albums' ? 'All albums' : 'All songs'}
              </Button>
            </div>
            <div className="library-album-head">
              <AlbumCover album={openAlbum} />
              <div className="detail-title">
                <h2>{openAlbum.title}</h2>
                <p>
                  {openAlbum.artist ? `${openAlbum.artist}, ` : ''}
                  {openAlbum.songs.length} {openAlbum.songs.length === 1 ? 'song' : 'songs'},{' '}
                  {formatTime(openAlbum.songs.reduce((sum, song) => sum + song.durationSec, 0))}
                </p>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() =>
                    props.onPlayQueue(
                      openAlbum.songs.map((song) => song.id),
                      0,
                    )
                  }
                >
                  <PlayIcon size={14} aria-hidden="true" /> Play album
                </Button>
              </div>
            </div>
            {songList(openAlbum.songs, false)}
          </section>
        ) : (
          <section className="catalogue" aria-label="Song catalogue">
            <div className="toolbar">
              <div className="search-box row">
                <SearchIcon size={14} aria-hidden="true" />
                <input
                  className="input"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setSelectedIds(new Set())
                  }}
                  placeholder="Search title, artist, album"
                  aria-label="Search songs"
                />
              </div>
              <div className="toolbar-right">
                <div className="sort-wrap">
                  <select
                    className="sort-select"
                    value={sort}
                    onChange={(event) => props.onSortChange(event.target.value as LibrarySort)}
                    aria-label="Sort by"
                  >
                    <option value="recent">Recently added</option>
                    <option value="title">{view === 'albums' ? 'Album name' : 'Title'}</option>
                    <option value="artist">Artist</option>
                  </select>
                  <ChevronDownIcon size={14} aria-hidden="true" />
                </div>
                <div className="filter-group" role="group" aria-label="View">
                  {(
                    [
                      ['songs', 'Songs'],
                      ['albums', 'Albums'],
                    ] as const
                  ).map(([value, label]) => (
                    <Button
                      key={value}
                      type="button"
                      variant={view === value ? 'primary' : 'secondary'}
                      onClick={() => changeView(value)}
                      aria-pressed={view === value}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                {view === 'songs' ? (
                  <Button
                    type="button"
                    variant={selecting ? 'primary' : 'secondary'}
                    onClick={toggleSelecting}
                    aria-pressed={selecting}
                  >
                    {selecting ? 'Done' : 'Select'}
                  </Button>
                ) : null}
              </div>
            </div>

              {selecting ? (
                <div className="selection-bar" role="region" aria-label="Song selection">
                  <span className="selection-count">{selectedSongs.length} selected</span>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={selectAllVisible}
                    disabled={visible.length === 0}
                  >
                    Select all ({visible.length})
                  </Button>
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={clearSelection}
                    disabled={selectedSongs.length === 0}
                  >
                    Clear
                  </Button>
                  <span className="selection-spacer" aria-hidden="true" />
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => setPendingBulkDelete(true)}
                    disabled={selectedSongs.length === 0}
                  >
                    Delete{selectedSongs.length > 0 ? ` ${selectedSongs.length}` : ''}
                  </Button>
                </div>
              ) : null}

            {visible.length === 0 ? (
              <EmptyState title="No matches" description="Try another search." />
            ) : view === 'albums' ? (
              <AlbumGrid albums={visibleAlbums} onOpen={setOpenAlbumKey} />
            ) : (
              songList(visible, true)
            )}
          </section>
        )}
      </div>

      {selectedSong ? (
        <SongDetailsDialog
          key={selectedSong.id}
          song={selectedSong}
          artists={props.artists}
          albums={props.albums}
          onClose={props.onCloseDetail}
          onAttachYoutube={props.onAttachYoutube}
          onAttachFile={props.onAttachFile}
          onPlay={props.onPlay}
          onUpdateMeta={props.onUpdateMeta}
          onDeleteSongs={props.onDeleteSongs}
        />
      ) : null}

      {pendingImport ? (
        <ImportDialog
          target={pendingImport}
          existingSongs={songs}
          onClose={() => setPendingImport(null)}
          onCommit={commitImport}
          onFailures={props.onImportFailures}
        />
      ) : null}

      <ConfirmDialog
        open={pendingBulkDelete}
        title={`Delete ${selectedSongs.length} ${selectedSongs.length === 1 ? 'song' : 'songs'}?`}
        description={
          selectedSongs.length === 1
            ? 'It will be removed from your library and every playlist. This cannot be undone.'
            : 'They will be removed from your library and every playlist. This cannot be undone.'
        }
        confirmLabel={
          selectedSongs.length === 1 ? 'Delete song' : `Delete ${selectedSongs.length} songs`
        }
        onCancel={() => setPendingBulkDelete(false)}
        onConfirm={confirmBulkDelete}
      />
    </div>
  )
}
