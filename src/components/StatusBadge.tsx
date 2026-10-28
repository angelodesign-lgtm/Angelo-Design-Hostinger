import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { statusClass } from '@/lib/format'

export function StatusBadge({ status, label }: { status: string; label: string }) {
  return <Badge className={cn('border-0 font-semibold', statusClass(status))}>{label}</Badge>
}
