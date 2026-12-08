import type { ComponentProps } from 'react'
import { SearchIcon } from '@/components/Icons'
import { cn } from '@/lib/utils'

/** Underlined, so it reads as a place to type rather than another button. */
export function SearchField({ className, ...props }: ComponentProps<'input'>) {
  return (
    <label
      className={cn(
        'flex h-9 min-w-56 flex-1 items-center gap-2 border-0 border-b border-solid border-rule-strong text-muted focus-within:border-accent-strong',
        className,
      )}
    >
      <SearchIcon size={14} aria-hidden="true" />
      <input
        type="search"
        className="m-0 h-full w-full min-w-0 appearance-none rounded-none border-0 bg-transparent p-0 font-mono text-sm text-ink placeholder:text-muted"
        {...props}
      />
    </label>
  )
}
