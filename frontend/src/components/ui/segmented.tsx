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
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex h-9 shrink-0 gap-0.5 rounded-control border border-solid border-glass-edge bg-ink/8 p-0.5"
    >
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            'cursor-pointer appearance-none rounded-chip border-0 px-3 font-sans text-sm font-medium transition-colors',
            value === option
              ? 'bg-accent text-accent-ink'
              : 'bg-transparent text-muted hover:bg-ink/10 hover:text-ink',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
