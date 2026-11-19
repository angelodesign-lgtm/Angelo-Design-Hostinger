import { useMemo, useState } from 'react'
import { Check, Copy, Download, Loader2 } from 'lucide-react'
import { PageIntro } from '@/components/PageIntro'
import { BackToToolsButton } from '@/components/tools/BackToToolsButton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/format'

/** Ferramenta grátis: Gerador de Paletas de Cores — 100% client-side. */

type HarmonyId = 'complementar' | 'analogas' | 'triade' | 'tetradica' | 'monocromatica'

const HARMONIES: Array<{ id: HarmonyId; label: string }> = [
  { id: 'complementar', label: 'Complementar' },
  { id: 'analogas', label: 'Análogas' },
  { id: 'triade', label: 'Tríade' },
  { id: 'tetradica', label: 'Tetrádica' },
  { id: 'monocromatica', label: 'Monocromática' },
]

interface Swatch {
  hex: string
  label: string
}

// ---------- conversões de cor ----------

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

function rgbToHsl(r: number, g: number, b: number) {
  const rn = r / 255,
    gn = g / 255,
    bn = b / 255
  const max = Math.max(rn, gn, bn),
    min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0,
    s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
  }
  return { h, s, l }
}

function hslToRgb(h: number, s: number, l: number) {
  const hue = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = l - c / 2
  let rn = 0,
    gn = 0,
    bn = 0
  if (hue < 60) [rn, gn, bn] = [c, x, 0]
  else if (hue < 120) [rn, gn, bn] = [x, c, 0]
  else if (hue < 180) [rn, gn, bn] = [0, c, x]
  else if (hue < 240) [rn, gn, bn] = [0, x, c]
  else if (hue < 300) [rn, gn, bn] = [x, 0, c]
  else [rn, gn, bn] = [c, 0, x]
  return { r: (rn + m) * 255, g: (gn + m) * 255, b: (bn + m) * 255 }
}

/** Fórmula padrão RGB → CMYK (K = 1 - max(R',G',B')). */
function rgbToCmyk(r: number, g: number, b: number) {
  const rn = r / 255,
    gn = g / 255,
    bn = b / 255
  const k = 1 - Math.max(rn, gn, bn)
  if (k === 1) return { c: 0, m: 0, y: 0, k: 100 }
  const c = (1 - rn - k) / (1 - k)
  const m = (1 - gn - k) / (1 - k)
  const y = (1 - bn - k) / (1 - k)
  return {
    c: Math.round(c * 100),
    m: Math.round(m * 100),
    y: Math.round(y * 100),
    k: Math.round(k * 100),
  }
}

// ---------- harmonias ----------

function buildHarmony(hex: string, harmony: HarmonyId): Swatch[] {
  const rgb = hexToRgb(hex)
  if (!rgb) return []
  const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b)
  const at = (dh: number, ds = s, dl = l): Swatch => {
    const out = hslToRgb(h + dh, clamp(ds, 0, 1), clamp(dl, 0, 1))
    return { hex: rgbToHex(out.r, out.g, out.b), label: '' }
  }
  switch (harmony) {
    case 'complementar':
      return [
        { hex, label: 'Base' },
        { ...at(180), label: 'Complementar' },
        { ...at(0, s, l > 0.5 ? l - 0.25 : l + 0.25), label: 'Clara' },
        { ...at(180, s, l > 0.5 ? l - 0.25 : l + 0.25), label: 'Compl. clara' },
      ]
    case 'analogas':
      return [
        { ...at(-30), label: 'Análoga -30°' },
        { hex, label: 'Base' },
        { ...at(30), label: 'Análoga +30°' },
        { ...at(60), label: 'Análoga +60°' },
      ]
    case 'triade':
      return [
        { hex, label: 'Base' },
        { ...at(120), label: 'Tríade +120°' },
        { ...at(240), label: 'Tríade +240°' },
        { ...at(0, s, l > 0.5 ? l - 0.3 : l + 0.3), label: 'Base clara' },
      ]
    case 'tetradica':
      return [
        { hex, label: 'Base' },
        { ...at(90), label: '+90°' },
        { ...at(180), label: '+180°' },
        { ...at(270), label: '+270°' },
      ]
    case 'monocromatica': {
      const steps = [-0.3, -0.15, 0, 0.15, 0.3]
      return steps.map((dl, i) => ({
        ...at(0, s, clamp(l + dl, 0.08, 0.92)),
        label:
          i === 2 ? 'Base' : dl < 0 ? `Mais clara ${steps.length - 1 - i}` : `Mais escura ${i - 2}`,
      }))
    }
  }
}

// ---------- PNG ----------

function downloadPalettePng(swatches: Swatch[], values: Array<{ label: string; value: string }>) {
  const width = 200 * swatches.length
  const height = 320
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  swatches.forEach((swatch, index) => {
    const x = index * 200
    ctx.fillStyle = swatch.hex
    ctx.fillRect(x, 0, 200, 200)
    ctx.fillStyle = '#1a1a1a'
    ctx.font = 'bold 22px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(swatch.hex.toUpperCase(), x + 100, 236)
    ctx.font = '16px sans-serif'
    ctx.fillStyle = '#555555'
    ctx.fillText(swatch.label, x + 100, 262)
    const value = values[index]
    if (value) {
      ctx.fillText(value.value, x + 100, 286)
      ctx.fillText(value.label, x + 100, 308)
    }
  })
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `paleta-cores-${swatches.map((s) => s.hex.replace('#', '')).join('-')}.png`
    link.click()
    URL.revokeObjectURL(url)
  }, 'image/png')
}

