import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const button = cva(
  'inline-flex shrink-0 cursor-pointer appearance-none items-center justify-center gap-2 rounded-none border border-solid font-mono text-xs font-semibold tracking-wide whitespace-nowrap uppercase transition-colors disabled:cursor-default disabled:opacity-40',
  {
    variants: {
      variant: {
        primary: 'border-accent-strong bg-accent text-accent-ink hover:not-disabled:bg-accent/85',
        secondary:
          'border-rule-strong bg-transparent text-ink hover:not-disabled:border-ink hover:not-disabled:bg-surface',
        // A faint outline for the icon action repeated on every row.
        subtle: 'border-rule bg-transparent text-ink hover:not-disabled:border-ink',
        // Icon controls of the player; accent while switched on.
        ghost:
          'border-transparent bg-transparent text-ink hover:not-disabled:border-rule-strong aria-pressed:border-accent-strong aria-pressed:text-accent-strong',
        quiet:
          'border-transparent bg-transparent text-muted underline-offset-4 hover:not-disabled:text-ink hover:not-disabled:underline',
        danger:
          'border-danger/55 bg-transparent text-danger hover:not-disabled:border-danger hover:not-disabled:bg-danger/10',
      },
      // md sits in toolbars and rows; lg sits beside text fields.
      size: {
        md: 'h-9 px-3.5',
        lg: 'h-11 px-4',
        icon: 'size-9 p-0',
        'icon-lg': 'size-11 p-0',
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
