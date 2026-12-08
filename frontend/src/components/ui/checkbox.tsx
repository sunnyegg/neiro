import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Checkbox({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="checkbox"
      className={cn(
        'm-0 grid size-4 shrink-0 cursor-pointer appearance-none place-content-center rounded-none border border-solid border-rule-strong bg-transparent hover:border-ink checked:border-accent-strong checked:bg-accent-strong disabled:cursor-default disabled:opacity-40',
        'before:size-2.5 before:scale-0 before:bg-ground before:[clip-path:polygon(14%_44%,0_65%,50%_100%,100%_16%,80%_0%,43%_62%)] checked:before:scale-100',
        className,
      )}
      {...props}
    />
  )
}
