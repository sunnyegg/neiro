import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'm-0 min-h-56 w-full resize-y rounded-control border border-solid border-glass-edge bg-ink/8 px-3 py-2.5 font-sans text-sm leading-relaxed text-ink placeholder:text-muted focus-visible:border-accent-strong focus-visible:-outline-offset-1',
        className,
      )}
      {...props}
    />
  )
}
