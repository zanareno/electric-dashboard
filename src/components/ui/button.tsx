import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-[15px] font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-cons focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-50 cursor-pointer active:scale-[.98] [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-ink text-card hover:opacity-90',
        accent: 'bg-cons text-white hover:brightness-110',
        outline: 'border border-line bg-card hover:bg-soft',
        ghost: 'hover:bg-soft',
      },
      size: { default: 'h-11 px-5', sm: 'h-9 px-3 text-sm', lg: 'h-12 px-6 text-base' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)
export function Button({ className, variant, size, asChild, ...p }: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const C = asChild ? Slot : 'button'
  return <C className={cn(buttonVariants({ variant, size }), className)} {...p} />
}
