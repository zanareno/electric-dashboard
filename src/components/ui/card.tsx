import * as React from 'react'
import { cn } from '@/lib/utils'
export function Card({ className, ...p }: React.ComponentProps<'div'>) {
  return <div className={cn('rounded-2xl border border-line bg-card shadow-[0_1px_0_rgba(0,0,0,.04),0_8px_24px_-12px_rgba(0,0,0,.12)]', className)} {...p} />
}
export function CardHeader({ className, ...p }: React.ComponentProps<'div'>) {
  return <div className={cn('flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6', className)} {...p} />
}
export function CardTitle({ className, ...p }: React.ComponentProps<'h3'>) {
  return <h3 className={cn('text-[17px] font-semibold leading-tight tracking-tight', className)} {...p} />
}
export function CardDescription({ className, ...p }: React.ComponentProps<'p'>) {
  return <p className={cn('mt-1 text-sm text-muted', className)} {...p} />
}
export function CardContent({ className, ...p }: React.ComponentProps<'div'>) {
  return <div className={cn('px-5 pb-5 pt-4 sm:px-6 sm:pb-6', className)} {...p} />
}
