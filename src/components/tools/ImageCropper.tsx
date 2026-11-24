import { useCallback, useEffect, useRef, useState } from 'react'
import { Crop, Download, ImagePlus, Loader2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { BackToToolsButton } from '@/components/tools/BackToToolsButton'
import { ImageCropperStage } from '@/components/tools/ImageCropperStage'
import { cn } from '@/lib/utils'
import {
  MIN_CROP_PX,
  centeredCrop,
  clamp,
  computeCrop,
  cropToCanvas,
  type AspectId,
  type CropRect,
  type DragKind,
} from '@/lib/imageCrop'

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_FILE_MB = 15

const fmtPx = (n: number) => Math.round(n).toLocaleString('pt-BR')

const ASPECT_OPTIONS: { id: AspectId; label: string; ratio: number | null }[] = [
  { id: 'free', label: 'Livre', ratio: null },
  { id: '1-1', label: '1:1', ratio: 1 },
  { id: '4-3', label: '4:3', ratio: 4 / 3 },
  { id: '3-4', label: '3:4', ratio: 3 / 4 },
  { id: '16-9', label: '16:9', ratio: 16 / 9 },
]

interface DragState {
  kind: DragKind
  startX: number
  startY: number
  startCrop: CropRect
  scale: number
}

/** Ferramenta grátis: Cortar Imagem — 100% client-side (canvas + pointer events). */
export function ImageCropper() {
  const [file, setFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [aspect, setAspect] = useState<AspectId>('free')
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, w: 0, h: 0 })
  const [dragging, setDragging] = useState<DragKind | null>(null)
  const [widthInput, setWidthInput] = useState('')
  const [heightInput, setHeightInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  // Ref da <img> exibida no Stage — usada para converter px de tela em px da imagem original.
  const imgRef = useRef<HTMLImageElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const focusedField = useRef<'w' | 'h' | null>(null)

  const ratio = ASPECT_OPTIONS.find((o) => o.id === aspect)?.ratio ?? null

  const reset = useCallback(() => {
    setFile(null)
    setImg(null)
    setImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setCrop({ x: 0, y: 0, w: 0, h: 0 })
    setWidthInput('')
    setHeightInput('')
    setAspect('free')
    setError(null)
  }, [])

  useEffect(
    () => () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl)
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
      setImageUrl(URL.createObjectURL(selected))
    },
    [reset],
  )

  // Decodifica a imagem escolhida e prepara o recorte inicial (80% centrado).
  useEffect(() => {
    if (!imageUrl) return
    let cancelled = false
    const image = new Image()
    image.onload = () => {
      if (cancelled) return
      setImg(image)
      setCrop(
        centeredCrop(
          image.naturalWidth,
          image.naturalHeight,
          image.naturalWidth / 2,
          image.naturalHeight / 2,
          null,
        ),
      )
    }
    image.onerror = () => {
      if (!cancelled) setError('Não foi possível ler a imagem. Tente outro arquivo.')
    }
    image.src = imageUrl
    return () => {
      cancelled = true
    }
  }, [imageUrl])

  // Mantém os campos numéricos sincronizados com o retângulo (sem sobrescrever o que está sendo digitado).
  useEffect(() => {
    if (focusedField.current !== 'w') setWidthInput(String(Math.round(crop.w)))
    if (focusedField.current !== 'h') setHeightInput(String(Math.round(crop.h)))
  }, [crop])

  // Arraste: converte o movimento do ponteiro (px de tela) para px da imagem original.
  useEffect(() => {
    if (!dragging || !img) return
    const onMove = (e: Event) => {
      const d = dragRef.current
      const detail = (e as CustomEvent<{ clientX: number; clientY: number }>).detail
      if (!d || !detail) return
      const dx = (detail.clientX - d.startX) * d.scale
      const dy = (detail.clientY - d.startY) * d.scale
      setCrop(computeCrop(d.kind, d.startCrop, dx, dy, img.naturalWidth, img.naturalHeight, ratio))
    }
    const onUp = () => {
      setDragging(null)
      dragRef.current = null
    }
    window.addEventListener('imagecropper:pointermove', onMove)
    window.addEventListener('imagecropper:pointerup', onUp)
    return () => {
      window.removeEventListener('imagecropper:pointermove', onMove)
      window.removeEventListener('imagecropper:pointerup', onUp)
    }
  }, [dragging, img, ratio])

  const startDrag = useCallback(
    (kind: DragKind) => (e: React.PointerEvent) => {
      if (!img) return
      e.preventDefault()
      e.stopPropagation()
      const rect = imgRef.current?.getBoundingClientRect()
      if (!rect || rect.width === 0) return
      dragRef.current = {
        kind,
        startX: e.clientX,
        startY: e.clientY,
        startCrop: crop,
        scale: img.naturalWidth / rect.width,
      }
      setDragging(kind)
    },
    [img, crop],
  )

  const applyAspect = (option: (typeof ASPECT_OPTIONS)[number]) => {
    setAspect(option.id)
    if (!img) return
    const W = img.naturalWidth
    const H = img.naturalHeight
    setCrop((prev) => centeredCrop(W, H, prev.x + prev.w / 2, prev.y + prev.h / 2, option.ratio))
  }

  /** Aplica o valor digitado em um dos campos, preservando a proporção ativa. */
  const commitSize = (which: 'w' | 'h') => {
    if (!img) return
    const W = img.naturalWidth
    const H = img.naturalHeight
    const parsedW = parseFloat(widthInput.replace(',', '.'))
    const parsedH = parseFloat(heightInput.replace(',', '.'))
    let w = Number.isFinite(parsedW) && parsedW > 0 ? parsedW : crop.w
    let h = Number.isFinite(parsedH) && parsedH > 0 ? parsedH : crop.h
    if (ratio) {
      if (which === 'w') {
        h = clamp(w / ratio, MIN_CROP_PX, H)
        w = clamp(h * ratio, MIN_CROP_PX, W)
      } else {
        w = clamp(h * ratio, MIN_CROP_PX, W)
        h = clamp(w / ratio, MIN_CROP_PX, H)
      }
    }
    w = clamp(w, MIN_CROP_PX, W)
    h = clamp(h, MIN_CROP_PX, H)
    setCrop((prev) => ({
      x: clamp(prev.x, 0, W - w),
      y: clamp(prev.y, 0, H - h),
      w,
      h,
    }))
  }

  /** Corta a imagem ORIGINAL em resolução cheia e dispara o download em PNG. */
  const handleCropDownload = useCallback(async () => {
    if (!img || busy) return
    setError(null)
    setBusy(true)
    try {
      const { canvas, w, h } = cropToCanvas(img, crop)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('blob')
      const base = file ? file.name.replace(/\.[^.]+$/, '') : 'imagem'
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${base}-recorte-${w}x${h}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      setError('Não foi possível gerar o recorte. Tente novamente ou use uma imagem menor.')
    } finally {
      setBusy(false)
    }
  }, [img, busy, crop, file])

  const canWork = Boolean(file && img)
  const cropW = Math.round(crop.w)
  const cropH = Math.round(crop.h)

  return (
    <section className="container-page py-10">
      <div className="mb-6">
        <BackToToolsButton />
      </div>
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-2xl border border-border bg-muted/60 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
          <Crop className="h-4 w-4" />
          Ferramenta grátis
        </span>
        <h1 className="mt-5 font-display text-3xl font-black tracking-tight sm:text-4xl">
          Cortar <span className="text-gradient">Imagem</span>
        </h1>
        <p className="mt-4 text-muted-foreground">
          Recorte fotos e artes arrastando as alças dos cantos ou digitando o tamanho exato em
          pixels — com proporções prontas como 1:1, 4:3 e 16:9. Tudo no navegador, sem enviar nada
          para servidores.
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

            {/* 2. Editor de recorte */}
            {file && canWork && img && (
              <div className="space-y-5">
                <div className="flex items-center gap-4 rounded-2xl border border-border bg-muted/30 p-4">
                  <img
                    src={imageUrl!}
                    alt="Pré-visualização da imagem escolhida"
                    className="h-16 w-16 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {fmtPx(img.naturalWidth)} × {fmtPx(img.naturalHeight)} px ·{' '}
                      {(file.size / 1024 / 1024).toFixed(1)} MB
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={reset} aria-label="Trocar imagem">
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Proporções predefinidas */}
                <div>
                  <p className="mb-2 text-sm font-bold">Proporção</p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {ASPECT_OPTIONS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => applyAspect(option)}
                        className={cn(
                          'rounded-2xl border px-3 py-2 text-sm font-bold transition',
                          aspect === option.id
                            ? 'border-primary bg-primary text-white'
                            : 'border-border bg-background hover:border-primary/50',
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                <ImageCropperStage
                  imageUrl={imageUrl!}
                  naturalWidth={img.naturalWidth}
                  naturalHeight={img.naturalHeight}
                  crop={crop}
                  cropWidth={fmtPx(cropW)}
                  cropHeight={fmtPx(cropH)}
                  dragging={dragging}
                  onStartDrag={startDrag}
                  imgRef={imgRef}
                  showHandles={aspect === 'free'}
                />

                {/* Tamanho do recorte */}
                <div className="space-y-3 rounded-2xl border border-border bg-muted/30 p-4">
                  <p className="text-sm font-bold">
                    Tamanho do recorte:{' '}
                    <span className="text-primary">
                      {fmtPx(cropW)} × {fmtPx(cropH)} px
                    </span>
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="crop-width"
                        className="text-xs font-bold text-muted-foreground"
                      >
                        Largura (px)
                      </label>
                      <Input
                        id="crop-width"
                        type="number"
                        inputMode="numeric"
                        min={MIN_CROP_PX}
                        max={img.naturalWidth}
                        value={widthInput}
                        onFocus={() => (focusedField.current = 'w')}
                        onChange={(e) => setWidthInput(e.target.value)}
                        onBlur={() => {
                          focusedField.current = null
                          commitSize('w')
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur()
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="crop-height"
                        className="text-xs font-bold text-muted-foreground"
                      >
                        Altura (px)
                      </label>
                      <Input
                        id="crop-height"
                        type="number"
                        inputMode="numeric"
                        min={MIN_CROP_PX}
                        max={img.naturalHeight}
                        value={heightInput}
                        onFocus={() => (focusedField.current = 'h')}
                        onChange={(e) => setHeightInput(e.target.value)}
                        onBlur={() => {
                          focusedField.current = null
                          commitSize('h')
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur()
                        }}
                      />
                    </div>
                  </div>
                  {ratio && (
                    <p className="text-xs text-muted-foreground">
                      Proporção {aspect.replace('-', ':')} ativa — ao alterar um campo, o outro
                      acompanha automaticamente.
                    </p>
                  )}
                </div>

                <Button
                  size="lg"
                  className="w-full gap-2"
                  disabled={busy || cropW < MIN_CROP_PX || cropH < MIN_CROP_PX}
                  onClick={() => void handleCropDownload()}
                >
                  {busy ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Download className="h-5 w-5" />
                  )}
                  {busy ? 'Gerando o recorte…' : 'Cortar e baixar'}
                </Button>
              </div>
            )}

            {file && !img && !error && (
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
              text: 'Escolha uma foto em JPG, PNG ou WebP — nada sai do seu dispositivo.',
            },
            {
              title: '2. Ajuste o recorte',
              text: 'Arraste as alças dos cantos, mova o retângulo, digite o tamanho exato ou use uma proporção pronta.',
            },
            {
              title: '3. Corte e baixe',
              text: 'Baixe o recorte em PNG na resolução original da imagem, com um clique.',
            },
          ].map((step) => (
            <div key={step.title} className="rounded-3xl border border-border bg-card p-5">
              <p className="font-display text-sm font-bold text-primary">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
            </div>
          ))}
        </div>

        <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
          <Crop className="h-4 w-4 text-primary" />
          Processamento 100% no seu navegador — sua imagem não é enviada para nenhum servidor.
        </p>
      </div>
    </section>
  )
}
