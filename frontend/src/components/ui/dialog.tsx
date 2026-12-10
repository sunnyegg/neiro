import * as Radix from '@radix-ui/react-dialog'
import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

const WIDTHS = {
  sm: 'w-[min(440px,calc(100vw-32px))]',
  md: 'w-[min(520px,calc(100vw-32px))]',
  lg: 'w-[min(640px,calc(100vw-32px))]',
}

/**
 * A dialog is unmounted by whoever opened it, so it cannot animate its own exit.
 * Instead it leaves a lifeless copy of itself behind that fades out and removes
 * itself. This covers every way of closing (Escape, buttons, a finished action).
 */
function useExitGhost() {
  // Radix mounts the portal after this component, and refs are already empty when
  // the cleanup runs, so the nodes are remembered as they appear.
  const found = useRef<{ overlay: HTMLElement | null; content: HTMLElement | null }>({
    overlay: null,
    content: null,
  })
  const overlay = useCallback((node: HTMLElement | null) => {
    if (node) found.current.overlay = node
  }, [])
  const content = useCallback((node: HTMLElement | null) => {
    if (node) found.current.content = node
  }, [])

  useEffect(() => {
    const remembered = found.current
    return () => {
      const nodes = [
        [remembered.overlay, 'animate-fade-out', 'motion-safe:animate-fade'],
        [remembered.content, 'animate-dialog-out', 'motion-safe:animate-dialog'],
      ] as const
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const ghosts = nodes.flatMap(([node, animation, entrance]) => {
        if (!node) return []
        const ghost = node.cloneNode(true) as HTMLElement
        ghost.setAttribute('data-state', 'closed')
        ghost.setAttribute('aria-hidden', 'true')
        ghost.removeAttribute('id')
        ghost.inert = true
        ghost.classList.remove(entrance)
        ghost.classList.add(animation, 'pointer-events-none')
        ghost.addEventListener('animationend', (event) => {
          // Animations of the content inside also bubble up to here.
          if (event.target === ghost) ghost.remove()
        })
        // In case the animation never ends, e.g. in a hidden window.
        window.setTimeout(() => ghost.remove(), 600)
        return [ghost]
      })
      // React runs this cleanup too when it only re-runs effects (Strict Mode in
      // development); then the dialog is still on the page and needs no ghost.
      queueMicrotask(() => {
        if (nodes[1][0]?.isConnected) return
        document.body.append(...ghosts)
      })
    }
  }, [])

  return { overlay, content }
}

type DialogProps = {
  title: string
  description?: string
  size?: keyof typeof WIDTHS
  /** Shown beside the title, e.g. cover art. */
  media?: ReactNode
  /** Action buttons, right-aligned; the main action goes last. */
  footer?: ReactNode
  children?: ReactNode
  /** Escape or a click outside. */
  onClose: () => void
  onOpenAutoFocus?: Radix.DialogContentProps['onOpenAutoFocus']
}

/** Open while mounted. */
export function Dialog({
  title,
  description,
  size = 'sm',
  media,
  footer,
  children,
  onClose,
  onOpenAutoFocus,
}: DialogProps) {
  const ghost = useExitGhost()
  return (
    <Radix.Root
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <Radix.Portal>
        <Radix.Overlay
          ref={ghost.overlay}
          className="fixed inset-0 z-50 bg-scrim backdrop-blur-sm motion-safe:animate-fade"
        />
        <Radix.Content
          ref={ghost.content}
          onOpenAutoFocus={onOpenAutoFocus}
          className={cn(
            // Same z-index as the overlay: a dialog opened from a dialog then dims it. Centred with
            // auto margins, not a translate: a translate can land on half a pixel and blur the text.
            'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100vh-32px)] flex-col gap-4 glass-strong rounded-panel p-6 focus-visible:outline-none motion-safe:animate-dialog',
            WIDTHS[size],
          )}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className="flex shrink-0 items-center gap-4">
            {media}
            <div className="flex min-w-0 flex-col gap-2">
              <Radix.Title className="m-0 text-lg font-semibold tracking-tight wrap-anywhere">
                {title}
              </Radix.Title>
              {description ? (
                <Radix.Description className="m-0 text-sm text-muted">
                  {description}
                </Radix.Description>
              ) : null}
            </div>
          </div>
          {children ? (
            // The padding keeps focus rings from being clipped by the scroll box.
            <div className="-m-1 flex min-h-0 flex-col gap-4 overflow-y-auto p-1">{children}</div>
          ) : null}
          {footer ? <div className="flex shrink-0 justify-end gap-2">{footer}</div> : null}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}
