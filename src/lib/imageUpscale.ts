/**
 * Upscale de Imagens — ampliação com máxima nitidez 100% no navegador via pica
 * (Lanczos3 + unsharp mask, webworkers/wasm quando disponíveis, sem IA e sem servidor).
 *
 * A biblioteca é carregada sob demanda (import dinâmico de CDN) apenas quando o
 * visitante amplia uma imagem — assim o bundle inicial do site não aumenta.
 * Se o CDN falhar, cai para um fallback em Canvas (ampliação em passos de 2x com
 * imageSmoothingQuality "high"), que mantém a ferramenta funcionando offline.
 */

const LIBRARY_URL = 'https://esm.sh/pica@10.0.3'

/** Limite de segurança (px) para o fator 4x — acima disso o botão 4x é bloqueado. */
export const SCALE_LOCK_LIMIT_PX = 4000
/** Limite absoluto de pixels do resultado (canvas dos navegadores, margem de segurança). */
export const MAX_UPSCALE_PIXELS = 64_000_000

export interface UpscaleOptions {
  /** Fator de ampliação (2 ou 4). */
  scale: number
  /** Intensidade do unsharp mask (0 = desligado; 80–160 costuma ficar bom). */
  sharpness: number
}

export interface UpscaleResult {
  /** Canvas com a imagem final ampliada. */
  canvas: HTMLCanvasElement
  /** Largura/altura em pixels do resultado. */
  width: number
  height: number
  /** Se o fallback em Canvas foi usado em vez do pica. */
  usedFallback: boolean
}

type PicaResizeOptions = {
  filter?: string
  unsharpAmount?: number
  unsharpRadius?: number
  unsharpThreshold?: number
  cancelToken?: Promise<unknown>
}

interface PicaInstance {
  resize(
    from: CanvasImageSource,
    to: HTMLCanvasElement,
    options?: PicaResizeOptions,
  ): Promise<HTMLCanvasElement>
  toBlob(canvas: HTMLCanvasElement, mime?: string, quality?: number): Promise<Blob>
}

type PicaFactory = (config?: Record<string, unknown>) => PicaInstance

let libraryPromise: Promise<PicaFactory> | null = null

function loadPica(): Promise<PicaFactory> {
  libraryPromise ??= import(/* @vite-ignore */ LIBRARY_URL).then((mod: unknown) => {
    const resolved = (mod ?? {}) as { default?: PicaFactory; Pica?: new () => PicaInstance }
    if (typeof resolved.default === 'function') return resolved.default
    if (typeof resolved.Pica === 'function') return () => new resolved.Pica!()
    throw new Error('Biblioteca de ampliação não pôde ser carregada.')
  })
  return libraryPromise
}

/** Pré-carrega o pica quando a ferramenta é aberta (erro silencioso — há fallback). */
export function preloadUpscaleLibrary() {
  void loadPica().catch(() => undefined)
}

async function decodeImage(
  file: Blob,
): Promise<{ source: CanvasImageSource; width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return { source: bitmap, width: bitmap.width, height: bitmap.height }
    } catch {
      // cai para o <img> abaixo
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
      img.src = url
    })
    return { source: img, width: img.naturalWidth, height: img.naturalHeight }
  } finally {
    // Aguarda um tick para garantir o decode antes de revogar a URL.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}

function canvasFrom(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas não suportado neste navegador.')
  ctx.drawImage(source, 0, 0)
  return canvas
}

/**
 * Fallback sem pica: ampliação em passos de 2x com suavização "high" do canvas.
 * Qualidade inferior ao Lanczos3, mas evita pixelação grosseira de um único draw.
 */
function fallbackUpscale(
  sourceCanvas: HTMLCanvasElement,
  toWidth: number,
  toHeight: number,
): HTMLCanvasElement {
  let current = sourceCanvas
  while (current.width * 2 <= toWidth && current.height * 2 <= toHeight) {
    const next = document.createElement('canvas')
    next.width = current.width * 2
    next.height = current.height * 2
    const ctx = next.getContext('2d')!
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(current, 0, 0, next.width, next.height)
    current = next
  }
  if (current.width !== toWidth || current.height !== toHeight) {
    const finalCanvas = document.createElement('canvas')
    finalCanvas.width = toWidth
    finalCanvas.height = toHeight
    const ctx = finalCanvas.getContext('2d')!
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(current, 0, 0, toWidth, toHeight)
    current = finalCanvas
  }
  return current
}

/**
 * Amplia a imagem com pica (Lanczos3 + unsharp mask opcional).
 * @param file imagem original (JPG, PNG ou WebP)
 */
export async function upscaleImage(file: Blob, options: UpscaleOptions): Promise<UpscaleResult> {
  const { source, width, height } = await decodeImage(file)
  const toWidth = Math.round(width * options.scale)
  const toHeight = Math.round(height * options.scale)
  const sourceCanvas = canvasFrom(source, width, height)

  let resultCanvas: HTMLCanvasElement
  let usedFallback = false
  try {
    const picaFactory = await loadPica()
    const resizer = picaFactory()
    const dest = document.createElement('canvas')
    dest.width = toWidth
    dest.height = toHeight
    resultCanvas = await resizer.resize(sourceCanvas, dest, {
      filter: 'lanczos3',
      ...(options.sharpness > 0
        ? { unsharpAmount: options.sharpness, unsharpRadius: 0.6, unsharpThreshold: 0 }
        : {}),
    })
  } catch (error) {
    console.warn('pica indisponível, usando fallback do canvas:', error)
    usedFallback = true
    resultCanvas = fallbackUpscale(sourceCanvas, toWidth, toHeight)
  }

  return { canvas: resultCanvas, width: toWidth, height: toHeight, usedFallback }
}

/** Converte o canvas final em blob PNG (sem perdas) e dispara o download. */
export async function downloadUpscaledPng(canvas: HTMLCanvasElement, originalName?: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Não foi possível gerar o arquivo PNG.')
  const base = originalName ? originalName.replace(/\.[^.]+$/, '') : 'imagem'
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${base}-${canvas.width}x${canvas.height}.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
