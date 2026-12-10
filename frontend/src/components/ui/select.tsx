import type { ComponentProps } from 'react'
import { ChevronDownIcon } from '@/components/Icons'
import { cn } from '@/lib/utils'

type SelectProps = ComponentProps<'select'> & {
  /** md matches buttons in a toolbar; lg matches text fields. */
  selectSize?: 'md' | 'lg'
}

/**
 * Always use this instead of a bare <select>: without appearance-none WebKitGTK,
 * the desktop window's engine, draws its own grey button.
 */
export function Select({ className, selectSize = 'md', ...props }: SelectProps) {
  return (
    <span className={cn('relative inline-flex min-w-0 items-center', className)}>
      <select
        className={cn(
          'm-0 w-full cursor-pointer appearance-none rounded-control border border-solid border-glass-edge pr-8 pl-3 font-sans text-sm text-ink hover:bg-ink/10 disabled:cursor-default disabled:opacity-40 [&>option]:bg-surface [&>option]:text-ink',
          selectSize === 'md' ? 'h-9 bg-ink/8' : 'h-11 bg-ink/8',
        )}
        {...props}
      />
      <ChevronDownIcon
        size={14}
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 text-muted"
      />
    </span>
  )
}
