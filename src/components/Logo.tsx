import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <Link
      to="/"
      className={cn('inline-flex shrink-0 items-center', className)}
      aria-label="Angelo Design — página inicial"
    >
      <img
        src="/angelo-logo.svg"
        alt="Angelo Design — Serviços Gráficos"
        className={cn('w-auto object-contain', compact ? 'h-12 sm:h-14' : 'h-16 sm:h-[4.75rem]')}
      />
    </Link>
  )
}
