import { useEffect, useState } from 'react'

const FADE_MS = 1300

/**
 * The layer behind the whole app that the glass blurs. It takes its colour from
 * the cover of the song that is playing, and falls back to a violet wash.
 * Mount it once, as the first child of an `isolate` root.
 */
export function Backdrop({ imageUrl }: { imageUrl: string | null }) {
  // The previous cover stays underneath until the new one has faded in.
  const [covers, setCovers] = useState<{ current: string | null; previous: string | null }>({
    current: imageUrl,
    previous: null,
  })

  if (covers.current !== imageUrl) setCovers({ current: imageUrl, previous: covers.current })

  useEffect(() => {
    if (!covers.previous) return
    const timer = window.setTimeout(() => setCovers((now) => ({ ...now, previous: null })), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [covers.previous])

  const layers = [covers.previous, covers.current].filter((url): url is string => url !== null)

  return (
    <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden bg-wash">
      {layers.map((url) => (
        // Blurring a quarter-size copy and scaling it up looks the same and is much cheaper to repaint.
        <div
          key={url}
          className="absolute top-1/2 left-1/2 size-1/4 -translate-x-1/2 -translate-y-1/2 scale-500"
        >
          <img
            src={url}
            alt=""
            className="size-full object-cover opacity-60 blur-lg saturate-200 motion-safe:animate-wash"
          />
        </div>
      ))}
      {/* Keeps text readable whatever the cover looks like. */}
      <div className="absolute inset-0 bg-ground/40" />
    </div>
  )
}
