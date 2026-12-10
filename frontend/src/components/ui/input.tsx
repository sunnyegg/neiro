import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

type InputProps = ComponentProps<'input'> & { inputSize?: 'md' | 'lg' }

export function Input({ className, inputSize = 'lg', ...props }: InputProps) {
  return (
    <input
      className={cn(
        'm-0 w-full min-w-0 appearance-none rounded-control border border-solid border-glass-edge bg-ink/8 px-3 font-sans text-sm text-ink placeholder:text-muted focus-visible:border-accent-strong focus-visible:-outline-offset-1 disabled:opacity-40',
        inputSize === 'md' ? 'h-9' : 'h-11',
        className,
      )}
      {...props}
    />
  )
}
