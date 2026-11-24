/**
 * Vetorização de imagens no navegador (sem servidor).
 *
 *  - "Vetor completo": imagetracerjs (traçado de formas e curvas, técnica da família potrace),
 *    carregado por CDN no clique, igual ao padrão de documentPdfLibs.ts: jsDelivr com fallback
 *    esm.sh e normalização do export (default, named ou global window.ImageTracer).
 *  - "Apenas o contorno": detecção de bordas Sobel em canvas puro, saindo como SVG de traços finos.
 */

export const IMAGETRACER_CDN = 'https://cdn.jsdelivr.net/npm/imagetracerjs@1.2.6/+esm'
const IMAGETRACER_FALLBACK = 'https://esm.sh/imagetracerjs@1.2.6?mode=imports&bundle-experimental'

export interface ImageTracerLib {
  imagedataToSVG(imagedata: ImageData, options?: Record<string, unknown>): string
}

export type VectorColors = 2 | 4 | 8 | 16

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function findTracer(candidates: any[]): ImageTracerLib | null {
  for (const candidate of candidates) {
    if (candidate && typeof candidate.imagedataToSVG === 'function') {
      return candidate as ImageTracerLib
    }
  }
  return null
}

let tracerPromise: Promise<ImageTracerLib> | null = null

/** Carrega a biblioteca de traçado uma vez (com fallback de CDN). */
export function loadImageTracer(): Promise<ImageTracerLib> {
  if (!tracerPromise) {
    tracerPromise = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let lastError: any = null
      for (const url of [IMAGETRACER_CDN, IMAGETRACER_FALLBACK]) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const mod: any = await import(/* @vite-ignore */ url)
          const tracer = findTracer([
            mod?.default,
            mod,
            mod?.default?.default,
            (window as unknown as { ImageTracer?: unknown }).ImageTracer,
          ])
          if (tracer) return tracer
          lastError = new Error('export inválido')
        } catch (error) {
          lastError = error
        }
      }
      tracerPromise = null
      throw lastError ?? new Error('Não foi possível carregar o motor de vetorização.')
    })()
  }
  return tracerPromise
}

/** Lê a imagem para ImageData, reduzindo o lado maior para `maxSide` (mantém a proporção). */
export function imageToImageData(img: HTMLImageElement, maxSide: number): ImageData {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas indisponível neste navegador.')
  ctx.drawImage(img, 0, 0, width, height)
  return ctx.getImageData(0, 0, width, height)
}

/**
 * Opções do traçado a partir do controle de detalhe (1 = traços suaves, 10 = máximo detalhe).
 * `ltres`/`qtres` controlam a tolerância das curvas; `pathomit` descarta manchas minúsculas.
 */
export function traceOptions(detail: number, colors: VectorColors): Record<string, unknown> {
  const t = (10 - detail) / 9
  return {
    numberofcolors: colors,
    colorsampling: 2,
    colorquantcycles: 3,
    ltres: 0.5 + t * 9.5,
    qtres: 0.5 + t * 9.5,
    pathomit: Math.round(4 + t * 12),
    blurradius: 0,
    roundcoords: 1,
    scale: 1,
    strokewidth: 0,
    viewbox: true,
    desc: false,
  }
}

/**
 * Contorno: Sobel sobre a luminância (transparência tratada como branco), limiar pelo detalhe
 * (mais detalhe = limiar menor = mais bordas). Cada trecho de borda numa linha vira um traço
 * `M x y h n` com stroke, dando visual de desenho de linhas.
 */
export function traceContourSvg(data: ImageData, detail: number): string {
  const { width, height } = data
  const px = data.data
  const gray = new Float32Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const alpha = px[i * 4 + 3] / 255
    const lum = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]
    gray[i] = lum * alpha + 255 * (1 - alpha)
  }

  const threshold = 160 - detail * 12
  const mask = new Uint8Array(width * height)
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const tl = gray[i - width - 1]
      const t = gray[i - width]
      const tr = gray[i - width + 1]
      const l = gray[i - 1]
      const r = gray[i + 1]
      const bl = gray[i + width - 1]
      const b = gray[i + width]
      const br = gray[i + width + 1]
      const gx = tr + 2 * r + br - (tl + 2 * l + bl)
      const gy = bl + 2 * b + br - (tl + 2 * t + tr)
      if (Math.hypot(gx, gy) > threshold) mask[i] = 1
    }
  }

  let d = ''
  for (let y = 0; y < height; y++) {
    let x = 0
    while (x < width) {
      if (!mask[y * width + x]) {
        x++
        continue
      }
      const start = x
      while (x < width && mask[y * width + x]) x++
      d += `M${start + 0.5} ${y + 0.5}h${x - start}`
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
    `<path d="${d}" fill="none" stroke="#241543" stroke-width="1" stroke-linecap="butt"/>` +
    `</svg>`
  )
}
