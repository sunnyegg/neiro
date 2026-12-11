import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/utils'

type Thumb = { top: number; height: number }

/**
 * The page's scrollbar, drawn here instead of by the engine so it can start below the window
 * buttons of a frameless window (the native one always spans the whole height). The page still
 * scrolls natively in <body>; this only shows where it is and lets it be dragged.
 */
export function ScrollRail() {
  const rail = useRef<HTMLDivElement>(null)
  const drag = useRef<{ startY: number; startScroll: number } | null>(null)
  const [thumb, setThumb] = useState<Thumb | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const body = document.body
    // Tells index.css to hide the native scrollbar while this one is shown.
    document.documentElement.dataset.scrollRail = ''

    function measure() {
      const track = rail.current?.clientHeight ?? 0
      const overflow = body.scrollHeight - body.clientHeight
      if (overflow <= 1 || track <= 0) return setThumb(null)
      const height = Math.min(track, Math.max(40, (track * body.clientHeight) / body.scrollHeight))
      const top = ((track - height) * body.scrollTop) / overflow
      setThumb((previous) =>
        previous && previous.top === top && previous.height === height ? previous : { top, height },
      )
    }

    measure()
    body.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    // The page grows and shrinks as screens change, which fires no scroll event.
    const observer = new ResizeObserver(measure)
    for (const child of body.children) observer.observe(child)
    return () => {
      body.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
      observer.disconnect()
      delete document.documentElement.dataset.scrollRail
    }
  }, [])

  /** Scroll so that the thumb is centred on a pointer position within the track. */
  function jumpTo(event: PointerEvent<HTMLDivElement>) {
    const track = rail.current
    if (!track || !thumb) return
    const body = document.body
    const room = track.clientHeight - thumb.height
    const centred = event.clientY - track.getBoundingClientRect().top - thumb.height / 2
    body.scrollTop = (Math.min(room, Math.max(0, centred)) / room) * (body.scrollHeight - body.clientHeight)
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startY: event.clientY, startScroll: document.body.scrollTop }
    setDragging(true)
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    const track = rail.current
    if (!start || !track || !thumb) return
    const body = document.body
    const room = track.clientHeight - thumb.height
    body.scrollTop =
      start.startScroll + ((event.clientY - start.startY) * (body.scrollHeight - body.clientHeight)) / room
  }

  function endDrag() {
    drag.current = null
    setDragging(false)
  }

  return (
    <div
      ref={rail}
      aria-hidden="true"
      onPointerDown={jumpTo}
      // Below the 48px window buttons and clear of the rounded bottom corner.
      className="fixed top-12 right-0 bottom-4 z-20 w-3.5"
    >
      {thumb ? (
        <div
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          style={{ top: thumb.top, height: thumb.height }}
          className={cn(
            'absolute inset-x-1 rounded-pill transition-colors',
            dragging ? 'bg-accent-strong' : 'bg-lilac/55 hover:bg-accent-strong',
          )}
        />
      ) : null}
    </div>
  )
}
