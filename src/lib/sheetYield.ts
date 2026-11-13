/** Cálculo de aproveitamento de folhas (guilhotina simples, peças em grade). */

export type LengthUnit = 'mm' | 'cm'
export type Orientation = 'original' | 'rotacionada'
export type SheetOrientation = 'retrato' | 'paisagem'
export type SheetPresetId =
  | 'a4'
  | 'a3'
  | 'a2'
  | 'a1'
  | 'a5'
  | 'a6'
  | 'carta'
  | 'oficio'
  | 'personalizado'

export interface SheetPreset {
  id: SheetPresetId
  label: string
  width: number
  height: number
}

/** Ordem definida pelo usuário: Personalizado, Ofício, Carta, A6, A5, A4, A3, A2, A1. */
export const SHEET_PRESETS: SheetPreset[] = [
  { id: 'personalizado', label: 'Personalizado', width: 0, height: 0 },
  { id: 'oficio', label: 'Ofício – 216 × 330 mm', width: 216, height: 330 },
  { id: 'carta', label: 'Carta – 216 × 279 mm', width: 216, height: 279 },
  { id: 'a6', label: 'A6 – 105 × 148 mm', width: 105, height: 148 },
  { id: 'a5', label: 'A5 – 148 × 210 mm', width: 148, height: 210 },
  { id: 'a4', label: 'A4 – 210 × 297 mm', width: 210, height: 297 },
  { id: 'a3', label: 'A3 – 297 × 420 mm', width: 297, height: 420 },
  { id: 'a2', label: 'A2 – 420 × 594 mm', width: 420, height: 594 },
  { id: 'a1', label: 'A1 – 594 × 841 mm', width: 594, height: 841 },
]

export const SHEET_ORIENTATION_OPTIONS: { value: SheetOrientation; label: string }[] = [
  { value: 'retrato', label: 'Retrato' },
  { value: 'paisagem', label: 'Paisagem' },
]

export interface YieldInput {
  /** Dimensões em milímetros. */
  sheetW: number
  sheetH: number
  pieceW: number
  pieceH: number
  gap: number
  margin: number
}

export interface YieldOption {
  orientation: Orientation
  /** Largura/altura da peça nesta orientação (mm). */
  pieceW: number
  pieceH: number
  fits: boolean
  cols: number
  rows: number
  total: number
  usedArea: number
  freeArea: number
  percent: number
}

export interface YieldResult {
  original: YieldOption
  rotated: YieldOption
  best: YieldOption | null
  /** true quando as duas orientações válidas empatam. */
  tie: boolean
}

/** Converte o valor para milímetros já eliminando ruído de ponto flutuante. */
export function toMm(value: number, unit: LengthUnit): number {
  const mm = unit === 'cm' ? value * 10 : value
  return Math.round(mm * 1e4) / 1e4
}

/** Dimensão obrigatória: decimal, maior que zero. Retorna null quando inválida. */
export function parsePositiveLength(value: string, unit: LengthUnit): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!normalized) return null
  const n = Number(normalized)
  if (!Number.isFinite(n) || n <= 0) return null
  return toMm(n, unit)
}

/** Espaçamento/margem: opcionais, aceitam zero. Retorna null quando inválido. */
export function parseNonNegativeLength(value: string, unit: LengthUnit): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!normalized) return 0
  const n = Number(normalized)
  if (!Number.isFinite(n) || n < 0) return null
  return toMm(n, unit)
}

/**
 * Fórmula por eixo: parte inteira de (disponível + espaçamento) ÷ (peça + espaçamento).
 * O +1e-9 evita que divisões exatas (ex. 297 ÷ 99) virem 2.999... e percam uma peça.
 */
function perAxis(available: number, piece: number, gap: number): number {
  if (piece <= 0 || available <= 0) return 0
  return Math.max(0, Math.floor((available + gap) / (piece + gap) + 1e-9))
}

export function computeOption(input: YieldInput, orientation: Orientation): YieldOption {
  const { sheetW, sheetH, gap, margin } = input
  const pieceW = orientation === 'original' ? input.pieceW : input.pieceH
  const pieceH = orientation === 'original' ? input.pieceH : input.pieceW
  const availableW = sheetW - 2 * margin
  const availableH = sheetH - 2 * margin
  const cols = perAxis(availableW, pieceW, gap)
  const rows = perAxis(availableH, pieceH, gap)
  const total = cols * rows
  const sheetArea = sheetW * sheetH
  const usedArea = total * pieceW * pieceH
  return {
    orientation,
    pieceW,
    pieceH,
    fits: total > 0,
    cols,
    rows,
    total,
    usedArea,
    freeArea: sheetArea - usedArea,
    percent: sheetArea > 0 ? (usedArea / sheetArea) * 100 : 0,
  }
}

export function computeYield(input: YieldInput): YieldResult {
  const original = computeOption(input, 'original')
  const rotated = computeOption(input, 'rotacionada')
  const bothFit = original.fits && rotated.fits
  const tie = bothFit && original.total === rotated.total
  const best =
    !original.fits && !rotated.fits ? null : rotated.total > original.total ? rotated : original
  return { original, rotated, best, tie }
}

/** Área legível: m² a partir de 1 m², cm² a partir de 1.000 mm². */
export function formatArea(mm2: number): string {
  const format = (value: number, digits: number) =>
    value.toLocaleString('pt-BR', { maximumFractionDigits: digits })
  if (mm2 >= 1e6) return `${format(mm2 / 1e6, 2)} m²`
  if (mm2 >= 1000) return `${format(mm2 / 100, 1)} cm²`
  return `${format(mm2, 0)} mm²`
}

export function formatNumber(value: number, digits = 1): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: digits })
}

export function formatDimension(mm: number): string {
  return formatNumber(mm, 2)
}

export const ORIENTATION_LABEL: Record<Orientation, string> = {
  original: 'Original',
  rotacionada: 'Rotacionada',
}

/**
 * Dimensões efetivas da folha: em Paisagem troca largura/altura.
 * Em Personalizado o usuário digita as medidas — a orientação é ignorada.
 */
export function effectiveSheetDims(
  width: number,
  height: number,
  presetId: SheetPresetId,
  orientation: SheetOrientation,
): { sheetW: number; sheetH: number } {
  const swap = orientation === 'paisagem' && presetId !== 'personalizado'
  return swap ? { sheetW: height, sheetH: width } : { sheetW: width, sheetH: height }
}

/** Estado inicial dos campos da calculadora (usado também pelo botão Limpar). */
export const INITIAL_SHEET_FORM = {
  sheetPreset: 'a4' as SheetPresetId,
  sheetOrientation: 'retrato' as SheetOrientation,
  sheetW: '210',
  sheetH: '297',
  pieceUnit: 'mm' as LengthUnit,
  pieceW: '90',
  pieceH: '50',
  gap: '3',
  margin: '5',
}
