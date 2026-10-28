import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const colors = {
  magenta: 'bg-primary/10 text-primary',
  purple: 'bg-secondary/10 text-secondary',
  orange: 'bg-orange-100 text-orange-600',
  green: 'bg-emerald-100 text-emerald-700',
  blue: 'bg-blue-100 text-blue-700',
}

export function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  color = 'magenta',
}: {
  label: string
  value: string | number
  detail?: string
  icon: LucideIcon
  color?: keyof typeof colors
}) {
  return (
    <div className="rounded-2xl border border-border/70 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <strong className="mt-2 block font-display text-2xl font-black">{value}</strong>
          {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
        </div>
        <span
          className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', colors[color])}
        >
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </div>
  )
}
