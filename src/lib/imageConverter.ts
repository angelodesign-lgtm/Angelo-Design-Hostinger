/**
 * Conversor de Imagens — processamento 100% no navegador, sem bibliotecas externas.
 *
 * PNG/JPEG/WebP: canvas 2D (drawImage → toBlob com qualidade ajustável).
 * ICO: binário construído à mão (DataView) — header ICONDIR + ICONDIRENTRY apontando
 *      para um PNG de 256×256 embutido (formato suportado por navegadores e Windows modernos).
 * PDF: binário construído à mão — PDF 1.4 mínimo de página única com XObject de imagem
 *      JPEG (filtro DCTDecode), que todos os leitores de PDF abrem.
 */

export type OutputFormat = 'png' | 'jpeg' | 'webp' | 'ico' | 'pdf'

export interface OutputFormatOption {
  id: OutputFormat
  label: string
  hint: string
}

export const OUTPUT_FORMATS: OutputFormatOption[] = [
  { id: 'png', label: 'PNG', hint: 'Com transparência, ideal para logotipos' },
  { id: 'jpeg', label: 'JPEG', hint: 'Mais leve, ideal para fotos' },
  { id: 'webp', label: 'WebP', hint: 'Moderno, comprime melhor que JPEG' },
  { id: 'ico', label: 'ICO', hint: 'Ícone de site/favicon (256×256)' },
  { id: 'pdf', label: 'PDF', hint: 'Imagem em uma página única' },
]

export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/svg+xml',
  'image/avif',
]

export const ACCEPT_ATTR = ACCEPTED_IMAGE_TYPES.join(',')

export const ACCEPTED_LABEL = 'JPG, PNG, WebP, GIF, BMP, SVG ou AVIF'

export const MAX_FILE_MB = 20

export function isAcceptedImage(file: File): boolean {
  if (ACCEPTED_IMAGE_TYPES.includes(file.type)) return true
  // Alguns sistemas salvam BMP/SVG sem MIME; tenta pela extensão.
  return /\.(jpe?g|png|webp|gif|bmp|svg|avif)$/i.test(file.name)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

/** Nome do arquivo de saída: foto.jpg → foto.png (ou foto.ico / foto.pdf …). */
export function outputFileName(originalName: string, format: OutputFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'imagem'
  return `${base}.${format}`
}

export interface ConvertOptions {
  format: OutputFormat
  /** 1 a 100 — usado por JPEG e WebP. */
  quality: number
  /** Largura em px (opcional). */
  width?: number
  /** Altura em px (opcional). */
  height?: number
  /** Fundo aplicado quando o destino não tem transparência (JPEG/PDF/ICO). */
  matteColor: string
  onProgress?: (stage: string) => void
}

export interface ConvertResult {
  blob: Blob
  width: number
  height: number
}

/** Carrega um File/Blob em um HTMLImageElement (funciona também com SVG). */
export function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Não foi possível ler esta imagem. O arquivo pode estar corrompido.'))
    }
    img.src = url
  })
}

interface ComputedSize {
  w: number
  h: number
}

/** Aplica o redimensionamento opcional mantendo proporção quando só um lado é informado. */
function computeSize(img: HTMLImageElement, width?: number, height?: number): ComputedSize {
  const naturalW = img.naturalWidth || 1024
  const naturalH = img.naturalHeight || 1024
  let w = width ?? naturalW
  let h = height ?? naturalH
  if (width && !height) h = Math.round((naturalH * width) / naturalW)
  if (height && !width) w = Math.round((naturalW * height) / naturalH)
  w = Math.max(1, Math.round(w))
  h = Math.max(1, Math.round(h))
  return { w, h }
}

function drawToCanvas(
  img: HTMLImageElement,
  { w, h }: ComputedSize,
  matteColor: string,
  matte: boolean,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas não suportado neste navegador.')
  if (matte) {
    ctx.fillStyle = matteColor
    ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(img, 0, 0, w, h)
  return canvas
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar a imagem.'))),
      mime,
      quality,
    )
  })
}

