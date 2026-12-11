import { useState } from 'react'
import { AlbumCover, AlbumGrid } from '@/components/AlbumGrid'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { ImportDialog, type ImportCommit } from '@/components/ImportDialog'
import { LoaderIcon, PlayIcon, UploadIcon } from '@/components/Icons'
import { SongDetailsDialog, type SongDetailsActions } from '@/components/SongDetailsDialog'
import { SongRow } from '@/components/SongRow'
import { Button } from '@/components/ui/button'
import { FileButton } from '@/components/ui/file-button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { SearchField } from '@/components/ui/search-field'
import { Segmented } from '@/components/ui/segmented'
import { Select } from '@/components/ui/select'
import {
  albumKey,
  albumTitleFromPlaylist,
  groupAlbums,
  sortAlbums,
  sortSongs,
} from '@/lib/albums'
import { formatTime } from '@/lib/format'
import { matchesQuery } from '@/lib/song'
import { cn } from '@/lib/utils'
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
  // Set once the view has been switched, so that the first display does not slide in.
  const [switched, setSwitched] = useState(false)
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
    setSwitched(true)
    props.onViewChange(next)
  }

  function songList(list: Song[], showAlbum: boolean) {
    const ids = list.map((song) => song.id)
    return (
      <ul className="m-0 list-none border-0 border-t border-solid border-rule p-0">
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
      <div>
        <PageHeader title="Library" />
        {status === 'loading' ? (
          <p className="m-0 flex items-center gap-2 text-sm text-muted">
            <LoaderIcon size={14} className="animate-spin" aria-hidden="true" /> Loading your
            library…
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
    <div>
      <PageHeader title="Library" meta={`${songs.length} ${songs.length === 1 ? 'song' : 'songs'}`}>
        <section className="flex max-w-xl grow basis-80 flex-col gap-2" aria-label="Add a song">
          <div className="flex items-center gap-2">
            <Input
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="Paste a YouTube song or playlist link"
              aria-label="YouTube link"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && link.trim() && !resolving) void readLink()
              }}
            />
            <Button
              size="lg"
              variant="primary"
              onClick={() => void readLink()}
              disabled={!link.trim() || resolving}
            >
              {resolving ? (
                <LoaderIcon size={14} className="animate-spin" aria-hidden="true" />
              ) : null}
              Add
            </Button>
            <FileButton
              label="Upload audio files"
              accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav,.flac"
              multiple
              size="icon-lg"
              onFiles={(files) => void addFiles(files)}
            >
              <UploadIcon size={16} aria-hidden="true" />
            </FileButton>
          </div>
          {resolving || adding ? (
            <p className="m-0 text-sm text-muted" role="status">
              {resolving ? 'Reading the link…' : 'Adding audio…'}
            </p>
          ) : null}
          {linkError ? <p className="m-0 text-sm text-danger">{linkError}</p> : null}
          {fileErrors.map((error) => (
            <p key={error} className="m-0 text-sm text-danger">
              {error}
            </p>
          ))}
        </section>
      </PageHeader>

      <div className="min-w-0 motion-safe:animate-settle">
        {songs.length === 0 ? (
          <EmptyState
            illustration={`${import.meta.env.BASE_URL}assets/neiro-mascot.png`}
            title="Your library is empty"
            description="Add your first song from a YouTube link or upload an audio file. Everything stays on this device."
          />
        ) : openAlbum ? (
          <section className="flex flex-col gap-4" aria-label={openAlbum.title}>
            <div>
              <Button onClick={() => setOpenAlbumKey(null)}>
                {view === 'albums' ? 'All albums' : 'All songs'}
              </Button>
            </div>
            <div className="flex items-end gap-6 max-sm:flex-col max-sm:items-start">
              <div className="w-40 shrink-0">
                <AlbumCover album={openAlbum} />
              </div>
              <div className="flex min-w-0 flex-col items-start gap-2">
                <h2 className="m-0 text-xl leading-tight font-semibold tracking-tight wrap-anywhere">
                  {openAlbum.title}
                </h2>
                <p className="m-0 mb-1 text-sm text-muted">
                  {openAlbum.artist ? `${openAlbum.artist}, ` : ''}
                  {openAlbum.songs.length} {openAlbum.songs.length === 1 ? 'song' : 'songs'},{' '}
                  {formatTime(openAlbum.songs.reduce((sum, song) => sum + song.durationSec, 0))}
                </p>
                <Button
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
          <section className="flex flex-col gap-4" aria-label="Song catalogue">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <SearchField
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setSelectedIds(new Set())
                }}
                placeholder="Search title, artist, album"
                aria-label="Search songs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  className="w-44"
                  value={sort}
                  onChange={(next) => props.onSortChange(next as LibrarySort)}
                  aria-label="Sort by"
                  options={[
                    { value: 'recent', label: 'Recently added' },
                    { value: 'title', label: view === 'albums' ? 'Album name' : 'Title' },
                    { value: 'artist', label: 'Artist' },
                  ]}
                />
                <Segmented
                  label="View"
                  value={view}
                  onChange={changeView}
                  options={[
                    ['songs', 'Songs'],
                    ['albums', 'Albums'],
                  ]}
                />
              </div>
            </div>

            {/* One row for the count and for selecting, so entering selection does not move the list. */}
            <div
              className="flex min-h-9 flex-wrap items-center gap-3"
              role={selecting ? 'region' : undefined}
              aria-label={selecting ? 'Song selection' : undefined}
            >
              {selecting ? (
                <>
                  <span className="text-sm font-medium">{selectedSongs.length} selected</span>
                  <Button onClick={selectAllVisible} disabled={visible.length === 0}>
                    Select all ({visible.length})
                  </Button>
                  <Button
                    variant="quiet"
                    onClick={clearSelection}
                    disabled={selectedSongs.length === 0}
                  >
                    Clear
                  </Button>
                  <Button
                    variant="danger"
                    className="ml-auto"
                    onClick={() => setPendingBulkDelete(true)}
                    disabled={selectedSongs.length === 0}
                  >
                    Delete{selectedSongs.length > 0 ? ` ${selectedSongs.length}` : ''}
                  </Button>
                  <Button onClick={toggleSelecting}>Done</Button>
                </>
              ) : (
                <>
                  <span className="text-sm text-muted">
                    {view === 'albums'
                      ? `${visibleAlbums.length} ${visibleAlbums.length === 1 ? 'album' : 'albums'}`
                      : `${visible.length} ${visible.length === 1 ? 'song' : 'songs'}`}
                  </span>
                  {view === 'songs' ? (
                    <Button className="ml-auto" onClick={toggleSelecting}>
                      Select
                    </Button>
                  ) : null}
                </>
              )}
            </div>

            {/* Keyed by view, so switching mounts a new one that slides in. The clip keeps the
                slide from adding a horizontal scrollbar; the padding keeps focus rings whole. */}
            <div
              key={view}
              className={cn(
                '-mx-1 overflow-x-clip px-1',
                switched &&
                  (view === 'albums'
                    ? 'motion-safe:animate-slide-from-right'
                    : 'motion-safe:animate-slide-from-left'),
              )}
            >
              {visible.length === 0 ? (
                <EmptyState title="No matches" description="Try another search." />
              ) : view === 'albums' ? (
                <AlbumGrid albums={visibleAlbums} onOpen={setOpenAlbumKey} />
              ) : (
                songList(visible, true)
              )}
            </div>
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
