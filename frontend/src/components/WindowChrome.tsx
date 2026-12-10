import { CloseIcon, MaximiseIcon, MinimiseIcon } from '@/components/Icons'
import { Button } from '@/components/ui/button'
import type { WindowControls } from '@/lib/windowChrome'

/**
 * The window bar of a frameless window: a strip along the top edge to drag by (double
 * click maximises) and the three window buttons in a small glass pill.
 */
export function WindowChrome({ controls }: { controls: WindowControls }) {
  return (
    <>
      <div aria-hidden="true" className="window-edge pointer-events-none fixed inset-0 z-60" />
      <div
        aria-hidden="true"
        className="window-drag fixed inset-x-0 top-0 z-10 h-12"
        onDoubleClick={controls.toggleMaximise}
      />
      <div
        role="group"
        aria-label="Window controls"
        className="glass fixed top-1 right-3 z-50 flex gap-0.5 rounded-pill p-0.5"
      >
        <Button variant="ghost" size="icon" aria-label="Minimise" onClick={controls.minimise}>
          <MinimiseIcon size={16} aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Maximise" onClick={controls.toggleMaximise}>
          <MaximiseIcon size={14} aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close"
          className="hover:not-disabled:bg-danger/20 hover:not-disabled:text-danger"
          onClick={controls.close}
        >
          <CloseIcon size={16} aria-hidden="true" />
        </Button>
      </div>
    </>
  )
}
