import * as THREE from 'three'

/**
 * Suporte do "Gerador de Mockups 3D Interativos" — 100% client-side.
 * Presets de impressos, construção das geometrias (com curvatura do panfleto),
 * criação de texturas a partir dos uploads e o desenho do rascunho rápido em Canvas 2D.
 */

export const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
export const MAX_FILE_MB = 15
export const ACCEPT_ATTR = 'image/jpeg,image/png,image/webp'

export function isAcceptedImage(file: File): boolean {
  return ACCEPTED_IMAGE_TYPES.has(file.type)
}

export function formatBytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// ---------------------------------------------------------------------------
// Presets de impressos (medidas reais em cm → unidades da cena: 1 un = 1 cm)
// ---------------------------------------------------------------------------

export type ModelId = 'cartao-visita' | 'panfleto-a5' | 'quadrado-7x7'

export interface ModelPreset {
  id: ModelId
  label: string
  /** Largura e altura em cm (unidades da cena). */
  width: number
  height: number
  /** Espessura do impresso, em cm. */
  depth: number
  /** Curvatura do panfleto: amplitude do deslocamento senoidal (0 = plano). */
  curve: number
  /** Descrição curta exibida no seletor. */
  hint: string
  /** Aceita arte de frente e de verso separadamente. */
  hasBack: boolean
}

export const MODEL_PRESETS: Record<ModelId, ModelPreset> = {
  'cartao-visita': {
    id: 'cartao-visita',
    label: 'Cartão de Visita',
    width: 9,
    height: 5,
    depth: 0.06,
    curve: 0,
    hint: '9 × 5 cm — frente e verso',
    hasBack: true,
  },
  'panfleto-a5': {
    id: 'panfleto-a5',
    label: 'Panfleto / Flyer A5',
    width: 14.8,
    height: 21,
    depth: 0.04,
    // Panfleto A5 (papel fino): leve ondulação senoidal realista.
    curve: 0.28,
    hint: '14,8 × 21 cm — papel fino com curvatura',
    hasBack: true,
  },
  'quadrado-7x7': {
    id: 'quadrado-7x7',
    label: 'Cartão Quadrado / Tag',
    width: 7,
    height: 7,
    depth: 0.08,
    curve: 0,
    hint: '7 × 7 cm — frente e verso',
    hasBack: true,
  },
}

export const MODEL_LIST: ModelPreset[] = Object.values(MODEL_PRESETS)

// ---------------------------------------------------------------------------
// Acabamento
// ---------------------------------------------------------------------------

export type FinishId = 'fosco' | 'brilho'

export interface FinishPreset {
  id: FinishId
  label: string
  hint: string
  roughness: number
  metalness: number
  /** Intensidade do brilho especular do environment map. */
  envMapIntensity: number
  /** Clearcoat adicional (verniz localizado) — só usado no acabamento "brilho". */
  clearcoat: number
}

export const FINISH_PRESETS: Record<FinishId, FinishPreset> = {
  fosco: {
    id: 'fosco',
    label: 'Fosco',
    hint: 'Superfície acetinada, sem reflexos fortes.',
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.35,
    clearcoat: 0,
  },
  brilho: {
    id: 'brilho',
    label: 'Brilho / Verniz Localizado',
    hint: 'Reflexos intensos, como verniz total ou localizado.',
    roughness: 0.16,
    metalness: 0.12,
    envMapIntensity: 1.15,
    clearcoat: 0.85,
  },
}

// ---------------------------------------------------------------------------
// Cenário (fundo do estúdio)
// ---------------------------------------------------------------------------

export type BackgroundId =
  | 'cinza-claro'
  | 'cinza-escuro'
  | 'branco'
  | 'preto'
  | 'magenta'
  | 'gradiente-quente'
  | 'gradiente-frio'

export interface BackgroundPreset {
  id: BackgroundId
  label: string
  /** Cor sólida (hex) — usada quando top é nulo. */
  base: string
  /** Cor do topo do gradiente do cyclorama (nulo = fundo sólido). */
  top: string | null
  /** Cores da bolinha do seletor. */
  swatch: string[]
}

