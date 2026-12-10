import { cn } from '@/lib/utils'

type ListItemProps = {
  title: string
  meta: string
  active: boolean
  onClick: () => void
}

/** A selectable entry in the list column of MasterDetail. Put it in a <ul>. */
export function ListItem({ title, meta, active, onClick }: ListItemProps) {
  return (
    <li
      className={cn(
        'rounded-control',
        active && 'bg-ink/8',
      )}
    >
      <button
        type="button"
        aria-current={active ? 'true' : undefined}
        onClick={onClick}
        className="flex w-full cursor-pointer appearance-none flex-col gap-0.5 border-0 bg-transparent px-0 rounded-control px-3 py-2.5 text-left font-sans text-base text-ink hover:bg-ink/6"
      >
        <span className={cn('truncate font-semibold tracking-tight', active && 'text-accent-strong')}>
          {title}
        </span>
        <span className="truncate text-sm text-muted">{meta}</span>
      </button>
    </li>
  )
}
