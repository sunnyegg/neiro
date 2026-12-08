import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/legacy-button'
import { LoaderIcon, PencilIcon, TrashIcon, UploadIcon } from '@/components/Icons'
import { activeLineIndex, parseLrc } from '@/lib/lrc'
import type { Lyrics, LyricsSource } from '@/types'

const SOURCE_LABELS: Record<LyricsSource, string> = {
  lrclib: 'LRCLIB',
  'youtube-music': 'YouTube Music',
  youtube: 'YouTube subtitles',
  manual: 'Manual edit',
  file: 'Lyrics file',
}

export type LyricsLookup = 'idle' | 'loading' | 'notfound' | 'error'

type LyricsPanelProps = {
  lyrics: Lyrics | undefined
  lookup: LyricsLookup
  currentTimeMs: number
  syncEnabled: boolean
  onFetch: () => void
  onSave: (text: string) => void
  onUpload: (file: File) => void
  onRemove: () => void
}

export function LyricsPanel({
  lyrics,
  lookup,
  currentTimeMs,
  syncEnabled,
  onFetch,
  onSave,
  onUpload,
  onRemove,
}: LyricsPanelProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const activeRef = useRef<HTMLParagraphElement | null>(null)

  const lyricsText = lyrics?.text ?? ''
  const lyricsSynced = lyrics?.synced ?? false

  const timed = useMemo(
    () => (lyricsSynced ? parseLrc(lyricsText).lines : null),
    [lyricsText, lyricsSynced],
  )

  const activeIndex = timed && syncEnabled ? activeLineIndex(timed, currentTimeMs) : -1

  useEffect(() => {
    const container = scrollRef.current
    const element = activeRef.current
    if (!container || !element || activeIndex < 0) return

    const containerRect = container.getBoundingClientRect()
    const elementRect = element.getBoundingClientRect()
    const offsetInContainer = elementRect.top - containerRect.top - container.clientTop
    const target = Math.max(
      0,
      container.scrollTop + offsetInContainer - (container.clientHeight - elementRect.height) / 2,
    )

    if (Math.abs(container.scrollTop - target) > 24) container.scrollTop = target
  }, [activeIndex])

  function startEdit() {
    setDraft(lyrics?.text ?? '')
    setEditing(true)
  }

  function saveEdit() {
    onSave(draft)
    setEditing(false)
  }

  if (editing) {
    return (
      <div className="lyrics stack">
        <textarea
          className="input lyrics-editor"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={10}
          aria-label="Edit lyrics"
          placeholder="Paste plain lyrics or LRC format ([mm:ss.xx] text)"
        />
        <div className="row">
          <Button type="button" variant="primary" onClick={saveEdit} disabled={!draft.trim()}>
            Save lyrics
          </Button>
          <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      </div>
    )
  }

  if (lyrics?.instrumental) {
    return (
      <div className="lyrics stack">
        <p className="lyrics-note">This track is instrumental. No lyrics.</p>
        <div className="row">
          <Button type="button" variant="secondary" onClick={startEdit}>
            Write manually
          </Button>
        </div>
      </div>
    )
  }

  if (!lyrics || !lyrics.text.trim()) {
    return (
      <div className="lyrics stack">
        {lookup === 'loading' ? (
          <p className="lyrics-note row">
            <LoaderIcon size={14} className="spin" aria-hidden="true" /> Searching for lyrics…
          </p>
        ) : lookup === 'notfound' ? (
          <p className="lyrics-note">
            No lyrics found on LRCLIB or YouTube. Check the title and artist, then
            search again or write them manually.
          </p>
        ) : lookup === 'error' ? (
          <p className="lyrics-note">Lyrics lookup failed. Check your connection and try again.</p>
        ) : (
          <p className="lyrics-note">No lyrics saved yet.</p>
        )}
        <div className="row">
          <Button type="button" variant="secondary" onClick={onFetch}>
            Search lyrics
          </Button>
          <Button type="button" variant="secondary" onClick={startEdit}>
            Write manually
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="lyrics stack">
      <div className="lyrics-meta row">
        <span className="source-badge">
          {SOURCE_LABELS[lyrics.source]}
        </span>
        {lyrics.synced ? <span className="source-badge source-file">Synced</span> : null}
      </div>

      {timed ? (
        <div className="lyrics-view lyrics-synced" ref={scrollRef} aria-live="off">
          {timed.map((line, index) => (
            <p
              key={`${line.timeMs}-${index}`}
              ref={index === activeIndex ? activeRef : undefined}
              className={index === activeIndex ? 'is-active' : undefined}
            >
              {line.text || '♪'}
            </p>
          ))}
        </div>
      ) : (
        <div className="lyrics-view">
          {lyrics.text.split('\n').map((line, index) => (
            <p key={index}>{line || ' '}</p>
          ))}
        </div>
      )}

      <div className="row">
        <Button type="button" variant="secondary" onClick={startEdit}>
          <PencilIcon size={14} aria-hidden="true" /> Edit
        </Button>
        <label className="secondary-button file-button">
          <UploadIcon size={14} aria-hidden="true" /> Upload .txt / .lrc
          <input
            type="file"
            accept=".txt,.lrc,text/plain"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onUpload(file)
              event.target.value = ''
            }}
          />
        </label>
        <Button type="button" variant="quiet" onClick={onRemove}>
          <TrashIcon size={14} aria-hidden="true" /> Remove
        </Button>
      </div>
    </div>
  )
}
