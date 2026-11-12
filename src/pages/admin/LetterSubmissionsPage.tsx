import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Download, Loader2, RotateCcw, Trash2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { errorMessage } from '@/lib/format'
import {
  letterSubmissionsService,
  type CartaSubmission,
  type LetterSubmissionStatus,
} from '@/services/letterSubmissions'
import { getLetterSize, LETTER_SIZES, LETTER_TEMPLATES } from '@/lib/letterPaper'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const QUERY_KEY = ['carta-submissions']

const STATUS_LABEL: Record<LetterSubmissionStatus, string> = {
  novo: 'Novo',
  impresso: 'Impresso',
}

function sizeLabel(id: string) {
  return LETTER_SIZES.find((s) => s.id === id)?.label ?? id
}

function templateLabel(id: string) {
  return LETTER_TEMPLATES.find((t) => t.id === id)?.label ?? id
}

/** Cor da pauta escolhida pelo cliente, salva dentro de faces_data. */
function lineColorOf(item: CartaSubmission): string | null {
  const data = item.faces_data as { lineColor?: unknown } | string | null | undefined
  if (!data) return null
  const raw = typeof data === 'string' ? safeParse(data) : data
  const color = raw?.lineColor
  return typeof color === 'string' && color ? color : null
}

function safeParse(json: string): { lineColor?: unknown } | null {
  try {
    return JSON.parse(json) as { lineColor?: unknown }
  } catch {
    return null
  }
}

function SubmissionCard({
  item,
  onStatus,
  onDelete,
  busy,
}: {
  item: CartaSubmission
  onStatus: (status: LetterSubmissionStatus) => void
  onDelete: () => void
  busy: boolean
}) {
  const next: LetterSubmissionStatus = item.status === 'novo' ? 'impresso' : 'novo'
  const lineColor = lineColorOf(item)
  const faces = [
    { key: 'front', label: 'Frente', file: item.front_image, name: 'frente.png' },
    { key: 'back', label: 'Verso', file: item.back_image, name: 'verso.png' },
  ]

  return (
    <article className="space-y-4 rounded-2xl border border-border bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-bold">{item.customer_name}</p>
          <p className="text-xs text-muted-foreground">
            {new Date(item.created).toLocaleString('pt-BR')}
            {item.customer ? ' · cliente cadastrado' : ' · visitante'}
          </p>
        </div>
        <span
          className={cn(
            'rounded-full px-3 py-1 text-xs font-semibold',
            item.status === 'novo'
              ? 'bg-primary/10 text-primary'
              : 'bg-emerald-100 text-emerald-700',
          )}
        >
          {STATUS_LABEL[item.status]}
        </span>
      </div>

      <p className="text-sm text-muted-foreground">
        {templateLabel(item.template)} · {sizeLabel(item.size)} · papel {item.paper_color}
        {lineColor && (
          <>
            {' · linhas '}
            <span
              className="inline-block h-3 w-3 translate-y-[1px] rounded-full border border-black/10 align-baseline"
              style={{ backgroundColor: lineColor }}
              aria-hidden
            />
            <span className="ml-1 font-mono text-xs">{lineColor}</span>
          </>
        )}
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {faces.map((face) => {
          const url = letterSubmissionsService.fileUrl(item, face.file)
          const downloadUrl = letterSubmissionsService.fileUrl(item, face.file, true)
          return (
            <div key={face.key} className="space-y-2">
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                title={`Abrir ${face.label} em tamanho real`}
              >
                <img
                  src={url}
                  alt={`${face.label} do papel de carta de ${item.customer_name}`}
                  className="w-full rounded-lg border border-border bg-white object-contain"
                  loading="lazy"
                />
              </a>
              <Button asChild variant="outline" size="sm" className="w-full">
                <a href={downloadUrl} download={face.name}>
                  <Download className="mr-2 h-4 w-4" /> Baixar {face.label.toLowerCase()} (PNG)
                </a>
              </Button>
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => onStatus(next)}>
          {item.status === 'novo' ? (
            <CheckCircle2 className="mr-2 h-4 w-4" />
          ) : (
            <RotateCcw className="mr-2 h-4 w-4" />
          )}
          {item.status === 'novo' ? 'Marcar como impresso' : 'Marcar como novo'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          disabled={busy}
          onClick={onDelete}
        >
          <Trash2 className="mr-2 h-4 w-4" /> Excluir
        </Button>
      </div>
    </article>
  )
}

/** Painel: modelos de papel de carta enviados pelos clientes pela ferramenta pública. */
export default function LetterSubmissionsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const { data, isLoading, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => letterSubmissionsService.list(),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: LetterSubmissionStatus }) =>
      letterSubmissionsService.updateStatus(id, status),
    onSuccess: () => refresh(),
    onError: (err) =>
      toast({ variant: 'destructive', title: 'Erro ao atualizar', description: errorMessage(err) }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => letterSubmissionsService.remove(id),
    onSuccess: () => {
      toast({ title: 'Modelo excluído' })
      refresh()
    },
    onError: (err) =>
      toast({ variant: 'destructive', title: 'Erro ao excluir', description: errorMessage(err) }),
  })

  const busy = statusMutation.isPending || deleteMutation.isPending

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Carregando modelos...
      </div>
    )
  }

  if (error) {
    return <p className="py-20 text-center text-destructive">{errorMessage(error)}</p>
  }

  const items = data ?? []

  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border py-20 text-center text-muted-foreground">
        Nenhum papel de carta enviado ainda.
      </p>
    )
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {items.map((item) => (
        <SubmissionCard
          key={item.id}
          item={item}
          busy={busy}
          onStatus={(status) => statusMutation.mutate({ id: item.id, status })}
          onDelete={() => {
            if (window.confirm('Excluir este modelo? Essa ação não pode ser desfeita.')) {
              deleteMutation.mutate(item.id)
            }
          }}
        />
      ))}
    </div>
  )
}

export { getLetterSize }
