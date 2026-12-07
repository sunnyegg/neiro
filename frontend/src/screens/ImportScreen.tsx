import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/EmptyState'
import { ImportFailureNotice } from '@/components/ImportFailureNotice'
import { ImportPreviewTable } from '@/components/ImportPreviewTable'
import { LoaderIcon } from '@/components/Icons'
import { classifyRow, type ImportPreviewRow } from '@/lib/importModel'
import { existingKeys as collectKeys } from '@/lib/importModel'
import { audioDurationSec } from '@/lib/ingest'
import { MAX_TRACK_DURATION_SEC } from '@/lib/limits'
import {
  downloadYoutubeAudio,
  downloadYoutubeArtwork,
  fileNameFor,
  probeBackend,
  resolveYoutube,
  TrackUnavailableError,
  type TrackFailure,
} from '@/lib/ytdlp'
import type { Song } from '@/types'

export type ImportCommitRow = {
  row: ImportPreviewRow
  audio?: { blob: Blob; fileName: string }
  artwork?: Blob
}

export type ImportCommit = {
  name: string
  rows: ImportCommitRow[]
}

type ImportScreenProps = {
  existingSongs: Song[]
  onCommit: (commit: ImportCommit) => Promise<void>
  onFailures?: (failures: TrackFailure[]) => void
}

type BackendState = { kind: 'checking' } | { kind: 'off' } | { kind: 'missing' } | { kind: 'ready' }

type DownloadState = {
  done: number
  total: number
  title: string
  bytes: number
  totalBytes: number
}

function isAbort(cause: unknown): boolean {
  return cause instanceof DOMException && cause.name === 'AbortError'
}

/** Ringkas kegagalan menjadi identitas lagu yang bisa ditampilkan dan dicocokkan. */
function toFailure(cause: unknown, row: ImportPreviewRow): TrackFailure {
  if (cause instanceof TrackUnavailableError) return cause.track
  const videoId = row.videoId ?? ''
  return {
    videoId,
    url: videoId ? `https://www.youtube.com/watch?v=${videoId}` : row.row.url,
    title: row.row.title || videoId || 'Unknown song',
    reason:
      cause instanceof Error && cause.message ? cause.message : 'This song cannot be imported.',
  }
}

