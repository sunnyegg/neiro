import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

type BadgeProps = ComponentProps<'span'> & { tone?: 'neutral' | 'accent' }

export function Badge({ className, tone = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-block border border-solid px-1.5 py-0.5 font-mono text-xs tracking-wide whitespace-nowrap uppercase',
        tone === 'accent'
          ? 'border-accent-strong/55 text-accent-strong'
          : 'border-rule-strong text-muted',
        className,
      )}
      {...props}
    />
  )
}
