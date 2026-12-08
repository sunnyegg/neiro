import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/legacy-button'
import { ImportFailureNotice } from '@/components/ImportFailureNotice'
import { ImportPreviewTable } from '@/components/ImportPreviewTable'
import { LoaderIcon } from '@/components/Icons'
import { classifyRow, existingKeys, type ImportPreviewRow } from '@/lib/importModel'
import { audioDurationSec } from '@/lib/ingest'
import { albumTitleFromPlaylist } from '@/lib/albums'
import { MAX_TRACK_DURATION_SEC } from '@/lib/limits'
import {
  downloadYoutubeAudio,
  downloadYoutubeArtwork,
  fileNameFor,
  TrackUnavailableError,
  type YtdlpResolveResult,
  type TrackFailure,
} from '@/lib/ytdlp'
import type { Song } from '@/types'

export type ImportCommitRow = {
  row: ImportPreviewRow
  audio?: { blob: Blob; fileName: string }
  artwork?: Blob
}

export type ImportCommit = {
  /** Playlist to create for these songs; null adds them to the library only. */
  name: string | null
  rows: ImportCommitRow[]
}

type ImportDialogProps = {
  target: YtdlpResolveResult
  existingSongs: Song[]
  onClose: () => void
  onCommit: (commit: ImportCommit) => Promise<void>
  onFailures: (failures: TrackFailure[]) => void
}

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

function previewRows(
  target: YtdlpResolveResult,
  existingSongs: Song[],
  keepAudio: boolean,
): ImportPreviewRow[] {
  const keys = existingKeys(existingSongs)
  // Long songs can still be saved as links when audio is not downloaded.
  const maxDurationSec = keepAudio ? MAX_TRACK_DURATION_SEC : null
  return target.items.map((item) =>
    classifyRow(
      {
        title: item.title,
        artist: item.artist,
        album: item.album,
        durationSec: item.durationSec,
        url: `https://www.youtube.com/watch?v=${item.videoId}`,
      },
      keys,
      { maxDurationSec },
    ),
  )
}

/** Confirms what a YouTube link will add before anything is downloaded. */
export function ImportDialog({
  target,
  existingSongs,
  onClose,
  onCommit,
  onFailures,
}: ImportDialogProps) {
  // An album shows up in the library by itself, so it gets no playlist.
  const albumTitle = target.kind === 'playlist' ? albumTitleFromPlaylist(target.title) : ''
  const isPlaylist = target.kind === 'playlist' && !albumTitle
  const [keepAudio, setKeepAudio] = useState(true)
  const [rows, setRows] = useState(() => previewRows(target, existingSongs, true))
  const [selected, setSelected] = useState(() => rows.map((row) => row.status === 'recognized'))
  const [playlistName, setPlaylistName] = useState(target.title || 'YouTube Music')
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [failures, setFailures] = useState<TrackFailure[]>([])
  const [download, setDownload] = useState<DownloadState | null>(null)
  const [saving, setSaving] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortRef.current?.abort(), [])

  function changeKeepAudio(next: boolean) {
    setKeepAudio(next)
    const nextRows = previewRows(target, existingSongs, next)
    setRows(nextRows)
    setSelected(nextRows.map((row) => row.status === 'recognized'))
  }

  const busy = saving || download !== null
  const selectedCount = selected.filter(Boolean).length
  const canCommit = selectedCount > 0 && (!isPlaylist || playlistName.trim().length > 0)
  const willDownload = keepAudio && rows.some((row, index) => selected[index] && row.videoId)

  async function commitImport() {
    if (!canCommit || busy) return
    const chosen = rows.filter((_, index) => selected[index])
    const name = isPlaylist ? playlistName.trim().slice(0, 80) : null

    if (!willDownload) {
      setSaving(true)
      await onCommit({ name, rows: chosen.map((row) => ({ row })) })
      onClose()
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
      if (committed.length === 0) {
        setDownload(null)
        setDownloadError('No songs could be imported. Check the failed songs below and try again.')
        return
      }
      setDownload(null)
      setSaving(true)
      await onCommit({ name, rows: committed })
      // The dialog closes now, so the page has to report what was left out.
      if (failed.length > 0) onFailures(failed)
      onClose()
    } catch (cause) {
      setDownload(null)
      setSaving(false)
      if (isAbort(cause)) return
      setDownloadError(
        `Download failed: ${cause instanceof Error ? cause.message : 'unknown error'}. No songs were added. Try again.`,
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

  const countLabel = `${selectedCount} ${selectedCount === 1 ? 'song' : 'songs'}`
  const actionLabel = rows.every((row) => row.status !== 'recognized')
    ? 'Nothing new to add'
    : selectedCount === 0
      ? 'Select songs to add'
      : willDownload
        ? `Download ${countLabel}`
        : `Add ${countLabel}`

  return (
    <Dialog.Root
      open
      onOpenChange={(next) => {
        if (!next && !busy) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="confirm-overlay" />
        <Dialog.Content
          className="confirm-dialog import-dialog"
          // Otherwise the playlist name opens focused with its text selected.
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            ;(event.currentTarget as HTMLElement).focus()
          }}
        >
          <div>
            <Dialog.Title className="confirm-title">
              {albumTitle ? 'Add album' : isPlaylist ? 'Import playlist' : 'Add song'}
            </Dialog.Title>
            <Dialog.Description className="confirm-description">
              {albumTitle
                ? `${albumTitle}. Choose which songs to add to your library.`
                : isPlaylist
                  ? 'Choose which songs to add. They are also saved as a new playlist.'
                  : 'Check the song before adding it to your library.'}
            </Dialog.Description>
          </div>

          {isPlaylist ? (
            <input
              className="input"
              value={playlistName}
              onChange={(event) => setPlaylistName(event.target.value)}
              placeholder="Imported playlist name"
              aria-label="Imported playlist name"
              maxLength={80}
              disabled={busy}
            />
          ) : null}

          <ImportPreviewTable
            rows={rows}
            selected={selected}
            disabled={busy}
            onToggle={(index) =>
              setSelected((previous) =>
                previous.map((value, position) => (position === index ? !value : value)),
              )
            }
            onToggleAll={(next) =>
              setSelected(rows.map((row) => next && row.status === 'recognized'))
            }
          />
          {target.truncated ? (
            <p className="lyrics-note">This playlist was shortened to the import limit.</p>
          ) : null}

          <label className="check-row">
            <input
              type="checkbox"
              checked={keepAudio}
              onChange={(event) => changeKeepAudio(event.target.checked)}
              disabled={busy}
            />
            Download audio to this device. If off, songs stay linked to YouTube only.
          </label>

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
            </div>
          ) : null}

          <div className="confirm-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={download ? cancelDownload : onClose}
              disabled={saving}
            >
              {download ? 'Stop download' : 'Cancel'}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!canCommit || busy}
              onClick={() => void commitImport()}
            >
              {busy ? <LoaderIcon size={14} className="spin" aria-hidden="true" /> : null}
              {actionLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
