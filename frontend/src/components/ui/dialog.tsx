import * as Radix from '@radix-ui/react-dialog'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const WIDTHS = {
  sm: 'w-[min(440px,calc(100vw-32px))]',
  md: 'w-[min(520px,calc(100vw-32px))]',
  lg: 'w-[min(640px,calc(100vw-32px))]',
}

type DialogProps = {
  title: string
  description?: string
  size?: keyof typeof WIDTHS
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
  footer,
  children,
  onClose,
  onOpenAutoFocus,
}: DialogProps) {
  return (
    <Radix.Root
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <Radix.Content
          onOpenAutoFocus={onOpenAutoFocus}
          className={cn(
            'fixed top-1/2 left-1/2 z-51 flex max-h-[calc(100vh-32px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto border border-solid border-rule-strong bg-surface p-6',
            WIDTHS[size],
          )}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className="flex flex-col gap-2">
            <Radix.Title className="m-0 text-lg font-semibold tracking-tight">{title}</Radix.Title>
            {description ? (
              <Radix.Description className="m-0 text-sm text-muted">{description}</Radix.Description>
            ) : null}
          </div>
          {children}
          {footer ? <div className="flex justify-end gap-2">{footer}</div> : null}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}
