import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Download,
  ImagePlus,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  TriangleAlert,
  Upload,
  Wand2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { BackToToolsButton } from '@/components/tools/BackToToolsButton'
import { cn } from '@/lib/utils'
import {
  MANUAL_DEFAULTS,
  applyManualToCanvas,
  autoCorrectCanvas,
  downloadCorrectedPng,
  loadImageToCanvas,
  type ManualAdjustments,
} from '@/lib/imageCorrection'

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_FILE_MB = 15
/** Maior dimensão do canvas usado no preview em tempo real (o download é em tamanho cheio). */
const PREVIEW_MAX_PX = 1600

const fmtPx = (n: number) => n.toLocaleString('pt-BR')

/** Dimensões (largura x altura em px) da imagem original ou do resultado. */
interface ImageMeta {
  width: number
  height: number
}

type Mode = 'auto' | 'manual'

const MANUAL_SLIDERS: {
  key: keyof ManualAdjustments
  label: string
  hint: string
}[] = [
  { key: 'brightness', label: 'Brilho', hint: 'Negativo escurece, positivo clareia a imagem.' },
  {
    key: 'contrast',
    label: 'Contraste',
    hint: 'Negativo suaviza, positivo realça a diferença entre claro e escuro.',
  },
  {
    key: 'saturation',
    label: 'Saturação',
    hint: 'Negativo dessatura (até preto e branco), positivo intensifica as cores.',
  },
]

