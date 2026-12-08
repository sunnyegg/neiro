import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'm-0 min-h-56 w-full resize-y rounded-none border border-solid border-rule-strong bg-surface px-3 py-2.5 font-mono text-sm leading-relaxed text-ink placeholder:text-muted focus-visible:border-accent-strong focus-visible:-outline-offset-1',
        className,
      )}
      {...props}
    />
  )
}
