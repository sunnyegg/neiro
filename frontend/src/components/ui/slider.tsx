import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** A range input: thin rounded track, round accent thumb. Seek position and volume. */
export function Slider({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="range"
      className={cn(
        'm-0 h-4 min-w-0 cursor-pointer appearance-none bg-transparent disabled:cursor-default disabled:opacity-50',
        '[&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-pill [&::-webkit-slider-runnable-track]:bg-ink/20',
        '[&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-pill [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:ring-1 [&::-webkit-slider-thumb]:ring-glass-edge',
        '[&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-pill [&::-moz-range-track]:bg-ink/20 [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-pill [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-accent',
        className,
      )}
      {...props}
    />
  )
}
