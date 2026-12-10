import type { ComponentProps } from 'react'
import { SearchIcon } from '@/components/Icons'
import { cn } from '@/lib/utils'

/** A rounded field with a magnifier; the pill shape keeps it apart from the buttons. */
export function SearchField({ className, ...props }: ComponentProps<'input'>) {
  return (
    <label
      className={cn(
        'flex h-9 min-w-56 flex-1 items-center gap-2 rounded-pill border border-solid border-glass-edge bg-ink/8 px-3.5 text-muted focus-within:border-accent-strong',
        className,
      )}
    >
      <SearchIcon size={14} aria-hidden="true" />
      <input
        type="search"
        className="m-0 h-full w-full min-w-0 appearance-none rounded-none border-0 bg-transparent p-0 font-sans text-sm text-ink placeholder:text-muted"
        {...props}
      />
    </label>
  )
}
