import type { ComponentProps, CSSProperties } from 'react'
import { cn } from '@/lib/utils'

type SliderProps = Omit<ComponentProps<'input'>, 'type'> & {
  /** Colours the track up to the thumb. Needs a controlled `value`. */
  filled?: boolean
}

/** A range input: thin rounded track, round accent thumb. Seek position and volume. */
export function Slider({ className, filled = false, style, ...props }: SliderProps) {
  const min = Number(props.min ?? 0)
  const span = Number(props.max ?? 100) - min
  // The thumb covers the few pixels between this and its own centre.
  const percent = filled && span > 0 ? ((Number(props.value) - min) / span) * 100 : 0

  return (
    <input
      type="range"
      className={cn(
        'm-0 h-4 min-w-0 cursor-pointer appearance-none bg-transparent disabled:cursor-default disabled:opacity-50',
        '[&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-pill [&::-webkit-slider-runnable-track]:bg-ink/20',
        '[&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-pill [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:ring-1 [&::-webkit-slider-thumb]:ring-glass-edge',
        '[&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-pill [&::-moz-range-track]:bg-ink/20 [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-pill [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-accent',
        // WebKit has no pseudo-element for the passed part, so it is painted on the track.
        filled &&
          '[&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--color-accent)_var(--filled),transparent_var(--filled))] [&::-moz-range-progress]:h-1 [&::-moz-range-progress]:rounded-pill [&::-moz-range-progress]:bg-accent',
        className,
      )}
      style={{ ...style, '--filled': `${percent}%` } as CSSProperties}
      {...props}
    />
  )
}
