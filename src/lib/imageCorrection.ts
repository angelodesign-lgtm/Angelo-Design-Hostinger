/**
 * Correção de Imagens — 100% no navegador via HTML5 Canvas, sem IA e sem APIs externas.
 * Inspirada no botão "Auto Correct" do Microsoft Office Picture Manager.
 *
 * Pipeline do modo automático (na ordem):
 *  1. Auto Levels — estiramento de histograma cortando 1% dos pixels mais escuros
 *     e 1% dos mais claros (evita distorção por ruído) e redistribuindo entre 0 e 255.
 *  2. Auto Color — balanço de branco "gray-world": média de cada canal R/G/B é
 *     equalizada para a média global, corrigindo fotos amareladas ou desbotadas.
 *  3. Nitidez leve — convolução com kernel 3x3 sutil para melhorar a definição.
 */

/** Corte (%) em cada extremidade do histograma no Auto Levels. */
const AUTO_LEVELS_CUT = 0.01

/** Intensidade da mistura do kernel de nitidez (0 = original, 1 = kernel cheio). */
export const SHARPEN_MIX = 0.6

/** Kernel 3x3 de nitidez leve (centro reforçado e vizinhança amortecida). */
const SHARPEN_KERNEL = [0, -1, 0, -1, 5, -1, 0, -1, 0].map((v) =>
  v === 5 ? 1 + SHARPEN_MIX * 4 : v * SHARPEN_MIX,
)

export interface ManualAdjustments {
  /** -100 a 100 — deslocamento de brilho. */
  brightness: number
  /** -100 a 100 — 0 = neutro; > 0 expande o contraste em torno do cinza médio. */
  contrast: number
  /** -100 a 100 — 0 = neutro; > 0 intensifica a saturação. */
  saturation: number
}

export const MANUAL_DEFAULTS: ManualAdjustments = { brightness: 0, contrast: 0, saturation: 0 }

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v)

/** Decodifica o arquivo escolhido em um canvas (JPG, PNG ou WebP). */
export async function loadImageToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas não suportado neste navegador.')
    ctx.drawImage(img, 0, 0)
    return canvas
  } finally {
    // Aguarda um tick para garantir o decode antes de revogar a URL.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}

function getPixels(canvas: HTMLCanvasElement): ImageData {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas não suportado neste navegador.')
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

function putPixels(canvas: HTMLCanvasElement, data: ImageData) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas não suportado neste navegador.')
  ctx.putImageData(data, 0, 0)
}

/**
 * 1. Auto Levels — histograma de luminância com corte de 1% em cada extremidade.
 * Os níveis [low, high] são esticados para [0, 255]. A mesma curva é aplicada aos
 * três canais, preservando a relação entre R/G/B (a cor não vira balanço de branco).
 */
function applyAutoLevels(data: ImageData): void {
  const px = data.data
  const total = px.length / 4
  const hist = new Uint32Array(256)
  for (let i = 0; i < px.length; i += 4) {
    // Luminância BT.709 (a mesma usada em filtros de foto padrão).
    hist[Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2])]++
  }
  const cut = Math.floor(total * AUTO_LEVELS_CUT)
  let low = 0
  let acc = 0
  while (low < 255 && acc + hist[low] <= cut) acc += hist[low++]
  let high = 255
  acc = 0
  while (high > 0 && acc + hist[high] <= cut) acc += hist[high--]
  if (high - low < 8) return // imagem já com alcance pleno — evita amplificar ruído
  const scale = 255 / (high - low)
  const lut = new Uint8ClampedArray(256)
  for (let v = 0; v < 256; v++) lut[v] = clamp255(Math.round((v - low) * scale))
  for (let i = 0; i < px.length; i += 4) {
    px[i] = lut[px[i]]
    px[i + 1] = lut[px[i + 1]]
    px[i + 2] = lut[px[i + 2]]
  }
}

/**
 * 2. Auto Color — balanço de branco gray-world: a média de cada canal é levada à
 * média global dos três, neutralizando dominâncias de cor (amarelado, azulado…).
 */
