import { getLetterArt } from './letterArt'

export type LetterFace = 'front' | 'back'

export interface LetterElement {
  id: string
  art: string
  /** Centro do elemento, em milímetros, dentro da folha. */
  x: number
  y: number
  /** Largura do elemento em milímetros. */
  size: number
  rotation: number
  color: string
  opacity: number
}

export interface LetterDesign {
  template: string
  size: string
  paper: string
  /** Cor da pauta (linhas, pontos ou grade de escrita). */
  lineColor: string
  faces: Record<LetterFace, LetterElement[]>
}

export interface LetterSize {
  id: string
  label: string
  width: number
  height: number
}

/** Dimensões em milímetros (retrato). */
export const LETTER_SIZES: LetterSize[] = [
  { id: 'a4', label: 'A4 (210 × 297 mm)', width: 210, height: 297 },
  { id: 'a5', label: 'A5 (148 × 210 mm)', width: 148, height: 210 },
  { id: 'carta', label: 'Carta (216 × 279 mm)', width: 216, height: 279 },
  { id: 'oficio', label: 'Ofício (216 × 330 mm)', width: 216, height: 330 },
]

export const LETTER_TEMPLATES: { id: string; label: string }[] = [
  { id: 'liso', label: 'Liso' },
  { id: 'pautado', label: 'Pautado' },
  { id: 'pontilhado', label: 'Pontilhado' },
  { id: 'quadriculado', label: 'Quadriculado' },
  { id: 'moldura', label: 'Moldura decorativa' },
]

export const LETTER_PAPER_COLORS: { id: string; label: string }[] = [
  { id: '#ffffff', label: 'Branco' },
  { id: '#fdf2f8', label: 'Rosa claro' },
  { id: '#fff7ed', label: 'Creme' },
  { id: '#ecfdf5', label: 'Verde claro' },
  { id: '#eff6ff', label: 'Azul claro' },
]

export const LETTER_LINE_COLORS: { id: string; label: string }[] = [
  { id: '#93c5fd', label: 'Azul claro' },
  { id: '#1e40af', label: 'Azul' },
  { id: '#000000', label: 'Preto' },
  { id: '#94a3b8', label: 'Cinza' },
  { id: '#ee0d98', label: 'Magenta' },
  { id: '#ec4899', label: 'Rosa' },
  { id: '#16a34a', label: 'Verde' },
  { id: '#7c3aed', label: 'Roxo' },
  { id: '#ff6f3c', label: 'Laranja' },
]

export const LETTER_ART_COLORS = [
  '#000000',
  '#ee0d98',
  '#7c3aed',
  '#4943e1',
  '#ff6f3c',
  '#0ea5e9',
  '#16a34a',
  '#facc15',
]

export const LETTER_FACES: { id: LetterFace; label: string }[] = [
  { id: 'front', label: 'Frente' },
  { id: 'back', label: 'Verso' },
]

/** Lado da caixa de desenho de cada arte (unidades do SVG). */
export const LETTER_ELEMENT_BOX = 20

const BRAND_MAGENTA = '#ee0d98'

export function getLetterSize(id: string): LetterSize {
  return LETTER_SIZES.find((size) => size.id === id) ?? LETTER_SIZES[0]
}

export function createLetterDesign(): LetterDesign {
  return {
    template: 'liso',
    size: 'a4',
    paper: '#ffffff',
    lineColor: '#93c5fd',
    faces: { front: [], back: [] },
  }
}

export function createLetterElement(art: string, x: number, y: number): LetterElement {
  return {
    id: Math.random().toString(36).slice(2, 10),
    art,
    x,
    y,
    size: 30,
    rotation: 0,
    color: BRAND_MAGENTA,
    opacity: 1,
  }
}

export function elementTransform(el: LetterElement): string {
  return `translate(${el.x} ${el.y}) rotate(${el.rotation}) scale(${el.size / LETTER_ELEMENT_BOX})`
}

/** Linhas, pontos e moldura do modelo escolhido — lineColor pinta a pauta de escrita. */
export function templateMarkup(template: string, w: number, h: number, lineColor: string): string {
  let out = ''
  if (template === 'pautado') {
    for (let y = 14; y < h - 6; y += 8) {
      out += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${lineColor}" stroke-width="0.3"/>`
    }
  } else if (template === 'pontilhado') {
    for (let y = 6; y < h; y += 6) {
      for (let x = 6; x < w; x += 6) {
        out += `<circle cx="${x}" cy="${y}" r="0.4" fill="${lineColor}"/>`
      }
    }
  } else if (template === 'quadriculado') {
    for (let x = 6; x < w; x += 6) {
      out += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="${lineColor}" stroke-width="0.2"/>`
    }
    for (let y = 6; y < h; y += 6) {
      out += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${lineColor}" stroke-width="0.2"/>`
    }
  } else if (template === 'moldura') {
    // A moldura decorativa mantém as cores da marca; lineColor vale para a pauta de escrita.
    const corner = getLetterArt('canto')?.render(BRAND_MAGENTA) ?? ''
    out +=
      `<rect x="6" y="6" width="${w - 12}" height="${h - 12}" fill="none" stroke="${BRAND_MAGENTA}" stroke-width="0.8"/>` +
      `<rect x="8.5" y="8.5" width="${w - 17}" height="${h - 17}" fill="none" stroke="#c4b5fd" stroke-width="0.3"/>` +
      `<g transform="translate(16 16)">${corner}</g>` +
      `<g transform="translate(${w - 16} 16) scale(-1 1)">${corner}</g>` +
      `<g transform="translate(16 ${h - 16}) scale(1 -1)">${corner}</g>` +
      `<g transform="translate(${w - 16} ${h - 16}) scale(-1 -1)">${corner}</g>`
  }
  return out
}

export function sheetBackground(design: LetterDesign, w: number, h: number): string {
  return `<rect width="${w}" height="${h}" fill="${design.paper}"/>${templateMarkup(design.template, w, h, design.lineColor)}`
}

export function elementMarkup(el: LetterElement): string {
  const art = getLetterArt(el.art)
  if (!art) return ''
  return `<g transform="${elementTransform(el)}" opacity="${el.opacity}">${art.render(el.color)}</g>`
}

/** SVG completo de uma face, em milímetros — base da imagem enviada ao admin. */
export function buildSheetSvg(design: LetterDesign, face: LetterFace): string {
  const { width: w, height: h } = getLetterSize(design.size)
  const body = design.faces[face].map(elementMarkup).join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm">` +
    sheetBackground(design, w, h) +
    body +
    '</svg>'
  )
}
