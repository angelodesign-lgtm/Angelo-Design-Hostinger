import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  Download,
  FileImage,
  FileText,
  ImagePlus,
  Loader2,
  MessageCircle,
  Repeat,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { BackToToolsButton } from '@/components/tools/BackToToolsButton'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'
import {
  ACCEPTED_LABEL,
  ACCEPT_ATTR,
  MAX_FILE_MB,
  OUTPUT_FORMATS,
  convertImage,
  downloadBlob,
  formatBytes,
  isAcceptedImage,
  outputFileName,
  type ConvertResult,
  type OutputFormat,
} from '@/lib/imageConverter'

const COMPANY_WHATSAPP_URL =
  'https://wa.me/5564992642950?text=' +
  encodeURIComponent('Olá! Gostaria de um orçamento de impressão.')

interface QueueItem {
  id: string
  file: File
  originalUrl: string
}

interface ConvertedItem {
  id: string
  url: string
  blob: Blob
  fileName: string
  result: ConvertResult
}

/** Página do Conversor de Imagens (rota /ferramentas/conversor-imagens). */
export function ImageConverter() {
  const { toast } = useToast()
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [results, setResults] = useState<ConvertedItem[]>([])
  const [format, setFormat] = useState<OutputFormat>('png')
  const [quality, setQuality] = useState(90)
  const [resizeWidth, setResizeWidth] = useState('')
  const [resizeHeight, setResizeHeight] = useState('')
  const [matteColor, setMatteColor] = useState('#ffffff')
  const [converting, setConverting] = useState(false)
  const [stage, setStage] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const needsQuality = format === 'jpeg' || format === 'webp'
  const needsMatte = format === 'jpeg' || format === 'pdf' || format === 'ico'
  const currentFormat = OUTPUT_FORMATS.find((f) => f.id === format)

  useEffect(
    () => () => {
      // Libera todas as URLs de objeto ao desmontar.
      setQueue((prev) => {
        prev.forEach((item) => URL.revokeObjectURL(item.originalUrl))
        return prev
      })
      setResults((prev) => {
        prev.forEach((item) => URL.revokeObjectURL(item.url))
        return prev
      })
    },
    [],
  )

  const revokeItem = (item: QueueItem) => URL.revokeObjectURL(item.originalUrl)

  const addFiles = useCallback(
    (incoming: FileList | File[] | null) => {
      if (!incoming || converting) return
      const files = Array.from(incoming)
      if (files.length === 0) return
      const accepted: QueueItem[] = []
      const rejected: string[] = []
      for (const file of files) {
        if (!isAcceptedImage(file)) {
          rejected.push(file.name)
          continue
        }
        if (file.size > MAX_FILE_MB * 1024 * 1024) {
          rejected.push(`${file.name} (maior que ${MAX_FILE_MB} MB)`)
          continue
        }
        accepted.push({ id: crypto.randomUUID(), file, originalUrl: URL.createObjectURL(file) })
      }
      if (rejected.length > 0) {
        toast({
          title: 'Arquivo ignorado',
          description: `Não é uma imagem suportada ou passou de ${MAX_FILE_MB} MB: ${rejected
            .slice(0, 3)
            .join(', ')}${rejected.length > 3 ? '…' : ''}`,
          variant: 'destructive',
        })
      }
      if (accepted.length > 0) setQueue((prev) => [...prev, ...accepted])
    },
    [converting, toast],
  )

  const removeItem = (id: string) =>
    setQueue((prev) => {
      const item = prev.find((i) => i.id === id)
      if (item) revokeItem(item)
      return prev.filter((i) => i.id !== id)
    })

  const clearAll = () => {
    setQueue((prev) => {
      prev.forEach(revokeItem)
      return []
    })
    setResults((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.url))
      return []
    })
  }

  const resetAll = () => {
    clearAll()
    setFormat('png')
    setQuality(90)
    setResizeWidth('')
    setResizeHeight('')
    setMatteColor('#ffffff')
  }

  const handleConvert = useCallback(async () => {
    if (queue.length === 0 || converting) return
    const width = resizeWidth ? Math.max(1, parseInt(resizeWidth, 10) || 0) : undefined
    const height = resizeHeight ? Math.max(1, parseInt(resizeHeight, 10) || 0) : undefined
    if (resizeWidth && !width) {
      toast({
        title: 'Largura inválida',
        description: 'Informe a largura em pixels (números).',
        variant: 'destructive',
      })
      return
    }
    if (resizeHeight && !height) {
      toast({
        title: 'Altura inválida',
        description: 'Informe a altura em pixels (números).',
        variant: 'destructive',
      })
      return
    }
    setConverting(true)
    setResults((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.url))
      return []
    })
    const converted: ConvertedItem[] = []
    try {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i]
        setStage(`Convertendo ${i + 1} de ${queue.length}: ${item.file.name}`)
        const result = await convertImage(item.file, {
          format,
          quality,
          width,
          height,
          matteColor,
        })
        converted.push({
          id: item.id,
          url: URL.createObjectURL(result.blob),
          blob: result.blob,
          fileName: outputFileName(item.file.name, format),
          result,
        })
      }
      setResults(converted)
      toast({
        title: 'Conversão concluída!',
        description: `${converted.length} imagem(ns) convertida(s) para ${currentFormat?.label}.`,
      })
    } catch (err) {
      console.error('Erro ao converter imagem:', err)
      toast({
        title: 'Não foi possível converter',
        description:
          err instanceof Error ? err.message : 'Tente novamente com outra imagem ou formato.',
        variant: 'destructive',
      })
    } finally {
      setStage(null)
      setConverting(false)
    }
  }, [
    queue,
    converting,
    resizeWidth,
    resizeHeight,
    format,
    quality,
    matteColor,
    toast,
    currentFormat,
  ])

  const handleDownload = (item: ConvertedItem) => downloadBlob(item.blob, item.fileName)

  const handleDownloadAll = () => results.forEach((item) => downloadBlob(item.blob, item.fileName))

  return (
    <section className="container-page py-10">
      <div className="mb-6">
        <BackToToolsButton />
      </div>
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
          <Repeat className="h-4 w-4" />
          Ferramenta grátis
        </span>
        <h1 className="mt-5 font-display text-3xl font-black tracking-tight sm:text-4xl">
          Conversor de <span className="text-gradient">Imagens</span>
        </h1>
        <p className="mt-4 text-muted-foreground">
          Converta suas imagens para PNG, JPEG, WebP, ICO ou PDF direto no navegador — sem cadastro,
          sem enviar nada para servidores e sem pagar nada. Ajuste qualidade e tamanho antes de
          baixar.
        </p>
      </div>

      <div className="mx-auto max-w-3xl space-y-6">
        <Card className="rounded-3xl border-border/80 bg-card shadow-sm">
          <CardContent className="p-6 sm:p-8">
            {/* 1. Upload (clique ou arrastar) */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => !converting && inputRef.current?.click()}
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
                addFiles(e.dataTransfer.files)
              }}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-4 rounded-3xl border-2 border-dashed border-border bg-muted/30 p-8 text-center transition hover:border-primary/50 hover:bg-muted/50',
                dragActive && 'border-primary bg-primary/5',
                converting && 'pointer-events-none opacity-60',
              )}
            >
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <ImagePlus className="h-7 w-7" />
              </span>
              <div>
                <p className="font-bold">
                  {queue.length > 0 ? `${queue.length} imagem(ns) na fila` : 'Envie suas imagens'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Arraste aqui ou clique para escolher — {ACCEPTED_LABEL} (até {MAX_FILE_MB} MB
                  cada)
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" className="pointer-events-none">
                <Upload className="h-4 w-4" />
                Escolher imagens
              </Button>
            </div>

            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT_ATTR}
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files)
                e.target.value = ''
              }}
            />

            {/* Fila de imagens */}
            {queue.length > 0 && (
              <ul className="mt-4 space-y-2">
                {queue.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-muted/30 p-3"
                  >
                    <img
                      src={item.originalUrl}
                      alt={`Pré-visualização de ${item.file.name}`}
                      className="h-12 w-12 rounded-xl border border-border object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{item.file.name}</p>
                      <p className="text-xs text-muted-foreground">{formatBytes(item.file.size)}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeItem(item.id)}
                      disabled={converting}
                      aria-label={`Remover ${item.file.name} da fila`}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {/* 2. Controles */}
            {queue.length > 0 && (
              <div className="mt-6 space-y-5">
                <div>
                  <Label className="text-sm font-bold">Converter para</Label>
                  <div className="mt-2 grid gap-2 sm:grid-cols-5">
                    {OUTPUT_FORMATS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setFormat(option.id)}
                        disabled={converting}
                        className={cn(
                          'rounded-2xl border px-3 py-2.5 text-sm font-bold transition',
                          format === option.id
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-background hover:border-primary/40',
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">{currentFormat?.hint}</p>
                </div>

                {needsQuality && (
                  <div>
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-bold">Qualidade</Label>
                      <span className="text-sm font-bold text-primary">{quality}%</span>
                    </div>
                    <Slider
                      value={[quality]}
                      onValueChange={([v]) => setQuality(v)}
                      min={1}
                      max={100}
                      step={1}
                      className="mt-3"
                      aria-label="Qualidade da conversão"
                    />
                  </div>
                )}

                <div>
                  <Label className="text-sm font-bold">Redimensionar (opcional)</Label>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <div>
                      <Input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        placeholder="Largura (px)"
                        value={resizeWidth}
                        onChange={(e) => setResizeWidth(e.target.value)}
                        disabled={converting}
                        aria-label="Largura em pixels"
                      />
                    </div>
                    <div>
                      <Input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        placeholder="Altura (px)"
                        value={resizeHeight}
                        onChange={(e) => setResizeHeight(e.target.value)}
                        disabled={converting}
                        aria-label="Altura em pixels"
                      />
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Preencha só a largura ou só a altura para manter a proporção. Em branco, usa o
                    tamanho original.
                  </p>
                </div>

                {needsMatte && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/30 p-4">
                    <div>
                      <Label className="text-sm font-bold">
                        Fundo para transparência ({currentFormat?.label})
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        {format === 'ico'
                          ? 'O ícone é quadrado: a imagem fica centralizada sobre esta cor.'
                          : 'JPEG e PDF não têm transparência — áreas transparentes ganham esta cor.'}
                      </p>
                    </div>
                    <input
                      type="color"
                      value={matteColor}
                      onChange={(e) => setMatteColor(e.target.value)}
                      className="h-10 w-14 cursor-pointer rounded-lg border border-border bg-background p-1"
                      aria-label="Cor do fundo"
                    />
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    size="lg"
                    className="flex-1 gap-2"
                    onClick={() => void handleConvert()}
                    disabled={converting}
                  >
                    {converting ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Repeat className="h-5 w-5" />
                    )}
                    {converting ? 'Convertendo…' : `Converter para ${currentFormat?.label}`}
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={resetAll}
                    disabled={converting}
                    aria-label="Limpar fila e recomeçar"
                  >
                    <Trash2 className="h-4 w-4" />
                    Limpar
                  </Button>
                </div>

                {converting && (
                  <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/30 p-4">
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    <p className="text-sm font-bold">{stage ?? 'Convertendo…'}</p>
                  </div>
                )}
              </div>
            )}

            {/* 3. Resultados */}
            {results.length > 0 && !converting && (
              <div className="mt-8 space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="inline-flex items-center gap-2 text-sm font-bold text-primary">
                    <Check className="h-5 w-5" />
                    {results.length} imagem(ns) convertida(s)!
                  </p>
                  {results.length > 1 && (
                    <Button size="sm" onClick={handleDownloadAll} className="gap-1.5">
                      <Download className="h-4 w-4" />
                      Baixar todas
                    </Button>
                  )}
                </div>
                <ul className="space-y-3">
                  {results.map((item) => {
                    const original = queue.find((q) => q.id === item.id)
                    return (
                      <li
                        key={item.id}
                        className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/30 p-4 sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {format === 'pdf' ? (
                            <span className="grid h-14 w-14 place-items-center rounded-xl border border-border bg-white text-primary">
                              <FileText className="h-6 w-6" />
                            </span>
                          ) : (
                            <img
                              src={item.url}
                              alt={`Resultado de ${item.fileName}`}
                              className="h-14 w-14 rounded-xl border border-border bg-white object-contain"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold">{item.fileName}</p>
                            <p className="text-xs text-muted-foreground">
                              {original ? `${formatBytes(original.file.size)} → ` : ''}
                              {formatBytes(item.blob.size)}
                              {format !== 'ico'
                                ? ` · ${item.result.width}×${item.result.height} px`
                                : ' · 256×256 px'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {original && (
                            <img
                              src={original.originalUrl}
                              alt={`Original ${original.file.name}`}
                              className="hidden h-10 w-10 rounded-lg border border-border object-cover sm:block"
                              title="Original"
                            />
                          )}
                          <Button
                            size="sm"
                            onClick={() => handleDownload(item)}
                            className="gap-1.5"
                          >
                            <Download className="h-4 w-4" />
                            Baixar
                          </Button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <Button variant="outline" onClick={resetAll} className="w-full gap-2">
                  <RotateCcw className="h-4 w-4" />
                  Converter outras imagens
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Como funciona */}
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              title: '1. Envie as imagens',
              text: `Arraste ou clique — ${ACCEPTED_LABEL}. Pode mandar várias de uma vez.`,
            },
            {
              title: '2. Escolha o formato',
              text: 'PNG, JPEG, WebP, ICO ou PDF. Ajuste qualidade e tamanho se quiser.',
            },
            {
              title: '3. Baixe o resultado',
              text: 'Cada arquivo sai com o nome certo e o novo formato, pronto para usar.',
            },
          ].map((step) => (
            <div key={step.title} className="rounded-3xl border border-border bg-card p-5">
              <p className="font-display text-sm font-bold text-primary">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
            </div>
          ))}
        </div>

        {/* Rodapé comercial (padrão das outras ferramentas) */}
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <FileImage className="h-6 w-6" />
          </span>
          <h3 className="mt-4 font-display text-xl font-bold tracking-tight">
            Precisa de ajuda com seus arquivos gráficos?
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
            Se a sua arte precisa de ajuste profissional — resolução, sangria ou formato certo para
            a impressão —, fale com a gente e peça um orçamento sem compromisso.
          </p>
          <Button asChild size="lg" className="mt-5 rounded-full">
            <a href={COMPANY_WHATSAPP_URL} target="_blank" rel="noreferrer">
              <MessageCircle className="mr-2 h-4 w-4" />
              SOLICITAR ORÇAMENTO
            </a>
          </Button>
        </div>

        <p className="flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
          <Sparkles className="h-4 w-4 text-primary" />
          Conversão 100% no seu navegador — suas imagens não são enviadas para nenhum servidor.
        </p>
      </div>
    </section>
  )
}
