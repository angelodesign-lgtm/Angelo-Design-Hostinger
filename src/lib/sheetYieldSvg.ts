import { formatDimension, type YieldInput, type YieldOption } from './sheetYield'
import angeloLogoHref from '@/assets/image-83618.png?inline'

/** Desenho da folha em SVG (coordenadas em mm) + exportação PNG, tudo no navegador. */

const MM_TO_PX = 8
/** Caixa de referência da logomarca no SVG (proporção ~2:1; a imagem é ajustada com preserveAspectRatio). */
const LOGO_BOX_W = 200
const LOGO_BOX_H = 100
const LOGO_ID = 'angelo-logo'
/** Respiro ao redor da folha para cotas e rótulos (mm). */
const PAD = 18
const COLOR_SHEET = '#e9e5f2'
const COLOR_PIECE = '#2d46c5'
const COLOR_MARGIN = '#f20b98'
const COLOR_INK = '#241543'

function num(value: number): string {
  return String(Math.round(value * 1e4) / 1e4)
}

function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  fill?: string,
  stroke?: string,
  strokeWidth?: number,
  dash?: string,
): string {
  const attrs = [
    `x="${num(x)}"`,
    `y="${num(y)}"`,
    `width="${num(w)}"`,
    `height="${num(h)}"`,
    fill ? `fill="${fill}"` : 'fill="none"',
  ]
  if (stroke) attrs.push(`stroke="${stroke}"`, `stroke-width="${num(strokeWidth ?? 0.5)}"`)
  if (dash) attrs.push(`stroke-dasharray="${dash}"`)
  return `<rect ${attrs.join(' ')}/>`
}

function text(x: number, y: number, size: number, content: string, fill = COLOR_INK): string {
  return `<text x="${num(x)}" y="${num(y)}" font-family="'DM Sans', Arial, sans-serif" font-size="${num(size)}" font-weight="600" fill="${fill}" text-anchor="middle">${content}</text>`
}

/**
 * Mockup da logomarca dentro de uma peça: placa branca discreta com a logo centralizada
 * na parte superior da peça, escalada pela proporção para caber com folga nos limites.
 */
function logoMockup(x: number, y: number, pieceW: number, pieceH: number): string {
  const scale = Math.min((pieceW * 0.8) / LOGO_BOX_W, (pieceH * 0.46) / LOGO_BOX_H)
  const w = LOGO_BOX_W * scale
  const h = LOGO_BOX_H * scale
  const left = x + pieceW / 2 - w / 2
  const top = y + pieceH * 0.4 - h / 2
  const plate = `<rect x="${num(left)}" y="${num(top)}" width="${num(w)}" height="${num(h)}" rx="${num(h * 0.12)}" fill="#ffffff" fill-opacity="0.88"/>`
  const logo = `<use href="#${LOGO_ID}" transform="translate(${num(left)} ${num(top)}) scale(${num(scale)})"/>`
  return plate + logo
}

/**
 * SVG da folha com as peças distribuídas na grade, margens tracejadas e cotas.
 * Quando a grade é enorme, desenha no máximo `maxPieces` peças (a página avisa).
 */
