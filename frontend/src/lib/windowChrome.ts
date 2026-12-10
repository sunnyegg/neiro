import { useEffect, useState } from 'react'

export type WindowControls = {
  minimise: () => void
  toggleMaximise: () => void
  close: () => void
}

/**
 * Whether the desktop shell opened this window without a bar of its own. Go sets the
 * flag when it creates the window; in a browser there is no such flag.
 */
export function isFrameless(target: unknown): boolean {
  const wails = (target as { _wails?: { flags?: { frameless?: unknown } } })._wails
  return wails?.flags?.frameless === true
}

const POLL_MS = 50
const POLL_LIMIT = 100

/**
 * The window controls, once the desktop shell says the window is frameless; null in
 * a browser and in windows that keep the system bar. The shell injects its flags when
 * the page has loaded, so they are polled for a few seconds.
 */
export function useWindowControls(): WindowControls | null {
  const [controls, setControls] = useState<WindowControls | null>(null)

  useEffect(() => {
    let cancelled = false
    let polls = 0
    const timer = window.setInterval(() => {
      if (isFrameless(window)) {
        window.clearInterval(timer)
        // Loaded only here: it also starts the drag and resize handling frameless windows need.
        import('@wailsio/runtime')
          .then(({ Window }) => {
            if (cancelled) return
            // Rounded corners and the edge line follow the maximised state, which no
            // event reports on its own, so it is read again whenever the size changes.
            document.documentElement.dataset.frameless = ''
            const syncMaximised = () => {
              Window.IsMaximised()
                .then((maximised) =>
                  document.documentElement.toggleAttribute('data-maximised', maximised),
                )
                .catch(() => undefined)
            }
            window.addEventListener('resize', syncMaximised)
            syncMaximised()
            setControls({
              minimise: () => void Window.Minimise(),
              toggleMaximise: () => void Window.ToggleMaximise(),
              close: () => void Window.Close(),
            })
          })
          .catch(() => undefined)
      } else if (++polls >= POLL_LIMIT) {
        window.clearInterval(timer)
      }
    }, POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  return controls
}
