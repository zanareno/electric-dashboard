import * as TabsPrimitive from '@radix-ui/react-tabs'
import * as React from 'react'
import { cn } from '@/lib/utils'
export const Tabs = TabsPrimitive.Root
export function TabsList({ className, ...p }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn('inline-flex rounded-xl bg-soft p-1 gap-0.5', className)} {...p} />
}
export function TabsTrigger({ className, ...p }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return <TabsPrimitive.Trigger className={cn('h-9 rounded-lg px-3 text-sm font-medium text-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-cons data-[state=active]:bg-card data-[state=active]:text-ink data-[state=active]:shadow-sm cursor-pointer', className)} {...p} />
}
export const TabsContent = TabsPrimitive.Content
