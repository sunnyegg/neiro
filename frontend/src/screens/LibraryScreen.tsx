import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EditMetadataDialog } from '@/components/EditMetadataDialog'
import { EmptyState } from '@/components/EmptyState'
import { ImportDialog, type ImportCommit } from '@/components/ImportDialog'
import { LoaderIcon, SearchIcon, TrashIcon, UploadIcon } from '@/components/Icons'
import { SongRow } from '@/components/SongRow'
import { useBlobUrl } from '@/lib/blobUrl'
import { thumbnailUrlFor } from '@/lib/ingest'
import { matchesQuery, matchesSourceFilter, preferredSourceIndex } from '@/lib/song'
import { importTargetUrl } from '@/lib/youtube'
import { resolveYoutube, type YtdlpResolveResult, type TrackFailure } from '@/lib/ytdlp'
import type { Album, Artist, LoadStatus, Song } from '@/types'

type LibraryScreenProps = {
  songs: Song[]
  artists: Artist[]
  albums: Album[]
  status: LoadStatus
  selectedSong: Song | null
  onCommitImport: (commit: ImportCommit) => Promise<void>
  onImportFailures: (failures: TrackFailure[]) => void
  onAddFiles: (files: File[]) => Promise<string[]>
  onAttachYoutube: (song: Song, url: string) => Promise<string | null>
  onAttachFile: (song: Song, file: File) => Promise<string | null>
  onSelect: (songId: string) => void
  onCloseDetail: () => void
  onPlay: (song: Song, sourceIndex: number) => void
  onUpdateMeta: (songId: string, patch: { title: string; artist: string; album: string }) => void
  onDeleteSongs: (songIds: string[]) => void
}

function SongArtwork({ song }: { song: Song }) {
  const blobUrl = useBlobUrl(song.artworkKey)
  const thumb = thumbnailUrlFor(song)
  const url = blobUrl ?? thumb
  if (!url) return <span className="song-art song-art-empty" aria-hidden="true" />
  return <img className="song-art" src={url} alt="" loading="lazy" />
}

function LibrarySongRow({
  song,
  index,
  selected,
  selecting,
  checked,
  onOpen,
  onToggleSelect,
  onPlay,
}: {
  song: Song
  index: number
  selected: boolean
  selecting: boolean
  checked: boolean
  onOpen: () => void
  onToggleSelect: () => void
  onPlay: () => void
}) {
  const blobUrl = useBlobUrl(song.artworkKey)
  const url = blobUrl ?? thumbnailUrlFor(song)
  return (
    <SongRow
      index={index}
      title={song.title}
      artist={song.artist}
      durationSec={song.durationSec}
      sourceTypes={song.sources.map((source) => source.type)}
      imageUrl={url}
      active={selected}
      selecting={selecting}
      checked={checked}
      onOpen={onOpen}
      onToggleSelect={onToggleSelect}
      onPlay={onPlay}
    />
  )
}

function SongDetail(
  props: Omit<LibraryScreenProps, 'songs' | 'status' | 'onSelect'> & { song: Song },
) {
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
    <section className="detail" aria-label={`Details for ${song.title}`}>
      <div className="detail-close-row">
        <Button type="button" variant="secondary" onClick={props.onCloseDetail}>
          Close
        </Button>
      </div>

      <SongArtwork song={song} />

      <div className="detail-title">
        <h2>{song.title}</h2>
        <p>
          {song.artist || 'Unknown artist'}
          {song.album ? ` · ${song.album}` : ''}
        </p>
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
    </section>
  )
}

export function LibraryScreen(props: LibraryScreenProps) {
  const { songs, status, selectedSong } = props
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'youtube' | 'file'>('all')
  const [link, setLink] = useState('')
  const [adding, setAdding] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [pendingImport, setPendingImport] = useState<YtdlpResolveResult | null>(null)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const visible = songs.filter(
    (song) => matchesQuery(song, query) && matchesSourceFilter(song, filter),
  )
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [pendingBulkDelete, setPendingBulkDelete] = useState(false)
  const selectedSongs = visible.filter((song) => selectedIds.has(song.id))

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
    await props.onCommitImport(commit)
    setLink('')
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

  if (status === 'loading') {
    return (
      <div className="library-screen">
        <header className="screen-head">
          <div>
            <p className="kicker">Library</p>
            <h1>All songs</h1>
          </div>
        </header>
        <p className="lyrics-note row">
          <LoaderIcon size={14} className="spin" aria-hidden="true" /> Loading your library…
        </p>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="library-screen">
        <header className="screen-head">
          <div>
            <p className="kicker">Library</p>
            <h1>All songs</h1>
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
    <div className="library-screen">
      <header className="screen-head">
        <div>
          <p className="kicker">Library</p>
          <h1>All songs</h1>
          <p className="screen-sub">
            {songs.length > 0
              ? `Your ${songs.length} ${songs.length === 1 ? 'song stays' : 'songs stay'} on this device. You do not need an account or sync.`
              : 'Your library stays on this device. You do not need an account or sync.'}
          </p>
        </div>
      </header>

      <div className={`library${selectedSong ? ' has-detail' : ''}`}>
        <div className="library-list">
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

          {songs.length === 0 ? (
            <EmptyState
              illustration={`${import.meta.env.BASE_URL}assets/neiro-mascot.png`}
              title="Your library is empty"
              description="Add your first song from a YouTube link or upload an audio file. Everything stays in this browser."
            />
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
                  <div className="filter-group" role="group" aria-label="Filter by source">
                    {(
                      [
                        ['all', 'All'],
                        ['youtube', 'YouTube'],
                        ['file', 'File'],
                      ] as const
                    ).map(([value, label]) => (
                      <Button
                        key={value}
                        type="button"
                        variant={filter === value ? 'primary' : 'secondary'}
                        onClick={() => {
                          setFilter(value)
                          setSelectedIds(new Set())
                        }}
                        aria-pressed={filter === value}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                  <Button
                    type="button"
                    variant={selecting ? 'primary' : 'secondary'}
                    onClick={toggleSelecting}
                    aria-pressed={selecting}
                  >
                    {selecting ? 'Done' : 'Select'}
                  </Button>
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
                <EmptyState title="No matches" description="Try another search or source filter." />
              ) : (
                <div className="song-list">
                  {visible.map((song, index) => (
                    <LibrarySongRow
                      key={song.id}
                      song={song}
                      index={index}
                      selected={selectedSong?.id === song.id}
                      selecting={selecting}
                      checked={selectedIds.has(song.id)}
                      onOpen={() => props.onSelect(song.id)}
                      onToggleSelect={() => toggleSelected(song.id)}
                      onPlay={() => props.onPlay(song, preferredSourceIndex(song))}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {selectedSong ? (
          <SongDetail {...props} song={selectedSong} />
        ) : songs.length > 0 ? (
          <aside className="detail-placeholder" aria-hidden="true">
            <p>Select a song to see its sources.</p>
          </aside>
        ) : null}
      </div>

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
