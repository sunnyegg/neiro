import { cn } from '@/lib/utils'

type SegmentedProps<T extends string> = {
  /** Names the group for screen readers. */
  label: string
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (value: T) => void
}

/** A few exclusive choices shown side by side, such as the library view. */
export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  const index = Math.max(
    0,
    options.findIndex(([option]) => option === value),
  )
  return (
    <div
      role="group"
      aria-label={label}
      // Equal columns, so the highlight can slide by whole widths.
      className="relative inline-grid h-9 shrink-0 auto-cols-fr grid-flow-col rounded-control border border-solid border-glass-edge bg-ink/8 p-0.5"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0.5 left-0.5 rounded-chip bg-accent transition-transform duration-300 ease-out"
        style={{
          width: `calc((100% - 0.25rem) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            'relative cursor-pointer appearance-none rounded-chip border-0 bg-transparent px-3 font-sans text-sm font-medium transition-colors',
            value === option ? 'text-accent-ink' : 'text-muted hover:bg-ink/10 hover:text-ink',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