/** Ferramenta grátis: Correção de Imagens — 100% client-side via HTML5 Canvas. */
export function ImageCorrector() {
  const [file, setFile] = useState<File | null>(null)
  const [originalUrl, setOriginalUrl] = useState<string | null>(null)
  const [meta, setMeta] = useState<ImageMeta | null>(null)
  const [source, setSource] = useState<HTMLCanvasElement | null>(null)
  const [mode, setMode] = useState<Mode>('auto')
  const [autoCanvas, setAutoCanvas] = useState<HTMLCanvasElement | null>(null)
  const [autoUrl, setAutoUrl] = useState<string | null>(null)
  const [manual, setManual] = useState<ManualAdjustments>(MANUAL_DEFAULTS)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [slider, setSlider] = useState(50)
  const inputRef = useRef<HTMLInputElement>(null)

  const reset = useCallback(() => {
    setFile(null)
    setSource(null)
    setMeta(null)
    setOriginalUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setAutoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setAutoCanvas(null)
    setManual(MANUAL_DEFAULTS)
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setMode('auto')
    setSlider(50)
    setError(null)
  }, [])

  // Libera as URLs de objeto quando a ferramenta é desmontada.
  useEffect(
    () => () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl)
      if (autoUrl) URL.revokeObjectURL(autoUrl)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const handleFile = useCallback(
    (selected: File | null) => {
      setError(null)
      if (!selected) return
      if (!ACCEPTED_TYPES.has(selected.type)) {
        setError('Formato não suportado. Envie uma imagem em JPG, PNG ou WebP.')
        return
      }
      if (selected.size > MAX_FILE_MB * 1024 * 1024) {
        setError(`Imagem muito grande (máximo de ${MAX_FILE_MB} MB).`)
        return
      }
      reset()
      setFile(selected)
      setOriginalUrl(URL.createObjectURL(selected))
    },
    [reset],
  )

  // Decodifica a imagem escolhida em um canvas (a "origem" de todas as correções).
  useEffect(() => {
    if (!originalUrl) return
    let cancelled = false
    void (async () => {
      try {
        const canvas = await loadImageToCanvas(await fetch(originalUrl).then((r) => r.blob()))
        if (cancelled) return
        setSource(canvas)
        setMeta({ width: canvas.width, height: canvas.height })
      } catch {
        if (!cancelled) setError('Não foi possível ler a imagem. Tente outro arquivo.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [originalUrl])

  /** Canvas em resolução reduzida só para o preview em tempo real do painel manual. */
  const previewSource = useMemo(() => {
    if (!source) return null
    const max = Math.max(source.width, source.height)
    if (max <= PREVIEW_MAX_PX) return source
    const ratio = PREVIEW_MAX_PX / max
    const scaled = document.createElement('canvas')
    scaled.width = Math.round(source.width * ratio)
    scaled.height = Math.round(source.height * ratio)
    const ctx = scaled.getContext('2d')!
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, scaled.width, scaled.height)
    return scaled
  }, [source])

  // Preview em tempo real do painel manual (com pequeno atraso para não travar ao arrastar).
  useEffect(() => {
    if (mode !== 'manual' || !previewSource) return
    let cancelled = false
    setPreviewBusy(true)
    const timer = setTimeout(() => {
      const canvas = applyManualToCanvas(previewSource, manual)
      canvas.toBlob((blob) => {
        if (cancelled || !blob) return
        const url = URL.createObjectURL(blob)
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev)
          return url
        })
        setPreviewBusy(false)
      }, 'image/png')
    }, 120)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [mode, previewSource, manual])

  /** Autocorreção: Auto Levels (1%) → Auto Color (gray-world) → nitidez leve 3x3. */
  const handleAutoCorrect = useCallback(async () => {
    if (!source || busy) return
    setError(null)
    setBusy(true)
    try {
      const canvas = autoCorrectCanvas(source)
      const url = URL.createObjectURL(
        await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar o preview.'))),
            'image/png',
          )
        }),
      )
      setAutoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return url
      })
      setAutoCanvas(canvas)
      setMode('auto')
      setSlider(50)
    } catch (err) {
      console.error('Erro ao corrigir a imagem:', err)
      setError('Não foi possível corrigir a imagem. Tente uma imagem menor ou recarregue a página.')
    } finally {
      setBusy(false)
    }
  }, [source, busy])

  /** Desfazer / Original — volta para a imagem original sem correção alguma. */
  const handleUndo = useCallback(() => {
    setAutoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setAutoCanvas(null)
    setManual(MANUAL_DEFAULTS)
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setSlider(50)
  }, [])

  const handleDownload = useCallback(() => {
    if (!source) return
    const canvas = mode === 'auto' ? autoCanvas : applyManualToCanvas(source, manual)
    void downloadCorrectedPng(canvas, file?.name)
  }, [source, mode, autoCanvas, manual, file])

  const hasCorrection = mode === 'auto' ? Boolean(autoUrl) : Boolean(previewUrl)
  const afterUrl = mode === 'auto' ? autoUrl : previewUrl
  const canWork = Boolean(file && source)

  return (
    <section className="container-page py-10">
      <div className="mb-6">
        <BackToToolsButton />
      </div>
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-2xl border border-border bg-muted/60 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
          <Wand2 className="h-4 w-4" />
          Ferramenta grátis
        </span>
        <h1 className="mt-5 font-display text-3xl font-black tracking-tight sm:text-4xl">
          Correção de <span className="text-gradient">Imagens</span>
        </h1>
        <p className="mt-4 text-muted-foreground">
          Melhore fotos escuras, amareladas ou sem contraste com um clique — inspirada na
          Autocorreção do Microsoft Office Picture Manager — ou ajuste brilho, contraste e saturação
          no painel manual. Tudo no navegador, sem cadastro e sem enviar nada para servidores.
        </p>
      </div>

      <div className="mx-auto max-w-3xl">
        <Card className="rounded-3xl border-border/80 bg-card shadow-sm">
          <CardContent className="p-6 sm:p-8">
            {/* 1. Upload */}
            {!file && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => inputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragActive(true)
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragActive(false)
                  handleFile(e.dataTransfer.files?.[0] ?? null)
                }}
                className={cn(
                  'flex cursor-pointer flex-col items-center justify-center gap-4 rounded-3xl border-2 border-dashed border-border bg-muted/30 p-10 text-center transition hover:border-primary/50 hover:bg-muted/50',
                  dragActive && 'border-primary bg-primary/5',
                )}
              >
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <ImagePlus className="h-7 w-7" />
                </span>
                <div>
                  <p className="font-bold">Envie uma imagem</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Arraste aqui ou clique para escolher — JPG, PNG ou WebP (até {MAX_FILE_MB} MB)
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" className="pointer-events-none">
                  <Upload className="h-4 w-4" />
                  Escolher imagem
                </Button>
              </div>
            )}

            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0] ?? null)
                e.target.value = ''
              }}
            />

            {error && (
              <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                {error}
              </div>
            )}

            {/* 2. Imagem escolhida + modos de correção */}
            {file && canWork && (
              <div className="space-y-5">
                <div className="flex items-center gap-4 rounded-2xl border border-border bg-muted/30 p-4">
                  <img
                    src={originalUrl!}
                    alt="Pré-visualização da imagem escolhida"
                    className="h-16 w-16 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Dimensões: {fmtPx(meta!.width)} × {fmtPx(meta!.height)} px ·{' '}
                      {(file.size / 1024 / 1024).toFixed(1)} MB
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={reset} aria-label="Trocar imagem">
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Seletor de modo: automático x manual */}
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setMode('auto')}
                    className={cn(
                      'flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition',
                      mode === 'auto'
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-background hover:border-primary/50',
                    )}
                  >
                    <Wand2 className="h-4 w-4" />
                    Autocorreção
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('manual')}
                    className={cn(
                      'flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition',
                      mode === 'manual'
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-background hover:border-primary/50',
                    )}
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    Ajuste manual
                  </button>
                </div>

                {mode === 'auto' ? (
                  <div className="space-y-3">
                    <Button
                      size="lg"
                      className="w-full gap-2"
                      disabled={busy}
                      onClick={() => void handleAutoCorrect()}
                    >
                      {busy ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Wand2 className="h-5 w-5" />
                      )}
                      {busy ? 'Corrigindo…' : 'Aplicar Autocorreção'}
                    </Button>
                    <p className="text-center text-xs text-muted-foreground">
                      Aplica em sequência: níveis automáticos (corta 1% escuro e 1% claro do
                      histograma), balanço de branco automático e uma leve nitidez.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-2xl border border-border bg-muted/30 p-4">
                    {MANUAL_SLIDERS.map((sliderDef) => (
                      <div key={sliderDef.key} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label htmlFor={`slider-${sliderDef.key}`} className="text-sm font-bold">
                            {sliderDef.label}
                          </label>
                          <span className="text-sm font-bold text-primary">
                            {manual[sliderDef.key] > 0 ? '+' : ''}
                            {manual[sliderDef.key]}
                          </span>
                        </div>
                        <Slider
                          id={`slider-${sliderDef.key}`}
                          value={[manual[sliderDef.key]]}
                          onValueChange={([v]) =>
                            setManual((prev) => ({ ...prev, [sliderDef.key]: v }))
                          }
                          min={-100}
                          max={100}
                          step={1}
                        />
                        <p className="text-xs text-muted-foreground">{sliderDef.hint}</p>
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground">
                      O preview é aplicado em tempo real sobre a imagem original. Em imagens grandes
                      o preview usa uma versão reduzida — o download é gerado em tamanho cheio.
                    </p>
                  </div>
                )}

                {busy && (
                  <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processando os pixels da imagem…
                  </p>
                )}

                <div className="flex items-center justify-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleUndo}
                    disabled={!hasCorrection}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Desfazer / Original
                  </Button>
                </div>
              </div>
            )}

            {/* 3. Comparador Antes/Depois + download */}
            {file && canWork && afterUrl && !busy && (
              <div className="mt-6 space-y-5">
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
                  <p className="inline-flex items-center gap-2 text-sm font-bold text-primary">
                    <Check className="h-5 w-5" />
                    Correção aplicada — {fmtPx(meta!.width)} × {fmtPx(meta!.height)} px
                  </p>
                  <Button size="sm" className="gap-1.5" onClick={handleDownload}>
                    <Download className="h-4 w-4" />
                    Baixar PNG
                  </Button>
                </div>

                <div
                  className="relative overflow-hidden rounded-2xl border border-border select-none"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #e5e5e5 25%, transparent 25%), linear-gradient(-45deg, #e5e5e5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e5e5 75%), linear-gradient(-45deg, transparent 75%, #e5e5e5 75%)',
                    backgroundSize: '20px 20px',
                    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                    backgroundColor: '#fff',
                  }}
                >
                  {/* Depois (base), com a original por cima mascarada pelo slider */}
                  <img
                    src={afterUrl}
                    alt="Imagem corrigida"
                    className="block w-full"
                    draggable={false}
                  />
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - slider}% 0 0)` }}
                  >
                    <img
                      src={originalUrl!}
                      alt="Imagem original"
                      className="block w-full"
                      draggable={false}
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-primary"
                    style={{ left: `${slider}%` }}
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white">
                    Antes
                  </span>
                  <span className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white">
                    Depois
                  </span>
                </div>
                <Slider
                  value={[slider]}
                  onValueChange={([v]) => setSlider(v)}
                  min={0}
                  max={100}
                  step={1}
                  aria-label="Comparar antes e depois"
                />
                <p className="text-center text-xs text-muted-foreground">
                  Arraste o controle para comparar a original (Antes) com a versão corrigida
                  (Depois).
                </p>
              </div>
            )}

            {file && !source && !error && (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-muted/30 p-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Carregando a imagem…
              </div>
            )}
          </CardContent>
        </Card>

        {/* Como funciona */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            {
              title: '1. Envie a imagem',
              text: 'Arraste uma foto em JPG, PNG ou WebP para a ferramenta — nada sai do seu dispositivo.',
            },
            {
              title: '2. Corrija com um clique',
              text: 'Use a Autocorreção (níveis, cores e nitidez) ou os controles manuais de brilho, contraste e saturação.',
            },
            {
              title: '3. Compare e baixe',
              text: 'Veja o antes e depois no slider e baixe o resultado em PNG sem perdas, no tamanho original.',
            },
          ].map((step) => (
            <div key={step.title} className="rounded-3xl border border-border bg-card p-5">
              <p className="font-display text-sm font-bold text-primary">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
            </div>
          ))}
        </div>

        <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
          <Wand2 className="h-4 w-4 text-primary" />
          Processamento 100% no seu navegador — sua imagem não é enviada para nenhum servidor.
        </p>
      </div>
    </section>
  )
}
