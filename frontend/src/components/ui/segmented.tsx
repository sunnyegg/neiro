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
      className="inline-flex h-9 shrink-0 border border-solid border-rule-strong"
    >
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            'cursor-pointer appearance-none rounded-none border-0 border-r border-solid border-rule-strong bg-transparent px-3 font-mono text-xs font-semibold tracking-wide uppercase last:border-r-0',
            value === option ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