export const BACKGROUND_PRESETS: Record<BackgroundId, BackgroundPreset> = {
  'cinza-claro': {
    id: 'cinza-claro',
    label: 'Cinza claro',
    base: '#d9d9de',
    top: '#f4f4f6',
    swatch: ['#d9d9de', '#f4f4f6'],
  },
  'cinza-escuro': {
    id: 'cinza-escuro',
    label: 'Cinza escuro',
    base: '#3a3a40',
    top: '#77777f',
    swatch: ['#3a3a40', '#77777f'],
  },
  branco: {
    id: 'branco',
    label: 'Branco',
    base: '#f5f5f2',
    top: '#ffffff',
    swatch: ['#f5f5f2', '#ffffff'],
  },
  preto: {
    id: 'preto',
    label: 'Preto',
    base: '#141416',
    top: '#2c2c30',
    swatch: ['#141416', '#2c2c30'],
  },
  magenta: {
    id: 'magenta',
    label: 'Magenta',
    base: '#a1125f',
    top: '#e73f8e',
    swatch: ['#a1125f', '#e73f8e'],
  },
  'gradiente-quente': {
    id: 'gradiente-quente',
    label: 'Gradiente quente',
    base: '#f0a24a',
    top: '#fce0b0',
    swatch: ['#f0a24a', '#fce0b0'],
  },
  'gradiente-frio': {
    id: 'gradiente-frio',
    label: 'Gradiente frio',
    base: '#1d4e89',
    top: '#9ec6e8',
    swatch: ['#1d4e89', '#9ec6e8'],
  },
}

export const BACKGROUND_LIST: BackgroundPreset[] = Object.values(BACKGROUND_PRESETS)

// ---------------------------------------------------------------------------
// Geometria: impresso com leve curvatura senoidal (panfleto)
// ---------------------------------------------------------------------------

/**
 * Cria a geometria do impresso (uma face). Para o panfleto, desloca os vértices
 * no eixo Z com um seno sutil (deformação "papel fino" ondulando).
 */
export function createPrintedFaceGeometry(preset: ModelPreset): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(preset.width, preset.height, 48, 64)
  if (preset.curve > 0) {
    const position = geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i)
      const y = position.getY(i)
      // Duas ondas suaves: uma ao longo da largura, outra bem leve ao longo da altura.
      const z =
        Math.sin((x / preset.width) * Math.PI * 1.6 + 0.6) * preset.curve +
        Math.sin((y / preset.height) * Math.PI * 2.2) * (preset.curve * 0.35)
      position.setZ(i, z)
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return geometry
}

/** Geometria da lateral (borda) do impresso: moldura fina em volta da face. */
export function createEdgeGeometry(preset: ModelPreset): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  const w = preset.width
  const h = preset.height
  shape.moveTo(-w / 2, -h / 2)
  shape.lineTo(w / 2, -h / 2)
  shape.lineTo(w / 2, h / 2)
  shape.lineTo(-w / 2, h / 2)
  shape.closePath()
  const hole = new THREE.Path()
  const inset = preset.depth
  hole.moveTo(-w / 2 + inset, -h / 2 + inset)
  hole.lineTo(w / 2 - inset, -h / 2 + inset)
  hole.lineTo(w / 2 - inset, h / 2 - inset)
  hole.lineTo(-w / 2 + inset, h / 2 - inset)
  hole.closePath()
  shape.holes.push(hole)
  return new THREE.ShapeGeometry(shape)
}

// ---------------------------------------------------------------------------
// Texturas
// ---------------------------------------------------------------------------

const textureLoader = new THREE.TextureLoader()

/** Carrega uma imagem/URL como THREE.Texture (anisotropy alto para leitura nítida). */
export function loadTextureFromUrl(url: string): THREE.Texture {
  const texture = textureLoader.load(url)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** Lê um File como data URL (para usar direto em <img> e como textura). */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo.'))
    reader.readAsDataURL(file)
  })
}

/** Desenha uma imagem em um canvas e devolve o data URL — garante textura "limpa". */
export async function normalizeImageToPng(file: File, maxSide = 1600): Promise<string> {
  const dataUrl = await readFileAsDataUrl(file)
  const img = await loadImage(dataUrl)
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Não foi possível carregar a imagem.'))
    img.src = src
  })
}

// ---------------------------------------------------------------------------
// Rascunho rápido: gera a arte automaticamente em Canvas 2D
// ---------------------------------------------------------------------------

export interface QuickDraftValues {
  name: string
  phone: string
  instagram: string
  /** Cor de fundo da arte. */
  bgColor: string
  /** Cor do texto — calculada automaticamente em função do fundo, mas ajustável. */
  textColor: string
  /** Logotipo enviado (data URL) — opcional. */
  logoUrl: string | null
}

export const QUICK_DRAFT_BG_COLORS = [
  { id: 'branco', label: 'Branco', value: '#ffffff' },
  { id: 'cinza', label: 'Cinza', value: '#e5e5e8' },
  { id: 'magenta', label: 'Magenta', value: '#a1125f' },
  { id: 'preto', label: 'Preto', value: '#141416' },
  { id: 'azul', label: 'Azul', value: '#1d4e89' },
  { id: 'verde', label: 'Verde', value: '#1e6b4f' },
]

