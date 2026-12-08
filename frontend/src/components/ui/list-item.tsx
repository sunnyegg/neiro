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
        'relative border-0 border-b border-solid border-rule',
        active &&
          'before:absolute before:inset-y-2 before:-left-2.5 before:w-0.5 before:bg-accent-strong',
      )}
    >
      <button
        type="button"
        aria-current={active ? 'true' : undefined}
        onClick={onClick}
        className="flex w-full cursor-pointer appearance-none flex-col gap-0.5 border-0 bg-transparent px-0 py-3 text-left font-sans text-base text-ink hover:bg-ink/5"
      >
        <span className={cn('truncate font-semibold tracking-tight', active && 'text-accent-strong')}>
          {title}
        </span>
        <span className="truncate font-mono text-xs tracking-wide text-muted uppercase">{meta}</span>
      </button>
    </li>
  )
}
