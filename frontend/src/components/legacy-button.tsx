import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

/** Button of the screens not yet moved to components/ui/button. */
const buttonVariants = cva(
  // Styled by styles.css only. Tailwind was not loaded when utilities were here.
  '',
  {
    variants: {
      variant: {
        primary: 'primary-button',
        secondary: 'secondary-button',
        quiet: 'quiet-button',
        ghost: 'icon-button',
        text: 'text-action',
        danger: 'danger-button',
      },
      size: {
        default: '',
        sm: '',
        icon: '',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button }