export default function ColorPaletteGenerator() {
  const [hexInput, setHexInput] = useState('#7c3aed')
  const [harmony, setHarmony] = useState<HarmonyId>('complementar')
  const [colorSpace, setColorSpace] = useState<'rgb' | 'cmyk'>('rgb')
  const [copiedValue, setCopiedValue] = useState<string | null>(null)
  const [copyError, setCopyError] = useState('')
  const [downloading, setDownloading] = useState(false)

  const baseRgb = hexToRgb(hexInput)
  const swatches = useMemo(
    () => (baseRgb ? buildHarmony(hexInput.trim(), harmony) : []),
    [hexInput, harmony, baseRgb],
  )

  const valueFor = (swatch: Swatch) => {
    const rgb = hexToRgb(swatch.hex)
    if (!rgb) return { label: '', value: swatch.hex.toUpperCase() }
    if (colorSpace === 'rgb') {
      return { label: 'RGB', value: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` }
    }
    const { c, m, y, k } = rgbToCmyk(rgb.r, rgb.g, rgb.b)
    return { label: 'CMYK', value: `${c}%, ${m}%, ${y}%, ${k}%` }
  }

  const copyValue = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedValue(value)
      setCopyError('')
      window.setTimeout(() => setCopiedValue(null), 1500)
    } catch (error) {
      setCopyError(errorMessage(error, 'Não foi possível copiar.'))
      window.setTimeout(() => setCopyError(''), 2000)
    }
  }

  const handleDownload = () => {
    if (!swatches.length) return
    setDownloading(true)
    try {
      downloadPalettePng(swatches, swatches.map(valueFor))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <>
      <PageIntro
        eyebrow="Serviço gratuito da Angelo Design"
        title="Gerador de Paletas de Cores"
        description="Escolha uma cor base, gere harmonias (complementar, análogas, tríade, tetrádica e monocromática), copie os valores em RGB ou CMYK e baixe a paleta em PNG."
      />
      <section className="container-page py-10">
        <BackToToolsButton />
        <div className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
            <div className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="palette-base">Cor base (hex)</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Seletor visual de cor"
                    value={baseRgb ? hexInput.trim() : '#7c3aed'}
                    onChange={(e) => setHexInput(e.target.value)}
                    className="h-12 w-14 cursor-pointer rounded-lg border border-border bg-transparent p-1"
                  />
                  <Input
                    id="palette-base"
                    value={hexInput}
                    onChange={(e) => setHexInput(e.target.value)}
                    placeholder="#7c3aed"
                    className="font-mono"
                  />
                </div>
                {!baseRgb && (
                  <p className="text-xs text-destructive">
                    Use um hex válido com 6 dígitos, ex: #7c3aed.
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Harmonia</Label>
                <div className="flex flex-wrap gap-2">
                  {HARMONIES.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setHarmony(option.id)}
                      className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                        harmony === option.id
                          ? 'border-primary bg-primary text-white'
                          : 'border-border bg-background text-foreground hover:border-primary/50'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Formato dos valores</Label>
                <div className="inline-flex rounded-full border border-border p-1">
                  {(['rgb', 'cmyk'] as const).map((space) => (
                    <button
                      key={space}
                      type="button"
                      onClick={() => setColorSpace(space)}
                      className={`rounded-full px-4 py-1.5 text-sm font-bold uppercase transition ${
                        colorSpace === space ? 'bg-primary text-white' : 'text-muted-foreground'
                      }`}
                    >
                      {space}
                    </button>
                  ))}
                </div>
              </div>
              <Button onClick={handleDownload} disabled={!swatches.length || downloading}>
                {downloading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="mr-2 h-4 w-4" />
                )}
                Baixar paleta em PNG
              </Button>
              {copyError && <p className="text-xs text-destructive">{copyError}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {swatches.map((swatch) => {
                const { value } = valueFor(swatch)
                const copied = copiedValue === value
                return (
                  <button
                    key={`${swatch.hex}-${swatch.label}`}
                    type="button"
                    onClick={() => void copyValue(value)}
                    className="group overflow-hidden rounded-2xl border border-border text-left shadow-sm transition hover:shadow-md"
                    title={`Copiar ${value}`}
                  >
                    <span className="block h-24 w-full" style={{ backgroundColor: swatch.hex }} />
                    <span className="block bg-white p-3">
                      <span className="flex items-center justify-between gap-1 font-mono text-xs font-bold text-foreground">
                        {value}
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-green-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
                        )}
                      </span>
                      <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {swatch.label}
                      </span>
                      {copied && (
                        <span className="mt-1 block text-[11px] font-bold text-green-600">
                          Copiado!
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
