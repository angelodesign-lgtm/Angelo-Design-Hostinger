import { useEffect, useRef, useState } from 'react'
import { Download, ImagePlus, Loader2, Spline, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { BackToToolsButton } from '@/components/tools/BackToToolsButton'
import {
  imageToImageData,
  loadImageTracer,
  traceContourSvg,
  traceOptions,
  type VectorColors,
} from '@/lib/imageVectorize'
import { cn } from '@/lib/utils'

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_FILE_MB = 15
const COLOR_OPTIONS: VectorColors[] = [2, 4, 8, 16]
const FULL_MAX_SIDE = 1000
const CONTOUR_MAX_SIDE = 1200

type Mode = 'full' | 'contour'

const MODE_OPTIONS: { id: Mode; label: string; hint: string }[] = [
  {
    id: 'full',
    label: 'Vetor completo',
    hint: 'Gera formas e curvas com cor, para logos, ícones e textos.',
  },
  {
    id: 'contour',
    label: 'Apenas o contorno',
    hint: 'Extrai só as bordas e linhas, em visual de desenho.',
  },
]

/** Ferramenta grátis: Vetorização de Imagem — 100% no navegador (sem servidor, sem IA). */
export function ImageVectorizer() {
  const [file, setFile] = useState<File | null>(null)
  const [originalUrl, setOriginalUrl] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('full')
  const [detail, setDetail] = useState(5)
  const [colors, setColors] = useState<VectorColors>(4)
  const [svgText, setSvgText] = useState<string | null>(null)
  const [svgUrl, setSvgUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Libera as URLs de objeto ao trocar/desmontar.
  useEffect(() => {
    return () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl)
    }
  }, [originalUrl])

  useEffect(() => {
    return () => {
      if (svgUrl) URL.revokeObjectURL(svgUrl)
    }
  }, [svgUrl])

  const handleFile = (selected: File | null) => {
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
    setFile(selected)
    setOriginalUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return URL.createObjectURL(selected)
    })
    setSvgText(null)
    setSvgUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
  }

  const loadImage = (url: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Não foi possível ler esta imagem.'))
      image.src = url
    })

  const handleVectorize = async () => {
    if (!originalUrl) return
    setBusy(true)
    setError(null)
    try {
      const image = await loadImage(originalUrl)
      let svg: string
      if (mode === 'full') {
        const tracer = await loadImageTracer()
        const data = imageToImageData(image, FULL_MAX_SIDE)
        svg = tracer.imagedataToSVG(data, traceOptions(detail, colors))
      } else {
        const data = imageToImageData(image, CONTOUR_MAX_SIDE)
        svg = traceContourSvg(data, detail)
      }
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
      setSvgUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return url
      })
      setSvgText(svg)
    } catch (err) {
      setError(
        err instanceof Error
          ? `Não foi possível vetorizar a imagem. ${err.message}`
          : 'Não foi possível vetorizar a imagem.',
      )
    } finally {
      setBusy(false)
    }
  }

  const handleDownload = () => {
    if (!svgText || !file) return
    const base = file.name.replace(/\.[^.]+$/, '') || 'vetor'
    const blob = new Blob([svgText], { type: 'image/svg+xml' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${base}-${mode === 'full' ? 'vetor' : 'contorno'}.svg`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section className="container-page py-10">
      <div className="mb-6">
        <BackToToolsButton />
      </div>
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
          <Spline className="h-4 w-4" />
          Ferramenta grátis
        </span>
        <h1 className="mt-5 font-display text-3xl font-black tracking-tight sm:text-4xl">
          Vetorização de <span className="text-gradient">Imagem</span>
        </h1>
        <p className="mt-4 text-muted-foreground">
          Transforme uma imagem em SVG, com formas e curvas limpas, ou extraia só o contorno dela —
          tudo no navegador, sem enviar nada para servidores.
        </p>
      </div>

      <div className="mx-auto max-w-3xl space-y-6">
        <Card className="rounded-3xl border-border/80 bg-card shadow-sm">
          <CardContent className="space-y-6 p-6 sm:p-8">
            {/* 1. Upload */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  inputRef.current?.click()
                }
              }}
              onDragOver={(e) => {
                e.preventDefault()
                setDragActive(true)
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragActive(false)
                handleFile(e.dataTransfer.files[0] ?? null)
              }}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-4 rounded-3xl border-2 border-dashed border-border bg-muted/30 p-8 text-center transition hover:border-primary/50 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                dragActive && 'border-primary bg-primary/5',
              )}
            >
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <ImagePlus className="h-7 w-7" />
              </span>
              <div>
                <p className="font-bold">{file ? file.name : 'Envie sua imagem'}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Arraste aqui ou clique para escolher — PNG, JPG ou WebP (até {MAX_FILE_MB} MB)
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" className="pointer-events-none">
                <Upload className="h-4 w-4" />
                Escolher imagem
              </Button>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              aria-label="Escolher imagem para vetorizar"
              onChange={(e) => {
                handleFile(e.target.files?.[0] ?? null)
                e.target.value = ''
              }}
            />

            {/* 2. Modo de saída */}
            <div className="space-y-2">
              <p className="text-sm font-bold">Tipo de saída</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {MODE_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={mode === option.id}
                    onClick={() => setMode(option.id)}
                    className={cn(
                      'rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      mode === option.id
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/40',
                    )}
                  >
                    <span className="block font-bold">{option.label}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">{option.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Detalhe e cores */}
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="vectorize-detail">Nível de detalhe: {detail}</Label>
                <input
                  id="vectorize-detail"
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={detail}
                  onChange={(e) => setDetail(Number(e.target.value))}
                  className="w-full accent-primary"
                />
                <p className="text-xs text-muted-foreground">
                  Menor = traços mais suaves. Maior = mais fiel, com mais pontos.
                </p>
              </div>

              {mode === 'full' && (
                <div className="space-y-2">
                  <p className="text-sm font-bold" id="vectorize-colors-label">
                    Número de cores
                  </p>
                  <div role="group" aria-labelledby="vectorize-colors-label" className="flex gap-2">
                    {COLOR_OPTIONS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={colors === n}
                        onClick={() => setColors(n)}
                        className={cn(
                          'min-h-11 flex-1 rounded-full border text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          colors === n
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border hover:border-primary/40',
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Fotos ficam melhores com poucas cores. Logos e textos dão o melhor resultado.
                  </p>
                </div>
              )}
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}

            <Button
              type="button"
              size="lg"
              className="w-full rounded-full font-bold"
              disabled={!file || busy}
              onClick={handleVectorize}
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Vetorizando…
                </>
              ) : (
                'Vetorizar imagem'
              )}
            </Button>
          </CardContent>
        </Card>

        {/* 4. Resultado: original ao lado do vetor */}
        {originalUrl && svgUrl && (
          <Card className="rounded-3xl border-border/80 bg-card shadow-sm">
            <CardContent className="space-y-6 p-6 sm:p-8">
              <div className="grid gap-4 sm:grid-cols-2">
                <figure className="space-y-2">
                  <figcaption className="text-sm font-bold">Original</figcaption>
                  <div className="grid aspect-square place-items-center overflow-hidden rounded-2xl border border-border bg-muted/30 p-3">
                    <img
                      src={originalUrl}
                      alt="Imagem original enviada"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                </figure>
                <figure className="space-y-2">
                  <figcaption className="text-sm font-bold">Vetor gerado</figcaption>
                  <div className="grid aspect-square place-items-center overflow-hidden rounded-2xl border border-border bg-white p-3">
                    <img
                      src={svgUrl}
                      alt="Pré-visualização do SVG vetorizado"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                </figure>
              </div>
              <Button
                type="button"
                size="lg"
                variant="outline"
                className="w-full rounded-full font-bold"
                onClick={handleDownload}
              >
                <Download className="h-4 w-4" />
                Baixar SVG
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  )
}
