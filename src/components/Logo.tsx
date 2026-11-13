import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import logoUrl from '@/assets/logo-oficial-angelo-design-2025-26094.png'

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <Link
      to="/"
      className={cn('inline-flex shrink-0 items-center', className)}
      aria-label="Angelo Design — página inicial"
    >
      <img
        src={logoUrl}
        alt="Angelo Design — Serviços Gráficos e Personalizados"
        width={1440}
        height={640}
        className={cn(
          'max-w-full object-contain',
          compact ? 'h-10 w-auto sm:h-12' : 'h-14 w-auto sm:h-16',
        )}
      />
    </Link>
  )
}
