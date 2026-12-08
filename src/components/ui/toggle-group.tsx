import type * as React from 'react'
import * as ToggleGroupPrimitive from '@radix-ui/react-toggle-group'
import { cn } from '@/lib/utils'
type Opt<T extends string> = { value: T; label: React.ReactNode }
export function Segmented<T extends string>({ value, onChange, options, className, label }: { value: T; onChange: (v: T) => void; options: Opt<T>[]; className?: string; label: string }) {
  return (
    <ToggleGroupPrimitive.Root type="single" value={value} aria-label={label}
      onValueChange={(v) => v && onChange(v as T)}
      className={cn('inline-flex flex-wrap rounded-xl bg-soft p-1 gap-0.5', className)}>
      {options.map((o) => (
        <ToggleGroupPrimitive.Item key={o.value} value={o.value}
          className="h-9 rounded-lg px-3 text-sm font-medium text-muted transition-colors outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-cons data-[state=on]:bg-card data-[state=on]:text-ink data-[state=on]:shadow-sm cursor-pointer">
          {o.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  )
}
