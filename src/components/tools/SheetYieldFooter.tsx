import { MessageCircle, Tag } from 'lucide-react'
import { Button } from '@/components/ui/button'

const COMPANY_WHATSAPP_URL =
  'https://wa.me/5564992642950?text=' +
  encodeURIComponent('Olá! Gostaria de um orçamento de impressão.')

const USE_CASES = [
  'Cartões de visita',
  'Panfletos',
  'Etiquetas',
  'Adesivos',
  'Convites',
  'Tags',
  'Flyers',
]

/** Chamada comercial + exemplos de utilização (fim da Calculadora de Aproveitamento). */
export function SheetYieldFooter() {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
          <MessageCircle className="h-6 w-6" />
        </span>
        <h3 className="mt-4 font-display text-xl font-bold tracking-tight">
          Precisa imprimir seu material?
        </h3>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
          Agora que você já sabe quantas peças cabem em uma folha, solicite um orçamento conosco e
          transforme seu projeto em material gráfico profissional.
        </p>
        <Button asChild size="lg" className="mt-5 rounded-full">
          <a href={COMPANY_WHATSAPP_URL} target="_blank" rel="noreferrer">
            <MessageCircle className="mr-2 h-4 w-4" />
            SOLICITAR ORÇAMENTO
          </a>
        </Button>
      </div>

      <div className="rounded-2xl bg-muted/60 p-5">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.08em] text-muted-foreground">
          <Tag className="h-3.5 w-3.5" />
          Exemplos de utilização
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {USE_CASES.map((useCase) => (
            <span
              key={useCase}
              className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground"
            >
              {useCase}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
