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
        <img
          key={url}
          src={url}
          alt=""
          className="absolute inset-0 size-full scale-150 object-cover opacity-60 blur-3xl saturate-200 motion-safe:animate-wash"
        />
      ))}
      {/* Keeps text readable whatever the cover looks like. */}
      <div className="absolute inset-0 bg-ground/40" />
    </div>
  )
}
