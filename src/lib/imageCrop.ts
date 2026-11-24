/** Retângulo de recorte em coordenadas da imagem ORIGINAL (px naturais). */
export interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

/** Canto que está sendo redimensionado, ou "move" para arrastar o retângulo inteiro. */
export type CornerId = 'nw' | 'ne' | 'sw' | 'se'
export type DragKind = CornerId | 'move'

export type AspectId = 'free' | '1-1' | '4-3' | '3-4' | '16-9'

export const MIN_CROP_PX = 16

export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

/** Maior retângulo centrado em (cx, cy) que caiba na imagem respeitando a proporção. */
export function centeredCrop(
  W: number,
  H: number,
  cx: number,
  cy: number,
  ratio: number | null,
): CropRect {
  let w = W * 0.8
  let h = H * 0.8
  if (ratio) {
    if (w / h > ratio) w = h * ratio
    else h = w / ratio
  }
  w = clamp(w, MIN_CROP_PX, W)
  h = clamp(h, MIN_CROP_PX, H)
  if (ratio) {
    h = clamp(w / ratio, MIN_CROP_PX, H)
    w = clamp(h * ratio, MIN_CROP_PX, W)
  }
  return {
    x: clamp(cx - w / 2, 0, W - w),
    y: clamp(cy - h / 2, 0, H - h),
    w,
    h,
  }
}

/**
 * Recalcula o retângulo a partir do estado inicial do arraste.
 * Canto: ancora no canto oposto. "move": desloca o retângulo inteiro.
 * dx/dy chegam em px da imagem original.
 */
export function computeCrop(
  kind: DragKind,
  start: CropRect,
  dx: number,
  dy: number,
  W: number,
  H: number,
  ratio: number | null,
): CropRect {
  if (kind === 'move') {
    return {
      ...start,
      x: clamp(start.x + dx, 0, W - start.w),
      y: clamp(start.y + dy, 0, H - start.h),
    }
  }
  const sx = kind === 'nw' || kind === 'sw' ? -1 : 1
  const sy = kind === 'nw' || kind === 'ne' ? -1 : 1
  // Canto fixo (âncora) — o oposto ao que está sendo arrastado.
  const ax = sx > 0 ? start.x : start.x + start.w
  const ay = sy > 0 ? start.y : start.y + start.h
  const wBound = sx > 0 ? W - ax : ax
  const hBound = sy > 0 ? H - ay : ay
  let w = clamp(start.w + dx * sx, MIN_CROP_PX, wBound)
  let h = clamp(start.h + dy * sy, MIN_CROP_PX, hBound)
  if (ratio) {
    // O eixo que pede menos limita; o outro acompanha a proporção.
    w = clamp(Math.min(w, hBound * ratio), MIN_CROP_PX, wBound)
    h = clamp(w / ratio, MIN_CROP_PX, hBound)
    w = clamp(h * ratio, MIN_CROP_PX, wBound)
    h = clamp(w / ratio, MIN_CROP_PX, hBound)
  }
  return { x: sx > 0 ? ax : ax - w, y: sy > 0 ? ay : ay - h, w, h }
}

/** Corta o retângulo atual da imagem em um canvas em resolução cheia (PNG). */
export function cropToCanvas(
  img: HTMLImageElement,
  crop: CropRect,
): { canvas: HTMLCanvasElement; w: number; h: number } {
  const w = clamp(Math.round(crop.w), 1, img.naturalWidth)
  const h = clamp(Math.round(crop.h), 1, img.naturalHeight)
  const sx = clamp(Math.round(crop.x), 0, img.naturalWidth - w)
  const sy = clamp(Math.round(crop.y), 0, img.naturalHeight - h)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2d context unavailable')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, sx, sy, w, h, 0, 0, w, h)
  return { canvas, w, h }
}
