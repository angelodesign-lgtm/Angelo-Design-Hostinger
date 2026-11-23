import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  Download,
  ImagePlus,
  Loader2,
  Maximize2,
  RotateCcw,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { BackToToolsButton } from '@/components/tools/BackToToolsButton'
import { cn } from '@/lib/utils'
import {
  MAX_UPSCALE_PIXELS,
  SCALE_LOCK_LIMIT_PX,
  downloadUpscaledPng,
  preloadUpscaleLibrary,
  upscaleImage,
} from '@/lib/imageUpscale'

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_FILE_MB = 15

/** Dimensões (largura x altura em px) da imagem original ou do resultado. */
interface ImageMeta {
  width: number
  height: number
}

const fmtPx = (n: number) => n.toLocaleString('pt-BR')

/** Ferramenta grátis: Upscale de Imagens — 100% client-side, sem IA e sem APIs externas. */
export function ImageUpscaler() {
  const [file, setFile] = useState<File | null>(null)
  const [originalUrl, setOriginalUrl] = useState<string | null>(null)
  const [original, setOriginal] = useState<ImageMeta | null>(null)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [result, setResult] = useState<ImageMeta | null>(null)
  const [resultCanvas, setResultCanvas] = useState<HTMLCanvasElement | null>(null)
  const [scale, setScale] = useState<2 | 4>(2)
  const [sharpness, setSharpness] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [slider, setSlider] = useState(50)
  const inputRef = useRef<HTMLInputElement>(null)

  // Pré-carrega o pica (CDN) ao abrir a ferramenta para reduzir a espera no 1º uso.
  useEffect(() => {
    preloadUpscaleLibrary()
  }, [])

  const reset = useCallback(() => {
    setFile(null)
    setOriginalUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setResultUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setOriginal(null)
    setResult(null)
    setResultCanvas(null)
    setSlider(50)
    setError(null)
  }, [])

  // Libera as URLs de objeto quando a ferramenta é desmontada.
  useEffect(
    () => () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl)
      if (resultUrl) URL.revokeObjectURL(resultUrl)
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

  // Lê as dimensões reais da imagem escolhida.
  useEffect(() => {
    if (!originalUrl) {
      setOriginal(null)
      return
    }
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (!cancelled) setOriginal({ width: img.naturalWidth, height: img.naturalHeight })
    }
    img.src = originalUrl
    return () => {
      cancelled = true
    }
  }, [originalUrl])

  /** 4x fica travado quando a imagem original já excede o limite de segurança (~4000px). */
  const scale4Locked = Boolean(
    original && Math.max(original.width, original.height) > SCALE_LOCK_LIMIT_PX,
  )
  /** 2x só é travado se o resultado exceder o limite absoluto de pixels do canvas. */
  const scale2Locked = Boolean(
    original && original.width * original.height * 4 > MAX_UPSCALE_PIXELS,
  )
  const effectiveScale = scale4Locked && scale === 4 ? 2 : scale

  const handleProcess = useCallback(async () => {
    if (!file || busy || !original) return
    setError(null)
    setBusy(true)
    setResultUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setResult(null)
    setResultCanvas(null)
    setSlider(50)
    try {
      const { canvas, width, height, usedFallback } = await upscaleImage(file, {
        scale: effectiveScale,
        sharpness,
      })
      const url = URL.createObjectURL(
        await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar o preview.'))),
            'image/png',
          )
        }),
      )
      setResultCanvas(canvas)
      setResult({ width, height })
      setResultUrl(url)
      if (usedFallback) {
        setError(
          'A biblioteca de alta nitidez não pôde ser carregada — o resultado usa o método padrão do canvas (qualidade um pouco menor).',
        )
      }
    } catch (err) {
      console.error('Erro ao ampliar a imagem:', err)
      setError('Não foi possível ampliar a imagem. Tente uma imagem menor ou recarregue a página.')
    } finally {
      setBusy(false)
    }
  }, [file, busy, original, effectiveScale, sharpness])

  const handleDownload = useCallback(() => {
    if (resultCanvas) void downloadUpscaledPng(resultCanvas, file?.name)
  }, [resultCanvas, file])

  const canProcess = Boolean(file && original && !busy)

  return (
    <section className="container-page py-10">
      <div className="mb-6">
        <BackToToolsButton />
      </div>
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-2xl border border-border bg-muted/60 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
          <Maximize2 className="h-4 w-4" />
          Ferramenta grátis
        </span>
        <h1 className="mt-5 font-display text-3xl font-black tracking-tight sm:text-4xl">
          Upscale de <span className="text-gradient">Imagens</span>
        </h1>
        <p className="mt-4 text-muted-foreground">
          Aumente a resolução de fotos e logotipos em 2x ou 4x com máxima nitidez, direto no
          navegador — sem cadastro, sem enviar nada para servidores e sem pagar nada. Baixe o
          resultado em PNG sem perdas.
        </p>
      </div>

      <div className="mx-auto max-w-3xl">
        <Card className="rounded-3xl border-border/80 bg-card shadow-sm">
          <CardContent className="p-6 sm:p-8">
            {/* 1. Upload */}
            {!file && !busy && (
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

            {/* 2. Imagem escolhida + controles */}
            {file && original && !resultUrl && !busy && (
              <div className="space-y-5">
                <div className="flex items-center gap-4 rounded-2xl border border-border bg-muted/30 p-4">
                  <img
                    src={originalUrl}
                    alt="Pré-visualização da imagem escolhida"
                    className="h-16 w-16 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Dimensões originais: {fmtPx(original.width)} × {fmtPx(original.height)} px ·{' '}
                      {(file.size / 1024 / 1024).toFixed(1)} MB
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={reset} aria-label="Trocar imagem">
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold">Fator de escala</label>
                  <div className="flex gap-2">
                    {([2, 4] as const).map((option) => {
                      const locked = option === 4 && scale4Locked
                      return (
                        <button
                          key={option}
                          type="button"
                          disabled={locked}
                          onClick={() => setScale(option)}
                          className={cn(
                            'flex-1 rounded-2xl border px-4 py-3 text-sm font-bold transition',
                            scale === option
                              ? 'border-primary bg-primary text-white'
                              : 'border-border bg-background hover:border-primary/50',
                            locked && 'cursor-not-allowed opacity-50',
                          )}
                        >
                          {option}x{locked && ' (bloqueado)'}
                        </button>
                      )
                    })}
                  </div>
                  {scale4Locked && (
                    <p className="flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Esta imagem já tem {fmtPx(original.width)} × {fmtPx(original.height)} px
                        (acima de {fmtPx(SCALE_LOCK_LIMIT_PX)} px). O 4x ficaria com{' '}
                        {fmtPx(original.width * 4)} × {fmtPx(original.height * 4)} px e pode travar
                        o navegador — o 2x continua disponível.
                      </span>
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="sharpness" className="text-sm font-bold">
                      Nitidez (unsharp mask)
                    </label>
                    <span className="text-sm font-bold text-primary">
                      {sharpness === 0 ? 'Desligada' : sharpness}
                    </span>
                  </div>
                  <Slider
                    id="sharpness"
                    value={[sharpness]}
                    onValueChange={([v]) => setSharpness(v)}
                    min={0}
                    max={200}
                    step={10}
                  />
                  <p className="text-xs text-muted-foreground">
                    Opcional — 0 deixa desligada. Entre 80 e 160 realça os detalhes sem estourar as
                    bordas.
                  </p>
                </div>

                <Button
                  size="lg"
                  className="w-full gap-2"
                  disabled={!canProcess || scale2Locked}
                  onClick={() => void handleProcess()}
                >
                  <Maximize2 className="h-5 w-5" />
                  Ampliar {effectiveScale}x
                </Button>
                {scale2Locked && (
                  <p className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                    <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Esta imagem é grande demais para ampliar neste navegador, mesmo em 2x. Use uma
                      imagem menor.
                    </span>
                  </p>
                )}
              </div>
            )}

            {/* 3. Processando */}
            {busy && (
              <div className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-muted/30 p-8 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="font-bold">Ampliando a imagem…</p>
                <p className="text-sm text-muted-foreground">
                  Isso pode levar alguns segundos em imagens grandes. Mantenha esta aba aberta.
                </p>
              </div>
            )}

            {/* 4. Resultado — comparação Antes/Depois com slider + download */}
            {resultUrl && originalUrl && result && !busy && (
              <div className="space-y-5">
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
                  <p className="inline-flex items-center gap-2 text-sm font-bold text-primary">
                    <Check className="h-5 w-5" />
                    {fmtPx(original.width)} × {fmtPx(original.height)} px → {fmtPx(result.width)} ×{' '}
                    {fmtPx(result.height)} px
                  </p>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={reset}>
                      <RotateCcw className="h-4 w-4" />
                      Nova imagem
                    </Button>
                    <Button size="sm" className="gap-1.5" onClick={handleDownload}>
                      <Download className="h-4 w-4" />
                      Baixar PNG
                    </Button>
                  </div>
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
                    src={resultUrl}
                    alt="Imagem ampliada"
                    className="block w-full"
                    draggable={false}
                  />
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - slider}% 0 0)` }}
                  >
                    <img
                      src={originalUrl}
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
                  Arraste o controle para comparar a original (Antes) com a versão ampliada
                  (Depois).
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Como funciona */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            {
              title: '1. Envie a imagem',
              text: 'Arraste uma foto ou logotipo em JPG, PNG ou WebP para a ferramenta.',
            },
            {
              title: '2. Escolha 2x ou 4x',
              text: 'O algoritmo Lanczos3 amplia com máxima nitidez — e a máscara de nitidez é opcional.',
            },
            {
              title: '3. Baixe em PNG',
              text: 'Compare antes e depois com o slider e baixe o resultado em PNG sem perdas.',
            },
          ].map((step) => (
            <div key={step.title} className="rounded-3xl border border-border bg-card p-5">
              <p className="font-display text-sm font-bold text-primary">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
            </div>
          ))}
        </div>

        <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
          <Maximize2 className="h-4 w-4 text-primary" />
          Processamento 100% no seu navegador — sua imagem não é enviada para nenhum servidor.
        </p>
      </div>
    </section>
  )
}
