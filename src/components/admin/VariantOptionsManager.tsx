import { Plus, Trash2, X } from 'lucide-react'
import type { Product, ProductVariantOptionType } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface VariantOptionsManagerProps {
  value?: ProductVariantOptionType[]
  onChange: (value: ProductVariantOptionType[]) => void
  // Produto em edição (usado apenas para os ids de campo acessíveis).
  product?: Partial<Product> | null
}

// Gerenciador de variações personalizadas do produto: cada tipo tem um rótulo
// (ex.: "Tamanho", "Acabamento", "Quantidade", "Material", "Cor") e uma lista
// de opções (ex.: P, M, G). Persistido como array JSON no campo variant_options.
export function VariantOptionsManager({ value, onChange }: VariantOptionsManagerProps) {
  const options = value ?? []

  const addType = () => onChange([...options, { label: '', options: [] }])

  const removeType = (index: number) => onChange(options.filter((_, current) => current !== index))

  const updateLabel = (index: number, label: string) =>
    onChange(options.map((item, current) => (current === index ? { ...item, label } : item)))

  const addOption = (index: number) =>
    onChange(
      options.map((item, current) =>
        current === index ? { ...item, options: [...item.options, ''] } : item,
      ),
    )

  const updateOption = (typeIndex: number, optionIndex: number, optionValue: string) =>
    onChange(
      options.map((item, current) =>
        current === typeIndex
          ? {
              ...item,
              options: item.options.map((option, optionCurrent) =>
                optionCurrent === optionIndex ? optionValue : option,
              ),
            }
          : item,
      ),
    )

  const removeOption = (typeIndex: number, optionIndex: number) =>
    onChange(
      options.map((item, current) =>
        current === typeIndex
          ? {
              ...item,
              options: item.options.filter((_, optionCurrent) => optionCurrent !== optionIndex),
            }
          : item,
      ),
    )

  if (options.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-5 text-center">
        <p className="text-sm font-semibold text-foreground">Nenhuma variação personalizada</p>
        <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
          Crie tipos de escolha para o cliente, como Tamanho (P, M, G), Acabamento (Fosco,
          Brilhante), Quantidade, Material ou Cor. Produto sem variações continua sendo vendido como
          item único.
        </p>
        <Button size="sm" variant="outline" className="mt-3" onClick={addType}>
          <Plus className="mr-1.5 h-4 w-4" />
          Adicionar variação
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {options.map((type, index) => (
        <div key={index} className="rounded-2xl border border-border/70 bg-muted/40 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[180px] flex-1 space-y-1.5">
              <Label className="text-xs">Nome da variação (ex.: Tamanho, Acabamento) *</Label>
              <Input
                value={type.label}
                onChange={(event) => updateLabel(index, event.target.value)}
                placeholder="Ex.: Tamanho"
              />
            </div>
            <Button size="sm" variant="outline" onClick={() => addOption(index)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Adicionar opção
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="text-destructive"
              aria-label={`Remover variação ${type.label || index + 1}`}
              onClick={() => removeType(index)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          {type.options.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {type.options.map((option, optionIndex) => (
                <span
                  key={optionIndex}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-white py-1 pl-3 pr-1 text-xs font-semibold"
                >
                  <input
                    className="w-16 bg-transparent text-xs outline-none"
                    value={option}
                    placeholder="Opção"
                    aria-label={`Opção ${optionIndex + 1} de ${type.label || 'variação'}`}
                    onChange={(event) => updateOption(index, optionIndex, event.target.value)}
                  />
                  <button
                    type="button"
                    className="grid h-5 w-5 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
                    aria-label={`Remover opção ${option || optionIndex + 1}`}
                    onClick={() => removeOption(index, optionIndex)}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          {type.options.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Nenhuma opção ainda — clique em "Adicionar opção".
            </p>
          )}
        </div>
      ))}
      <Button size="sm" variant="outline" onClick={addType}>
        <Plus className="mr-1.5 h-4 w-4" />
        Adicionar variação
      </Button>
    </div>
  )
}
