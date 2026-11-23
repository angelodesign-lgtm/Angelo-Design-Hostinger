import { useRef } from 'react'
import { ImagePlus, Star, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { productFileUrl } from '@/services/store'

// Nome seguro para storage: ASCII (sem espaços/acentos), lowercase, sufixo
// randômico. Evita a classe de bug em que o nome original ("Cartao de Visita
// 01.png") chegava com %20 na URL do arquivo e quebrava images/main_image.
export const safePhotoName = (file: File) => {
  const dot = file.name.lastIndexOf('.')
  const base =
    (dot > 0 ? file.name.slice(0, dot) : file.name)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'foto'
  const ext = (dot > 0 ? file.name.slice(dot + 1) : 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
  return `${base}_${Math.random().toString(36).slice(2, 8)}.${ext || 'jpg'}`
}

// Uma foto do produto na fila do formulário: as já salvas no PocketBase têm
// só o `name` do arquivo; as recém-adicionadas trazem o File e um preview local.
export interface ProductPhotoEntry {
  name: string
  file?: File
  preview?: string
}

interface ProductImagesManagerProps {
  entries: ProductPhotoEntry[]
  // ID do produto em edição (para montar a URL das fotos já salvas). Vazio em
  // produto novo: as fotos salvas não têm preview até o primeiro salvamento.
  productId?: string
  onAdd: (files: File[]) => void
  onMakeMain: (index: number) => void
  onRemove: (index: number) => void
}

const MAX_PHOTOS = 10
const ACCEPT = 'image/jpeg,image/png,image/webp'

// Gestor das fotos do produto no painel: upload múltiplo (até 10, mínimo
// recomendado 5), miniaturas, marcar a principal (vai para a primeira posição)
// e remover. A principal alimenta o card da loja e o preview ao compartilhar.
export function ProductImagesManager({
  entries,
  productId,
  onAdd,
  onMakeMain,
  onRemove,
}: ProductImagesManagerProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter((file) =>
      ACCEPT.split(',').includes(file.type),
    )
    const remaining = MAX_PHOTOS - entries.length
    if (files.length > remaining) {
      window.alert(`Você pode enviar até ${MAX_PHOTOS} fotos por produto.`)
    }
    if (files.length > 0) onAdd(files.slice(0, Math.max(0, remaining)))
    event.target.value = ''
  }

  return (
    <div className="rounded-2xl border border-primary/20 bg-primary/[.04] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold">Fotos do produto</h3>
          <p className="text-[11px] text-muted-foreground">
            Envie de 5 a {MAX_PHOTOS} fotos (JPG, PNG ou WebP, até 5 MB cada). A primeira é a
            principal — aparece no card da loja e no preview ao compartilhar.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={entries.length >= MAX_PHOTOS}
        >
          <ImagePlus className="mr-2 h-4 w-4" />
          Adicionar fotos
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={handleFiles}
        />
      </div>

      {entries.length > 0 ? (
        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {entries.map((entry, index) => {
            const src = entry.preview ?? (productId ? productFileUrl(productId, entry.name) : '')
            return (
              <div
                key={`${entry.name}-${index}`}
                className={cn(
                  'group relative overflow-hidden rounded-xl border bg-white',
                  index === 0 ? 'border-primary ring-2 ring-primary/30' : 'border-border',
                )}
              >
                <div className="aspect-square w-full overflow-hidden bg-muted">
                  {src ? (
                    <img
                      src={src}
                      alt={`Foto ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-full place-items-center text-[10px] text-muted-foreground">
                      {entry.name}
                    </div>
                  )}
                </div>
                {index === 0 && (
                  <span className="absolute left-1 top-1 rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-bold text-white">
                    Principal
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-black/45 p-1 opacity-0 transition group-hover:opacity-100">
                  {index !== 0 && (
                    <button
                      type="button"
                      aria-label="Tornar principal"
                      title="Tornar principal"
                      className="grid h-6 w-6 place-items-center rounded-full bg-white/90 text-amber-500"
                      onClick={() => onMakeMain(index)}
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Remover foto"
                    title="Remover"
                    className="grid h-6 w-6 place-items-center rounded-full bg-white/90 text-destructive"
                    onClick={() => onRemove(index)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-border bg-white px-4 py-6 text-center text-xs text-muted-foreground">
          Nenhuma foto enviada ainda — sem fotos, o card da loja fica sem imagem.
        </p>
      )}
    </div>
  )
}
