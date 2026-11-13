import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Botão "Voltar" para a listagem de Ferramentas Grátis (/ferramentas). */
export function BackToToolsButton({ className }: { className?: string }) {
  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      className={cn('-ml-2 gap-1.5 text-muted-foreground hover:text-foreground', className)}
    >
      <Link to="/ferramentas">
        <ArrowLeft className="h-4 w-4" />
        Voltar para ferramentas
      </Link>
    </Button>
  )
}