function applyAutoColor(data: ImageData): void {
  const px = data.data
  let sumR = 0
  let sumG = 0
  let sumB = 0
  for (let i = 0; i < px.length; i += 4) {
    sumR += px[i]
    sumG += px[i + 1]
    sumB += px[i + 2]
  }
  const n = px.length / 4
  const avgR = sumR / n
  const avgG = sumG / n
  const avgB = sumB / n
  const globalAvg = (avgR + avgG + avgB) / 3
  // Mistura de 70% com o alvo gray-world: corrige a dominância sem lavar fotos já neutras.
  const gainR = (globalAvg + 0.3 * (avgR - globalAvg)) / (avgR || 1)
  const gainG = (globalAvg + 0.3 * (avgG - globalAvg)) / (avgG || 1)
  const gainB = (globalAvg + 0.3 * (avgB - globalAvg)) / (avgB || 1)
  for (let i = 0; i < px.length; i += 4) {
    px[i] = clamp255(px[i] * gainR)
    px[i + 1] = clamp255(px[i + 1] * gainG)
    px[i + 2] = clamp255(px[i + 2] * gainB)
  }
}

/**
 * 3. Nitidez leve — convolução com kernel 3x3 nas bordas internas
 * (nas bordas externas o pixel é mantido, para não escurecer o contorno).
 */
function applySharpen(canvas: HTMLCanvasElement): void {
  const src = getPixels(canvas)
  const { width, height, data: px } = src
  const out = new Uint8ClampedArray(px)
  const k = SHARPEN_KERNEL
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4
      for (let c = 0; c < 3; c++) {
        let sum = 0
        let ki = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += px[((y + dy) * width + (x + dx)) * 4 + c] * k[ki++]
          }
        }
        out[idx + c] = clamp255(sum)
      }
    }
  }
  putPixels(canvas, new ImageData(out, width, height))
}

/** Painel manual — brilho, contraste e saturação aplicados juntos, pixel a pixel. */
function applyManual(data: ImageData, adj: ManualAdjustments): void {
  const px = data.data
  const bright = adj.brightness * 1.28 // -100..100 → -128..128 níveis
  const c = adj.contrast / 100
  const contrast = c > 0 ? 1 + c * 1.5 : 1 + c // ganho assimétrico, como editores de foto
  const sat = 1 + adj.saturation / 100
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i] + bright
    let g = px[i + 1] + bright
    let b = px[i + 2] + bright
    r = (r - 128) * contrast + 128
    g = (g - 128) * contrast + 128
    b = (b - 128) * contrast + 128
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    r = lum + (r - lum) * sat
    g = lum + (g - lum) * sat
    b = lum + (b - lum) * sat
    px[i] = r
    px[i + 1] = g
    px[i + 2] = b
  }
}

/**
 * Aplica a autocorreção completa (Auto Levels → Auto Color → nitidez leve) sobre a
 * imagem de origem e devolve um NOVO canvas — a origem não é alterada.
 */
export function autoCorrectCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  canvas.getContext('2d')!.drawImage(source, 0, 0)
  const data = getPixels(canvas)
  applyAutoLevels(data)
  applyAutoColor(data)
  putPixels(canvas, data)
  applySharpen(canvas)
  return canvas
}

/**
 * Painel manual — devolve um NOVO canvas da origem com brilho/contraste/saturação
 * aplicados (usado no preview em tempo real sobre a imagem original).
 */
export function applyManualToCanvas(
  source: HTMLCanvasElement,
  adj: ManualAdjustments,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0)
  if (adj.brightness === 0 && adj.contrast === 0 && adj.saturation === 0) return canvas
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  applyManual(data, adj)
  ctx.putImageData(data, 0, 0)
  return canvas
}

/** Converte o canvas final em blob PNG (sem perdas) e dispara o download. */
export async function downloadCorrectedPng(canvas: HTMLCanvasElement, originalName?: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Não foi possível gerar o arquivo PNG.')
  const base = originalName ? originalName.replace(/\.[^.]+$/, '') : 'imagem'
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${base}-corrigida-${canvas.width}x${canvas.height}.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
