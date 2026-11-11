import { buildSheetSvg, getLetterSize, type LetterDesign, type LetterFace } from './letterPaper'

/** 8 px por mm: A4 sai com cerca de 1680 × 2376 px, nítido para impressão. */
const PX_PER_MM = 8

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Não foi possível gerar a imagem do modelo.'))
    img.src = src
  })
}

/** Gera o PNG de uma face do papel de carta, no próprio navegador. */
export async function renderFacePng(design: LetterDesign, face: LetterFace): Promise<Blob> {
  const { width, height } = getLetterSize(design.size)
  const svgUrl = URL.createObjectURL(
    new Blob([buildSheetSvg(design, face)], { type: 'image/svg+xml' }),
  )
  try {
    const img = await loadImage(svgUrl)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * PX_PER_MM)
    canvas.height = Math.round(height * PX_PER_MM)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Seu navegador não permite gerar a imagem.')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar a imagem.'))),
        'image/png',
      ),
    )
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}
