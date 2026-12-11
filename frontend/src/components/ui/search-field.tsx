import type { ComponentProps } from 'react'
import { SearchIcon } from '@/components/Icons'
import { cn } from '@/lib/utils'

/** A rounded field with a magnifier; the pill shape keeps it apart from the buttons. */
export function SearchField({ className, ...props }: ComponentProps<'input'>) {
  return (
    <label
      className={cn(
        // The ring belongs to the whole field, so the input itself draws none.
        'flex h-9 min-w-56 flex-1 items-center gap-2 rounded-pill border border-solid border-glass-edge bg-ink/8 px-3.5 text-muted outline-accent-strong has-focus-visible:border-accent-strong has-focus-visible:outline-2 has-focus-visible:-outline-offset-1',
        className,
      )}
    >
      <SearchIcon size={14} aria-hidden="true" />
      <input
        type="search"
        className="m-0 h-full w-full min-w-0 appearance-none rounded-none border-0 bg-transparent p-0 font-sans text-sm text-ink outline-none placeholder:text-muted"
        {...props}
      />
    </label>
  )
}
