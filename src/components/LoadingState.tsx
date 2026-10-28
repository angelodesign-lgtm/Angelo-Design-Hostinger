import { Loader2 } from 'lucide-react'

export function LoadingState({ label = 'Carregando...' }: { label?: string }) {
  return (
    <div
      className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-muted-foreground"
      role="status"
    >
      <Loader2 className="h-7 w-7 animate-spin text-primary" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  )
}
