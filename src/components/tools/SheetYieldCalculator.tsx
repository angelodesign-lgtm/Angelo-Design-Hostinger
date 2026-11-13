import { useMemo, useState } from 'react'
import { Calculator, Download, FileSpreadsheet, Printer, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import {
  computeYield,
  effectiveSheetDims,
  formatArea,
  formatDimension,
  formatNumber,
  INITIAL_SHEET_FORM,
  ORIENTATION_LABEL,
  parseNonNegativeLength,
  parsePositiveLength,
  SHEET_ORIENTATION_OPTIONS,
  SHEET_PRESETS,
  type LengthUnit,
  type Orientation,
  type SheetOrientation,
  type SheetPresetId,
  type YieldInput,
  type YieldOption,
  type YieldResult,
} from '@/lib/sheetYield'
import { buildYieldSvg, downloadYieldPng } from '@/lib/sheetYieldSvg'
import { SheetYieldFooter } from '@/components/tools/SheetYieldFooter'

/** Página da Calculadora de Aproveitamento de Folhas (rota /ferramentas/aproveitamento-folhas). */
export function SheetYieldCalculator() {
  return (
    <section className="container-page py-10">
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
          <Printer className="h-4 w-4" />
          Ferramenta grátis
        </span>
        <h1 className="mt-5 font-display text-3xl font-black tracking-tight sm:text-4xl">
          Calculadora de <span className="text-gradient">Aproveitamento de Folhas</span>
        </h1>
        <p className="mt-4 text-muted-foreground">
          Descubra quantas unidades do seu material gráfico cabem em uma folha e aproveite melhor o
          papel.
        </p>
      </div>

      <SheetYieldCalculatorBody />
    </section>
  )
}

const UNIT_OPTIONS: { value: LengthUnit; label: string }[] = [
  { value: 'mm', label: 'Milímetros (mm)' },
  { value: 'cm', label: 'Centímetros (cm)' },
]

function UnitSelect({
  value,
  onChange,
  label,
  id,
}: {
  value: LengthUnit
  onChange: (unit: LengthUnit) => void
  label?: string
  id?: string
}) {
  return (
    <div className="space-y-2">
      {label && <Label htmlFor={id}>{label}</Label>}
      <Select value={value} onValueChange={(v) => onChange(v as LengthUnit)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {UNIT_OPTIONS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function NumberField({
  label,
  value,
  onChange,
  id,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  id: string
  placeholder?: string
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

function SheetYieldCalculatorBody() {
  const [form, setForm] = useState(INITIAL_SHEET_FORM)
  const [viewOrientation, setViewOrientation] = useState<Orientation | null>(null)

  const patch = (p: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...p }))

  const handleSheetPreset = (id: SheetPresetId) => {
    const preset = SHEET_PRESETS.find((s) => s.id === id)
    if (!preset) return
    if (id === 'personalizado') {
      patch({ sheetPreset: id, sheetW: '', sheetH: '' })
      return
    }
    patch({ sheetPreset: id, sheetW: String(preset.width), sheetH: String(preset.height) })
  }

  /**
   * Converte o formulário em mm (folha sempre em mm); null quando há campo em branco/inválido.
   * As dims da folha passam por effectiveSheetDims: em Paisagem troca largura/altura do
   * preset (ignorado em Personalizado, onde o usuário digita as medidas). Assim o cálculo,
   * o SVG e o download PNG usam sempre as dimensões efetivas da folha.
   */
  const parsedInput = useMemo((): YieldInput | null => {
    const parsedW = parsePositiveLength(form.sheetW, 'mm')
    const parsedH = parsePositiveLength(form.sheetH, 'mm')
    const pieceW = parsePositiveLength(form.pieceW, form.pieceUnit)
    const pieceH = parsePositiveLength(form.pieceH, form.pieceUnit)
    const gap = parseNonNegativeLength(form.gap, form.pieceUnit)
    const margin = parseNonNegativeLength(form.margin, form.pieceUnit)
    if (parsedW === null || parsedH === null || pieceW === null || pieceH === null) return null
    if (gap === null || margin === null) return null
    const { sheetW, sheetH } = effectiveSheetDims(
      parsedW,
      parsedH,
      form.sheetPreset,
      form.sheetOrientation,
    )
    return { sheetW, sheetH, pieceW, pieceH, gap, margin }
  }, [form])

  /** Cálculo instantâneo: recalcula a cada mudança de campo. */
  const result: YieldResult | null = useMemo(
    () => (parsedInput ? computeYield(parsedInput) : null),
    [parsedInput],
  )

  /**
   * Orientação em exibição: acompanha a melhor automaticamente, mas o
   * botão ALTERNAR ORIENTAÇÃO pode fixar a outra temporariamente.
   */
  const displayedOrientation: Orientation | null = useMemo(() => {
    if (!result?.best) return null
    if (viewOrientation && result[viewOrientation].fits) {
      return viewOrientation
    }
    return result.best.orientation
  }, [result, viewOrientation])

  const displayedOption: YieldOption | null =
    result && displayedOrientation
      ? displayedOrientation === 'original'
        ? result.original
        : result.rotated
      : null

  /** Orientação retrato = peça em pé (altura >= largura); paisagem = peça deitada. */
  const portraitOrientation: Orientation | null = result
    ? result.original.pieceH >= result.original.pieceW
      ? 'original'
      : 'rotacionada'
    : null

  const setPortraitOrLandscape = (mode: 'retrato' | 'paisagem') => {
    if (!portraitOrientation) return
    const landscape: Orientation = portraitOrientation === 'original' ? 'rotacionada' : 'original'
    setViewOrientation(mode === 'retrato' ? portraitOrientation : landscape)
  }

  const activeMode: 'retrato' | 'paisagem' | null = displayedOption
    ? displayedOption.pieceH >= displayedOption.pieceW
      ? 'retrato'
      : 'paisagem'
    : null

  const clearFields = () => {
    setForm(INITIAL_SHEET_FORM)
    setViewOrientation(null)
  }

  const handleDownload = async () => {
    if (!displayedOption || !parsedInput) return
    const preset = SHEET_PRESETS.find((s) => s.id === form.sheetPreset)
    const suffix = preset && preset.id !== 'personalizado' ? preset.id : 'personalizado'
    try {
      await downloadYieldPng(
        parsedInput,
        displayedOption,
        `aproveitamento-folhas-angelo-${suffix}-${displayedOption.orientation}.png`,
      )
    } catch (e) {
      console.error('Falha ao gerar a imagem da simulação.', e)
    }
  }

  const svg = useMemo(() => {
    if (!displayedOption || !parsedInput) return ''
    return buildYieldSvg(parsedInput, displayedOption)
  }, [displayedOption, parsedInput])

  const hasResult = Boolean(result?.best)

  return (
    <div className="grid gap-8 lg:grid-cols-[380px_1fr]">
      {/* 1 e 2: Configuração da folha e do material */}
      <div className="space-y-6">
        <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            <h2 className="font-display text-lg font-bold">1. Configuração da folha</h2>
          </div>

          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="sheet-preset">Tipo de folha</Label>
              <Select
                value={form.sheetPreset}
                onValueChange={(v) => handleSheetPreset(v as SheetPresetId)}
              >
                <SelectTrigger id="sheet-preset">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SHEET_PRESETS.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id}>
                      {preset.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sheet-orientation">Orientação da folha</Label>
              <Select
                value={form.sheetOrientation}
                onValueChange={(v) => patch({ sheetOrientation: v as SheetOrientation })}
                disabled={form.sheetPreset === 'personalizado'}
              >
                <SelectTrigger id="sheet-orientation">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SHEET_ORIENTATION_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.sheetPreset === 'personalizado' ? (
                <p className="text-xs text-muted-foreground">
                  No tipo Personalizado a orientação não se aplica — as medidas digitadas definem a
                  folha.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Retrato mantém a folha em pé; Paisagem deita a folha (troca largura × altura).
                </p>
              )}
            </div>

            {form.sheetPreset === 'personalizado' && (
              <div className="grid grid-cols-2 gap-3">
                <NumberField
                  id="sheet-w"
                  label="Largura da folha (mm)"
                  value={form.sheetW}
                  onChange={(v) => patch({ sheetW: v })}
                  placeholder="Ex.: 250"
                />
                <NumberField
                  id="sheet-h"
                  label="Altura da folha (mm)"
                  value={form.sheetH}
                  onChange={(v) => patch({ sheetH: v })}
                  placeholder="Ex.: 350"
                />
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              As medidas da folha são em milímetros e aceitam decimais (ex.: 21,5).
            </p>
          </div>
        </div>

        <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
            <h2 className="font-display text-lg font-bold">2. Configuração do material</h2>
          </div>

          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <NumberField
                id="piece-w"
                label="Largura da peça"
                value={form.pieceW}
                onChange={(v) => patch({ pieceW: v })}
              />
              <NumberField
                id="piece-h"
                label="Altura da peça"
                value={form.pieceH}
                onChange={(v) => patch({ pieceH: v })}
              />
            </div>
            <UnitSelect
              id="piece-unit"
              label="Unidade de medida da peça"
              value={form.pieceUnit}
              onChange={(unit) => patch({ pieceUnit: unit })}
            />
            <div className="grid grid-cols-2 gap-3">
              <NumberField
                id="piece-gap"
                label="Espaçamento entre peças"
                value={form.gap}
                onChange={(v) => patch({ gap: v })}
                placeholder="0"
              />
              <NumberField
                id="sheet-margin"
                label="Margem de segurança"
                value={form.margin}
                onChange={(v) => patch({ margin: v })}
                placeholder="0"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              O espaçamento e a margem usam a mesma unidade da peça e aceitam decimais.
            </p>
          </div>
        </div>

        {/* Botões */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" className="rounded-full" onClick={clearFields}>
              <Trash2 className="mr-2 h-4 w-4" />
              LIMPAR CAMPOS
            </Button>
            <Button
              variant={activeMode === 'retrato' ? 'default' : 'outline'}
              className="rounded-full"
              onClick={() => setPortraitOrLandscape('retrato')}
              disabled={!hasResult}
            >
              Retrato
            </Button>
            <Button
              variant={activeMode === 'paisagem' ? 'default' : 'outline'}
              className="rounded-full"
              onClick={() => setPortraitOrLandscape('paisagem')}
              disabled={!hasResult}
            >
              Paisagem
            </Button>
          </div>
        </div>
      </div>

      {/* 3: Resultado e visualização */}
      <div className="space-y-6">
        {!hasResult ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-border bg-card p-10 text-center">
            <Printer className="h-10 w-10 text-muted-foreground/50" />
            <p className="max-w-sm text-sm text-muted-foreground">
              {parsedInput
                ? 'O material informado não cabe na folha com essas configurações. Tente reduzir a peça, o espaçamento ou a margem.'
                : 'Preencha as configurações da folha e do material — o resultado aparece aqui automaticamente.'}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricBox
                label="Peças por folha"
                value={String(displayedOption?.total ?? 0)}
                highlight
              />
              <MetricBox
                label="Orientação"
                value={ORIENTATION_LABEL[displayedOption?.orientation ?? 'original']}
              />
              <MetricBox label="Colunas" value={String(displayedOption?.cols ?? 0)} />
              <MetricBox label="Linhas" value={String(displayedOption?.rows ?? 0)} />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <MetricBox label="Área ocupada" value={formatArea(displayedOption?.usedArea ?? 0)} />
              <MetricBox label="Área restante" value={formatArea(displayedOption?.freeArea ?? 0)} />
              <MetricBox
                label="Aproveitamento"
                value={`${formatNumber(displayedOption?.percent ?? 0)}%`}
                highlight
              />
            </div>

            {result?.tie && (
              <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                As duas orientações (original e rotacionada) possuem o mesmo aproveitamento —{' '}
                {result.best?.total} peças por folha.
              </p>
            )}
            {result && !result.tie && (
              <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                A orientação com melhor aproveitamento é a{' '}
                <strong className="text-foreground">
                  {ORIENTATION_LABEL[result.best?.orientation ?? 'original']}
                </strong>{' '}
                com {result.best?.total} peças por folha
                {displayedOrientation !== result.best?.orientation
                  ? ' — você está vendo a outra orientação.'
                  : '.'}
              </p>
            )}

            <div className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-base font-bold">Visualização do aproveitamento</h3>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={handleDownload}
                >
                  <Download className="mr-2 h-4 w-4" />
                  BAIXAR RESULTADO
                </Button>
              </div>

              <div
                className="w-full [&>svg]:h-auto [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: svg }}
              />

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                <LegendItem color="#2d46c5" label="Área das peças" />
                <LegendItem color="#e9e5f2" label="Área não aproveitada" />
                <LegendItem dashed label="Margens de segurança" />
              </div>
            </div>

            {result && <OrientationComparison result={result} />}

            <div className="rounded-2xl bg-muted/60 p-5 text-xs leading-relaxed text-muted-foreground">
              Os resultados são estimativas matemáticas de aproveitamento. O aproveitamento real
              pode variar conforme o equipamento de impressão, sangria, marcas de corte e limitações
              de acabamento.
            </div>

            <SheetYieldFooter />
          </>
        )}
      </div>
    </div>
  )
}

function MetricBox({
  label,
  value,
  highlight,
}: {
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border p-4',
        highlight ? 'border-primary/30 bg-primary/10' : 'border-border bg-card',
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          'mt-1 font-display text-2xl font-black',
          highlight ? 'text-primary' : 'text-foreground',
        )}
      >
        {value}
      </p>
    </div>
  )
}

function LegendItem({ color, label, dashed }: { color?: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      {dashed ? (
        <span className="h-0 w-6 border-t-2 border-dashed border-primary" />
      ) : (
        <span className="h-3 w-6 rounded-sm" style={{ backgroundColor: color }} />
      )}
      {label}
    </span>
  )
}

function OrientationComparison({ result }: { result: YieldResult }) {
  const options: YieldOption[] = [result.original, result.rotated]
  return (
    <div className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <h3 className="font-display text-base font-bold">Comparação entre orientações</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {options.map((opt) => (
          <div
            key={opt.orientation}
            className={cn(
              'rounded-2xl border p-4',
              result.best?.orientation === opt.orientation && !result.tie
                ? 'border-primary/40 bg-primary/5'
                : 'border-border bg-muted/40',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-sm font-bold">
                Opção {opt.orientation === 'original' ? '1' : '2'} –{' '}
                {ORIENTATION_LABEL[opt.orientation]}
              </p>
              {result.best?.orientation === opt.orientation && !result.tie && (
                <span className="rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  Melhor
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Peça: {formatDimension(opt.pieceW)} × {formatDimension(opt.pieceH)} mm
            </p>
            <p className="mt-3 font-display text-3xl font-black text-primary">{opt.total}</p>
            <p className="text-xs text-muted-foreground">peças por folha</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {opt.cols} colunas × {opt.rows} linhas · {formatNumber(opt.percent)}% de
              aproveitamento
            </p>
          </div>
        ))}
      </div>
      {result.tie && (
        <p className="mt-4 text-sm text-muted-foreground">
          As duas orientações empataram: ambas possuem o mesmo aproveitamento.
        </p>
      )}
    </div>
  )
}