export function contrastColorFor(hex: string): string {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.55 ? '#141416' : '#ffffff'
}

/** Gera o rascunho (logo centralizado + dados embaixo) para o modelo escolhido. */
export async function buildQuickDraftCanvas(
  preset: ModelPreset,
  values: QuickDraftValues,
  /** Resolução em px por cm (mantém boa nitidez na textura). */
  pxPerCm = 40,
): Promise<string> {
  const width = Math.round(preset.width * pxPerCm)
  const height = Math.round(preset.height * pxPerCm)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  // Fundo
  ctx.fillStyle = values.bgColor
  ctx.fillRect(0, 0, width, height)

  // Faixa decorativa superior na cor do texto (contraste com o fundo)
  const accent = values.textColor
  ctx.fillStyle = accent
  ctx.globalAlpha = 0.14
  ctx.fillRect(0, 0, width, Math.round(height * 0.035))
  ctx.globalAlpha = 1

  const padding = Math.round(width * 0.08)
  const logo = values.logoUrl ? await loadImage(values.logoUrl).catch(() => null) : null

  let logoTop = padding
  let logoHeight = 0
  if (logo) {
    const maxLogoH = Math.round(height * 0.5)
    const maxLogoW = width - padding * 2
    const scale = Math.min(maxLogoW / logo.width, maxLogoH / logo.height)
    const lw = Math.round(logo.width * scale)
    const lh = Math.round(logo.height * scale)
    logoTop = Math.round((height - lh) * 0.36)
    ctx.drawImage(logo, Math.round((width - lw) / 2), logoTop, lw, lh)
    logoHeight = lh
  }

  // Textos embaixo do logo
  ctx.fillStyle = accent
  ctx.textAlign = 'center'
  let cursorY = logo ? logoTop + logoHeight + Math.round(height * 0.08) : Math.round(height * 0.42)
  if (values.name.trim()) {
    const nameSize = Math.round(height * 0.085)
    ctx.font = `bold ${nameSize}px system-ui, -apple-system, 'Segoe UI', sans-serif`
    ctx.fillText(values.name.trim(), width / 2, cursorY)
    cursorY += Math.round(nameSize * 1.5)
  }
  if (values.phone.trim()) {
    const infoSize = Math.round(height * 0.062)
    ctx.font = `${infoSize}px system-ui, -apple-system, 'Segoe UI', sans-serif`
    ctx.fillStyle = accent
    ctx.globalAlpha = 0.85
    ctx.fillText(values.phone.trim(), width / 2, cursorY)
    cursorY += Math.round(infoSize * 1.6)
    ctx.globalAlpha = 1
  }
  if (values.instagram.trim()) {
    const igSize = Math.round(height * 0.056)
    const igText = values.instagram.trim().startsWith('@')
      ? values.instagram.trim()
      : `@${values.instagram.trim()}`
    ctx.font = `${igSize}px system-ui, -apple-system, 'Segoe UI', sans-serif`
    ctx.fillStyle = accent
    ctx.globalAlpha = 0.75
    ctx.fillText(igText, width / 2, cursorY)
    ctx.globalAlpha = 1
  }

  // Rodapé decorativo
  ctx.globalAlpha = 0.14
  ctx.fillStyle = accent
  ctx.fillRect(0, height - Math.round(height * 0.02), width, Math.round(height * 0.02))
  ctx.globalAlpha = 1

  return canvas.toDataURL('image/png')
}

// ---------------------------------------------------------------------------
// Download do mockup em alta resolução
// ---------------------------------------------------------------------------

/** Captura o canvas WebGL em 2x a resolução atual e dispara o download em PNG. */
export async function downloadCanvasAsPng(
  source: HTMLCanvasElement,
  filename: string,
  scale = 2,
): Promise<void> {
  const capture = document.createElement('canvas')
  capture.width = Math.round(source.width * scale)
  capture.height = Math.round(source.height * scale)
  const ctx = capture.getContext('2d')!
  // O canvas do WebGL já sai com premultiplied alpha; o fundo da cena cobre o vazio.
  ctx.drawImage(source, 0, 0, capture.width, capture.height)
  const blob = await new Promise<Blob | null>((resolve) =>
    capture.toBlob((b) => resolve(b), 'image/png'),
  )
  if (!blob) throw new Error('Falha ao gerar a imagem do mockup.')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function mockupFileName(preset: ModelPreset): string {
  return `mockup-${preset.id}-${Date.now()}.png`
}
