import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  Download,
  ImagePlus,
  Loader2,
  RotateCcw,
  Scissors,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Slider } from '@/components/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BackToToolsButton } from '@/components/tools/BackToToolsButton'
import { cn } from '@/lib/utils'
import {
  downloadBlobAsPng,
  preloadBackgroundRemovalLibrary,
  removeImageBackground,
  type BackgroundRemovalProgress,
} from '@/lib/backgroundRemoval'

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_FILE_MB = 15

type ComparisonMode = 'slider' | 'toggle'

/** Página do Removedor de Fundo (rota /ferramentas/removedor-fundo). */
export function BackgroundRemover() {
  const [file, setFile] = useState<File | null>(null)
  const [originalUrl, setOriginalUrl] = useState<string | null>(null)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [resultBlob, setResultBlob] = useState<Blob | null>(null)
  const [progress, setProgress] = useState<BackgroundRemovalProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<ComparisonMode>('slider')
  const [slider, setSlider] = useState(50)
  const [showResult, setShowResult] = useState(true)
  const [dragActive, setDragActive] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const busy = progress !== null

  // Pré-carrega a biblioteca (não o modelo) ao abrir a ferramenta, para reduzir a
  // espera no primeiro uso — sem impacto no bundle inicial (import dinâmico).
  useEffect(() => {
    preloadBackgroundRemovalLibrary()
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
    setResultBlob(null)
    setProgress(null)
    setError(null)
    setSlider(50)
    setShowResult(true)
  }, [])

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

  const handleRemoveBackground = useCallback(async () => {
    if (!file || busy) return
    setError(null)
    setProgress({ ratio: 0, stage: 'Preparando a ferramenta' })
    try {
      const blob = await removeImageBackground(file, setProgress)
      setResultBlob(blob)
      setResultUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return URL.createObjectURL(blob)
      })
      setProgress(null)
    } catch (err) {
      console.error('Erro ao remover o fundo:', err)
      setProgress(null)
      setError(
        'Não foi possível remover o fundo. Verifique sua conexão (o modelo de IA é baixado na primeira vez) e tente novamente.',
      )
    }
  }, [file, busy])

  const handleDownload = useCallback(() => {
    if (resultBlob) downloadBlobAsPng(resultBlob, file?.name)
  }, [resultBlob, file])

  const canDownload = Boolean(resultBlob)

  return (
    <section className="container-page py-10">
      <div className="mb-6">
        <BackToToolsButton />
      </div>
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
          <Scissors className="h-4 w-4" />
          Ferramenta grátis
        </span>
        <h1 className="mt-5 font-display text-3xl font-black tracking-tight sm:text-4xl">
          Removedor de <span className="text-gradient">Fundo</span>
        </h1>
        <p className="mt-4 text-muted-foreground">
          Remova o fundo de fotos de produtos, logotipos e imagens direto no navegador — sem
          cadastro, sem enviar nada para servidores e sem pagar nada. Baixe o resultado em PNG com
          fundo transparente.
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

            {/* 2. Imagem escolhida + ação */}
            {file && originalUrl && !resultUrl && !busy && (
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
                      {(file.size / 1024 / 1024).toFixed(1)} MB
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={reset} aria-label="Trocar imagem">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <Button
                  size="lg"
                  className="w-full gap-2"
                  onClick={() => void handleRemoveBackground()}
                >
                  <Scissors className="h-5 w-5" />
                  Remover fundo
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Na primeira vez, o modelo de IA (~40 MB) é baixado automaticamente — as próximas
                  execuções são bem mais rápidas.
                </p>
              </div>
            )}

            {/* 3. Processando */}
            {busy && (
              <div className="space-y-5 rounded-3xl border border-border bg-muted/30 p-8">
                <div className="flex flex-col items-center gap-3 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <p className="font-bold">{progress?.stage ?? 'Processando'}</p>
                  <p className="text-sm text-muted-foreground">
                    Isso pode levar alguns segundos (ou minutos, na primeira vez, enquanto o modelo
                    é baixado). Mantenha esta aba aberta.
                  </p>
                </div>
                <Progress value={Math.round((progress?.ratio ?? 0) * 100)} className="h-3" />
                <p className="text-center text-sm font-bold text-primary">
                  {Math.round((progress?.ratio ?? 0) * 100)}%
                </p>
              </div>
            )}

            {/* 4. Resultado */}
            {resultUrl && originalUrl && !busy && (
              <div className="space-y-5">
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
                  <p className="inline-flex items-center gap-2 text-sm font-bold text-primary">
                    <Check className="h-5 w-5" />
                    Fundo removido com sucesso!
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

                {/* Alternância entre comparação por slider e por clique */}
                <Tabs
                  value={mode}
                  onValueChange={(v) => setMode(v as ComparisonMode)}
                  className="w-full"
                >
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="slider">Comparar deslizando</TabsTrigger>
                    <TabsTrigger value="toggle">Antes / Depois</TabsTrigger>
                  </TabsList>

                  <TabsContent value="slider" className="mt-4">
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
                      {/* Resultado (base), com a original por cima mascarada pelo slider */}
                      <img
                        src={resultUrl}
                        alt="Imagem com o fundo removido"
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
                      className="mt-3"
                      aria-label="Comparar antes e depois"
                    />
                  </TabsContent>

                  <TabsContent value="toggle" className="mt-4">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setShowResult((s) => !s)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setShowResult((s) => !s)
                      }}
                      className="relative cursor-pointer overflow-hidden rounded-2xl border border-border"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, #e5e5e5 25%, transparent 25%), linear-gradient(-45deg, #e5e5e5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e5e5 75%), linear-gradient(-45deg, transparent 75%, #e5e5e5 75%)',
                        backgroundSize: '20px 20px',
                        backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                        backgroundColor: '#fff',
                      }}
                    >
                      {showResult ? (
                        <img
                          src={resultUrl}
                          alt="Imagem com o fundo removido"
                          className="block w-full"
                          draggable={false}
                        />
                      ) : (
                        <img
                          src={originalUrl}
                          alt="Imagem original"
                          className="block w-full"
                          draggable={false}
                        />
                      )}
                      <span className="absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white">
                        {showResult
                          ? 'Depois (toque para ver a original)'
                          : 'Antes (toque para ver o resultado)'}
                      </span>
                    </div>
                  </TabsContent>
                </Tabs>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Como funciona */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            {
              title: '1. Envie a imagem',
              text: 'Escolha uma foto de produto, logo ou imagem em JPG, PNG ou WebP.',
            },
            {
              title: '2. Remova o fundo',
              text: 'A inteligência artificial identifica o objeto principal e apaga o fundo.',
            },
            {
              title: '3. Baixe em PNG',
              text: 'O resultado sai em PNG com fundo transparente, pronto para usar.',
            },
          ].map((step) => (
            <div key={step.title} className="rounded-3xl border border-border bg-card p-5">
              <p className="font-display text-sm font-bold text-primary">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
            </div>
          ))}
        </div>

        <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
          <Sparkles className="h-4 w-4 text-primary" />
          Processamento 100% no seu navegador — sua imagem não é enviada para nenhum servidor.
        </p>
      </div>
    </section>
  )
}
