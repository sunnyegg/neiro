import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const button = cva(
  'inline-flex shrink-0 cursor-pointer appearance-none items-center justify-center gap-2 border border-solid font-sans text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-default disabled:opacity-40',
  {
    variants: {
      variant: {
        primary:
          'border-transparent bg-accent font-semibold text-accent-ink hover:not-disabled:bg-accent/85',
        secondary: 'border-glass-edge bg-ink/8 text-ink hover:not-disabled:bg-ink/14',
        // A faint outline for the icon action repeated on every row.
        subtle: 'border-glass-edge bg-transparent text-ink hover:not-disabled:bg-ink/10',
        // Icon controls of the player; accent while switched on.
        ghost:
          'border-transparent bg-transparent text-ink hover:not-disabled:bg-ink/10 aria-pressed:bg-ink/10 aria-pressed:text-accent-strong',
        quiet:
          'border-transparent bg-transparent text-muted underline-offset-4 hover:not-disabled:text-ink hover:not-disabled:underline',
        danger:
          'border-danger/55 bg-transparent text-danger hover:not-disabled:border-danger hover:not-disabled:bg-danger/10',
      },
      // md sits in toolbars and rows; lg sits beside text fields.
      size: {
        md: 'h-9 rounded-control px-3.5',
        lg: 'h-11 rounded-control px-4',
        icon: 'size-9 rounded-pill p-0',
        'icon-lg': 'size-11 rounded-pill p-0',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof button> & {
    /** Style the child element instead, e.g. a label that opens a file picker. */
    asChild?: boolean
  }

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      type={asChild ? undefined : 'button'}
      className={cn(button({ variant, size }), className)}
      {...props}
    />
  )
}