export function buildYieldSvg(input: YieldInput, opt: YieldOption, maxPieces = 4000): string {
  const { sheetW, sheetH, gap, margin } = input
  const width = sheetW + PAD * 2
  const height = sheetH + PAD * 2
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${num(width)} ${num(height)}" role="img" aria-label="Simulação da folha com peças distribuídas">`,
    rect(0, 0, width, height, '#ffffff'),
    // Logomarca definida uma vez e reutilizada por <use> em cada peça
    `<defs><image id="${LOGO_ID}" x="0" y="0" width="${LOGO_BOX_W}" height="${LOGO_BOX_H}" preserveAspectRatio="xMidYMid meet" href="${angeloLogoHref}"/></defs>`,
    // Folha: cinza = área não aproveitada
    rect(PAD, PAD, sheetW, sheetH, COLOR_SHEET, COLOR_INK, 0.7),
  ]

  // Margens de segurança (linha tracejada nas quatro extremidades)
  if (margin > 0) {
    parts.push(
      rect(
        PAD + margin,
        PAD + margin,
        sheetW - 2 * margin,
        sheetH - 2 * margin,
        undefined,
        COLOR_MARGIN,
        0.45,
        '3 2',
      ),
    )
  }

  // Bloco de peças (colunas/linhas + espaçamentos) centralizado na área útil da folha:
  // a sobra fica igual nos dois lados. Apenas visual; o cálculo não depende disto.
  const blockW = opt.cols > 0 ? opt.cols * opt.pieceW + (opt.cols - 1) * gap : 0
  const blockH = opt.rows > 0 ? opt.rows * opt.pieceH + (opt.rows - 1) * gap : 0
  const usableW = sheetW - 2 * margin
  const usableH = sheetH - 2 * margin
  const originX = PAD + margin + Math.max(0, (usableW - blockW) / 2)
  const originY = PAD + margin + Math.max(0, (usableH - blockH) / 2)

  // Peças (azul), respeitando espaçamento entre elas
  const renderRows =
    opt.cols > 0 ? Math.min(opt.rows, Math.max(1, Math.floor(maxPieces / opt.cols))) : 0
  for (let row = 0; row < renderRows; row++) {
    for (let col = 0; col < opt.cols; col++) {
      const x = originX + col * (opt.pieceW + gap)
      const y = originY + row * (opt.pieceH + gap)
      parts.push(rect(x, y, opt.pieceW, opt.pieceH, COLOR_PIECE, '#ffffff', 0.25))
      parts.push(logoMockup(x, y, opt.pieceW, opt.pieceH))
    }
  }

  // Dimensões da peça dentro da primeira peça (quando há espaço legível), abaixo da logo
  if (opt.pieceW >= 34 && opt.pieceH >= 16) {
    const size = Math.min(6.5, opt.pieceH / 3, opt.pieceW / 9)
    parts.push(
      text(
        originX + opt.pieceW / 2,
        originY + opt.pieceH * 0.92 + size * 0.35,
        size,
        `${formatDimension(opt.pieceW)} × ${formatDimension(opt.pieceH)} mm`,
        '#ffffff',
      ),
    )
  }

  // Cota horizontal (largura da folha)
  const dimY = PAD - 7
  parts.push(
    `<line x1="${num(PAD)}" y1="${num(dimY)}" x2="${num(PAD + sheetW)}" y2="${num(dimY)}" stroke="${COLOR_INK}" stroke-width="0.35"/>`,
    `<line x1="${num(PAD)}" y1="${num(dimY - 1.6)}" x2="${num(PAD)}" y2="${num(dimY + 1.6)}" stroke="${COLOR_INK}" stroke-width="0.35"/>`,
    `<line x1="${num(PAD + sheetW)}" y1="${num(dimY - 1.6)}" x2="${num(PAD + sheetW)}" y2="${num(dimY + 1.6)}" stroke="${COLOR_INK}" stroke-width="0.35"/>`,
    text(PAD + sheetW / 2, dimY - 2.4, 6.2, `${formatDimension(sheetW)} mm`),
  )

  // Cota vertical (altura da folha)
  const dimX = PAD - 7
  const midY = PAD + sheetH / 2
  parts.push(
    `<line x1="${num(dimX)}" y1="${num(PAD)}" x2="${num(dimX)}" y2="${num(PAD + sheetH)}" stroke="${COLOR_INK}" stroke-width="0.35"/>`,
    `<line x1="${num(dimX - 1.6)}" y1="${num(PAD)}" x2="${num(dimX + 1.6)}" y2="${num(PAD)}" stroke="${COLOR_INK}" stroke-width="0.35"/>`,
    `<line x1="${num(dimX - 1.6)}" y1="${num(PAD + sheetH)}" x2="${num(dimX + 1.6)}" y2="${num(PAD + sheetH)}" stroke="${COLOR_INK}" stroke-width="0.35"/>`,
    `<text x="${num(dimX - 2.4)}" y="${num(midY)}" font-family="'DM Sans', Arial, sans-serif" font-size="6.2" font-weight="600" fill="${COLOR_INK}" text-anchor="middle" transform="rotate(-90 ${num(dimX - 2.4)} ${num(midY)})">${formatDimension(sheetH)} mm</text>`,
  )

  parts.push('</svg>')
  return parts.join('')
}

function triggerDownload(href: string, filename: string) {
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  if (href.startsWith('blob:')) {
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  }
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Não foi possível gerar a imagem da simulação.'))
    img.src = src
  })
}

/** Baixa a simulação como PNG (8 px por mm, mesma escala do papel de carta). */
export async function downloadYieldPng(
  input: YieldInput,
  opt: YieldOption,
  filename: string,
): Promise<void> {
  const widthMm = input.sheetW + PAD * 2
  const heightMm = input.sheetH + PAD * 2
  const svgUrl = URL.createObjectURL(
    new Blob([buildYieldSvg(input, opt)], { type: 'image/svg+xml' }),
  )
  try {
    const img = await loadImage(svgUrl)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(widthMm * MM_TO_PX)
    canvas.height = Math.round(heightMm * MM_TO_PX)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Seu navegador não permite gerar a imagem.')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem.'))),
        'image/png',
      ),
    )
    const url = URL.createObjectURL(blob)
    triggerDownload(url, filename)
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}
