import { useRef } from 'react'
import { getLetterArt } from '@/lib/letterArt'
import {
  elementTransform,
  getLetterSize,
  LETTER_ELEMENT_BOX,
  sheetBackground,
  type LetterDesign,
  type LetterFace,
} from '@/lib/letterPaper'

interface LetterCanvasProps {
  design: LetterDesign
  face: LetterFace
  selectedId: string | null
  onSelect: (id: string | null) => void
  onMove: (id: string, x: number, y: number) => void
}

/** Pré-visualização em SVG da face: a mesma marcação usada para gerar a imagem enviada. */
export function LetterCanvas({ design, face, selectedId, onSelect, onMove }: LetterCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const { width: w, height: h } = getLetterSize(design.size)
  const elements = design.faces[face]
  const selected = elements.find((el) => el.id === selectedId) ?? null

  const toSheet = (clientX: number, clientY: number) => {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return null
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const p = pt.matrixTransform(ctm.inverse())
    return { x: p.x, y: p.y }
  }

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const id = (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? null
    onSelect(id)
    if (!id) return
    const el = elements.find((item) => item.id === id)
    const p = toSheet(event.clientX, event.clientY)
    if (!el || !p) return
    dragRef.current = { id, dx: p.x - el.x, dy: p.y - el.y }
    svgRef.current?.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const p = toSheet(event.clientX, event.clientY)
    if (!p) return
    const x = Math.min(w, Math.max(0, p.x - drag.dx))
    const y = Math.min(h, Math.max(0, p.y - drag.dy))
    onMove(drag.id, Math.round(x * 10) / 10, Math.round(y * 10) / 10)
  }

  const handlePointerUp = () => {
    dragRef.current = null
  }

  const background = sheetBackground(design, w, h)
  const body = elements
    .map((el) => {
      const art = getLetterArt(el.art)
      if (!art) return ''
      return `<g data-el="${el.id}" transform="${elementTransform(el)}" opacity="${el.opacity}" style="cursor:move">${art.render(el.color)}</g>`
    })
    .join('')

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${w} ${h}`}
      className="mx-auto block max-h-[70vh] w-full touch-none select-none rounded-xl bg-white shadow-lg ring-1 ring-border"
      style={{ aspectRatio: `${w} / ${h}` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="img"
      aria-label={`Pré-visualização da ${face === 'front' ? 'frente' : 'verso'} do papel de carta`}
    >
      <g dangerouslySetInnerHTML={{ __html: background }} />
      <g dangerouslySetInnerHTML={{ __html: body }} />
      {selected && (
        <g transform={elementTransform(selected)} pointerEvents="none">
          <rect
            x={-LETTER_ELEMENT_BOX / 2}
            y={-LETTER_ELEMENT_BOX / 2}
            width={LETTER_ELEMENT_BOX}
            height={LETTER_ELEMENT_BOX}
            fill="none"
            stroke="#ee0d98"
            strokeWidth={0.5}
            strokeDasharray="1.5 1"
          />
        </g>
      )}
    </svg>
  )
}
