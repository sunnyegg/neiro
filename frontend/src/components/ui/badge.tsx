import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

type BadgeProps = ComponentProps<'span'> & { tone?: 'neutral' | 'accent' }

export function Badge({ className, tone = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-block rounded-pill border border-solid px-2 py-0.5 font-sans text-xs font-medium whitespace-nowrap',
        tone === 'accent'
          ? 'border-accent-strong/55 text-accent-strong'
          : 'border-glass-edge bg-ink/8 text-muted',
        className,
      )}
      {...props}
    />
  )
}
