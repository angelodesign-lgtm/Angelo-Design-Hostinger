import { useEffect } from 'react'
import { Move } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CornerId, CropRect, DragKind, EdgeId, HandleId } from '@/lib/imageCrop'

const CORNER_CLASS: Record<CornerId, string> = {
  nw: '-left-2.5 -top-2.5 cursor-nwse-resize',
  ne: '-right-2.5 -top-2.5 cursor-nesw-resize',
  sw: '-bottom-2.5 -left-2.5 cursor-nesw-resize',
  se: '-bottom-2.5 -right-2.5 cursor-nwse-resize',
}

const EDGE_CLASS: Record<EdgeId, string> = {
  n: 'top-0 left-1/2 h-6 w-9 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize',
  s: 'bottom-0 left-1/2 h-6 w-9 -translate-x-1/2 translate-y-1/2 cursor-ns-resize',
  w: 'left-0 top-1/2 h-9 w-6 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
  e: 'right-0 top-1/2 h-9 w-6 translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
}

const CORNERS: CornerId[] = ['nw', 'ne', 'sw', 'se']
const EDGES: EdgeId[] = ['n', 's', 'w', 'e']
const EDGE_LABEL: Record<EdgeId, string> = {
  n: 'superior',
  s: 'inferior',
  w: 'esquerda',
  e: 'direita',
}

interface ImageCropperStageProps {
  imageUrl: string
  naturalWidth: number
  naturalHeight: number
  crop: CropRect
  cropWidth: string
  cropHeight: string
  dragging: DragKind | null
  onStartDrag: (kind: DragKind) => (e: React.PointerEvent) => void
  /** Ref compartilhada da <img>: o pai mede o retângulo dela para converter px de tela. */
  imgRef: React.RefObject<HTMLImageElement | null>
  /** Mostrar as 8 alças de redimensionamento (só no modo Livre). */
  showHandles: boolean
}

/** Bolinha branca de alça (usada em cantos e laterais). */
function HandleDot() {
  return <span className="pointer-events-none h-2.5 w-2.5 rounded-full bg-white shadow-sm" />
}

/**
 * Área interativa de recorte: a imagem com o retângulo por cima, 8 alças
 * (4 cantos + meio das 4 laterais) e arraste do retângulo inteiro pelo interior.
 * Áreas de toque de 24px+, touch-none e listeners globais — funciona com dedo no celular.
 */
export function ImageCropperStage({
  imageUrl,
  naturalWidth,
  naturalHeight,
  crop,
  cropWidth,
  cropHeight,
  dragging,
  onStartDrag,
  imgRef,
  showHandles,
}: ImageCropperStageProps) {
  // Os listeners globais acompanham o ponteiro mesmo fora da imagem (mouse e toque).
  useEffect(() => {
    if (!dragging) return
    const onMove = (e: PointerEvent) => {
      // A conversão px de tela → px da imagem fica no pai, via onStartDrag.
      window.dispatchEvent(
        new CustomEvent('imagecropper:pointermove', {
          detail: { clientX: e.clientX, clientY: e.clientY },
        }),
      )
    }
    const onUp = () => window.dispatchEvent(new CustomEvent('imagecropper:pointerup'))
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [dragging])

  const activeCorner = dragging && dragging !== 'move' && dragging.length === 2
  const activeEdge = dragging === 'n' || dragging === 's' || dragging === 'w' || dragging === 'e'

  return (
    <div>
      <div className="relative select-none overflow-hidden rounded-2xl border border-border">
        <img
          ref={imgRef}
          src={imageUrl}
          alt="Imagem em edição"
          className="block w-full"
          draggable={false}
        />
        <div className="absolute inset-0" style={{ pointerEvents: dragging ? 'none' : undefined }}>
          {/* Retângulo de recorte (arrastável) */}
          <div
            role="application"
            aria-label="Área de recorte"
            onPointerDown={onStartDrag('move')}
            className="absolute cursor-move touch-none border-2 border-primary shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
            style={{
              left: `${(crop.x / naturalWidth) * 100}%`,
              top: `${(crop.y / naturalHeight) * 100}%`,
              width: `${(crop.w / naturalWidth) * 100}%`,
              height: `${(crop.h / naturalHeight) * 100}%`,
            }}
          >
            <span className="pointer-events-none absolute -top-7 left-0 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white">
              {cropWidth} × {cropHeight} px
            </span>

            {/* Alças dos 4 cantos (visíveis só no modo Livre) */}
            {showHandles &&
              CORNERS.map((corner) => (
                <button
                  key={corner}
                  type="button"
                  aria-label={`Alça do canto ${corner.toUpperCase()}`}
                  onPointerDown={onStartDrag(corner)}
                  className={cn(
                    'absolute z-10 flex h-6 w-6 touch-none items-center justify-center rounded-full border-[3px] border-primary bg-white/90 shadow-md transition hover:scale-110',
                    CORNER_CLASS[corner],
                    activeCorner && 'opacity-0',
                  )}
                />
              ))}

            {/* Alças no meio das 4 laterais — redimensionam em um eixo só (só no modo Livre) */}
            {showHandles &&
              EDGES.map((edge) => (
                <button
                  key={edge}
                  type="button"
                  aria-label={`Alça da lateral ${EDGE_LABEL[edge]}`}
                  onPointerDown={onStartDrag(edge)}
                  className={cn(
                    'absolute z-10 flex touch-none items-center justify-center rounded-full bg-transparent transition hover:scale-110',
                    EDGE_CLASS[edge],
                    activeEdge && 'opacity-0',
                  )}
                >
                  <HandleDot />
                </button>
              ))}
          </div>
        </div>
      </div>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <Move className="h-3.5 w-3.5" />
        {showHandles
          ? 'Arraste dentro do retângulo para mover, puxe os cantos ou as laterais para redimensionar.'
          : 'Arraste dentro do retângulo para mover, ou digite o tamanho exato abaixo.'}
      </p>
    </div>
  )
}
