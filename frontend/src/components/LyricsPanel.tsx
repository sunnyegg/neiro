import { useEffect, useMemo, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FileButton } from '@/components/ui/file-button'
import { Textarea } from '@/components/ui/textarea'
import { LoaderIcon, PencilIcon, TrashIcon, UploadIcon } from '@/components/Icons'
import { activeLineIndex, parseLrc } from '@/lib/lrc'
import { cn } from '@/lib/utils'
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

  const panel = 'flex min-w-0 flex-col gap-4'
  const note = 'm-0 text-sm leading-relaxed text-muted'
  const line = 'm-0 mb-2 leading-relaxed whitespace-pre-wrap wrap-anywhere'

  if (editing) {
    return (
      <div className={panel}>
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={10}
          aria-label="Edit lyrics"
          placeholder="Paste plain lyrics or LRC format ([mm:ss.xx] text)"
        />
        <div className="flex gap-2">
          <Button variant="primary" onClick={saveEdit} disabled={!draft.trim()}>
            Save lyrics
          </Button>
          <Button onClick={() => setEditing(false)}>Cancel</Button>
        </div>
      </div>
    )
  }

  if (lyrics?.instrumental) {
    return (
      <div className={panel}>
        <p className={note}>This track is instrumental. No lyrics.</p>
        <div className="flex gap-2">
          <Button onClick={startEdit}>Write manually</Button>
        </div>
      </div>
    )
  }

  if (!lyrics || !lyrics.text.trim()) {
    return (
      <div className={panel}>
        {lookup === 'loading' ? (
          <p className={cn(note, 'flex items-center gap-2')}>
            <LoaderIcon size={14} className="animate-spin" aria-hidden="true" /> Searching for
            lyrics…
          </p>
        ) : lookup === 'notfound' ? (
          <p className={note}>
            No lyrics found on LRCLIB or YouTube. Check the title and artist, then search again or
            write them manually.
          </p>
        ) : lookup === 'error' ? (
          <p className={note}>Lyrics lookup failed. Check your connection and try again.</p>
        ) : (
          <p className={note}>No lyrics saved yet.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={onFetch}>Search lyrics</Button>
          <Button onClick={startEdit}>Write manually</Button>
        </div>
      </div>
    )
  }

  // Fills the drawer, so only the text scrolls and the actions stay in view.
  const view =
    'min-h-24 flex-1 overflow-y-auto border-0 border-y border-solid border-rule py-3 [scrollbar-width:thin]'

  return (
    <div className={cn(panel, 'min-h-0 flex-1')}>
      <div className="flex flex-wrap gap-1.5">
        <Badge>{SOURCE_LABELS[lyrics.source]}</Badge>
        {lyrics.synced ? <Badge tone="accent">Synced</Badge> : null}
      </div>

      {timed ? (
        <div className={view} ref={scrollRef} aria-live="off">
          {timed.map((item, index) => (
            <p
              key={`${item.timeMs}-${index}`}
              ref={index === activeIndex ? activeRef : undefined}
              aria-current={index === activeIndex ? 'true' : undefined}
              className={cn(
                line,
                'relative pl-3 transition-colors',
                index === activeIndex
                  ? 'font-semibold text-ink before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:bg-accent-strong'
                  : 'text-muted',
              )}
            >
              {item.text || '♪'}
            </p>
          ))}
        </div>
      ) : (
        <div className={view}>
          {lyrics.text.split('\n').map((text, index) => (
            <p key={index} className={line}>
              {text || ' '}
            </p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={startEdit}>
          <PencilIcon size={14} aria-hidden="true" /> Edit
        </Button>
        <FileButton
          label="Upload .txt / .lrc"
          accept=".txt,.lrc,text/plain"
          size="md"
          visibleText
          onFiles={(files) => {
            if (files[0]) onUpload(files[0])
          }}
        >
          <UploadIcon size={14} aria-hidden="true" /> Upload .txt / .lrc
        </FileButton>
        <Button variant="quiet" onClick={onRemove}>
          <TrashIcon size={14} aria-hidden="true" /> Remove
        </Button>
      </div>
    </div>
  )
}
