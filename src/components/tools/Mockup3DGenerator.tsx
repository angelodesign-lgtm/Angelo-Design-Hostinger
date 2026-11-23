import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Download,
  FileImage,
  ImagePlus,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { BackToToolsButton } from '@/components/tools/BackToToolsButton'
import Mockup3DViewer, { type ViewerSide } from '@/components/tools/Mockup3DViewer'
import {
  ACCEPT_ATTR,
  BACKGROUND_LIST,
  FINISH_PRESETS,
  MAX_FILE_MB,
  MODEL_LIST,
  QUICK_DRAFT_BG_COLORS,
  buildQuickDraftCanvas,
  contrastColorFor,
  downloadCanvasAsPng,
  formatBytes,
  isAcceptedImage,
  mockupFileName,
  type FinishId,
  type ModelId,
} from '@/lib/mockup3d'
import { cn } from '@/lib/utils'

type Tab = 'arte' | 'rascunho'

interface SideState {
  fileName: string | null
  url: string | null
  size: number | null
}

const EMPTY_SIDE: SideState = { fileName: null, url: null, size: null }

const DRAFT_COLORS = QUICK_DRAFT_BG_COLORS.map((c) => ({ value: c.value, label: c.label }))

/** Ferramenta grátis: Gerador de Mockups 3D Interativos — 100% client-side (Three.js). */
export default function Mockup3DGenerator() {
  const [model, setModel] = useState<ModelId>('cartao-visita')
  const [front, setFront] = useState<SideState>(EMPTY_SIDE)
  const [back, setBack] = useState<SideState>(EMPTY_SIDE)
  const [finish, setFinish] = useState<FinishId>('fosco')
  const [background, setBackground] = useState(BACKGROUND_LIST[0].id)
  const [customColors, setCustomColors] = useState<[string, string] | null>(null)
  const [shadow, setShadow] = useState(60)
  const [side, setSide] = useState<ViewerSide>('front')
  const [tab, setTab] = useState<Tab>('arte')
  const [draft, setDraft] = useState({ name: '', phone: '', instagram: '' })
  const [draftLogo, setDraftLogo] = useState<SideState>(EMPTY_SIDE)
  const [draftColor, setDraftColor] = useState(QUICK_DRAFT_BG_COLORS[3].value)
  const [downloadBusy, setDownloadBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const hiddenInputs = useRef<Record<string, HTMLInputElement | null>>({})

  const activeModel = MODEL_LIST.find((m) => m.id === model)!
  const bg = useMemo(() => {
    if (customColors) return { base: customColors[1], top: customColors[0] }
    const p = BACKGROUND_LIST.find((b) => b.id === background)!
    return { base: p.base, top: p.top }
  }, [background, customColors])

  /** Gera a arte do rascunho sempre que os campos mudam (e o modelo muda o formato). */
  const draftArt = useMemo(() => {
    if (tab !== 'rascunho') return null
    const hasAny =
      draft.name.trim() || draft.phone.trim() || draft.instagram.trim() || draftLogo.url
    if (!hasAny) return null
    return {
      key: `${model}|${draft.name}|${draft.phone}|${draft.instagram}|${draftColor}|${draftLogo.url ?? ''}`,
      urlPromise: buildQuickDraftCanvas(activeModel, {
        name: draft.name,
        phone: draft.phone,
        instagram: draft.instagram,
        bgColor: draftColor,
        textColor: contrastColorFor(draftColor),
        logoUrl: draftLogo.url,
      }),
    }
  }, [tab, model, draft, draftColor, draftLogo.url, activeModel])

  const [draftArtUrl, setDraftArtUrl] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    if (!draftArt) {
      setDraftArtUrl(null)
      return
    }
    draftArt.urlPromise.then((url) => {
      if (!cancelled) setDraftArtUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [draftArt])

  const registerInput = useCallback(
    (id: string) => (el: HTMLInputElement | null) => {
      hiddenInputs.current[id] = el
    },
    [],
  )

  const acceptFile = useCallback(async (file: File, target: 'front' | 'back' | 'logo') => {
    setError(null)
    if (!isAcceptedImage(file)) {
      setError('Formato não suportado. Envie a arte em JPG, PNG ou WebP.')
      return
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`Imagem muito grande (máximo de ${MAX_FILE_MB} MB).`)
      return
    }
    try {
      const dataUrl = await fileToDataUrl(file)
      if (target === 'logo') {
        setDraftLogo({ fileName: file.name, url: dataUrl, size: file.size })
      } else if (target === 'front') {
        setFront({ fileName: file.name, url: dataUrl, size: file.size })
      } else {
        setBack({ fileName: file.name, url: dataUrl, size: file.size })
      }
    } catch {
      setError('Não foi possível carregar a imagem. Tente outro arquivo.')
    }
  }, [])

  const clearSide = useCallback((target: 'front' | 'back' | 'logo') => {
    if (target === 'logo') setDraftLogo(EMPTY_SIDE)
    else if (target === 'front') setFront(EMPTY_SIDE)
    else setBack(EMPTY_SIDE)
  }, [])

  const handleDownload = useCallback(async () => {
    const canvas = canvasRef.current
    if (!canvas || downloadBusy) return
    setDownloadBusy(true)
    setError(null)
    try {
      await downloadCanvasAsPng(canvas, mockupFileName(activeModel), 2)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao gerar o PNG do mockup. Tente novamente.',
      )
    } finally {
      setDownloadBusy(false)
    }
  }, [activeModel, downloadBusy])

  const resetModelArts = useCallback(() => {
    setFront(EMPTY_SIDE)
    setBack(EMPTY_SIDE)
    setSide('front')
    setError(null)
  }, [])

  const resetDraft = useCallback(() => {
    setDraft({ name: '', phone: '', instagram: '' })
    setDraftLogo(EMPTY_SIDE)
    setDraftColor(QUICK_DRAFT_BG_COLORS[3].value)
    setError(null)
  }, [])

  const uploadButton = (target: 'front' | 'back' | 'logo', label: string, hint: string) => (
    <button
      type="button"
      onClick={() => hiddenInputs.current[target]?.click()}
      className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-muted/20 px-3 py-3 text-left text-sm transition hover:border-primary/50 hover:bg-muted/40"
    >
      <ImagePlus className="h-5 w-5 shrink-0 text-primary" />
      <span>
        <span className="block font-bold">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  )

  const artChip = (
    st: SideState,
    target: 'front' | 'back' | 'logo',
    label: string,
    contain = false,
  ) => (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/30 p-3">
      {st.url && (
        <img
          src={st.url}
          alt={`Pré-visualização: ${label}`}
          className={cn('h-12 w-12 rounded-lg', contain ? 'object-contain' : 'object-cover')}
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{st.fileName}</p>
        {st.size != null && <p className="text-xs text-muted-foreground">{formatBytes(st.size)}</p>}
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0"
        aria-label={`Remover ${label}`}
        onClick={() => clearSide(target)}
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  )

  return (
    <section className="container-page py-10">
      <div className="mb-6">
        <BackToToolsButton />
      </div>
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-2xl border border-border bg-muted/60 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
          <Box className="h-4 w-4" />
          Ferramenta grátis
        </span>
        <h1 className="mt-5 font-display text-3xl font-black tracking-tight sm:text-4xl">
          Gerador de Mockups <span className="text-gradient">3D</span>
        </h1>
        <p className="mt-4 text-muted-foreground">
          Veja sua arte impressa antes de mandar para produção: escolha o modelo, ajuste acabamento
          e cenário, gire em 360°, compare frente e verso e baixe o mockup em PNG — tudo dentro do
          navegador.
        </p>
      </div>

      {/* Seletor de modelos */}
      <div className="mx-auto mb-6 grid max-w-6xl gap-3 sm:grid-cols-3">
        {MODEL_LIST.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setModel(m.id)
              setSide('front')
            }}
            className={cn(
              'flex items-start gap-3 rounded-2xl border p-4 text-left transition',
              model === m.id
                ? 'border-primary bg-primary/5 shadow-sm'
                : 'border-border bg-card hover:border-primary/40',
            )}
            aria-pressed={model === m.id}
          >
            <span
              className={cn(
                'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                model === m.id ? 'bg-primary text-white' : 'bg-muted text-muted-foreground',
              )}
            >
              <FileImage className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold">{m.label}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{m.hint}</span>
            </span>
          </button>
        ))}
      </div>

      {/* Abas: Minha arte × Rascunho rápido */}
      <div className="mx-auto mb-6 grid max-w-6xl grid-cols-2 gap-2 sm:max-w-md">
        <button
          type="button"
          onClick={() => setTab('arte')}
          className={cn(
            'flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition',
            tab === 'arte'
              ? 'border-primary bg-primary text-white'
              : 'border-border bg-background hover:border-primary/50',
          )}
        >
          <Upload className="h-4 w-4" />
          Minha arte
        </button>
        <button
          type="button"
          onClick={() => setTab('rascunho')}
          className={cn(
            'flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition',
            tab === 'rascunho'
              ? 'border-primary bg-primary text-white'
              : 'border-border bg-background hover:border-primary/50',
          )}
        >
          <Sparkles className="h-4 w-4" />
          Criar rascunho rápido
        </button>
      </div>

      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Visualizador 3D */}
        <Card className="overflow-hidden rounded-3xl border-border/80 bg-card shadow-sm">
          <CardContent className="p-0">
            <div className="aspect-[4/3] w-full">
              <Mockup3DViewer
                model={model}
                frontUrl={tab === 'rascunho' ? draftArtUrl : front.url}
                backUrl={
                  tab === 'rascunho'
                    ? draftArtUrl // o rascunho usa a mesma arte nos dois lados
                    : activeModel.hasBack
                      ? back.url
                      : null
                }
                finish={finish}
                bgColor={bg.base}
                bgTop={bg.top}
                shadow={shadow / 100}
                side={side}
                onCanvasReady={(c) => (canvasRef.current = c)}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-3">
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={side === 'front' ? 'default' : 'outline'}
                  onClick={() => setSide('front')}
                >
                  Frente
                </Button>
                <Button
                  size="sm"
                  variant={side === 'back' ? 'default' : 'outline'}
                  onClick={() => setSide('back')}
                >
                  Verso
                </Button>
              </div>
              <Button
                size="sm"
                className="gap-1.5"
                onClick={handleDownload}
                disabled={downloadBusy}
              >
                {downloadBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Baixar Mockup (PNG)
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Painel de controles */}
        <div className="space-y-4">
          <Card className="rounded-3xl border-border/80 bg-card shadow-sm">
            <CardContent className="space-y-5 p-5">
              {tab === 'arte' ? (
                <>
                  <p className="text-sm font-bold">Arte do impresso</p>
                  {(
                    [
                      { id: 'front' as const, label: 'Frente', required: true },
                      { id: 'back' as const, label: 'Verso', required: false },
                    ] satisfies { id: 'front' | 'back'; label: string; required: boolean }[]
                  ).map((s) => {
                    const st = s.id === 'front' ? front : back
                    return (
                      <div key={s.id} className="space-y-2">
                        <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                          {s.label}
                          {s.required && <span className="text-destructive"> *</span>}
                        </label>
                        {st.url
                          ? artChip(st, s.id, s.label.toLowerCase())
                          : uploadButton(
                              s.id,
                              s.required ? 'Enviar arte da frente' : 'Enviar verso (opcional)',
                              'JPG, PNG ou WebP · até 15 MB',
                            )}
                      </div>
                    )
                  })}
                </>
              ) : (
                <>
                  <p className="text-sm font-bold">Criar rascunho rápido</p>
                  <div className="space-y-3">
                    <input
                      value={draft.name}
                      onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                      placeholder="Nome ou nome da empresa"
                      className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                    />
                    <input
                      value={draft.phone}
                      onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                      placeholder="Telefone / WhatsApp"
                      className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                    />
                    <input
                      value={draft.instagram}
                      onChange={(e) => setDraft((d) => ({ ...d, instagram: e.target.value }))}
                      placeholder="Instagram (@perfil)"
                      className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      Cor de fundo da arte
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {DRAFT_COLORS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          title={c.label}
                          aria-label={c.label}
                          onClick={() => setDraftColor(c.value)}
                          style={{ backgroundColor: c.value }}
                          className={cn(
                            'h-8 w-8 rounded-full border-2 transition',
                            draftColor === c.value
                              ? 'border-primary ring-2 ring-primary/30'
                              : 'border-border',
                          )}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      Logotipo
                    </label>
                    {draftLogo.url
                      ? artChip(draftLogo, 'logo', 'logotipo', true)
                      : uploadButton(
                          'logo',
                          'Enviar logotipo',
                          'PNG com fundo transparente fica melhor',
                        )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    A arte é gerada automaticamente: logo centralizado com seus dados embaixo, na
                    proporção exata do modelo escolhido.
                  </p>
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={resetDraft}>
                    <RefreshCw className="h-4 w-4" />
                    Limpar rascunho
                  </Button>
                </>
              )}

              <div className="h-px bg-border" />

              {/* Acabamento */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Acabamento do papel
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(FINISH_PRESETS) as FinishId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFinish(id)}
                      className={cn(
                        'rounded-xl border px-3 py-2 text-sm font-bold transition',
                        finish === id
                          ? 'border-primary bg-primary text-white'
                          : 'border-border bg-background hover:border-primary/50',
                      )}
                    >
                      {FINISH_PRESETS[id].label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">{FINISH_PRESETS[finish].hint}</p>
              </div>

              {/* Cenário (fundo do estúdio) */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Fundo do estúdio
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {BACKGROUND_LIST.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setBackground(b.id)
                        setCustomColors(null)
                      }}
                      className={cn(
                        'flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold transition',
                        customColors === null && background === b.id
                          ? 'border-primary bg-primary text-white'
                          : 'border-border bg-background hover:border-primary/50',
                      )}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-border"
                        style={{
                          background: `linear-gradient(135deg, ${b.swatch[1]}, ${b.swatch[0]})`,
                        }}
                      />
                      {b.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-2">
                  <label
                    htmlFor="mockup-custom-a"
                    className="text-xs font-bold text-muted-foreground"
                  >
                    Personalizar
                  </label>
                  <input
                    id="mockup-custom-a"
                    type="color"
                    value={customColors?.[0] ?? '#f4f4f6'}
                    onChange={(e) => {
                      setCustomColors((prev) => [e.target.value, prev?.[1] ?? '#d9d9de'])
                    }}
                    className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                    aria-label="Cor inicial do gradiente de fundo"
                  />
                  <span className="text-xs text-muted-foreground">→</span>
                  <input
                    id="mockup-custom-b"
                    type="color"
                    value={customColors?.[1] ?? '#d9d9de'}
                    onChange={(e) => {
                      setCustomColors((prev) => [prev?.[0] ?? '#ffffff', e.target.value])
                    }}
                    className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                    aria-label="Cor final do gradiente de fundo"
                  />
                  <span className="ml-auto text-xs text-muted-foreground">gradiente</span>
                </div>
              </div>

              {/* Sombra */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="mockup-shadow"
                    className="text-xs font-bold uppercase tracking-wide text-muted-foreground"
                  >
                    Intensidade da sombra
                  </label>
                  <span className="text-xs font-bold text-primary">{shadow}%</span>
                </div>
                <Slider
                  id="mockup-shadow"
                  value={[shadow]}
                  onValueChange={([v]) => setShadow(v)}
                  min={0}
                  max={100}
                  step={5}
                />
              </div>

              {tab === 'arte' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full gap-1.5"
                  onClick={resetModelArts}
                >
                  <RefreshCw className="h-4 w-4" />
                  Limpar artes
                </Button>
              )}
            </CardContent>
          </Card>

          {error && (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Inputs de arquivo escondidos */}
      <input
        ref={registerInput('front')}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void acceptFile(f, 'front')
          e.target.value = ''
        }}
      />
      <input
        ref={registerInput('back')}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void acceptFile(f, 'back')
          e.target.value = ''
        }}
      />
      <input
        ref={registerInput('logo')}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void acceptFile(f, 'logo')
          e.target.value = ''
        }}
      />

      <p className="mt-8 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
        <Lock className="h-4 w-4 text-primary" />
        Renderização 100% no seu navegador — sua arte não é enviada para nenhum servidor.
      </p>
    </section>
  )
}

/** FileReader → data URL (padrão exigido pelo briefing: FileReader/Image). */
function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo.'))
    reader.readAsDataURL(file)
  })
}
