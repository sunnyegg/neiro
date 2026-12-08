import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** A range input: thin track, square accent thumb. Seek position and volume. */
export function Slider({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="range"
      className={cn(
        'm-0 h-4 min-w-0 cursor-pointer appearance-none bg-transparent disabled:cursor-default disabled:opacity-50',
        '[&::-webkit-slider-runnable-track]:h-0.5 [&::-webkit-slider-runnable-track]:bg-rule-strong',
        '[&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-2 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:ring-1 [&::-webkit-slider-thumb]:ring-accent-strong',
        '[&::-moz-range-track]:h-0.5 [&::-moz-range-track]:bg-rule-strong [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-2 [&::-moz-range-thumb]:rounded-none [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-accent',
        className,
      )}
      {...props}
    />
  )
}