/** ICO de 256×256 (ou do tamanho recortado se a imagem for menor), com PNG embutido. */
async function buildIco(img: HTMLImageElement, matteColor: string): Promise<Blob> {
  // ICOs embutem um PNG; o tamanho clássico de favicon é 256×256. Se a imagem for
  // menor que isso nos dois lados, mantemos o lado maior para não aumentar demais.
  const size = Math.min(256, Math.max(img.naturalWidth || 256, img.naturalHeight || 256))
  // Quadrado: a imagem é centralizada sobre o fundo escolhido (ICO precisa ser quadrado).
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas não suportado neste navegador.')
  ctx.fillStyle = matteColor
  ctx.fillRect(0, 0, size, size)
  const scale = Math.min(size / (img.naturalWidth || size), size / (img.naturalHeight || size))
  const dw = Math.round((img.naturalWidth || size) * scale)
  const dh = Math.round((img.naturalHeight || size) * scale)
  ctx.drawImage(img, Math.round((size - dw) / 2), Math.round((size - dh) / 2), dw, dh)
  const pngBlob = await canvasToBlob(canvas, 'image/png')
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer())

  // Header ICONDIR (6 bytes) + 1 ICONDIRENTRY (16 bytes) + PNG.
  const total = 6 + 16 + pngBytes.length
  const buffer = new ArrayBuffer(total)
  const view = new DataView(buffer)
  // ICONDIR
  view.setUint16(0, 0, true) // reserved
  view.setUint16(2, 1, true) // type: 1 = icon
  view.setUint16(4, 1, true) // count
  // ICONDIRENTRY
  view.setUint8(6, size >= 256 ? 0 : size) // width (0 = 256)
  view.setUint8(7, size >= 256 ? 0 : size) // height
  view.setUint8(8, 0) // palette
  view.setUint8(9, 0) // reserved
  view.setUint16(10, 1, true) // planes
  view.setUint16(12, 32, true) // bit count
  view.setUint32(14, pngBytes.length, true) // data size
  view.setUint32(18, 22, true) // offset
  new Uint8Array(buffer, 22).set(pngBytes)
  return new Blob([buffer], { type: 'image/x-icon' })
}

/**
 * PDF 1.4 mínimo: uma página do tamanho da imagem (em pontos), com a imagem embutida
 * como XObject JPEG (DCTDecode). Gera JPEG via canvas e monta os objetos à mão.
 */
async function buildPdf(
  img: HTMLImageElement,
  size: ComputedSize,
  matteColor: string,
  quality: number,
): Promise<Blob> {
  const canvas = drawToCanvas(img, size, matteColor, true)
  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality / 100)
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer())

  // Dimensões da página em pontos (72 pt = 1 polegada), respeitando a proporção.
  const PT_PER_PX = 72 / 96
  const pageW = size.w * PT_PER_PX
  const pageH = size.h * PT_PER_PX
  const imgW = pageW
  const imgH = pageH

  const encoder = new TextEncoder()
  const chunks: Uint8Array[] = []
  const push = (s: string) => chunks.push(encoder.encode(s))
  const offsets: number[] = []
  let length = 0
  const beginObj = () => {
    offsets.push(length)
    push(`${offsets.length} 0 obj\n`)
  }
  const endObj = () => push('\nendobj\n')

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  beginObj()
  push('<< /Type /Catalog /Pages 2 0 R >>\n')
  endObj()
  beginObj()
  push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n')
  endObj()
  beginObj()
  push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\n`,
  )
  endObj()
  beginObj()
  push(
    `<< /Type /XObject /Subtype /Image /Width ${size.w} /Height ${size.h} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  )
  chunks.push(jpegBytes)
  length += jpegBytes.length
  push('\nendstream\n')
  endObj()
  beginObj()
  const content = `q ${imgW.toFixed(2)} 0 0 ${imgH.toFixed(2)} 0 0 cm /Im0 Do Q\n`
  push(`<< /Length ${content.length} >>\nstream\n${content}endstream\n`)
  endObj()

  const xrefOffset = length
  const count = offsets.length + 1
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`
  for (const off of offsets) xref += `${off.toString().padStart(10, '0')} 00000 n \n`
  xref += `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  push(xref)

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' })
}

/** Converte uma imagem para o formato escolhido, tudo no navegador. */
export async function convertImage(file: Blob, options: ConvertOptions): Promise<ConvertResult> {
  const { format, quality, width, height, matteColor, onProgress } = options
  onProgress?.('Abrindo a imagem')
  const img = await loadImage(file)

  if (format === 'ico') {
    onProgress?.('Gerando o ícone .ico')
    return { blob: await buildIco(img, matteColor), width: 256, height: 256 }
  }

  const size = computeSize(img, width, height)

  if (format === 'pdf') {
    onProgress?.('Gerando o PDF')
    return { blob: await buildPdf(img, size, matteColor, quality), width: size.w, height: size.h }
  }

  const mime = `image/${format}`
  const canvas = drawToCanvas(img, size, matteColor, format === 'jpeg')
  onProgress?.('Convertendo a imagem')
  const blob = await canvasToBlob(canvas, mime, format === 'png' ? undefined : quality / 100)
  return { blob, width: size.w, height: size.h }
}

/** Baixa um blob com o nome de arquivo dado. */
export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
