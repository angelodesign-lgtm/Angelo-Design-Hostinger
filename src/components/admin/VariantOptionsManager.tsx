import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import type { Product, ProductVariantOptionType } from '@/lib/types'
import { normalizeVariantOptions } from '@/lib/types'
import { money } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface VariantOptionsManagerProps {
  // Aceita também o formato legado (array de strings) — normalizado aqui.
  value?: unknown
  onChange: (value: ProductVariantOptionType[]) => void
  // Produto em edição: unidade pode ser definida individualmente por opção.
  product?: Partial<Product> | null
}

// Aceita vírgula OU ponto como separador decimal ("1,50" === "1.50").
// Vazio/inválido vira 0 — opção sem preço.
const parsePriceText = (raw: string): number => {
  const normalized = String(raw || '')
    .trim()
    .replace(',', '.')
  if (!normalized) return 0
  const value = Number.parseFloat(normalized)
  if (!Number.isFinite(value) || value < 0) return 0
  return Math.round(value * 100) / 100
}

// Gerenciador de variações: cada tipo tem um rótulo e suas opções possuem
// preço e unidade de cobrança próprios. Persistido em variant_options.
export function VariantOptionsManager({ value, onChange, product }: VariantOptionsManagerProps) {
  const options = normalizeVariantOptions(value)
  // Texto bruto digitado no campo de preço, por opção — permite digitar
  // "1," sem o campo pular para "1" a cada tecla.
  const [priceText, setPriceText] = useState<Record<string, string>>({})

  const addType = () => onChange([...options, { label: '', options: [] }])

  const removeType = (index: number) => onChange(options.filter((_, current) => current !== index))

  const updateLabel = (index: number, label: string) =>
    onChange(options.map((item, current) => (current === index ? { ...item, label } : item)))

  // Liga/desliga a exigência de escolha deste tipo na loja: marcado, o cliente
  // precisa marcar ao menos uma opção antes de adicionar ao carrinho.
  const updateRequired = (index: number, required: boolean) =>
    onChange(options.map((item, current) => (current === index ? { ...item, required } : item)))

  // Alterna a variação entre escolha única (padrão) e múltipla escolha.
  const updateMode = (index: number, mode: 'single' | 'multiple') =>
    onChange(options.map((item, current) => (current === index ? { ...item, type: mode } : item)))

  const addOption = (index: number) =>
    onChange(
      options.map((item, current) =>
        current === index ? { ...item, options: [...item.options, { label: '', price: 0 }] } : item,
      ),
    )

  const updateOptionLabel = (typeIndex: number, optionIndex: number, label: string) =>
    onChange(
      options.map((item, current) =>
        current === typeIndex
          ? {
              ...item,
              options: item.options.map((option, optionCurrent) =>
                optionCurrent === optionIndex ? { ...option, label } : option,
              ),
            }
          : item,
      ),
    )

  const updateOptionPrice = (typeIndex: number, optionIndex: number, raw: string) => {
    const key = `${typeIndex}:${optionIndex}`
    setPriceText((current) => ({ ...current, [key]: raw }))
    const price = parsePriceText(raw)
    onChange(
      options.map((item, current) =>
        current === typeIndex
          ? {
              ...item,
              options: item.options.map((option, optionCurrent) =>
                optionCurrent === optionIndex ? { ...option, price } : option,
              ),
            }
          : item,
      ),
    )
  }

  const updateOptionUnit = (
    typeIndex: number,
    optionIndex: number,
    unitType: 'unidade' | 'metro',
  ) =>
    onChange(
      options.map((item, current) =>
        current !== typeIndex
          ? item
          : {
              ...item,
              options: item.options.map((option, optionCurrent) =>
                optionCurrent !== optionIndex
                  ? option
                  : {
                      ...option,
                      unit_type: unitType,
                      pricing_type: unitType === 'metro' ? 'metro_quadrado' : 'unitario',
                      min_measurement:
                        unitType === 'metro' ? option.min_measurement || 0.1 : undefined,
                    },
              ),
            },
      ),
    )

  const updateOptionMinimum = (typeIndex: number, optionIndex: number, value: number) =>
    onChange(
      options.map((item, current) =>
        current !== typeIndex
          ? item
          : {
              ...item,
              options: item.options.map((option, optionCurrent) =>
                optionCurrent !== optionIndex ? option : { ...option, min_measurement: value },
              ),
            },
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
          Brilhante), Quantidade, Material ou Cor. Cada opção possui seu próprio preço e pode ser
          vendida por unidade ou por m², independentemente das demais. Produto sem variações
          continua sendo vendido como item único.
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
              size="sm"
              variant="outline"
              className="mb-0.5"
              aria-label={`Tornar ${type.label || 'variação'} de ${type.type === 'multiple' ? 'escolha única' : 'múltipla escolha'}`}
              onClick={() => updateMode(index, type.type === 'multiple' ? 'single' : 'multiple')}
            >
              {type.type === 'multiple' ? 'Múltipla escolha' : 'Escolha única'}
            </Button>
            <label className="flex cursor-pointer items-center gap-2 pb-1.5">
              <Checkbox
                checked={type.required === true}
                onCheckedChange={(checked) => updateRequired(index, checked === true)}
                aria-label={`Obrigar escolha de ${type.label || 'variação'}`}
              />
              <span className="text-xs font-semibold text-foreground">Obrigar escolha</span>
            </label>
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
            <div className="mt-3 space-y-2">
              <div className="hidden gap-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:grid sm:grid-cols-[1fr_145px_120px_70px_28px]">
                <span>Opção</span>
                <span>Tipo de unidade</span>
                <span>Preço (R$)</span>
                <span>Preço cadastrado</span>
                <span />
              </div>
              {type.options.map((option, optionIndex) => {
                const priceKey = `${index}:${optionIndex}`
                const text =
                  priceText[priceKey] ??
                  (option.price ? String(option.price).replace('.', ',') : '')
                return (
                  <div
                    key={optionIndex}
                    className="grid gap-2 rounded-xl border border-border bg-white p-2 sm:grid-cols-[1fr_145px_120px_70px_28px] sm:items-center"
                  >
                    <Input
                      value={option.label}
                      placeholder="Ex.: G"
                      aria-label={`Opção ${optionIndex + 1} de ${type.label || 'variação'}`}
                      onChange={(event) =>
                        updateOptionLabel(index, optionIndex, event.target.value)
                      }
                      className="h-9 border-0 bg-transparent shadow-none focus-visible:ring-0"
                    />
                    <div className="space-y-1">
                      <select
                        aria-label={`Tipo de unidade da opção ${option.label || optionIndex + 1}`}
                        value={option.unit_type ?? product?.unit_type ?? 'unidade'}
                        onChange={(event) =>
                          updateOptionUnit(
                            index,
                            optionIndex,
                            event.target.value as 'unidade' | 'metro',
                          )
                        }
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="unidade">Unidade</option>
                        <option value="metro">m² (área)</option>
                      </select>
                      {(option.unit_type ?? product?.unit_type) === 'metro' && (
                        <Input
                          type="number"
                          min="0.01"
                          step="0.01"
                          aria-label="Área mínima faturada em m²"
                          title="Área mínima faturada em m²"
                          value={option.min_measurement ?? 0.1}
                          onChange={(event) =>
                            updateOptionMinimum(index, optionIndex, Number(event.target.value))
                          }
                          className="h-7 text-xs"
                        />
                      )}
                    </div>
                    <div className="relative">
                      <Input
                        inputMode="decimal"
                        value={text}
                        placeholder="0,00"
                        aria-label={`Preço da opção da opção ${option.label || optionIndex + 1}`}
                        onChange={(event) =>
                          updateOptionPrice(index, optionIndex, event.target.value)
                        }
                        className="h-9 pr-9"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                        R$
                      </span>
                    </div>
                    <span className="text-xs font-bold text-primary">
                      {option.price ? money(option.price) : ''}
                    </span>
                    <button
                      type="button"
                      className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
                      aria-label={`Remover opção ${option.label || optionIndex + 1}`}
                      onClick={() => removeOption(index, optionIndex)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          {type.options.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Nenhuma opção ainda — clique em "Adicionar opção". Defina a unidade individualmente em
              cada opção.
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