export function ImportScreen({ existingSongs, onCommit, onFailures }: ImportScreenProps) {
  const [rows, setRows] = useState<ImportPreviewRow[]>([])
  const [selected, setSelected] = useState<boolean[]>([])
  const [playlistName, setPlaylistName] = useState('')
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [failures, setFailures] = useState<TrackFailure[]>([])

  // Impor via server yt-dlp
  const [backend, setBackend] = useState<BackendState>({ kind: 'checking' })
  const [linkInput, setLinkInput] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [keepAudio, setKeepAudio] = useState(true)
  const [download, setDownload] = useState<DownloadState | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    let alive = true
    probeBackend().then((health) => {
      if (!alive) return
      if (!health.online) setBackend({ kind: 'off' })
      else if (!health.ytdlp) setBackend({ kind: 'missing' })
      else setBackend({ kind: 'ready' })
    })
    return () => {
      alive = false
    }
  }, [])

  function existingKeys() {
    return collectKeys(existingSongs)
  }

  function showRows(previewRows: ImportPreviewRow[], suggestedName: string) {
    setRows(previewRows)
    setSelected(previewRows.map((row) => row.status === 'recognized'))
    setPlaylistName((previous) => previous || suggestedName)
  }

  /** Saat unduh audio dimatikan, lagu panjang tetap boleh disimpan sebagai tautan. */
  function changeKeepAudio(next: boolean) {
    setKeepAudio(next)
    if (rows.length === 0) return
    const keys = existingKeys()
    const maxDurationSec = next ? MAX_TRACK_DURATION_SEC : null
    const nextRows = rows.map((row) => classifyRow(row.row, keys, { maxDurationSec }))
    setRows(nextRows)
    setSelected(nextRows.map((row) => row.status === 'recognized'))
  }

  async function importFromBackend() {
    setLinkError(null)
    setDownloadError(null)
    setFailures([])
    setTruncated(false)
    setLinkBusy(true)
    try {
      const result = await resolveYoutube(linkInput.trim())
      const keys = existingKeys()
      showRows(
        result.items.map((item) =>
          classifyRow(
            {
              title: item.title,
              artist: item.artist,
              album: item.album,
              durationSec: item.durationSec,
              url: `https://www.youtube.com/watch?v=${item.videoId}`,
            },
            keys,
            { maxDurationSec: keepAudio ? MAX_TRACK_DURATION_SEC : null },
          ),
        ),
        result.title || 'YouTube Music',
      )
      setTruncated(result.truncated)
      setLinkInput('')
    } catch (cause) {
      setLinkError(cause instanceof Error ? cause.message : 'Could not read the link.')
    } finally {
      setLinkBusy(false)
    }
  }

  const selectedCount = selected.filter(Boolean).length
  const canCommit = rows.length > 0 && selectedCount > 0 && playlistName.trim().length > 0
  const willDownload = keepAudio && rows.some((row, index) => selected[index] && row.videoId)
  const committing = download !== null

  async function commitImport() {
    if (!canCommit || committing) return
    const chosen = rows.filter((_, index) => selected[index])
    const name = playlistName.trim().slice(0, 80)

    if (!willDownload) {
      await onCommit({ name, rows: chosen.map((row) => ({ row })) })
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    setDownloadError(null)
    setFailures([])
    setDownload({
      done: 0,
      total: chosen.length,
      title: chosen[0].row.title,
      bytes: 0,
      totalBytes: 0,
    })

    const committed: ImportCommitRow[] = []
    const failed: TrackFailure[] = []
    try {
      for (let index = 0; index < chosen.length; index += 1) {
        const row = chosen[index]
        setDownload({
          done: index,
          total: chosen.length,
          title: row.row.title,
          bytes: 0,
          totalBytes: 0,
        })
        if (!row.videoId) {
          committed.push({ row })
          continue
        }
        const [audio, artwork] = await Promise.allSettled([
          downloadYoutubeAudio(row.videoId, {
            title: row.row.title,
            signal: controller.signal,
            onProgress: (progress) =>
              setDownload({
                done: index,
                total: chosen.length,
                title: row.row.title,
                bytes: progress.receivedBytes,
                totalBytes: progress.totalBytes,
              }),
          }),
          downloadYoutubeArtwork(row.videoId, controller.signal),
        ])
        if (audio.status === 'rejected') {
          if (isAbort(audio.reason)) throw audio.reason
          failed.push(toFailure(audio.reason, row))
          setFailures([...failed])
          continue
        }
        const audioResult = audio.value
        let durationSec = row.row.durationSec
        if (!durationSec) {
          const seconds = await audioDurationSec(audioResult.blob)
          if (seconds > 0) durationSec = seconds
        }
        committed.push({
          row: { ...row, row: { ...row.row, durationSec } },
          audio: {
            blob: audioResult.blob,
            fileName: fileNameFor(row.row.title, audioResult.extension),
          },
          artwork: artwork.status === 'fulfilled' ? (artwork.value ?? undefined) : undefined,
        })
      }
      setDownload(null)
      if (failed.length > 0) {
        setFailures(failed)
        onFailures?.(failed)
      }
      if (committed.length === 0) {
        setDownloadError('No songs could be imported. Check the failed songs below and try again.')
        return
      }
      await onCommit({ name, rows: committed })
    } catch (cause) {
      setDownload(null)
      if (isAbort(cause)) return
      setDownloadError(
        `Download failed: ${cause instanceof Error ? cause.message : 'unknown error'}. No songs were added. Check the server and try again.`,
      )
    } finally {
      abortRef.current = null
    }
  }

  function cancelDownload() {
    abortRef.current?.abort()
  }

  const progressPercent = download
    ? Math.min(
        100,
        Math.round(
          ((download.done + (download.totalBytes > 0 ? download.bytes / download.totalBytes : 0)) /
            download.total) *
            100,
        ),
      )
    : 0

  return (
    <div className="import-layout">
      <header className="screen-head">
        <div>
          <p className="kicker">Import</p>
          <h1>Add songs</h1>
          <p className="screen-sub">From YouTube or YouTube Music.</p>
        </div>
      </header>

      <section className="panel stack" aria-label="Import from YouTube Music">
        <h2>Import from YouTube Music</h2>
        <p className="lyrics-note">
          Paste a song or public playlist link, then choose which songs to save on this device.
        </p>

        {backend.kind === 'ready' ? (
          <>
            <div className="row">
              <input
                className="input"
                value={linkInput}
                onChange={(event) => setLinkInput(event.target.value)}
                placeholder="https://music.youtube.com/playlist?list=…"
                aria-label="Link to a YouTube Music track or playlist"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && linkInput.trim() && !linkBusy)
                    void importFromBackend()
                }}
              />
              <Button
                type="button"
                variant="primary"
                onClick={() => void importFromBackend()}
                disabled={!linkInput.trim() || linkBusy || committing}
              >
                {linkBusy ? <LoaderIcon size={14} className="spin" aria-hidden="true" /> : null}{' '}
                Fetch
              </Button>
            </div>
            <label className="check-row">
              <input
                type="checkbox"
                checked={keepAudio}
                onChange={(event) => changeKeepAudio(event.target.checked)}
              />
              Download audio to this device. If off, songs stay linked to YouTube only.
            </label>
          </>
        ) : backend.kind === 'checking' ? (
          <p className="lyrics-note row">
            <LoaderIcon size={14} className="spin" aria-hidden="true" /> Checking the import server…
          </p>
        ) : backend.kind === 'missing' ? (
          <p className="lyrics-note">
            Audio import is temporarily unavailable. Please try again later.
          </p>
        ) : (
          <p className="lyrics-note">
            The import service could not be reached. Check your connection and try again.
          </p>
        )}

        {linkError && backend.kind === 'ready' ? <p className="form-error">{linkError}</p> : null}
      </section>

      {rows.length > 0 ? (
        <section className="panel stack" aria-label="Import preview">
          <div className="row import-actions">
            <input
              className="input"
              value={playlistName}
              onChange={(event) => setPlaylistName(event.target.value)}
              placeholder="Imported playlist name"
              aria-label="Imported playlist name"
              maxLength={80}
              disabled={committing}
            />
            <Button
              type="button"
              variant="primary"
              disabled={!canCommit || committing}
              onClick={() => void commitImport()}
            >
              {download ? <LoaderIcon size={14} className="spin" aria-hidden="true" /> : null}
              {willDownload
                ? `Download ${selectedCount} ${selectedCount === 1 ? 'song' : 'songs'}`
                : `Add ${selectedCount} ${selectedCount === 1 ? 'song' : 'songs'}`}
            </Button>
          </div>

          {downloadError ? <p className="form-error">{downloadError}</p> : null}

          <ImportFailureNotice failures={failures} />

          {download ? (
            <div className="import-progress" role="status" aria-live="polite">
              <p className="lyrics-note">
                Downloading {download.done + 1}/{download.total}: {download.title}
                {download.totalBytes > 0
                  ? ` (${Math.round((download.bytes / download.totalBytes) * 100)}%)`
                  : '…'}
              </p>
              <div
                className="import-progress-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
              >
                <div className="import-progress-fill" style={{ width: `${progressPercent}%` }} />
              </div>
              <Button type="button" variant="secondary" onClick={cancelDownload}>
                Cancel
              </Button>
            </div>
          ) : null}

          <ImportPreviewTable
            rows={rows}
            selected={selected}
            onToggle={(index) =>
              setSelected((previous) =>
                previous.map((value, position) => (position === index ? !value : value)),
              )
            }
          />
          <p className="lyrics-note">
            Duplicate rows are skipped because the song is already in your library. Invalid rows
            cannot be selected. Songs longer than {MAX_TRACK_DURATION_SEC / 60} minutes are skipped
            while audio download is on.
            {truncated ? ' This playlist was shortened to the import limit.' : ''}
          </p>
        </section>
      ) : (
        <EmptyState
          title="No songs yet"
          description="Paste a YouTube or YouTube Music link to preview songs before adding them."
        />
      )}
    </div>
  )
}
